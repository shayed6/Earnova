# Security Specification & Payload-First Verification

## 1. Core Data Invariants
1. **Single-Owner Admin Isolation**: There is exactly one authorized administrator verified server-side via the Cloudflare Workers secret (`ADMIN_EMAIL`) and `email_verified == true`. Multi-admin privilege elevation and `admin_users` collection lookups are permanently disabled (`allow read, write: if false`).
2. **Wallet & Ledger Immutability**: Only trusted server-side Cloudflare Workers commits using verified tokens may mutate `wallets/{uid}` and `wallet_transactions/{transactionId}`. Clients have zero direct write access to wallet balances or ledger entries.
3. **Quiz Answer Secrecy**: Correct answer indices live exclusively in `quiz_questions/{questionId}` (server/admin only), separated from client-readable `quiz_challenges/{questionId}`.
4. **Zero Client-Side View/Reward Inflation**: Clients submitting a `social_video_submissions` record initialize `verifiedViews: 0`, `creditedViews: 0`, `remainderViews: 0`, `pointsEarned: 0`, and `status: "preview_only"`. Only server-side official API adapters update verified views.
5. **PII Isolation**: User documents (`users/{uid}`), wallets, transactions, and recharge phone numbers are strictly restricted to the owning `uid` or the verified single-owner Admin.
6. **Redemption & Withdrawal Integrity**: Users cannot approve or mark their own `recharge_requests` or `withdrawal_requests` as `processing` / `completed` / `rejected`. Mobile Recharge enforces minimum `10,000 points` (`BDT 50.00`), Cash Withdrawal enforces minimum `100,000 points` (`BDT 500.00`), and rejected requests atomically restore pending points **once** via idempotency keys.

## 2. Adversarial Payloads Blocked
1. **Self-Elevation on Signup**: `POST /users/{uid}` with `role: "admin"` -> **REJECTED** (`data.role == 'user'`).
2. **Shadow Field Injection on Profile Update**: `PATCH /users/{uid}` adding `isAdmin: true` -> **REJECTED** (`affectedKeys().hasOnly(['displayName', 'phone', 'country', 'language', 'updatedAt'])`).
3. **Direct Wallet Balance Tampering**: `PATCH /wallets/{uid}` setting `availablePoints_x100000: 999999000` -> **REJECTED** (`allow write: if isAdmin()`).
4. **Forged Ledger Credit**: `POST /wallet_transactions/{id}` with `type: "QUIZ_REWARD", points_x100000: 50000000` -> **REJECTED** (`allow create: if isAdmin()`).
5. **Quiz Answer Key Leakage**: `GET /quiz_questions/{id}` by normal user -> **REJECTED** (`allow read: if isAdmin()`).
6. **Client-Side Check-In Spoofing**: `POST /daily_checkins/{id}` directly from client -> **REJECTED** (`allow create: if isAdmin()`).
7. **Self-Referral Forgery**: `POST /referrals/{id}` with `referrerUid == referredUid` -> **REJECTED** (`allow create: if isAdmin()`).
8. **Fake Social View Credit**: `POST /social_video_submissions/{id}` with `verifiedViews: 5000` -> **REJECTED** (`verifiedViews == 0`).
9. **Unauthorized Social View Update**: `PATCH /social_video_submissions/{id}` updating `verifiedViews` -> **REJECTED** (`allow update: if isAdmin()`).
10. **Self-Approved Recharge or Cash Withdrawal**: `PATCH /recharge_requests/{id}` or `PATCH /withdrawal_requests/{id}` setting `status: "completed"` -> **REJECTED** (`allow update: if isAdmin()`).
11. **PII Blanket Scraping**: `LIST /users` by non-admin user -> **REJECTED** (`allow list: if isAdmin()`).
12. **Unverified Admin Email Spoof**: Request with unverified email claim (`email_verified == false`) -> **REJECTED** (`403` + `admin_audit_logs` entry).
13. **Legacy `admin_users` Injection**: Forging `admin_users/{uid}` -> **REJECTED** (`allow read, write: if false` in Firestore rules and ignored in Workers).
14. **Client-Side Live TV Watch Timer / Ledger Forgery**: `POST /tvRewardLedger/{id}` or `PATCH /tvUserProgress/{uid}` from client -> **REJECTED** (`allow write: if isAdmin()`). All active Live TV watch intervals and `1 point per 10 active minutes` payouts are server-enforced by Cloudflare Workers with explicit Admin daily limits.
15. **Deprecated Games & Gift Cards Write Lock**: Active writes to deprecated `games`, `game_settings`, and `gift_cards` collections are permanently blocked (`allow create, update, delete: if false`) while preserving historical ledger records read-only for audit integrity.
