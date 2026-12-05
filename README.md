# WePool

WePool is a sports and events pool platform for browsing community pools, entering with a supported wallet, and managing pool outcomes. It includes a React web app and an Express API with account, wallet, pool review, and administration workflows.

## Features

- Account registration, email verification, login, and profile management.
- Public pool discovery with sport and event categories, search, and status filters.
- Wallet balances, transaction history, and authenticated pool entries.
- User-submitted pools with creation fees and an admin review queue.
- Admin tools for categories, pool schedules, options, locking, results, settlement, and cancellation.
- Super-admin passkey management and periodic updates for ended pools.

## Stack

- Frontend: React, Vite, React Router, Axios, React Icons.
- Backend: Node.js, Express, JWT, bcryptjs, Nodemailer.
- Database: MySQL-compatible DBMS through `diamond-sql`.

## Requirements

- Node.js 18 or newer and npm.
- A configured DBMS project and its schema.
- SMTP credentials to send verification emails.

## Configure

Create `backend/.env` from `backend/.env.example` and fill in your own service credentials. Keep secrets out of source control.

```env
PORT=5000
SITE_ID=wepool
API_KEY=your-dbms-api-key
DBMS_URL=your-dbms-url
JWT_SECRET=replace-with-a-long-random-secret

SMTP_HOST=your-smtp-host
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password
MAIL_FROM=your-from-email

FRONTEND_URL=http://localhost:5173
SUPER_ADMIN_NAME=superadmin
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=choose-a-strong-password
```

The frontend defaults to `http://localhost:5000/api`. To use another API, create `frontend/.env` with:

```env
VITE_API_BASE_URL=https://your-api.example.com/api
```

## Install and run

Install dependencies in each app directory:

```bash
cd backend && npm install
cd ../frontend && npm install
```

Configure the database using `backend/sql/pool_system.sql`. The alternative dump at `backend/migration/pool_system.sql` is provided for local migration work. If your database still uses the old OTP verification columns, apply `backend/sql/migrations/2026_05_05_replace_otp_with_verification_links.sql`.

Run the API and frontend in separate terminals:

```bash
cd backend && npm run dev
```

```bash
cd frontend && npm run dev
```

The API runs on `http://localhost:5000`; Vite serves the app on `http://localhost:5173`.

Optional database utilities, run from `backend/` after configuring `.env`:

```bash
npm run seed:super-admin
npm run backfill:wallets
```

The seed command reads `SUPER_ADMIN_*` values from the environment and provides local defaults if they are omitted. Set a strong password before using it outside a local development database.

## Main routes

| Route | Purpose |
| --- | --- |
| `/` | Browse and join public pools |
| `/results` | Settled pool results |
| `/signup`, `/login`, `/verify-email` | Account access and verification |
| `/account` | Account dashboard and pool submissions |
| `/wallet` | Wallet balances and transactions |
| `/admin/login` | Admin access |
| `/admin/dashboard` | Admin overview |
| `/admin/pools` | Pool management |
| `/admin/pools/submissions` | Review user submissions |
| `/admin/passkeys` | Super-admin passkey management |

## API overview

- `/api/auth`, `/api/users`, `/api/wallet` — accounts, profiles, and wallets.
- `/api/pools`, `/api/categories` — public pool and category operations.
- `/api/user-pools` — authenticated pool submissions.
- `/api/admin/categories`, `/api/admin/pools`, `/api/admin/pool-reviews` — administration and review.
- `/api/super-admin` — passkey management.
- `/health/dbms` — database connectivity status.

Payment, voting, and withdrawal routes are currently placeholders. Email delivery and database-dependent features require valid service configuration.

## Useful commands

From `backend/`: `npm run dev`, `npm start`, `npm run seed:super-admin`, `npm run backfill:wallets`.

From `frontend/`: `npm run dev`, `npm run build`, `npm run lint`, `npm run preview`.
