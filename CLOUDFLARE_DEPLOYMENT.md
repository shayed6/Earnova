# Cloudflare Deployment & Firebase Spark Integration Guide

## 1. Architecture Summary
- **Frontend Hosting**: Cloudflare Workers Static Assets (`wrangler.toml` with `not_found_handling = "single-page-application"`) + `public/_headers`
- **Backend API**: Cloudflare Workers (`workers/src/index.ts`, `workers/src/router.ts`, `run_worker_first = ["/api/*"]`)
- **Authentication & Database**: Firebase Authentication + Cloud Firestore (**Spark Free Plan**, zero Blaze plan required)

---

## 2. Environment Variables & Secrets Setup

### Authoritative Production Worker
- **Worker Name**: `earnova` (`wrangler.toml`)
- **Production Worker URL**: `https://earnova.quizze.workers.dev`
- **Admin Route**: `/rw-ops-9x4k` (single-owner Admin enforced via `ADMIN_EMAIL` secret)

### Frontend Build Variables (Cloudflare Pages / Vite)
Set in Cloudflare Dashboard -> Pages / Workers -> **Settings -> Environment Variables**:
- `VITE_WORKERS_API_URL` = `https://earnova.quizze.workers.dev` (required when frontend is hosted on AI Studio, Cloudflare Pages, or custom domains; also defaults to `https://earnova.quizze.workers.dev` in `src/services/workersApi.ts`)
- `VITE_TURNSTILE_SITE_KEY` (optional Cloudflare Turnstile public key)
- `VITE_APP_CHECK_SITE_KEY` (optional Firebase App Check reCAPTCHA v3 key)

### Backend Secrets (Cloudflare Workers — NEVER expose to frontend)
Create a Google Cloud Service Account with `Cloud Datastore User` (`roles/datastore.user`) on Firebase project `isometric-hub-3c62s`, download the JSON key, and store the required secrets on the `earnova` Worker (via **Cloudflare Dashboard -> Workers & Pages -> earnova -> Settings -> Variables and Secrets** or Wrangler CLI):
- `ADMIN_EMAIL`: Single authorized administrator email
- `FIREBASE_SA_CLIENT_EMAIL`: `client_email` field from your Service Account JSON
- `FIREBASE_SA_PRIVATE_KEY`: `private_key` field from your Service Account JSON (`-----BEGIN PRIVATE KEY-----...-----END PRIVATE KEY-----`; both literal `\n` escapes and multiline PEM newlines are handled automatically)

```bash
npx wrangler secret put ADMIN_EMAIL --config wrangler.toml
npx wrangler secret put FIREBASE_SA_CLIENT_EMAIL --config wrangler.toml
npx wrangler secret put FIREBASE_SA_PRIVATE_KEY --config wrangler.toml
```
Optional third-party API secrets:
```bash
npx wrangler secret put YOUTUBE_DATA_API_KEY --config wrangler.toml
npx wrangler secret put TURNSTILE_SECRET_KEY --config wrangler.toml
npx wrangler secret put AD_PROVIDER_HMAC_SECRET --config wrangler.toml
```

---

## 3. Build & Deployment Commands

### Deploy Production to `earnova` (Workers + Static SPA Assets)
Do **not** deploy to `crestpoints-rewards` or create duplicate preview Workers. Deploy directly from the project root:
```bash
npm install
npm run build
npm --prefix workers install
npm --prefix workers run typecheck
npx tsx --test workers/tests/*.test.ts
npx wrangler deploy --config wrangler.toml
```

### Deploy Firestore Rules & Indexes (Spark Plan CLI)
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

---

## 4. Custom Domain, DNS, SSL & CORS
1. In **Cloudflare Dashboard -> Workers & Pages -> earnova -> Settings -> Domains & Routes**, manage `https://earnova.quizze.workers.dev` or any custom domain (e.g., `app.yourdomain.com`).
2. Ensure Cloudflare DNS proxy (orange cloud) is enabled and SSL/TLS mode is **Full (strict)**.
3. Ensure all active frontend origins are listed in:
   - `ALLOWED_ORIGINS` in `wrangler.toml` (currently includes `https://earnova.quizze.workers.dev`, `https://earnova.pages.dev`, `https://crestpoints.pages.dev`, AI Studio preview origins, and `http://localhost:3000`)
   - **Firebase Console -> Authentication -> Settings -> Authorized domains**

---

## 5. Caching & Security Rules
- `public/_headers` enforces `Cache-Control: no-store, no-cache, must-revalidate, private` on `/api/*` so wallet, profile, auth, and ledger responses are **never cached** at the Cloudflare edge.
- `/assets/*` uses `Cache-Control: public, max-age=31536000, immutable`.
- Enable **Cloudflare WAF Rate Limiting** and **Bot Fight Mode** in your zone dashboard alongside Workers per-UID rate limits.

---

## 6. Production Deployment Checklist
- [ ] Confirmed `wrangler.toml` has `name = "earnova"` (not `crestpoints-rewards`)
- [ ] Firebase Authentication **Google** & **Email/Password** providers enabled
- [ ] Frontend domains (`earnova.quizze.workers.dev`, Pages/custom domain) added to Firebase Authorized Domains
- [ ] `firestore.rules` & `firestore.indexes.json` deployed
- [ ] `ADMIN_EMAIL`, `FIREBASE_SA_CLIENT_EMAIL`, and `FIREBASE_SA_PRIVATE_KEY` set via `npx wrangler secret put ... --config wrangler.toml`
- [ ] `ALLOWED_ORIGINS` verified in `wrangler.toml`
- [ ] Verified `https://earnova.quizze.workers.dev/api/health` returns `{"ok":true,"runtime":"cloudflare-workers","plan":"firebase-spark"}`
- [ ] Verified `/rw-ops-9x4k` single-owner Admin login and authorization
- [ ] Verified Firebase Spark daily quota alerts in Google Cloud Billing / Firebase Usage tab
