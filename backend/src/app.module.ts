import {
  Module, Controller, Get, Post, Patch, Delete, Param, Body, Req, Injectable,
  CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException,
  BadRequestException, NotFoundException, UseGuards, OnModuleInit, HttpCode,
  HttpStatus, ConflictException,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';
import { ChargilyClient, verifySignature } from '@chargily/chargily-pay';
import { BillingCycle, Plan, PLAN_LIMITS, PRO_PRICES_DZD, canAddMember, canAddProject } from './plans';

@Injectable()
export class Db implements OnModuleInit {
  pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://app:app@localhost:5432/app' });

  async onModuleInit() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS orgs (
        id SERIAL PRIMARY KEY, name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free'
      );
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
        org_id INT NOT NULL REFERENCES orgs(id), role TEXT NOT NULL DEFAULT 'member'
      );
      CREATE TABLE IF NOT EXISTS projects (
        id SERIAL PRIMARY KEY, org_id INT NOT NULL REFERENCES orgs(id), name TEXT NOT NULL
      );
      ALTER TABLE projects ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE projects ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
      ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id);
      ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

      CREATE TABLE IF NOT EXISTS project_members (
        project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'member',
        PRIMARY KEY(project_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS subscriptions (
        id SERIAL PRIMARY KEY,
        org_id INT NOT NULL REFERENCES orgs(id),
        plan TEXT NOT NULL DEFAULT 'pro',
        billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly','yearly')),
        status TEXT NOT NULL DEFAULT 'pending',
        amount_dzd INT NOT NULL,
        provider TEXT NOT NULL DEFAULT 'chargily',
        provider_checkout_id TEXT UNIQUE,
        started_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        subscription_id INT NOT NULL REFERENCES subscriptions(id),
        org_id INT NOT NULL REFERENCES orgs(id),
        provider TEXT NOT NULL DEFAULT 'chargily',
        provider_payment_id TEXT UNIQUE,
        amount_dzd INT NOT NULL,
        currency TEXT NOT NULL DEFAULT 'dzd',
        status TEXT NOT NULL DEFAULT 'pending',
        checkout_url TEXT,
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_projects_org ON projects(org_id);
      CREATE INDEX IF NOT EXISTS idx_users_org ON users(org_id);
      CREATE INDEX IF NOT EXISTS idx_subscriptions_org ON subscriptions(org_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_payments_org ON payments(org_id, created_at DESC);
            CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        org_id INT NOT NULL REFERENCES orgs(id),
        title TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','review','done')),
        priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
        assignee_id INT REFERENCES users(id) ON DELETE SET NULL,
        due_date DATE,
        created_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id, status);
      `);
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwt: JwtService) {}
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    try { req.user = this.jwt.verify(token); return true; }
    catch { throw new UnauthorizedException(); }
  }
}

const need = (condition: unknown, message: string) => {
  if (!condition) throw new BadRequestException(message);
};
const owner = (req: any) => {
  if (req.user.role !== 'owner') throw new ForbiddenException('Réservé au propriétaire');
};
const validId = (value: string) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new BadRequestException('Identifiant invalide');
  return id;
};
const TASK_STATUS = ['todo', 'in_progress', 'review', 'done'];
const TASK_PRIORITY = ['low', 'medium', 'high'];
const isDate = (v: any) => v === null || v === undefined || v === '' || /^\d{4}-\d{2}-\d{2}$/.test(String(v));
@Injectable()
export class BillingService {
  private client: ChargilyClient | null = null;
  constructor(private db: Db) {
    const key = process.env.CHARGILY_API_KEY;
    if (key) {
      this.client = new ChargilyClient({
        api_key: key,
        mode: process.env.CHARGILY_MODE === 'live' ? 'live' : 'test',
      });
    }
  }

  async createCheckout(orgId: number, userEmail: string, cycle: BillingCycle, paymentMethod: 'edahabia' | 'cib') {
    if (!this.client) throw new BadRequestException('CHARGILY_API_KEY n’est pas configurée côté serveur.');
    const amount = PRO_PRICES_DZD[cycle];
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new BadRequestException(`Configurez PRO_${cycle.toUpperCase()}_PRICE_DZD avec un montant en DZD.`);
    }

    const sub = (await this.db.pool.query(
      `INSERT INTO subscriptions(org_id, billing_cycle, amount_dzd, status)
       VALUES($1,$2,$3,'pending') RETURNING id`, [orgId, cycle, amount],
    )).rows[0];

    try {
      // Le montant et le cycle sont déterminés par le serveur, jamais par le navigateur.
      const checkout = await (this.client as any).createCheckout({
        amount,
        currency: 'dzd',
        payment_method: paymentMethod,
        success_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/?payment=return`,
        failure_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/?payment=failed`,
        locale: 'fr',
        metadata: { subscription_id: String(sub.id), org_id: String(orgId), email: userEmail },
      });

      need(checkout?.id && checkout?.checkout_url, 'Chargily n’a pas retourné de lien de paiement valide.');
      await this.db.pool.query(
        `UPDATE subscriptions SET provider_checkout_id=$1 WHERE id=$2`, [String(checkout.id), sub.id],
      );
      await this.db.pool.query(
        `INSERT INTO payments(subscription_id,org_id,provider_payment_id,amount_dzd,checkout_url,status)
         VALUES($1,$2,$3,$4,$5,'pending')`,
        [sub.id, orgId, String(checkout.id), amount, checkout.checkout_url],
      );
      return { checkoutUrl: checkout.checkout_url, subscriptionId: sub.id };
    } catch (error) {
      await this.db.pool.query(`UPDATE subscriptions SET status='failed' WHERE id=$1`, [sub.id]);
      throw error;
    }
  }

  async handleWebhook(req: any) {
    const secret = process.env.CHARGILY_WEBHOOK_SECRET || process.env.CHARGILY_API_KEY;
    const signature = String(req.headers?.signature || req.headers?.['signature'] || '');
    const rawBody: Buffer | undefined = req.rawBody;
    if (!secret || !signature || !rawBody) throw new BadRequestException('Webhook incomplet.');
    if (!verifySignature(rawBody, signature, secret)) throw new ForbiddenException('Signature Chargily invalide.');

    const event = req.body || {};
    const checkout = event.data || event;
    const checkoutId = String(checkout.id || '');
    const isPaid = checkout.status === 'paid' || event.type === 'checkout.paid';
        if (!checkoutId || !isPaid) return { received: true, ignored: true };
    return this.activate(checkoutId);
  }

  private async activate(checkoutId: string) {
    const c = await this.db.pool.connect();
    try {
      await c.query('BEGIN');
      const payment = (await c.query(
        `SELECT p.*, s.billing_cycle FROM payments p
         JOIN subscriptions s ON s.id=p.subscription_id
         WHERE p.provider_payment_id=$1 FOR UPDATE`, [checkoutId],
      )).rows[0];
      if (!payment) {
        await c.query('ROLLBACK');
        return { received: true, ignored: true };
      }
      if (payment.status === 'paid') {
        await c.query('COMMIT');
        return { received: true, alreadyProcessed: true };
      }

      const durationDays = payment.billing_cycle === 'yearly' ? 365 : 30;
      await c.query(`UPDATE payments SET status='paid', paid_at=NOW() WHERE id=$1`, [payment.id]);
      await c.query(
        `UPDATE subscriptions SET status='active',
         started_at=GREATEST(NOW(), COALESCE((SELECT MAX(expires_at) FROM subscriptions WHERE org_id=$3 AND status='active'), NOW())),
         expires_at=GREATEST(NOW(), COALESCE((SELECT MAX(expires_at) FROM subscriptions WHERE org_id=$3 AND status='active'), NOW()))
                    + make_interval(days => $2) WHERE id=$1`,
        [payment.subscription_id, durationDays, payment.org_id],
      );
      await c.query(`UPDATE orgs SET plan='pro' WHERE id=$1`, [payment.org_id]);
      await c.query('COMMIT');
      return { received: true, activated: true };
    } catch (error) {
      await c.query('ROLLBACK');
      throw error;
    } finally { c.release(); }
  }

  async syncPending(orgId: number) {
    if (!this.client) throw new BadRequestException('CHARGILY_API_KEY n’est pas configurée côté serveur.');
    const pending = (await this.db.pool.query(
      `SELECT provider_payment_id FROM payments
       WHERE org_id=$1 AND status='pending' AND provider_payment_id IS NOT NULL
       ORDER BY created_at DESC LIMIT 5`, [orgId],
    )).rows;
    let activated = 0;
    for (const p of pending) {
      const checkout = await (this.client as any).getCheckout(p.provider_payment_id);
      if (checkout?.status === 'paid') {
        const result: any = await this.activate(p.provider_payment_id);
        if (result.activated) activated++;
      }
    }
    return { activated };
  }
}
@Controller()
export class AppController {
  constructor(private db: Db, private jwt: JwtService, private billing: BillingService) {}
  private token(user: any) { return { token: this.jwt.sign({ sub: user.id, org: user.org_id, role: user.role, email: user.email }) }; }

  @Post('auth/register')
  async register(@Body() body: any) {
    need(body.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email), 'Adresse email invalide');
    need(body.password?.length >= 8 && body.orgName?.trim().length >= 2, 'email, mot de passe (8+) et orgName requis');
    const c = await this.db.pool.connect();
    try {
      await c.query('BEGIN');
      const org = (await c.query('INSERT INTO orgs(name) VALUES($1) RETURNING id', [body.orgName.trim()])).rows[0];
      const user = (await c.query(
        `INSERT INTO users(email,password,org_id,role) VALUES(LOWER($1),$2,$3,'owner') RETURNING *`,
        [body.email.trim(), await bcrypt.hash(body.password, 10), org.id],
      )).rows[0];
      await c.query('COMMIT');
      return this.token(user);
    } catch (error: any) {
      await c.query('ROLLBACK');
      if (error.code === '23505') throw new ConflictException('Email déjà utilisé');
      throw error;
    } finally { c.release(); }
  }

  @Post('auth/login')
  async login(@Body() body: any) {
    const user = (await this.db.pool.query('SELECT * FROM users WHERE email=LOWER($1)', [body.email || ''])).rows[0];
    if (!user || !(await bcrypt.compare(body.password || '', user.password))) {
      throw new UnauthorizedException('Identifiants invalides');
    }
    return this.token(user);
  }

  @UseGuards(AuthGuard) @Get('org')
  async getOrg(@Req() req: any) {
    await this.db.pool.query(
      `UPDATE subscriptions SET status='expired' WHERE org_id=$1 AND status='active' AND expires_at <= NOW()`,
      [req.user.org],
    );
    await this.db.pool.query(
      `UPDATE orgs SET plan='free' WHERE id=$1 AND NOT EXISTS (
         SELECT 1 FROM subscriptions WHERE org_id=$1 AND status='active' AND expires_at > NOW()
       )`, [req.user.org],
    );
    const org = (await this.db.pool.query('SELECT * FROM orgs WHERE id=$1', [req.user.org])).rows[0];
    if (!org) throw new NotFoundException('Organisation introuvable');
    const members = (await this.db.pool.query(
      'SELECT id,email,role FROM users WHERE org_id=$1 ORDER BY id', [req.user.org],
    )).rows;
    const subscription = (await this.db.pool.query(
      `SELECT id,billing_cycle,status,amount_dzd,started_at,expires_at,created_at
       FROM subscriptions WHERE org_id=$1 ORDER BY created_at DESC LIMIT 1`, [req.user.org],
    )).rows[0] || null;
    return { ...org, members, role: req.user.role, subscription, limits: PLAN_LIMITS[org.plan as Plan] || PLAN_LIMITS.free };
  }

  @UseGuards(AuthGuard) @Get('org/members')
  async listMembers(@Req() req: any) {
    return (await this.db.pool.query(
      'SELECT id,email,role FROM users WHERE org_id=$1 ORDER BY id', [req.user.org],
    )).rows;
  }

  @UseGuards(AuthGuard) @Post('org/members')
  async addMember(@Req() req: any, @Body() body: any) {
    owner(req);
    need(body.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email), 'Adresse email invalide');
    need(body.password?.length >= 8, 'Mot de passe (8+) requis');
    const org = (await this.db.pool.query(
      `SELECT o.plan,(SELECT COUNT(*)::int FROM users WHERE org_id=o.id) AS count
       FROM orgs o WHERE o.id=$1`, [req.user.org],
    )).rows[0];
    if (!canAddMember(org.plan as Plan, org.count)) throw new ForbiddenException('Limite du plan atteinte : passez en Pro.');
    try {
      await this.db.pool.query(
        `INSERT INTO users(email,password,org_id,role) VALUES(LOWER($1),$2,$3,'member')`,
        [body.email.trim(), await bcrypt.hash(body.password, 10), req.user.org],
      );
    } catch (error: any) {
      if (error.code === '23505') throw new ConflictException('Email déjà utilisé');
      throw error;
    }
    return { ok: true };
  }

  @UseGuards(AuthGuard) @Patch('org/members/:id/role')
  async updateMemberRole(@Req() req: any, @Param('id') rawId: string, @Body() body: any) {
    owner(req);
    const id = validId(rawId);
    need(['admin', 'member'].includes(body.role), 'Rôle invalide');
    const result = await this.db.pool.query(
      `UPDATE users SET role=$1 WHERE id=$2 AND org_id=$3 AND role<>'owner' RETURNING id,email,role`,
      [body.role, id, req.user.org],
    );
    if (!result.rowCount) throw new NotFoundException('Membre introuvable ou propriétaire non modifiable');
    return result.rows[0];
  }

  @UseGuards(AuthGuard) @Delete('org/members/:id')
  async removeMember(@Req() req: any, @Param('id') rawId: string) {
    owner(req);
    const id = validId(rawId);
    if (id === Number(req.user.sub)) throw new BadRequestException('Le propriétaire ne peut pas se supprimer lui-même.');
    const result = await this.db.pool.query(
      `DELETE FROM users WHERE id=$1 AND org_id=$2 AND role<>'owner' RETURNING id`, [id, req.user.org],
    );
    if (!result.rowCount) throw new NotFoundException('Membre introuvable');
    return { ok: true };
  }

  @Get('billing/plans')
  getBillingPlans() {
    return { currency: 'DZD', free: PLAN_LIMITS.free, pro: { ...PLAN_LIMITS.pro, monthlyPrice: PRO_PRICES_DZD.monthly, yearlyPrice: PRO_PRICES_DZD.yearly } };
  }

  @UseGuards(AuthGuard) @Post('billing/checkout')
  async createBillingCheckout(@Req() req: any, @Body() body: any) {
    owner(req);
    need(['monthly', 'yearly'].includes(body.cycle), 'Cycle invalide : monthly ou yearly');
    need(['edahabia', 'cib'].includes(body.paymentMethod), 'Moyen de paiement invalide : edahabia ou cib');
    return this.billing.createCheckout(Number(req.user.org), String(req.user.email || ''), body.cycle as BillingCycle, body.paymentMethod);
  }

  // Route publique : seule la signature HMAC permet de faire confiance à l'événement.
  @Post('billing/webhook') @HttpCode(HttpStatus.OK)
  async billingWebhook(@Req() req: any) {
    return this.billing.handleWebhook(req);
  }

  @UseGuards(AuthGuard) @Get('billing/history')
  async billingHistory(@Req() req: any) {
    return (await this.db.pool.query(
      `SELECT p.id,p.amount_dzd,p.currency,p.status,p.provider_payment_id,p.paid_at,p.created_at,
              s.billing_cycle
       FROM payments p JOIN subscriptions s ON s.id=p.subscription_id
       WHERE p.org_id=$1 ORDER BY p.created_at DESC LIMIT 50`, [req.user.org],
    )).rows;
  }
    @UseGuards(AuthGuard) @Post('billing/sync')
  async syncBilling(@Req() req: any) {
    return this.billing.syncPending(Number(req.user.org));
  }
    private async assertOrgUser(userId: number, orgId: number) {
    const r = await this.db.pool.query('SELECT 1 FROM users WHERE id=$1 AND org_id=$2', [userId, orgId]);
    if (!r.rowCount) throw new BadRequestException('Utilisateur assigné hors de votre organisation');
  }

  @UseGuards(AuthGuard) @Get('projects/:id/tasks')
  async listTasks(@Req() req: any, @Param('id') rawId: string) {
    const projectId = validId(rawId);
    return (await this.db.pool.query(
      `SELECT t.id,t.project_id,t.title,t.description,t.status,t.priority,t.assignee_id,
              to_char(t.due_date,'YYYY-MM-DD') AS due_date,t.created_at,u.email AS assignee_email
       FROM tasks t LEFT JOIN users u ON u.id=t.assignee_id
       WHERE t.project_id=$1 AND t.org_id=$2 ORDER BY t.created_at DESC`,
      [projectId, req.user.org],
    )).rows;
  }

  @UseGuards(AuthGuard) @Post('projects/:id/tasks')
  async createTask(@Req() req: any, @Param('id') rawId: string, @Body() b: any) {
    const projectId = validId(rawId);
    const project = await this.db.pool.query('SELECT id FROM projects WHERE id=$1 AND org_id=$2', [projectId, req.user.org]);
    if (!project.rowCount) throw new NotFoundException('Projet introuvable');
    need(typeof b.title === 'string' && b.title.trim().length >= 2, 'Titre requis (2 caractères minimum)');
    const status = b.status ?? 'todo';
    const priority = b.priority ?? 'medium';
    need(TASK_STATUS.includes(status), 'Statut invalide');
    need(TASK_PRIORITY.includes(priority), 'Priorité invalide');
    need(isDate(b.dueDate), 'Date invalide (AAAA-MM-JJ)');
    const assignee = b.assigneeId ? Number(b.assigneeId) : null;
    if (assignee) await this.assertOrgUser(assignee, req.user.org);
    return (await this.db.pool.query(
      `INSERT INTO tasks(project_id,org_id,title,description,status,priority,assignee_id,due_date,created_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [projectId, req.user.org, b.title.trim(), b.description || null, status, priority, assignee, b.dueDate || null, req.user.sub],
    )).rows[0];
  }


@UseGuards(AuthGuard)
@Patch('projects/:projectId/tasks/:taskId')
async updateTask(
  @Req() req: any,
  @Param('projectId') rawProjectId: string,
  @Param('taskId') rawTaskId: string,
  @Body() b: any,
) {
  const projectId = validId(rawProjectId);
  const taskId = validId(rawTaskId);

  // Vérifier que le projet appartient à l'organisation
  const project = await this.db.pool.query(
    `SELECT id FROM projects
     WHERE id = $1 AND org_id = $2`,
    [projectId, req.user.org],
  );

  if (!project.rowCount) {
    throw new NotFoundException('Projet introuvable');
  }

  // Vérifier que la tâche appartient bien au projet
  const task = await this.db.pool.query(
    `SELECT id FROM tasks
     WHERE id = $1 AND project_id = $2 AND org_id = $3`,
    [taskId, projectId, req.user.org],
  );

  if (!task.rowCount) {
    throw new NotFoundException('Tâche introuvable');
  }

  const sets: string[] = [];
  const vals: any[] = [];

  const add = (col: string, v: any) => {
    vals.push(v);
    sets.push(`${col}=$${vals.length}`);
  };

  // Titre
  if ('title' in b) {
    need(
      typeof b.title === 'string' && b.title.trim().length >= 2,
      'Titre invalide',
    );
    add('title', b.title.trim());
  }

  // Description
  if ('description' in b) {
    add('description', b.description || null);
  }

  // Statut
  if ('status' in b) {
    need(TASK_STATUS.includes(b.status), 'Statut invalide');
    add('status', b.status);
  }

  // Priorité
  if ('priority' in b) {
    need(TASK_PRIORITY.includes(b.priority), 'Priorité invalide');
    add('priority', b.priority);
  }

  // Date limite
  if ('dueDate' in b) {
    need(isDate(b.dueDate), 'Date invalide (AAAA-MM-JJ)');
    add('due_date', b.dueDate || null);
  }

  // Responsable
  if ('assigneeId' in b) {
    if (b.assigneeId !== null && b.assigneeId !== '') {
      const assigneeId = Number(b.assigneeId);

      need(
        Number.isInteger(assigneeId) && assigneeId > 0,
        'Responsable invalide',
      );

      await this.assertOrgUser(assigneeId, req.user.org);
      add('assignee_id', assigneeId);
    } else {
      add('assignee_id', null);
    }
  }

  need(sets.length > 0, 'Aucune modification');

  vals.push(taskId, projectId, req.user.org);

  const result = await this.db.pool.query(
    `UPDATE tasks
     SET ${sets.join(', ')}, updated_at = NOW()
     WHERE id = $${vals.length - 2}
       AND project_id = $${vals.length - 1}
       AND org_id = $${vals.length}
     RETURNING *`,
    vals,
  );

  if (!result.rowCount) {
    throw new NotFoundException('Tâche introuvable');
  }

  return result.rows[0];
}

  @UseGuards(AuthGuard) @Delete('tasks/:id')
  async deleteTask(@Req() req: any, @Param('id') rawId: string) {
    const id = validId(rawId);
    const isManager = ['owner', 'admin'].includes(req.user.role);
    const r = await this.db.pool.query(
      `DELETE FROM tasks WHERE id=$1 AND org_id=$2 AND ($3::boolean OR created_by=$4) RETURNING id`,
      [id, req.user.org, isManager, req.user.sub],
    );
    if (!r.rowCount) throw new NotFoundException('Tâche introuvable ou suppression non autorisée');
    return { ok: true };
  }
  @UseGuards(AuthGuard) @Get('projects')
  async getProjects(@Req() req: any) {
    return (await this.db.pool.query(
      `SELECT p.*,
   (SELECT COUNT(*)::int FROM tasks t WHERE t.project_id=p.id) AS task_count,
   (SELECT COUNT(*)::int FROM tasks t WHERE t.project_id=p.id AND t.status='done') AS done_count,
   COALESCE(json_agg(json_build_object('id',u.id,'email',u.email,'role',pm.role))
       FILTER (WHERE u.id IS NOT NULL), '[]') AS members
       FROM projects p LEFT JOIN project_members pm ON pm.project_id=p.id
       LEFT JOIN users u ON u.id=pm.user_id
       WHERE p.org_id=$1 GROUP BY p.id ORDER BY p.id DESC`, [req.user.org],
    )).rows;
  }

  @UseGuards(AuthGuard) @Post('projects')
  async addProject(@Req() req: any, @Body() body: any) {
    need(typeof body.name === 'string' && body.name.trim().length >= 2, 'Nom du projet requis (2 caractères minimum)');
    const org = (await this.db.pool.query(
      `SELECT o.plan,(SELECT COUNT(*)::int FROM projects WHERE org_id=o.id) AS count
       FROM orgs o WHERE o.id=$1`, [req.user.org],
    )).rows[0];
    if (!canAddProject(org.plan as Plan, org.count)) throw new ForbiddenException('Limite de projets atteinte : passez en Pro.');
    const project = (await this.db.pool.query(
      `INSERT INTO projects(org_id,name,description,created_by) VALUES($1,$2,$3,$4) RETURNING *`,
      [req.user.org, body.name.trim(), body.description || null, req.user.sub],
    )).rows[0];
    await this.db.pool.query(
      `INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,'owner') ON CONFLICT DO NOTHING`,
      [project.id, req.user.sub],
    );
    return project;
  }

  @UseGuards(AuthGuard) @Get('projects/:id')
  async getProject(@Req() req: any, @Param('id') rawId: string) {
    const id = validId(rawId);
    const result = await this.db.pool.query('SELECT * FROM projects WHERE id=$1 AND org_id=$2', [id, req.user.org]);
    if (!result.rowCount) throw new NotFoundException('Projet introuvable');
    return result.rows[0];
  }

  @UseGuards(AuthGuard) @Patch('projects/:id')
  async updateProject(@Req() req: any, @Param('id') rawId: string, @Body() body: any) {
    const id = validId(rawId);
    need(body.name === undefined || (typeof body.name === 'string' && body.name.trim().length >= 2), 'Nom invalide');
    need(body.status === undefined || ['active', 'paused', 'completed'].includes(body.status), 'Statut invalide');
    const result = await this.db.pool.query(
      `UPDATE projects SET name=COALESCE($1,name), description=COALESCE($2,description),
       status=COALESCE($3,status), updated_at=NOW()
       WHERE id=$4 AND org_id=$5 RETURNING *`,
      [body.name?.trim() ?? null, body.description ?? null, body.status ?? null, id, req.user.org],
    );
    if (!result.rowCount) throw new NotFoundException('Projet introuvable');
    return result.rows[0];
  }

  @UseGuards(AuthGuard) @Delete('projects/:id')
  async deleteProject(@Req() req: any, @Param('id') rawId: string) {
    owner(req);
    const id = validId(rawId);
    const result = await this.db.pool.query('DELETE FROM projects WHERE id=$1 AND org_id=$2 RETURNING id', [id, req.user.org]);
    if (!result.rowCount) throw new NotFoundException('Projet introuvable');
    return { ok: true };
  }

  @UseGuards(AuthGuard) @Get('projects/:id/members')
  async getProjectMembers(@Req() req: any, @Param('id') rawProjectId: string) {
    const projectId = validId(rawProjectId);
    const project = await this.db.pool.query('SELECT id FROM projects WHERE id=$1 AND org_id=$2', [projectId, req.user.org]);
    if (!project.rowCount) throw new NotFoundException('Projet introuvable');
    return (await this.db.pool.query(
      `SELECT u.id,u.email,pm.role FROM project_members pm
       JOIN users u ON u.id=pm.user_id WHERE pm.project_id=$1 AND u.org_id=$2 ORDER BY u.id`,
      [projectId, req.user.org],
    )).rows;
  }

  @UseGuards(AuthGuard) @Delete('projects/:id/members/:userId')
  async removeProjectMember(@Req() req: any, @Param('id') rawProjectId: string, @Param('userId') rawUserId: string) {
    owner(req);
    const projectId = validId(rawProjectId);
    const userId = validId(rawUserId);
    const result = await this.db.pool.query(
      `DELETE FROM project_members pm USING projects p
       WHERE pm.project_id=$1 AND pm.user_id=$2 AND p.id=pm.project_id AND p.org_id=$3 RETURNING pm.user_id`,
      [projectId, userId, req.user.org],
    );
    if (!result.rowCount) throw new NotFoundException('Affectation introuvable');
    return { ok: true };
  }

  @UseGuards(AuthGuard) @Post('projects/:id/members')
  async addProjectMember(@Req() req: any, @Param('id') rawProjectId: string, @Body() body: any) {
    const projectId = validId(rawProjectId);
    const userId = validId(String(body.userId));
    const project = await this.db.pool.query('SELECT id FROM projects WHERE id=$1 AND org_id=$2', [projectId, req.user.org]);
    if (!project.rowCount) throw new NotFoundException('Projet introuvable');
    const member = await this.db.pool.query('SELECT id FROM users WHERE id=$1 AND org_id=$2', [userId, req.user.org]);
    if (!member.rowCount) throw new BadRequestException('Cet utilisateur ne fait pas partie de votre organisation.');
    await this.db.pool.query(
      `INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,'member') ON CONFLICT DO NOTHING`,
      [projectId, userId],
    );
    return { ok: true };
  }
}

@Module({
  imports: [JwtModule.register({
    secret: process.env.JWT_SECRET || 'dev-secret-change-me',
    signOptions: { expiresIn: '1d' },
  })],
  controllers: [AppController],
  providers: [Db, AuthGuard, BillingService],
})
export class AppModule {}
