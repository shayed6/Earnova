# Switching Firebase Authentication Project & Cloudflare D1 Setup

Rewardly (`earnova`) uses **Firebase Authentication** for user login and **Cloudflare D1** as its sole relational database. Zero Firebase Service Account keys (`FIREBASE_SA_*`) and zero Cloud Firestore rules are needed.

---

## 1. Create and Migrate the Cloudflare D1 Database

Run from the repository root:

```bash
# 1. Create the D1 database in your Cloudflare account
npx wrangler d1 create rewardly

# 2. Copy the returned database_id into wrangler.toml under [[d1_databases]]
#    binding = "DB"
#    database_name = "rewardly"
#    database_id = "<YOUR_D1_DATABASE_ID>"

# 3. Apply the schema migrations to the remote D1 database
npx wrangler d1 migrations apply rewardly --remote
```

For local Wrangler development:
```bash
npx wrangler d1 migrations apply rewardly --local
```

---

## 2. Cloudflare Dashboard Steps

1. **D1 Binding**: Ensure **Workers & Pages -> `earnova` -> Settings -> Bindings** has a **D1 database** binding named `DB` pointing to `rewardly` (or keep `database_id` synced in `wrangler.toml` before running `npx wrangler deploy`).
2. **Environment Variables (Plaintext / `[vars]` in `wrangler.toml`)**:
   - `ENVIRONMENT` (`production`)
   - `FIREBASE_PROJECT_ID` (your Firebase project ID, e.g. `isometric-hub-3c62s`; must not be `REPLACE_ME`)
   - `ALLOWED_ORIGINS` (comma-separated frontend origins)
3. **Required Worker Secret (Secret type ONLY — NEVER Variable)**:
   - `ADMIN_EMAIL` (set in Cloudflare Dashboard -> **Settings -> Variables and Secrets** as **Secret**, or via `npx wrangler secret put ADMIN_EMAIL --config wrangler.toml`)
   - Note: If an older plaintext `ADMIN_EMAIL` Variable exists in Cloudflare, delete it first and re-add it as a **Secret**.
4. **Optional Worker Secrets**:
   - `YOUTUBE_DATA_API_KEY`
   - `TURNSTILE_SECRET_KEY`
   - `AD_PROVIDER_HMAC_SECRET`
5. **Frontend Build Variables (Vite)**:
   - `VITE_WORKERS_API_URL`
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_MEASUREMENT_ID`
   - `VITE_TURNSTILE_SITE_KEY`
   - `VITE_APP_CHECK_SITE_KEY`
   - `VITE_SOCIAL_BANNER_PROVIDER`

---

## 3. Switching to a Different Firebase Authentication Project

1. In Firebase Console, create or select your Firebase project and enable **Authentication** providers (**Google** and **Email/Password**).
2. Add your Worker/Pages domains (e.g., `earnova.quizze.workers.dev`, `localhost`) to **Authentication -> Settings -> Authorized domains**.
3. Update `FIREBASE_PROJECT_ID` in `wrangler.toml` under `[vars]` to match the new Firebase project ID (no service account JSON is needed—the Worker verifies RS256 Firebase ID tokens using Google's public X.509 certificates).
4. Set the matching `VITE_FIREBASE_*` public web config variables (or update `firebase-applet-config.json`) so the frontend signs in against the same Firebase project.
5. Deploy the Worker and verify health:
   ```bash
   bun run build
   npx wrangler deploy --config wrangler.toml
   ```
   Confirm `GET /api/health` returns `{"ok":true,"ADMIN_EMAIL":true,"FIREBASE_PROJECT_ID":true,"DB":true}`.
