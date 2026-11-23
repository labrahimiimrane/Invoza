# Invoza

Invoza is a simple invoice generator for freelancers and small businesses. It
manages your business profile, clients, and reusable services, builds invoices
and estimates with automatic totals, tracks payments, and prints or saves
documents as PDF.

It is built to do invoicing well, not to be an accounting platform. If you bill
clients a few times a month and want professional invoices without learning
accounting software, Invoza is for you.

## Key features

### Invoices

- Create invoices from saved services or custom line items, with a live preview
  that updates as you type.
- Automatic line totals, subtotal, tax, and total, using exact decimal math
  rounded to 2 places.
- Fixed or percentage discounts, payment terms in days that set the due date,
  payment instructions, and notes.
- Invoice in any supported currency. Amounts are never converted, and totals in
  different currencies are never combined.
- Record full and partial payments with date, method, and reference, and see the
  remaining balance.
- Statuses: Draft, Unpaid, and Cancelled are set by you. Partially paid, Paid,
  and Overdue follow automatically from payments and the due date.
- Duplicate an invoice with a fresh number, then edit the copy.
- Search and filter by invoice number, client, date range, currency, and status.
- Print or save any invoice as a PDF from the browser.

### Clients and services

- Client records with contact and billing details, invoice history, and total
  invoiced per currency.
- Reusable services with a default price, tax rate, and unit (hour, day,
  project, or item).

### Estimates

- Estimates with clients, line items, taxes, discounts, and expiry dates.
- Draft, Sent, Accepted, and Declined statuses, with Expired shown automatically.
- Convert an accepted estimate into an invoice. The line items carry over and
  the invoice links back to its estimate.

### Dashboard, reports, and export

- Dashboard with totals invoiced, paid, outstanding, and overdue, monthly
  revenue, and recent activity, grouped by currency.
- Reports for revenue, paid invoices, outstanding balances, overdue invoices,
  and client activity.
- Export invoices and clients to CSV.

### Businesses and branding

- Several businesses under one account, each with its own profile, settings,
  clients, services, invoices, and estimates.
- Business settings for invoice numbering, default tax rate, payment terms,
  payment instructions, and footer text.
- Logo upload, three invoice templates (Classic, Modern, Compact), and branding
  options: accent color, font (sans, serif, or mono), logo position and size,
  and custom document titles.

### Accounts and privacy

- Sign up, sign in, sign out, and password reset.
- Every record belongs to its owner. The server checks the signed-in user and
  their business on every request, so one account never sees another's data.

### What Invoza does not do

