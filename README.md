# Workspace — SaaS multi-tenant de gestion de projets

Application web où chaque organisation gère ses projets, ses tâches et son équipe, avec un abonnement payant (plan Free / Pro) réglé par carte CIB ou Edahabia via Chargily Pay.

Projet personnel réalisé pour pratiquer l'architecture multi-tenant, l'authentification par rôles et l'intégration d'un paiement en ligne.

## Fonctionnalités

- **Organisations et rôles** : inscription qui crée une organisation et un propriétaire, puis trois rôles (`owner`, `admin`, `member`).
- **Authentification** : JWT, mots de passe hachés avec bcrypt.
- **Projets** : création, modification, statut (actif, en pause, terminé), suppression, équipe du projet.
- **Tâches** : tableau Kanban en 4 colonnes (à faire, en cours, en revue, terminé) avec glisser-déposer, priorités, assignation, échéances et indicateur de retard.
- **Avancement** : barre de progression par projet, calculée à partir des tâches terminées.
- **Abonnements** : plan Free (3 membres, 3 projets) et plan Pro (100 membres, 100 projets), cycle mensuel ou annuel, historique des paiements.
- **Paiement** : checkout Chargily Pay (CIB / Edahabia), activation par webhook signé ou par vérification côté serveur.

## Stack

| Couche | Technologies |
| --- | --- |
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS |
| Backend | NestJS 10, TypeScript, `pg` (SQL direct, sans ORM) |
| Base de données | PostgreSQL 16 (Docker Compose) |
| Paiement | Chargily Pay (`@chargily/chargily-pay`) |
| Qualité | Jest, GitHub Actions |

## Architecture

- **Multi-tenancy** : une seule base, chaque ligne porte un `org_id`. L'organisation est lue dans le JWT et chaque requête SQL est filtrée dessus, jamais à partir d'un paramètre envoyé par le client.
- **Paiement** : le montant et le cycle sont décidés par le serveur. Un abonnement n'est activé que si la signature du webhook Chargily est valide, ou si le serveur confirme lui-même le paiement auprès de Chargily (`POST /billing/sync`).
- **Idempotence** : un paiement déjà traité est ignoré, et l'activation se fait dans une transaction avec verrou de ligne.

```
saas-multitenant/
├── backend/            API NestJS (src/app.module.ts, src/plans.ts)
├── frontend/           Application Next.js (app/page.tsx, components/)
├── docker-compose.yml  PostgreSQL
└── .github/workflows/  CI
```

## Lancer le projet en local

Prérequis : Node.js 20+, Docker.

```bash
# 1. Base de données
docker compose up -d

# 2. Backend (http://localhost:3001)
cd backend
cp .env.example .env        # sous Windows : copy .env.example .env
npm install
npm run dev

# 3. Frontend (http://localhost:3000), dans un autre terminal
cd frontend
npm install
npm run dev
```

Les tables sont créées automatiquement au démarrage du backend. `npm run dev` n'est pas en rechargement automatique : redémarre le backend après une modification.

### Variables d'environnement (`backend/.env`)

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Connexion PostgreSQL (valeur par défaut compatible avec `docker-compose.yml`) |
| `JWT_SECRET` | Secret de signature des tokens, à remplacer par une longue chaîne aléatoire |
| `FRONTEND_URL` | URL du frontend, utilisée pour les redirections après paiement |
| `CHARGILY_API_KEY` | Clé secrète Chargily (mode test pour le développement) |
| `CHARGILY_MODE` | `test` ou `live` |
| `CHARGILY_WEBHOOK_SECRET` | Optionnel, la clé API est utilisée par défaut pour vérifier la signature |
| `PRO_MONTHLY_PRICE_DZD` / `PRO_YEARLY_PRICE_DZD` | Prix du plan Pro en DZD |

Sans clé Chargily, l'application fonctionne mais le bouton « Passer à Pro » renvoie une erreur.

### Tester le paiement en local

1. Crée un compte Chargily Pay et récupère la clé secrète du **mode test**.
2. Renseigne-la dans `backend/.env`, puis redémarre le backend.
3. Paye depuis l'onglet « Abonnement & paiements ». Au retour, l'application vérifie le paiement auprès de Chargily. Le bouton « Vérifier mon paiement » permet de relancer cette vérification.
4. Le webhook n'est reçu que si le serveur est joignable depuis Internet (un tunnel type ngrok en local). Il se configure dans Chargily sur `/billing/webhook`.

## Tests

```bash
cd backend
npm test
```

Les tests couvrent pour l'instant les limites des plans. Les routes de l'API ne sont pas encore testées.

## API

| Domaine | Routes |
| --- | --- |
| Authentification | `POST /auth/register`, `POST /auth/login` |
| Organisation | `GET /org`, `GET /org/members`, `POST /org/members`, `PATCH /org/members/:id/role`, `DELETE /org/members/:id` |
| Projets | `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `DELETE /projects/:id` |
| Équipe du projet | `GET /projects/:id/members`, `POST /projects/:id/members`, `DELETE /projects/:id/members/:userId` |
| Tâches | `GET /projects/:id/tasks`, `POST /projects/:id/tasks`, `PATCH /tasks/:id`, `DELETE /tasks/:id` |
| Facturation | `GET /billing/plans`, `POST /billing/checkout`, `POST /billing/sync`, `GET /billing/history`, `POST /billing/webhook` |

Toutes les routes, sauf l'authentification, les plans et le webhook, exigent un en-tête `Authorization: Bearer <token>`.

## Permissions

| Action | owner | admin | member |
| --- | :-: | :-: | :-: |
| Voir projets et tâches de l'organisation | oui | oui | oui |
| Créer / modifier / déplacer des tâches | oui | oui | oui |
| Supprimer une tâche | oui | oui | uniquement la sienne |
| Inviter, retirer, changer le rôle d'un membre | oui | non | non |
| Supprimer un projet | oui | non | non |
| Gérer l'abonnement | oui | non | non |

## Limites connues et pistes

- Un membre est ajouté avec un mot de passe temporaire : il n'y a pas d'invitation par email ni de réinitialisation de mot de passe.
- Les paiements ont été testés en mode test Chargily uniquement.
- Pas de commentaires sur les tâches, de pièces jointes, de notifications ni d'historique d'activité.
- Pas de migrations versionnées : le schéma est créé au démarrage avec `CREATE TABLE IF NOT EXISTS`.
- Pas encore de déploiement public.

## Auteure

Sara Touahri
