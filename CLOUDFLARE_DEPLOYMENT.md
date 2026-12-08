# Cloudflare Deployment & Firebase Spark Integration Guide

## 1. Architecture Summary
- **Frontend Hosting**: Cloudflare Workers Static Assets (`wrangler.toml` with `not_found_handling = "single-page-application"`) + `public/_headers`
- **Backend API**: Cloudflare Workers (`workers/src/index.ts`, `workers/src/router.ts`, `run_worker_first = ["/api/*"]`)
- **Authentication & Database**: Firebase Authentication + Cloud Firestore (**Spark Free Plan**, zero Blaze plan required)

---

## 2. Environment Variables & Secrets Setup

### Frontend Build Variables (Cloudflare Pages / Vite)
Set in Cloudflare Dashboard -> Pages / Workers -> **Settings -> Environment Variables**:
- `VITE_WORKERS_API_URL` (leave empty if Workers serves both `/api/*` and `dist/` static assets from the same domain; set to `https://api.yourdomain.com` if split)
- `VITE_TURNSTILE_SITE_KEY` (optional Cloudflare Turnstile public key)
- `VITE_APP_CHECK_SITE_KEY` (optional Firebase App Check reCAPTCHA v3 key)

### Backend Secrets (Cloudflare Workers — NEVER expose to frontend)
Create a Google Cloud Service Account with `Cloud Datastore User` (`roles/datastore.user`) on your Firebase project, download the JSON key, and store the two fields in Cloudflare Secrets:
```bash
npx wrangler secret put FIREBASE_SA_CLIENT_EMAIL
npx wrangler secret put FIREBASE_SA_PRIVATE_KEY
```
Optional third-party API secrets:
```bash
npx wrangler secret put YOUTUBE_DATA_API_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put AD_PROVIDER_HMAC_SECRET
```

---

## 3. Build & Deployment Commands

### Deploy Production (Workers + Static SPA Assets)
```bash
npm install
npm run build
npm --prefix workers install
npm --prefix workers run typecheck
npx wrangler deploy
```

### Deploy Preview Environment
```bash
npm run build
npx wrangler deploy --env preview
```

### Deploy Firestore Rules & Indexes (Spark Plan CLI)
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

---

## 4. Custom Domain, DNS, SSL & CORS
1. In **Cloudflare Dashboard -> Workers & Pages -> crestpoints-rewards -> Settings -> Domains & Routes**, add `app.yourdomain.com`.
2. Ensure Cloudflare DNS proxy (orange cloud) is enabled and SSL/TLS mode is **Full (strict)**.
3. Add `https://app.yourdomain.com` to:
   - `ALLOWED_ORIGINS` in `wrangler.toml`
   - **Firebase Console -> Authentication -> Settings -> Authorized domains**

---

## 5. Caching & Security Rules
- `public/_headers` enforces `Cache-Control: no-store, no-cache, must-revalidate, private` on `/api/*` so wallet, profile, auth, and ledger responses are **never cached** at the Cloudflare edge.
- `/assets/*` uses `Cache-Control: public, max-age=31536000, immutable`.
- Enable **Cloudflare WAF Rate Limiting** and **Bot Fight Mode** in your zone dashboard alongside Workers per-UID rate limits.

---

## 6. Production Deployment Checklist
- [ ] Firebase Authentication **Google** & **Email/Password** providers enabled
- [ ] `app.yourdomain.com` added to Firebase Authorized Domains
- [ ] `firestore.rules` & `firestore.indexes.json` deployed
- [ ] `FIREBASE_SA_CLIENT_EMAIL` and `FIREBASE_SA_PRIVATE_KEY` set via `wrangler secret put`
- [ ] `ALLOWED_ORIGINS` updated in `wrangler.toml`
- [ ] Verified `/api/health` returns `{"ok":true,"runtime":"cloudflare-workers","plan":"firebase-spark"}`
- [ ] Verified Firebase Spark daily quota alerts in Google Cloud Billing / Firebase Usage tab
