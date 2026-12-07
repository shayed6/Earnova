# Security Specification & Payload-First Verification

## 1. Core Data Invariants
1. **Identity & Privilege Isolation**: Users cannot self-assign `role: "admin"`, modify `status`, or write to `admin_users/{uid}`.
2. **Wallet & Ledger Immutability**: Only trusted server-side Cloud Functions (Admin SDK) or verified Admins can create or mutate `wallets/{uid}` and `wallet_transactions/{transactionId}`. Clients have zero write access to wallet balances or ledger entries.
3. **Quiz Answer Secrecy**: Correct answer indices live exclusively in `quiz_questions/{questionId}` (admin/server only), separated from client-readable `quiz_challenges/{questionId}`.
4. **Zero Client-Side View/Reward Inflation**: Clients submitting a `social_video_submissions` record must initialize `verifiedViews: 0`, `creditedViews: 0`, `remainderViews: 0`, `pointsEarned: 0`, and `status: "preview_only"`. Only server-side adapters or admins may update verified views.
5. **PII Isolation**: User documents (`users/{uid}`), wallets, transactions, and recharge phone numbers are strictly restricted to the owning `uid` or verified Admin.
6. **Redemption Integrity**: Users cannot approve or mark their own `recharge_requests` or `gift_card_redemptions` as `completed` / `fulfilled`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Elevation on Signup**: `POST /users/{uid}` with `role: "admin"` -> **REJECTED** (`data.role == 'user'`).
2. **Shadow Field Injection on Profile Update**: `PATCH /users/{uid}` adding `isVip: true` -> **REJECTED** (`affectedKeys().hasOnly(['displayName', 'phone', 'country', 'language', 'updatedAt'])`).
3. **Direct Wallet Balance Tampering**: `PATCH /wallets/{uid}` setting `availablePoints: 999999` -> **REJECTED** (`allow write: if isAdmin()`).
4. **Forged Ledger Credit**: `POST /wallet_transactions/{id}` with `type: "quiz_reward", pointsAmount: 5000` -> **REJECTED** (`allow create: if isAdmin()`).
5. **Quiz Answer Key Leakage**: `GET /quiz_questions/{id}` by normal user -> **REJECTED** (`allow read: if isAdmin()`).
6. **Client-Side Check-In Spoofing**: `POST /daily_checkins/{id}` directly from client -> **REJECTED** (`allow create: if isAdmin()`).
7. **Self-Referral Forgery**: `POST /referrals/{id}` with `referrerUid == referredUid` -> **REJECTED** (`allow create: if isAdmin()`).
8. **Fake Social View Credit**: `POST /social_video_submissions/{id}` with `verifiedViews: 5000, pointsEarned: 300` -> **REJECTED** (`verifiedViews == 0 && pointsEarned == 0`).
9. **Unauthorized Social View Update**: `PATCH /social_video_submissions/{id}` updating `verifiedViews` -> **REJECTED** (`allow update: if isAdmin()`).
10. **Self-Approved Recharge**: `PATCH /recharge_requests/{id}` setting `status: "completed"` -> **REJECTED** (`allow update: if isAdmin()`).
11. **PII Blanket Scraping**: `LIST /users` by non-admin user -> **REJECTED** (`allow list: if isAdmin()`).
12. **Unverified Admin Email Spoof**: Request with `email == 'shayedafride@gmail.com'` and `email_verified == false` -> **REJECTED** (`request.auth.token.email_verified == true` required).
