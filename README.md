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
to the only registered account, so it needs exactly one account to exist when
there is existing data. Deploy a database that already holds data in this order:

1. Turn on Vercel Deployment Protection, so only you can reach the app while
   registration is open and data is still shared.
2. Deploy the user-authentication commit on its own (it adds the auth tables),
   with `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (the https origin) set in
   Vercel.
3. Register the owner account in production. It must be the only account.
4. Deploy the data-ownership commit. `prisma migrate deploy` assigns every
   existing record to that account.
5. Turn Deployment Protection off.

If the migration stops with "Cannot assign existing Invoza data", nothing was
changed: the check runs first and the migration is one transaction. Make sure
exactly one account exists, then mark the failed attempt as rolled back and
deploy again:

```bash
npx prisma migrate resolve --rolled-back 20261119124208_user_ownership --config prisma7.config.ts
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
