# Cloudflare Deployment & D1 Integration Guide

## 1. Architecture Summary
- **Frontend Hosting**: Cloudflare Workers Static Assets (`wrangler.toml` with `not_found_handling = "single-page-application"`) + `public/_headers`
- **Backend API**: Cloudflare Workers (`workers/src/index.ts`, `workers/src/router.ts`, `run_worker_first = ["/api/*"]`)
- **Authentication**: Firebase Authentication (RS256 ID tokens verified directly by the Worker via Google's public X.509 certificates — no Service Account keys required)
- **Database**: Cloudflare D1 (`rewardly`, bound as `DB` via `[[d1_databases]]` in `wrangler.toml`, schema in `migrations/0001_initial.sql`)

---

## 2. Cloudflare D1 Setup & Migrations

```bash
# 1. Create the D1 database
npx wrangler d1 create rewardly

# 2. Paste the returned database_id into wrangler.toml under [[d1_databases]]
#    binding = "DB"
#    database_name = "rewardly"
#    database_id = "<YOUR_D1_DATABASE_ID>"

# 3. Apply SQL migrations to remote D1
npx wrangler d1 migrations apply rewardly --remote
```

---

## 3. Environment Variables & Secrets Setup

### Authoritative Production Worker
- **Worker Name**: `earnova` (`wrangler.toml`)
- **Production Worker URL**: `https://earnova.quizze.workers.dev`
- **Admin Route**: `/rw-ops-9x4k` (single-owner Admin enforced server-side via `ADMIN_EMAIL` secret + verified Firebase ID token `email_verified = true`)

### Frontend Build Variables (Vite / Workers Static Assets)
Set in Cloudflare Dashboard -> **Settings -> Environment Variables** (or `.env`):
- `VITE_WORKERS_API_URL` = `https://earnova.quizze.workers.dev`
- `VITE_FIREBASE_API_KEY` (optional override; falls back to `firebase-applet-config.json`)
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`
- `VITE_TURNSTILE_SITE_KEY` (optional Cloudflare Turnstile public key)
- `VITE_APP_CHECK_SITE_KEY` (optional Firebase App Check reCAPTCHA v3 key)

### Backend Secrets (Cloudflare Workers — Secret type ONLY, NEVER expose to frontend)
Configure on the `earnova` Worker via **Cloudflare Dashboard -> Workers & Pages -> earnova -> Settings -> Variables and Secrets** (add as **Secret**, NOT Variable) or via Wrangler CLI:
- `ADMIN_EMAIL`: Single authorized administrator email

```bash
npx wrangler secret put ADMIN_EMAIL --config wrangler.toml
```
Optional third-party API secrets:
```bash
npx wrangler secret put YOUTUBE_DATA_API_KEY --config wrangler.toml
npx wrangler secret put TURNSTILE_SECRET_KEY --config wrangler.toml
npx wrangler secret put AD_PROVIDER_HMAC_SECRET --config wrangler.toml
```

---

## 4. Build & Deployment Commands

Deploy directly from the project root:
```bash
bun install
bun run build
npm --prefix workers install
npm --prefix workers run typecheck
npx tsx --test workers/tests/*.test.ts
npx wrangler deploy --config wrangler.toml
```

---

## 5. Custom Domain, DNS, SSL & CORS
1. In **Cloudflare Dashboard -> Workers & Pages -> earnova -> Settings -> Domains & Routes**, manage `https://earnova.quizze.workers.dev` or any custom domain.
2. Ensure Cloudflare DNS proxy (orange cloud) is enabled and SSL/TLS mode is **Full (strict)**.
3. Ensure all active frontend origins are listed in:
   - `ALLOWED_ORIGINS` in `wrangler.toml`
   - **Firebase Console -> Authentication -> Settings -> Authorized domains**

---

## 6. Caching & Security Rules
- `public/_headers` enforces `Cache-Control: no-store, no-cache, must-revalidate, private` on `/api/*` so wallet, profile, auth, health, and ledger responses are **never cached** at the Cloudflare edge.
- `/assets/*` uses `Cache-Control: public, max-age=31536000, immutable`.
- Enable **Cloudflare WAF Rate Limiting** and **Bot Fight Mode** in your zone dashboard alongside Workers per-UID rate limits.

---

## 7. Production Deployment Checklist
- [ ] Confirmed `wrangler.toml` has `name = "earnova"`
- [ ] Created Cloudflare D1 database `rewardly` (`npx wrangler d1 create rewardly`), updated `database_id` in `wrangler.toml`, and ran `npx wrangler d1 migrations apply rewardly --remote`
- [ ] Firebase Authentication **Google** & **Email/Password** providers enabled and domains added to Authorized Domains
- [ ] `ADMIN_EMAIL` configured as a **Secret** (not Variable) on Worker `earnova`
- [ ] `ALLOWED_ORIGINS` and `FIREBASE_PROJECT_ID` verified in `wrangler.toml`
- [ ] Verified `https://earnova.quizze.workers.dev/api/health` returns `{"ok":true,"ADMIN_EMAIL":true,"FIREBASE_PROJECT_ID":true,"DB":true}`
- [ ] Verified `/rw-ops-9x4k` single-owner Admin login and authorization
