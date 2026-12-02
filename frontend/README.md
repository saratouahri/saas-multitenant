# Workspace SaaS — évolution backend + frontend

Cette version conserve NestJS + PostgreSQL + Next.js et ajoute :

- Abonnements Pro mensuel / annuel en DZD.
- Checkout hébergé Chargily Pay (CIB / Edahabia selon le compte marchand et la configuration Chargily).
- Activation du plan Pro uniquement après webhook signé.
- Historique des paiements.
- Limites Free / Pro côté backend.
- CRUD des projets (création, lecture, modification, suppression).
- Gestion des rôles des membres (member / admin) et suppression des membres.
- Affectation d'un membre à un projet via l'API.
- Sidebar avec zone centrale scrollable et pied de page fixe.

## 1. Backend NestJS

Copier `backend/app.module.ts` et `backend/plans.ts` dans le dossier backend existant. Remplacer le `main.ts` par celui fourni (ou reprendre `rawBody: true` dans votre bootstrap actuel).

Installer le SDK officiel côté serveur :

```bash
npm install @chargily/chargily-pay
```

Créer le fichier `.env` à partir de `backend/.env.example` et configurer :

- `DATABASE_URL`
- `JWT_SECRET` (secret long et aléatoire, différent de la valeur de développement)
- `CHARGILY_API_KEY` (clé test pendant le développement)
- `CHARGILY_MODE=test` puis `live` après validation du compte marchand
- `CHARGILY_WEBHOOK_SECRET` (si Chargily fournit une clé webhook distincte ; sinon utiliser la clé API secrète conformément à la configuration Chargily)
- `PRO_MONTHLY_PRICE_DZD` et `PRO_YEARLY_PRICE_DZD` (montants entiers en dinars, à définir par vous)
- `FRONTEND_URL`

L'application crée les nouvelles tables et ajoute les colonnes manquantes au démarrage. Faites une sauvegarde PostgreSQL avant toute migration sur une base contenant des données réelles.

### Webhook Chargily

Configurer dans le tableau de bord Chargily l'URL publique :

`https://VOTRE-DOMAINE-API/billing/webhook`

En local, utilisez un tunnel HTTPS (par exemple ngrok) et renseignez son URL publique. Le retour navigateur vers `/?payment=return` n'active jamais l'abonnement : seul le webhook dont la signature est valide l'active.

Le code s'appuie sur `verifySignature` et la conservation du corps brut (`rawBody: true`) documentées par le SDK officiel. Le SDK est exclusivement utilisé côté serveur ; ne mettez jamais la clé API dans Next.js.

## 2. Frontend Next.js

Remplacer `frontend/app/page.tsx`, `frontend/lib/api.ts` et `frontend/components/ProjectCard.tsx` par les fichiers fournis. Garder les autres fichiers du frontend existant.

Dans `frontend/.env.local` :

```env
NEXT_PUBLIC_API=http://localhost:3001
```

Puis :

```bash
npm install
npm run dev
```

## 3. Endpoints ajoutés

| Méthode | Endpoint | Rôle |
|---|---|---|
| GET | `/billing/plans` | Tarifs et limites publiques |
| POST | `/billing/checkout` | Owner : créer un checkout mensuel/annuel |
| POST | `/billing/webhook` | Webhook public vérifié par signature |
| GET | `/billing/history` | Historique de paiement de l'organisation |
| GET | `/org/members` | Liste des membres |
| PATCH | `/org/members/:id/role` | Owner : changer member/admin |
| DELETE | `/org/members/:id` | Owner : retirer un membre |
| GET | `/projects/:id` | Détail d'un projet de l'organisation |
| PATCH | `/projects/:id` | Modifier nom, description ou statut |
| DELETE | `/projects/:id` | Owner : supprimer un projet |
| GET | `/projects/:id/members` | Lister les membres affectés au projet |
| POST | `/projects/:id/members` | Affecter un membre existant au projet |
| DELETE | `/projects/:id/members/:userId` | Owner : retirer une affectation |

Les routes existantes `/auth/register`, `/auth/login`, `/org`, `/org/members` (POST), `/projects` (GET/POST) restent disponibles.

## 4. Limites de cette première livraison

- Les prix sont volontairement laissés à configurer dans `.env` : ne pas publier l'offre avant d'avoir choisi vos tarifs et validé le compte marchand Chargily.
- Le renouvellement est manuel ; aucune facturation récurrente automatique n'est supposée.
- Le système d'invitation actuel crée encore un compte avec mot de passe temporaire. Une prochaine étape doit envoyer un lien d'invitation à usage unique par email.
- L'interface permet la création, l'édition et la suppression des projets et la gestion des rôles/membres. L'interface d'affectation des membres à chaque projet reste à ajouter ; l'endpoint backend est disponible.
- Avant production, ajouter DTO + ValidationPipe, rate limiting, audit log, tests automatisés, gestion des remboursements et vérification des détails de transaction auprès de Chargily selon leur contrat/API.
- Les migrations `CREATE/ALTER TABLE` fournies sont adaptées à un prototype ; pour une production, utiliser des migrations versionnées (TypeORM/Prisma/Knex ou SQL versionné).