Invoza records payments but does not process them. It has no online payments,
currency conversion, recurring invoices, client portal, or accounting
integrations, and it makes no tax or accounting compliance guarantees.

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router) with [React 19](https://react.dev) |
| Language | TypeScript |
| Styling | [Tailwind CSS v4](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com) |
| Database | PostgreSQL on [Neon](https://neon.tech) |
| ORM | [Prisma 7](https://www.prisma.io) with the `pg` driver adapter |
| Authentication | [Better Auth](https://www.better-auth.com) |
| Validation | [Zod](https://zod.dev) |
| Tests | [Vitest](https://vitest.dev) |
| Hosting | [Vercel](https://vercel.com) |

## Screenshots

### Dashboard

![Dashboard with invoiced, paid, outstanding, and overdue totals](docs/screenshots/dashboard.png)

### Invoices

![Invoice list with search and filters](docs/screenshots/invoices.png)

### New invoice with live preview

![New invoice form beside its live preview](docs/screenshots/new-invoice.png)

### Invoice detail and payments

![Invoice detail with status, payments, and the printable document](docs/screenshots/invoice-detail.png)

### Client detail

![Client detail with invoice history and totals](docs/screenshots/client-detail.png)

### Estimates

![Estimate list](docs/screenshots/estimates.png)

### Reports

![Financial reports](docs/screenshots/reports.png)

### Settings and branding

![Business settings and branding options](docs/screenshots/settings.png)

## Getting started

### Prerequisites

- Node.js and npm
- A PostgreSQL database (the project uses [Neon](https://neon.tech))

### Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Configure the environment.

Create a `.env` file with:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL (Neon) connection string |
| `BETTER_AUTH_SECRET` | Random secret of at least 32 characters, e.g. `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | The app's origin, e.g. `http://localhost:3000` |

No email provider is configured yet: in development, password reset links are
printed to the dev server console.

3. Apply the database migrations and generate the Prisma client. The Prisma
   config file is `prisma7.config.ts`, so pass it explicitly:

   ```bash
   npx prisma migrate dev --config prisma7.config.ts
   npx prisma generate --config prisma7.config.ts
   ```

4. Start the dev server and open [http://localhost:3000](http://localhost:3000):

   ```bash
   npm run dev
   ```

   Create an account on the sign-up page, then set up your business profile in
   Settings.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server on http://localhost:3000 |
| `npm run build` | Build for production |
| `npm run start` | Run the production build |
| `npm run lint` | Lint with ESLint |
| `npx tsc --noEmit` | Typecheck |
| `npm test` | Run the unit tests once (Vitest) |
| `npm run test:watch` | Run the unit tests in watch mode |

## Deploying auth and data ownership

Every record belongs to a user. The migration
`prisma/migrations/20261119124208_user_ownership` assigns all existing records
to the only registered account, so exactly one account must exist when it runs
against a database that already holds data. This rollout creates that account
without ever making the auth-only version public: you register from a local dev
server connected to the production database, while the public site keeps
running the old code, which has no registration page.

Migrations are **not** run by `npm run build`. Apply them by hand, as below,
before pushing code that needs them. If a Vercel build command also runs
`prisma migrate deploy`, it finds nothing left to apply.

Every command that touches production starts with
`DATABASE_URL="$PROD_DATABASE_URL"`. A `DATABASE_URL` that is already set wins
over the one in `.env`, for both the Prisma CLI and `next dev`. Without the
prefix, a command runs against your dev database.

1. **Before you start.**
   - Set `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (the production https
     origin) in Vercel.
   - Confirm in the Vercel project settings that the Git production branch is
     `main`, so the push in step 6 deploys production.
   - Copy the production database's **direct (non-pooler)** Neon connection
     string, and keep it only in this terminal session. Never write it to
     `.env`. Run this, paste the URL at the silent prompt, and press Enter.
     Nothing is shown, and the URL doesn't go into your shell history (works
     in zsh and bash):

     ```bash
     read -rs PROD_DATABASE_URL && export PROD_DATABASE_URL
     ```

2. **Apply only the auth migration.** Check out the user-authentication commit
   on its own. Its migrations folder doesn't contain the ownership migration
   yet.

   ```bash
   git switch --detach c2c856e
   npx prisma generate --config prisma7.config.ts
   DATABASE_URL="$PROD_DATABASE_URL" npx prisma migrate status --config prisma7.config.ts
   ```

   Confirm that the printed host is production and that
   `20261119120539_auth` is the pending migration. Then apply it:

   ```bash
   DATABASE_URL="$PROD_DATABASE_URL" npx prisma migrate deploy --config prisma7.config.ts
   ```

3. **Register the owner locally.** Start the dev server, register at
   http://localhost:3000/register, then stop the server.

   ```bash
   DATABASE_URL="$PROD_DATABASE_URL" npm run dev
   ```

4. **Check that you are the only account.** Open Prisma Studio and confirm
   that the `user` table holds exactly one row, with your email:

   ```bash
   DATABASE_URL="$PROD_DATABASE_URL" npx prisma studio --config prisma7.config.ts
   ```

5. **Build, then apply the ownership migration.** Switch back to `main` and
   build it first. This uses your dev database from `.env`, like any normal
   build, so leave off the prefix. Only continue if the build succeeds: a
   failure caught here leaves the old public site working fully.

   ```bash
   git switch main
   npx prisma generate --config prisma7.config.ts
   npm run build
   ```

   Then apply the migration, which assigns every existing record to that
   account:

   ```bash
   DATABASE_URL="$PROD_DATABASE_URL" npx prisma migrate deploy --config prisma7.config.ts
   ```

6. **Push straight away, then check the deployment.** The old public code
   can't create new records once `userId` is required, so don't leave a gap
   after step 5.
   - Push:

     ```bash
     git push origin main
     ```

   - Watch the production deployment in the Vercel dashboard until it is
     **Ready**.
   - Sign in at the production URL with the owner account, and confirm that
     your existing clients and invoices appear.

   If the deployment fails or the sign-in check fails, do **not** roll back the
   migration. Fix the cause, such as a missing `BETTER_AUTH_SECRET` or
   `BETTER_AUTH_URL`, or a build error, then redeploy from the Vercel dashboard
   or push the fix. Until the new deployment is live, the old site can still
   show data but can't create records.

7. **Clean up.** Remove the connection string from your session:

   ```bash
   unset PROD_DATABASE_URL
   ```

If step 5 stops with "Cannot assign existing Invoza data", nothing was changed:
the check runs first and the migration is one transaction. Make sure exactly
one account exists, then mark the failed attempt as rolled back **on
production** and rerun step 5:

```bash
DATABASE_URL="$PROD_DATABASE_URL" npx prisma migrate resolve --rolled-back 20261119124208_user_ownership --config prisma7.config.ts
```
