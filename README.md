# CrestPoints Rewards Platform

A full-stack, bilingual (**English / বাংলা**) Rewards & Earn Points web application engineered for Bangladesh and international markets on **Cloudflare Workers + Static Assets** and **Firebase Spark (Auth + Firestore)**.

## Key Modules
- **Dashboard**: Glossy Navy balance card, BDT conversion estimator, 7-day verified earnings chart, daily earning cap progress, and quick navigation.
- **Earn Modules**:
  - **Quiz Challenge**: Categorized Easy/Medium/Hard challenges, live countdown timer, server-side answer validation (`quiz_questions` secret collection), and leaderboard.
  - **Rewarded Ads**: Policy-compliant SSV adapter architecture (`workers/src/services/adAdapters.ts`) with clear unavailable state when ad provider keys are unconfigured.
  - **Daily Check-in**: Validated against `Asia/Dhaka` date keys with daily, 7-day weekly, and 30-day monthly streak bonuses.
  - **Refer & Earn**: Unique referral codes, shareable links, qualification tracking, and anti-abuse guards.
  - **Social Video Sharing**: Supports YouTube, Facebook, TikTok, and Instagram public URLs with official external iframe previews, 0 submission points, and cumulative **500 verified views = 30 points** remainder carry-forward math.
- **Wallet & Redemption Center**: Atomic idempotent transaction ledger, Bangladesh Mobile Recharge (Grameenphone, Robi, Banglalink, Airtel, Teletalk) with pending Admin fulfillment workflow, and Digital Gift Card Store (Google Play, Amazon, Steam).
- **Admin Control Center**: 14 role-protected modules covering user adjustments, quiz authoring, economy rates, social platform switches, recharge fulfillment, gift card inventory, fraud alerts, and audit logs.

## Documentation
- See `CLOUDFLARE_DEPLOYMENT.md` for Cloudflare Workers & Pages deployment, secrets, custom domain, and Firebase Spark setup.
- See `FIREBASE_SETUP.md` for Authentication providers, App Check, and local Emulator Suite instructions.
