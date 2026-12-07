# CrestPoints Rewards — Firebase Architecture & Deployment Guide

## 1. Provisioned Firebase Services
This project is wired to Firebase Authentication and Cloud Firestore via `firebase-applet-config.json`.

## 2. Authentication Providers Setup
- **Google Sign-In**: Enabled automatically during AI Studio Firebase provisioning (`signInWithPopup`).
- **Email & Password + Verification + Password Reset**:
  1. Open **Firebase Console** -> **Authentication** -> **Sign-in method**.
  2. Click **Add new provider** -> **Email/Password** -> Enable **Email/Password** and save.
  3. Customize your verification and password-reset templates under **Authentication -> Templates**.

## 3. Firebase App Check Setup
1. Register a reCAPTCHA v3 / Enterprise site key in Google Cloud / Firebase Console -> **App Check**.
2. Set `VITE_APP_CHECK_SITE_KEY` in `.env` (or `recaptchaSiteKey` in `firebase-applet-config.json`) before production launch.

## 4. Cloud Functions & Third-Party API Secrets
All sensitive operations (`submitQuizAttempt`, `claimDailyCheckin`, `verifyRewardedAdCallback`, `syncSocialVideoViews`, `scheduledSocialViewSync`, `requestMobileRecharge`, `requestGiftCardRedemption`) live in `functions/src/`.

Configure required server-side secrets (never expose in frontend `VITE_*` vars):
```bash
firebase functions:secrets:set YOUTUBE_DATA_API_KEY
firebase functions:secrets:set AD_PROVIDER_HMAC_SECRET
```
- **Rewarded Ads**: Currently disabled (`adProviderConfigured: false`) until valid AdMob SSV / AppLovin MAX credentials are set and `ADMOB_SSV_ENABLED="true"` is configured.
- **Social Video Verification**:
  - **YouTube**: Uses `YouTube Data API v3` (`videos.list` `statistics.viewCount`). Activate campaigns only in compliance with YouTube API Services Policies.
  - **Facebook / TikTok / Instagram**: Render official external embed previews (`Preview Available — Reward Verification Unavailable`) until approved creator OAuth / Research API credentials are provisioned.
- **Mobile Recharge & Gift Cards**: Uses Admin-managed manual fulfillment workflow (`pending` -> `completed`/`fulfilled`) unless a licensed Bangladesh telecom aggregator or gift card supplier API is connected.

## 5. Local Development with Firebase Emulator Suite
```bash
# Terminal 1: Start Auth, Firestore, Functions & Emulator UI
firebase emulators:start

# Terminal 2: Run Vite frontend connected to emulators
VITE_USE_FIREBASE_EMULATOR=true npm run dev
```

## 6. Production Deployment
```bash
npm run build
npm --prefix functions install
npm --prefix functions run build
firebase deploy --only firestore:rules,firestore:indexes,functions,hosting
```
