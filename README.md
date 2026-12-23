# Buildom

Construction services marketplace for Nepal: customers find verified workers, post jobs, compare quotes and book; workers get verified and find work; Buildom staff run verification, disputes and the catalogue.

This repo is building **Phase 1 (MVP marketplace)** from the requirements document.

## Layout

```
packages/shared   Types, validation (zod), booking state machine, EN/NE translations, design tokens.
                  Used by every app, so the rules live in one place.
apps/api          NestJS + Prisma + PostgreSQL. One API for all clients.
apps/mobile       Expo (React Native) app: customer and worker, chosen by role at login.
apps/web          Next.js: the operations dashboard for Buildom staff at /admin (customer website later).
assets/brand      Logo.
```

## First-time setup

Needs Node 20+. **No Docker needed.** The dev database is a real Postgres that npm downloads and runs as a normal process.

```bash
npm install
npm run build:shared

# terminal 1: database (leave running)
npm run db:start

# terminal 2: create tables, add categories + a dev admin
cd apps/api
cp .env.example .env        # already done if .env exists
npx prisma migrate deploy
npx prisma db seed
```

If the database is left running after closing a terminal: `npm run db:stop -w @buildom/api`.

## Daily development

```bash
npm run db:start            # terminal 1
npm run dev:api             # terminal 2 → http://localhost:4000/api/v1
npm run dev:mobile          # terminal 3 → scan the QR code with Expo Go
npm run dev:web             # terminal 4 → http://localhost:3000/admin (operations dashboard)
```

**Demo data:** `npm run demo-data -w @buildom/api` (with the API running) creates 4 customers, 6 workers in the Kathmandu valley, and bookings in every state, including a dispute and open complaints. Every demo account's password is `buildom123`. It only runs against an API that prints OTPs (dev mode).

**On a real phone**, the app must reach your computer over Wi-Fi. If it can't, set your computer's LAN IP:

```bash
# apps/mobile/.env
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api/v1
```

**SMS in development** is printed to the API log, and the app fills the code in for you. Real SMS (Aakash SMS), email (SMTP) and push notifications (Firebase) are set up by an administrator in the admin panel under Settings, Notifications. The API refuses to start in production with console SMS or dev secrets.

**Dev admin login** (mobile app or dashboard): `9800000000` / `admin12345` (from `SEED_ADMIN_*` in `apps/api/.env`).

## Operations dashboard (apps/web)

For Buildom staff (`ADMIN` and `OPS` roles). Pages: Today (work queues), Verifications (document beside the decision), Complaints, Bookings (dispute resolution with timeline), People (suspend/reactivate), Services (show/hide/add, English + Nepali names), Audit log.

- Tokens are kept in httpOnly cookies and every API call happens on the Next.js server; `src/proxy.ts` refreshes the session before pages render.
- Identity documents are streamed through `/admin/documents/[id]`; they never get a public URL, and every view is audit-logged.
- Design: navy for structure, concrete grey ground, hi-vis orange only for things waiting on staff. Fonts: Poppins (headings) and Mukta (text, covers Devanagari).
- Built with Next.js 16. `cacheComponents` is deliberately off: every page is live per-user data.

## Tests

```bash
npm test -w @buildom/shared         # rules: phone format, booking transitions, validation, NPR formatting
npm test -w @buildom/api            # end-to-end over HTTP; needs db:start and the API running
npm run typecheck
```

The API suite walks through sign-up with OTP, worker verification, nearby search, job → quote → provider approval → completion → review, a rejected direct booking, and complaints. It also checks the permission rules along the way.

## Decisions so far

| Area | Decision |
|---|---|
| Auth | OTP on sign-up, password for login, OTP to reset password |
| Languages | English and Nepali everywhere (`packages/shared/src/i18n`). Nepali strings are a first draft and need native review. |
| Booking | Every booking needs the provider to accept. Unanswered requests expire after `PROVIDER_RESPONSE_HOURS` (24). |
| Location | GPS and/or typed address. Workers see only the area until a booking is confirmed. |
| Contact | Phone numbers are shared after the provider accepts. In-app chat comes later. |
| Cancellation | Policy not decided. A single hook exists: `apps/api/src/marketplace/cancellation.policy.ts`. |
| Contractors | On hold. |
| Search visibility | Workers appear in search and can quote only after identity approval (level 2+). |
| Buildom Trusted (level 4) | Needs skill verification, 5+ completed jobs, rating ≥ 4 and no open complaints. These thresholds are placeholders. |

### Still open

- Quotes: can customers negotiate? Do quotes expire? (Currently: one quote per worker per job, optional "valid until".)
- Pricing: who sets rates? (Currently: workers set their own hourly rate.)
- Verification: Buildom ops team or a partner? (Currently: Buildom staff, roles `ADMIN` and `OPS`.)

## Production notes

- File storage is local disk in dev (`apps/api/src/common/common.module.ts`, `StorageService`). Swap in S3 for production; identity documents must stay private.
- Distance search uses a lat/lng box plus exact distance in code. That is fine at launch scale. Move to PostGIS if search slows down.
- Push notifications: events are already stored (`Notification` table); Expo push delivery still needs wiring.
