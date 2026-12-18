import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import fallbackConfig from '../../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY || fallbackConfig.apiKey,
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || fallbackConfig.authDomain,
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID || fallbackConfig.projectId,
  storageBucket: import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || fallbackConfig.storageBucket,
  messagingSenderId:
    import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || fallbackConfig.messagingSenderId,
  appId: import.meta.env?.VITE_FIREBASE_APP_ID || fallbackConfig.appId,
  measurementId:
    import.meta.env?.VITE_FIREBASE_MEASUREMENT_ID || fallbackConfig.measurementId || '',
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

// Connect Firebase Auth Emulator only when explicitly enabled in local development
if (import.meta.env?.VITE_USE_FIREBASE_EMULATOR === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}

// Initialize Firebase App Check when a valid reCAPTCHA site key is configured
const siteKey =
  (fallbackConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey ||
  import.meta.env?.VITE_APP_CHECK_SITE_KEY ||
  '';

if (typeof window !== 'undefined' && siteKey) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('Firebase App Check skipped:', err);
  }
}

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
