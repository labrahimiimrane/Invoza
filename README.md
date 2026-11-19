This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

Create a `.env` file with:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL (Neon) connection string |
| `BETTER_AUTH_SECRET` | Random secret of at least 32 characters, e.g. `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | The app's origin, e.g. `http://localhost:3000` |

No email provider is configured yet: in development, password reset links are
printed to the dev server console.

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
   - Copy the production database's **direct (non-pooler)** Neon connection
     string, and keep it only in this terminal session. Never write it to
     `.env`:

     ```bash
     export PROD_DATABASE_URL='postgresql://...'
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

5. **Apply the ownership migration.** This assigns every existing record to
   that account.

   ```bash
   git switch main
   npx prisma generate --config prisma7.config.ts
   DATABASE_URL="$PROD_DATABASE_URL" npx prisma migrate deploy --config prisma7.config.ts
   ```

6. **Push straight away.** The old public code can't create new records once
   `userId` is required, so don't leave a gap after step 5:

   ```bash
   git push origin main
   ```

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

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
