# AGENTS.md

Instructions for AI coding agents working in this project.

AI tools must not add AI attribution to commits or pull requests, including AI
`Co-Authored-By` trailers or generated-by signatures. Preserve genuine human
attribution.

## What this is

Invoza is a simple invoice generator for freelancers and small businesses:
manage clients and reusable services, create invoices with automatic totals, and
print or save them as PDF.

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4,
shadcn/ui, Prisma 7 with PostgreSQL (Neon), deployed on Vercel.

## Proportional engineering

Build for established requirements, not hypothetical scale, threats, or future
flexibility. Reuse existing code, the standard library, native platform features,
and installed dependencies before adding machinery.

- Unknown scale or extensibility defaults to the smaller reversible design. Do
  not infer enterprise, multi-tenant, hostile-user, or compliance requirements.
- Derive trust and data-integrity boundaries from actual reachability: untrusted
  input, auth/session/ownership, shared persisted data, destructive operations,
  payments, secrets, and sensitive data.
- Ask only when an unknown materially changes behavior, architecture, persisted
  data, interoperability, a real security boundary, or cost. Otherwise choose the
  simplest repository-native implementation.
- Add an abstraction, dependency, service, configuration surface, compatibility
  layer, or security mechanism only for a current requirement.
- Simplicity never removes real trust-boundary validation, data-loss prevention,
  accessibility, explicit security requirements, configured tests, or project rules.

## Commands

Package manager: npm.

- Dev server: `npm run dev` (http://localhost:3000)
- Build: `npm run build`
- Production server: `npm run start`
- Lint: `npm run lint`
- Typecheck: `npx tsc --noEmit`
- Test: `npm test` (Vitest, runs once; tests live next to source as `*.test.ts`)
- Test watch: `npm run test:watch`
- Prisma CLI: `npx prisma <command> --config prisma7.config.ts` (the config file
  is not the default `prisma.config.ts` name, so pass it explicitly to load
  `DATABASE_URL` and the migrations path)
  - Generate client: `npx prisma generate --config prisma7.config.ts`
    (output: `app/generated/prisma`, gitignored)
  - New migration: `npx prisma migrate dev --config prisma7.config.ts`

Unit tests are a gate for logic-bearing changes: `npm test` must pass before a
step is approved and before merging.
