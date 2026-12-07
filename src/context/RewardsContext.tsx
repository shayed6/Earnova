import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { workersApi } from '../services/workersApi';
import {
  AdminAuditLog,
  AppSettings,
  DailyCheckin,
  FraudAlert,
  GiftCardProduct,
  GiftCardRedemption,
  LeaderboardEntry,
  NotificationItem,
  QuizAttempt,
  QuizCategory,
  QuizChallenge,
  QuizDifficulty,
  RechargeRequest,
  ReferralRecord,
  RewardCampaign,
  SocialPlatform,
  SocialVideoSubmission,
  TelecomOperator,
  UserProfile,
  Wallet,
  WalletTransaction,
} from '../types/rewards';
import {
  getDhakaDateString,
  INITIAL_APP_SETTINGS,
  INITIAL_CAMPAIGNS,
  INITIAL_GIFT_CARDS,
  INITIAL_LEADERBOARD,
  INITIAL_QUIZ_CATEGORIES,
  INITIAL_QUIZ_CHALLENGES,
  SANDBOX_AUDIT_LOGS,
  SANDBOX_CHECKINS,
  SANDBOX_FRAUD_ALERTS,
  SANDBOX_GIFT_REDEMPTIONS,
  SANDBOX_NOTIFICATIONS,
  SANDBOX_QUIZ_ATTEMPTS,
  SANDBOX_RECHARGES,
  SANDBOX_REFERRALS,
  SANDBOX_SOCIAL_VIDEOS,
  SANDBOX_TRANSACTIONS,
  SANDBOX_USER,
  SANDBOX_WALLET,
} from '../data/mockSandbox';
import { calculateSocialViewRewards, parseSocialVideoUrl } from '../utils/socialParser';

export type AppMode = 'unauthenticated' | 'sandbox' | 'firebase';

interface ActionResult {
  ok: boolean;
  message: string;
}

interface RewardsContextValue {
  mode: AppMode;
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  user: UserProfile | null;
  wallet: Wallet;
  transactions: WalletTransaction[];
  settings: AppSettings;
  categories: QuizCategory[];
  challenges: QuizChallenge[];
  quizAttempts: QuizAttempt[];
  checkins: DailyCheckin[];
  referrals: ReferralRecord[];
  socialVideos: SocialVideoSubmission[];
  recharges: RechargeRequest[];
  giftCards: GiftCardProduct[];
  giftRedemptions: GiftCardRedemption[];
  campaigns: RewardCampaign[];
  fraudAlerts: FraudAlert[];
  notifications: NotificationItem[];
  leaderboard: LeaderboardEntry[];
  auditLogs: AdminAuditLog[];
  busyAction: string | null;
  lastError: string | null;
  clearError: () => void;

  // Auth Actions
  enterSandbox: (asAdmin?: boolean) => void;
  exitToAuth: () => Promise<void>;
  signInWithGoogle: () => Promise<ActionResult>;
  loginWithEmail: (email: string, password: string) => Promise<ActionResult>;
  registerWithEmail: (name: string, email: string, password: string, referralCode?: string) => Promise<ActionResult>;
  sendResetPassword: (email: string) => Promise<ActionResult>;
  resendVerificationEmail: () => Promise<ActionResult>;

  // User Actions
  updateUserProfileData: (updates: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'country' | 'language'>>) => Promise<ActionResult>;
  submitQuizAnswer: (questionId: string, selectedIndex: number, durationMs: number) => Promise<ActionResult & { isCorrect?: boolean; awarded?: number }>;
  claimDailyCheckin: () => Promise<ActionResult>;
  submitSocialVideoUrl: (url: string) => Promise<ActionResult>;
  syncSocialVideo: (submissionId: string) => Promise<ActionResult>;
  requestMobileRecharge: (operator: TelecomOperator, phoneNumber: string, amountBdt: number) => Promise<ActionResult>;
  requestGiftCardRedemption: (giftCardId: string) => Promise<ActionResult>;
  markNotificationRead: (notificationId: string) => Promise<void>;

  // Admin Actions
  adminSaveSettings: (next: AppSettings) => Promise<ActionResult>;
  adminAddQuizChallenge: (challenge: Omit<QuizChallenge, 'id'> & { correctIndex: number }) => Promise<ActionResult>;
  adminDeleteQuizChallenge: (questionId: string) => Promise<ActionResult>;
  adminProcessRecharge: (requestId: string, status: 'completed' | 'rejected', reference?: string, note?: string) => Promise<ActionResult>;
  adminProcessGiftRedemption: (redemptionId: string, status: 'fulfilled' | 'rejected', reference?: string) => Promise<ActionResult>;
  adminUpdateGiftCardStock: (giftCardId: string, stockCount: number, pointsRequired: number, active: boolean) => Promise<ActionResult>;
  adminAdjustUserPoints: (targetUid: string, deltaPoints: number, reason: string) => Promise<ActionResult>;
  adminResolveFraudAlert: (alertId: string, status: 'resolved' | 'dismissed') => Promise<ActionResult>;
  adminSeedInitialData: () => Promise<ActionResult>;
}

const RewardsContext = createContext<RewardsContextValue | undefined>(undefined);

const ADMIN_BOOTSTRAP_EMAIL = 'shayedafride@gmail.com';

function generateReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `CP${clean.slice(0, 6).padEnd(6, 'X')}`;
}

export const RewardsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<AppMode>('unauthenticated');
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<Wallet>(SANDBOX_WALLET);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_APP_SETTINGS);
  const [categories, setCategories] = useState<QuizCategory[]>(INITIAL_QUIZ_CATEGORIES);
  const [challenges, setChallenges] = useState<QuizChallenge[]>(INITIAL_QUIZ_CHALLENGES);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [checkins, setCheckins] = useState<DailyCheckin[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [socialVideos, setSocialVideos] = useState<SocialVideoSubmission[]>([]);
  const [recharges, setRecharges] = useState<RechargeRequest[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCardProduct[]>(INITIAL_GIFT_CARDS);
  const [giftRedemptions, setGiftRedemptions] = useState<GiftCardRedemption[]>([]);
  const [campaigns, setCampaigns] = useState<RewardCampaign[]>(INITIAL_CAMPAIGNS);
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const clearError = () => setLastError(null);

  const loadSandboxState = useCallback((asAdmin = true) => {
    setUser({ ...SANDBOX_USER, isAdmin: asAdmin });
    setWallet({ ...SANDBOX_WALLET });
    setTransactions([...SANDBOX_TRANSACTIONS]);
    setSettings({ ...INITIAL_APP_SETTINGS });
    setCategories([...INITIAL_QUIZ_CATEGORIES]);
    setChallenges([...INITIAL_QUIZ_CHALLENGES]);
    setQuizAttempts([...SANDBOX_QUIZ_ATTEMPTS]);
    setCheckins([...SANDBOX_CHECKINS]);
    setReferrals([...SANDBOX_REFERRALS]);
    setSocialVideos([...SANDBOX_SOCIAL_VIDEOS]);
    setRecharges([...SANDBOX_RECHARGES]);
    setGiftCards([...INITIAL_GIFT_CARDS]);
    setGiftRedemptions([...SANDBOX_GIFT_REDEMPTIONS]);
    setCampaigns([...INITIAL_CAMPAIGNS]);
    setFraudAlerts([...SANDBOX_FRAUD_ALERTS]);
    setNotifications([...SANDBOX_NOTIFICATIONS]);
    setLeaderboard([...INITIAL_LEADERBOARD]);
    setAuditLogs([...SANDBOX_AUDIT_LOGS]);
  }, []);

  const loadFirebaseData = useCallback(async (fbUser: FirebaseUser) => {
    const uid = fbUser.uid;
    const isAdminEmail =
      fbUser.emailVerified && fbUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;

    // 1. Ensure user profile doc exists (or create safely via rules)
    let profileData: UserProfile | null = null;
    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const d = userSnap.data();
        profileData = {
          uid,
          displayName: d.displayName || fbUser.displayName || 'Member',
          email: d.email || fbUser.email || '',
          phone: d.phone || '',
          country: d.country || 'Bangladesh',
          language: d.language === 'bn' ? 'bn' : 'en',
          referralCode: d.referralCode || generateReferralCode(uid),
          referredBy: d.referredBy || '',
          status: d.status || 'active',
          role: 'user',
          isAdmin: isAdminEmail,
          emailVerified: fbUser.emailVerified,
          createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        };
      } else {
        const refCode = generateReferralCode(uid);
        await setDoc(userRef, {
          uid,
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'CrestMember',
          email: fbUser.email || '',
          phone: '',
          country: 'Bangladesh',
          language: 'en',
          referralCode: refCode,
          referredBy: '',
          status: 'active',
          role: 'user',
          emailVerified: fbUser.emailVerified,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        profileData = {
          uid,
          displayName: fbUser.displayName || 'CrestMember',
          email: fbUser.email || '',
          phone: '',
          country: 'Bangladesh',
          language: 'en',
          referralCode: refCode,
          status: 'active',
          role: 'user',
          isAdmin: isAdminEmail,
          emailVerified: fbUser.emailVerified,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      // Check admin_users registry if not bootstrap email
      if (!isAdminEmail) {
        try {
          const adminSnap = await getDoc(doc(db, 'admin_users', uid));
          if (adminSnap.exists() && fbUser.emailVerified) {
            profileData.isAdmin = true;
          }
        } catch {
          // Non-admin read denial expected if not admin
        }
      }
      setUser(profileData);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }

    // 2. Read Wallet (created server-side; show zeroed default until initialized)
    try {
      const walletSnap = await getDoc(doc(db, 'wallets', uid));
      if (walletSnap.exists()) {
        const w = walletSnap.data();
        setWallet({
          uid,
          availablePoints: w.availablePoints ?? 0,
          pendingPoints: w.pendingPoints ?? 0,
          redeemedPoints: w.redeemedPoints ?? 0,
          lifetimeEarnedPoints: w.lifetimeEarnedPoints ?? 0,
          todayEarnedPoints: w.todayEarnedPoints ?? 0,
          lastEarnedDate: w.lastEarnedDate ?? getDhakaDateString(),
          updatedAt: w.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        });
      } else {
        setWallet({
          uid,
          availablePoints: 0,
          pendingPoints: 0,
          redeemedPoints: 0,
          lifetimeEarnedPoints: 0,
          todayEarnedPoints: 0,
          lastEarnedDate: getDhakaDateString(),
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `wallets/${uid}`);
    }

    // 3. Load bounded collections (quota-efficient one-time reads)
    try {
      const txSnap = await getDocs(
        query(
          collection(db, 'wallet_transactions'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(25)
        )
      );
      setTransactions(
        txSnap.docs.map((d) => {
          const data = d.data();
          return {
            ...(data as WalletTransaction),
            transactionId: data.transactionId || d.id,
            createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        })
      );
    } catch (err) {
      console.warn('wallet_transactions read skipped or needs index:', err);
      setTransactions([]);
    }

    try {
      const subSnap = await getDocs(
        query(
          collection(db, 'social_video_submissions'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(20)
        )
      );
      setSocialVideos(
        subSnap.docs.map((d) => {
          const data = d.data();
          return {
            ...(data as SocialVideoSubmission),
            submissionId: data.submissionId || d.id,
            createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        })
      );
    } catch (err) {
      console.warn('social_video_submissions read skipped:', err);
      setSocialVideos([]);
    }

    try {
      const rchSnap = await getDocs(
        query(
          collection(db, 'recharge_requests'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(20)
        )
      );
      setRecharges(
        rchSnap.docs.map((d) => {
          const data = d.data();
          return {
            ...(data as RechargeRequest),
            requestId: data.requestId || d.id,
            createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        })
      );
    } catch {
      setRecharges([]);
    }

    try {
      const catSnap = await getDocs(query(collection(db, 'quiz_categories'), limit(20)));
      if (!catSnap.empty) {
        setCategories(catSnap.docs.map((d) => d.data() as QuizCategory));
      }
      const chalSnap = await getDocs(query(collection(db, 'quiz_challenges'), limit(40)));
      if (!chalSnap.empty) {
        setChallenges(chalSnap.docs.map((d) => d.data() as QuizChallenge));
      }
      const giftSnap = await getDocs(query(collection(db, 'gift_cards'), limit(20)));
      if (!giftSnap.empty) {
        setGiftCards(giftSnap.docs.map((d) => d.data() as GiftCardProduct));
      }
      const settingsSnap = await getDoc(doc(db, 'app_settings', 'global'));
      if (settingsSnap.exists()) {
        setSettings(settingsSnap.data() as AppSettings);
      }
    } catch {
      // Fall back to default public catalog constants until Admin seeds Firestore
    }

    if (profileData?.isAdmin) {
      try {
        const alertSnap = await getDocs(query(collection(db, 'fraud_alerts'), limit(25)));
        setFraudAlerts(alertSnap.docs.map((d) => d.data() as FraudAlert));
      } catch {
        setFraudAlerts([]);
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        setMode('firebase');
        try {
          await loadFirebaseData(fbUser);
        } catch (err) {
          setLastError(err instanceof Error ? err.message : 'Failed to load profile.');
        }
      } else {
        setMode((prev) => (prev === 'sandbox' ? 'sandbox' : 'unauthenticated'));
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadFirebaseData]);

  const enterSandbox = (asAdmin = true) => {
    loadSandboxState(asAdmin);
    setMode('sandbox');
    setLastError(null);
  };

  const exitToAuth = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setUser(null);
    setMode('unauthenticated');
  };

  const signInWithGoogle = async (): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      return { ok: true, message: 'Signed in with Google.' };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setLastError(msg);
      return { ok: false, message: msg };
    } finally {
      setBusyAction(null);
    }
  };

  const loginWithEmail = async (email: string, password: string): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return { ok: true, message: 'Signed in successfully.' };
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Login failed.';
      const friendly = raw.includes('operation-not-allowed')
        ? 'Email/Password sign-in is not yet enabled in Firebase Console -> Authentication -> Sign-in method. Enable Email/Password there or use Google Sign-In.'
        : raw;
      setLastError(friendly);
      return { ok: false, message: friendly };
    } finally {
      setBusyAction(null);
    }
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    password: string,
    referralCode?: string
  ): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user);
      if (referralCode?.trim()) {
        await updateDoc(doc(db, 'users', cred.user.uid), {
          referredBy: referralCode.trim().toUpperCase(),
        }).catch(() => undefined);
      }
      return { ok: true, message: 'Account created. Verification email sent.' };
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Registration failed.';
      const friendly = raw.includes('operation-not-allowed')
        ? 'Email/Password registration requires enabling Email/Password in Firebase Console -> Authentication -> Sign-in method. Google Sign-In is ready right now.'
        : raw;
      setLastError(friendly);
      return { ok: false, message: friendly };
    } finally {
      setBusyAction(null);
    }
  };

  const sendResetPassword = async (email: string): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true, message: 'Password reset link sent to your email.' };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not send reset email.';
      return { ok: false, message: msg };
    } finally {
      setBusyAction(null);
    }
  };

  const resendVerificationEmail = async (): Promise<ActionResult> => {
    if (!auth.currentUser) return { ok: false, message: 'Not signed in.' };
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true, message: 'Verification email sent.' };
    } catch (err: unknown) {
      return { ok: false, message: err instanceof Error ? err.message : 'Failed to send verification email.' };
    }
  };

  const updateUserProfileData = async (
    updates: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'country' | 'language'>>
  ): Promise<ActionResult> => {
    if (!user) return { ok: false, message: 'Not signed in.' };
    if (mode === 'sandbox') {
      setUser({ ...user, ...updates, updatedAt: new Date().toISOString() });
      return { ok: true, message: 'Profile updated in sandbox.' };
    }

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: updates.displayName ?? user.displayName,
        phone: updates.phone ?? user.phone ?? '',
        country: updates.country ?? user.country ?? 'Bangladesh',
        language: updates.language ?? user.language,
        updatedAt: serverTimestamp(),
      });
      setUser({ ...user, ...updates, updatedAt: new Date().toISOString() });
      return { ok: true, message: 'Profile saved to Firestore.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const submitQuizAnswer = async (
    questionId: string,
    selectedIndex: number,
    durationMs: number
  ): Promise<ActionResult & { isCorrect?: boolean; awarded?: number }> => {
    if (!user) return { ok: false, message: 'Authentication required.' };
    setBusyAction('quiz');
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.submitQuiz(questionId, selectedIndex, durationMs);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return {
            ok: true,
            isCorrect: res.isCorrect,
            awarded: res.pointsAwarded,
            message: res.message,
          };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return {
            ok: false,
            message:
              msg === 'WORKERS_NOT_MOUNTED'
                ? 'Server-side Quiz validation requires deploying the Cloudflare Workers API (`wrangler deploy`). Use Preview Sandbox to test quiz grading locally.'
                : msg,
          };
        }
      }

      // Sandbox Mode grading
      const challenge = challenges.find((c) => c.id === questionId);
      if (!challenge) return { ok: false, message: 'Question not found.' };
      if (quizAttempts.some((a) => a.questionId === questionId)) {
        return { ok: false, message: 'You have already attempted this question.' };
      }
      const todayAttempts = quizAttempts.filter(
        (a) => getDhakaDateString(new Date(a.createdAt)) === getDhakaDateString()
      );
      if (todayAttempts.length >= settings.dailyQuizLimit) {
        return { ok: false, message: 'Daily quiz attempt limit reached.' };
      }

      const isCorrect = challenge.correctIndex === selectedIndex;
      const awarded = isCorrect ? challenge.points : 0;
      const attemptId = `qa_${Date.now()}`;
      const attempt: QuizAttempt = {
        attemptId,
        userId: user.uid,
        categoryId: challenge.categoryId,
        questionId,
        questionPrompt: challenge.prompt,
        selectedIndex,
        isCorrect,
        pointsAwarded: awarded,
        durationMs,
        createdAt: new Date().toISOString(),
      };
      setQuizAttempts((prev) => [attempt, ...prev]);

      if (awarded > 0) {
        const txnId = `TXN-${Date.now().toString().slice(-6)}`;
        setWallet((w) => ({
          ...w,
          availablePoints: w.availablePoints + awarded,
          lifetimeEarnedPoints: w.lifetimeEarnedPoints + awarded,
          todayEarnedPoints: w.todayEarnedPoints + awarded,
          updatedAt: new Date().toISOString(),
        }));
        setTransactions((prev) => [
          {
            transactionId: txnId,
            userId: user.uid,
            type: 'quiz_reward',
            pointsAmount: awarded,
            status: 'completed',
            referenceId: `QUIZ-${questionId}`,
            idempotencyKey: `quiz_${user.uid}_${questionId}`,
            description: `Quiz Challenge (${challenge.difficulty})`,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }

      return {
        ok: true,
        isCorrect,
        awarded,
        message: isCorrect ? `Correct! +${awarded} points credited.` : 'Incorrect answer. Try another question!',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const claimDailyCheckin = async (): Promise<ActionResult> => {
    if (!user) return { ok: false, message: 'Authentication required.' };
    setBusyAction('checkin');
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.claimCheckin();
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return {
            ok: false,
            message:
              msg === 'WORKERS_NOT_MOUNTED'
                ? 'Daily Check-in validation requires the Cloudflare Workers API (`wrangler deploy`).'
                : msg,
          };
        }
      }

      const todayDhaka = getDhakaDateString();
      if (checkins.some((c) => c.dhakaDate === todayDhaka)) {
        return { ok: false, message: 'Already checked in today (Asia/Dhaka).' };
      }
      const nextStreak = (checkins[0]?.streakCount ?? 0) + 1;
      let bonusType: DailyCheckin['bonusType'] = 'daily';
      let reward = settings.checkinDailyPoints;
      if (nextStreak % 30 === 0) {
        bonusType = 'monthly';
        reward += settings.checkinMonthlyBonus;
      } else if (nextStreak % 7 === 0) {
        bonusType = 'weekly';
        reward += settings.checkinWeeklyBonus;
      }

      const record: DailyCheckin = {
        checkinId: `chk_${Date.now()}`,
        userId: user.uid,
        dhakaDate: todayDhaka,
        streakCount: nextStreak,
        rewardPoints: reward,
        bonusType,
        createdAt: new Date().toISOString(),
      };
      setCheckins((prev) => [record, ...prev]);
      setWallet((w) => ({
        ...w,
        availablePoints: w.availablePoints + reward,
        lifetimeEarnedPoints: w.lifetimeEarnedPoints + reward,
        todayEarnedPoints: w.todayEarnedPoints + reward,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'daily_checkin',
          pointsAmount: reward,
          status: 'completed',
          referenceId: `CHK-${todayDhaka}`,
          idempotencyKey: `checkin_${user.uid}_${todayDhaka}`,
          description: `Daily Check-in (Streak Day ${nextStreak} · Asia/Dhaka)`,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return { ok: true, message: `Day ${nextStreak} check-in complete! +${reward} points.` };
    } finally {
      setBusyAction(null);
    }
  };

  const submitSocialVideoUrl = async (rawUrl: string): Promise<ActionResult> => {
    if (!user) return { ok: false, message: 'Authentication required.' };
    const parsed = parseSocialVideoUrl(rawUrl);
    if (!parsed.valid || !parsed.platform || !parsed.videoId || !parsed.canonicalUrl) {
      return { ok: false, message: parsed.error || 'Invalid video URL.' };
    }

    const platformCfg = settings.socialPlatforms.find((p) => p.platform === parsed.platform);
    if (!platformCfg?.enabled) {
      return { ok: false, message: `${parsed.platform} submissions are currently disabled by Admin.` };
    }

    if (socialVideos.some((v) => v.platform === parsed.platform && v.videoId === parsed.videoId)) {
      return { ok: false, message: 'Duplicate video submission blocked. This video is already tracked.' };
    }

    setBusyAction('social_submit');
    try {
      const submissionId = `sub_${parsed.platform}_${parsed.videoId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      const isVerifiedCapable = platformCfg.verificationSupported && platformCfg.apiConfigured;

      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'social_video_submissions', submissionId), {
            submissionId,
            userId: user.uid,
            platform: parsed.platform,
            originalUrl: parsed.canonicalUrl,
            videoId: parsed.videoId,
            title: `${platformCfg.label} Video (${parsed.videoId})`,
            creatorName: 'Public Creator',
            verificationMode: 'preview_only',
            status: 'preview_only',
            verifiedViews: 0,
            creditedViews: 0,
            remainderViews: 0,
            pointsEarned: 0,
            createdAt: serverTimestamp(),
          });
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return {
            ok: true,
            message: 'Video submitted with 0 submission points. Embed preview is live.',
          };
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `social_video_submissions/${submissionId}`);
        }
      }

      const newSub: SocialVideoSubmission = {
        submissionId,
        userId: user.uid,
        platform: parsed.platform,
        originalUrl: parsed.canonicalUrl,
        videoId: parsed.videoId,
        title: `${platformCfg.label} Public Video (${parsed.videoId})`,
        creatorName: 'Public Creator',
        verificationMode: isVerifiedCapable ? 'verified_api' : 'preview_only',
        status: isVerifiedCapable ? 'tracking' : 'preview_only',
        verifiedViews: 0,
        creditedViews: 0,
        remainderViews: 0,
        pointsEarned: 0,
        createdAt: new Date().toISOString(),
      };
      setSocialVideos((prev) => [newSub, ...prev]);
      return {
        ok: true,
        message: isVerifiedCapable
          ? 'Video submitted (0 points on link submit). Ready for official API view sync.'
          : 'Preview Available — Reward Verification Unavailable for this platform without creator API authorization.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const syncSocialVideo = async (submissionId: string): Promise<ActionResult> => {
    if (!user) return { ok: false, message: 'Authentication required.' };
    const sub = socialVideos.find((s) => s.submissionId === submissionId);
    if (!sub) return { ok: false, message: 'Submission not found.' };

    const platformCfg = settings.socialPlatforms.find((p) => p.platform === sub.platform);
    if (!platformCfg?.verificationSupported || !platformCfg.apiConfigured) {
      return {
        ok: false,
        message: 'Preview Available — Reward Verification Unavailable. Official API view verification is not permitted or configured for this platform.',
      };
    }

    setBusyAction(`sync_${submissionId}`);
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.syncSocialVideo(submissionId);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: res.ok, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return {
            ok: false,
            message:
              msg === 'WORKERS_NOT_MOUNTED'
                ? 'Social view verification requires the Cloudflare Workers API (`wrangler deploy`).'
                : msg,
          };
        }
      }

      // Sandbox demonstration of exact 500 views = 30 points cumulative remainder math
      const simulatedApiViews = sub.verifiedViews === 0 ? 750 : sub.verifiedViews + 500;
      const calc = calculateSocialViewRewards(
        simulatedApiViews,
        sub.creditedViews,
        settings.socialPointsPer500Views
      );

      setSocialVideos((prev) =>
        prev.map((item) =>
          item.submissionId === submissionId
            ? {
                ...item,
                verifiedViews: simulatedApiViews,
                creditedViews: calc.newCreditedViews,
                remainderViews: calc.remainderViews,
                pointsEarned: item.pointsEarned + calc.newlyEarnedPoints,
                lastSyncedAt: new Date().toISOString(),
              }
            : item
        )
      );

      if (calc.newlyEarnedPoints > 0) {
        setWallet((w) => ({
          ...w,
          availablePoints: w.availablePoints + calc.newlyEarnedPoints,
          lifetimeEarnedPoints: w.lifetimeEarnedPoints + calc.newlyEarnedPoints,
          todayEarnedPoints: w.todayEarnedPoints + calc.newlyEarnedPoints,
          updatedAt: new Date().toISOString(),
        }));
        setTransactions((prev) => [
          {
            transactionId: `TXN-${Date.now().toString().slice(-6)}`,
            userId: user.uid,
            type: 'social_video_reward',
            pointsAmount: calc.newlyEarnedPoints,
            status: 'completed',
            referenceId: `VID-${sub.platform.toUpperCase()}-${sub.videoId}`,
            idempotencyKey: `social_${submissionId}_${calc.newCreditedViews}`,
            description: `${sub.platform} milestone: +${calc.newlyCreditedViews} views (${calc.remainderViews} remainder carried forward)`,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }

      return {
        ok: true,
        message: `Sandbox Sync: ${simulatedApiViews.toLocaleString()} views -> +${calc.newlyEarnedPoints} pts credited, ${calc.remainderViews} views carried forward.`,
      };
    } finally {
      setBusyAction(null);
    }
  };

  const requestMobileRecharge = async (
    operator: TelecomOperator,
    phoneNumber: string,
    amountBdt: number
  ): Promise<ActionResult> => {
    if (!user) return { ok: false, message: 'Authentication required.' };
    if (!/^(\+?88)?01[3-9][0-9]{8}$/.test(phoneNumber.trim())) {
      return { ok: false, message: 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).' };
    }

    const pointsRequired = Math.ceil((amountBdt / settings.conversionRateBdtPer100Pts) * 100);
    if (pointsRequired < settings.minRedemptionPoints) {
      return { ok: false, message: `Minimum redemption is ${settings.minRedemptionPoints} points.` };
    }
    if (wallet.availablePoints < pointsRequired) {
      return { ok: false, message: 'Insufficient available points.' };
    }

    setBusyAction('recharge');
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.requestRecharge(operator, phoneNumber.trim(), amountBdt);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return {
            ok: false,
            message:
              msg === 'WORKERS_NOT_MOUNTED'
                ? 'Recharge requests are processed atomically by Cloudflare Workers (`wrangler deploy`).'
                : msg,
          };
        }
      }

      const requestId = `RCH-${Date.now().toString().slice(-6)}`;
      const newReq: RechargeRequest = {
        requestId,
        userId: user.uid,
        operator,
        phoneNumber: phoneNumber.trim(),
        amountBdt,
        pointsRequired,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setRecharges((prev) => [newReq, ...prev]);
      setWallet((w) => ({
        ...w,
        availablePoints: w.availablePoints - pointsRequired,
        pendingPoints: w.pendingPoints + pointsRequired,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'mobile_recharge',
          pointsAmount: -pointsRequired,
          status: 'pending',
          referenceId: requestId,
          idempotencyKey: `rch_${requestId}`,
          description: `${operator} ${amountBdt} BDT recharge (${phoneNumber.trim()})`,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      return {
        ok: true,
        message: 'Recharge request submitted as Pending. Admin fulfillment required before marking completed.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const requestGiftCardRedemption = async (giftCardId: string): Promise<ActionResult> => {
    if (!user) return { ok: false, message: 'Authentication required.' };
    const card = giftCards.find((g) => g.id === giftCardId);
    if (!card || !card.active) return { ok: false, message: 'Gift card unavailable.' };
    if (card.stockCount <= 0) return { ok: false, message: 'Out of stock.' };
    if (wallet.availablePoints < card.pointsRequired) {
      return { ok: false, message: 'Insufficient available points.' };
    }

    setBusyAction(`gift_${giftCardId}`);
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.requestGiftCard(giftCardId);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return {
            ok: false,
            message:
              msg === 'WORKERS_NOT_MOUNTED'
                ? 'Gift card redemption requires the Cloudflare Workers API (`wrangler deploy`).'
                : msg,
          };
        }
      }

      const redemptionId = `GCR-${Date.now().toString().slice(-6)}`;
      setGiftCards((prev) =>
        prev.map((g) => (g.id === giftCardId ? { ...g, stockCount: g.stockCount - 1 } : g))
      );
      setGiftRedemptions((prev) => [
        {
          redemptionId,
          userId: user.uid,
          giftCardId,
          title: card.title,
          valueLabel: card.valueLabel,
          pointsRequired: card.pointsRequired,
          status: 'pending',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setWallet((w) => ({
        ...w,
        availablePoints: w.availablePoints - card.pointsRequired,
        pendingPoints: w.pendingPoints + card.pointsRequired,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'gift_card_redemption',
          pointsAmount: -card.pointsRequired,
          status: 'pending',
          referenceId: redemptionId,
          idempotencyKey: `gcr_${redemptionId}`,
          description: `${card.title} (${card.valueLabel})`,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      return {
        ok: true,
        message: 'Gift card order placed in Pending queue for verified supplier delivery.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.notificationId === notificationId ? { ...n, read: true } : n))
    );
    if (mode === 'firebase' && user) {
      try {
        await updateDoc(doc(db, 'notifications', notificationId), { read: true });
      } catch {
        // Ignore if sandbox-only notification
      }
    }
  };

  // --- Admin Operations ---
  const adminSaveSettings = async (next: AppSettings): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    const updated = { ...next, updatedAt: new Date().toISOString() };
    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'app_settings', 'global'), updated);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'app_settings/global');
      }
    }
    setSettings(updated);
    setAuditLogs((prev) => [
      {
        logId: `AUD-${Date.now().toString().slice(-5)}`,
        adminUid: user.uid,
        adminEmail: user.email,
        action: 'UPDATE_SETTINGS',
        targetPath: 'app_settings/global',
        summary: `Updated conversion (${updated.conversionRateBdtPer100Pts} BDT/100 pts) & limits`,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    return { ok: true, message: 'Platform configuration saved.' };
  };

  const adminAddQuizChallenge = async (
    challenge: Omit<QuizChallenge, 'id'> & { correctIndex: number }
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    const id = `q_${Date.now()}`;
    const publicChallenge: QuizChallenge = {
      id,
      categoryId: challenge.categoryId,
      difficulty: challenge.difficulty as QuizDifficulty,
      prompt: challenge.prompt,
      promptBn: challenge.promptBn,
      options: challenge.options,
      optionsBn: challenge.optionsBn,
      points: challenge.points,
      timeLimitSec: challenge.timeLimitSec,
      active: challenge.active,
      correctIndex: challenge.correctIndex,
    };

    if (mode === 'firebase') {
      try {
        const { correctIndex, ...publicFields } = publicChallenge;
        await setDoc(doc(db, 'quiz_challenges', id), publicFields);
        await setDoc(doc(db, 'quiz_questions', id), {
          questionId: id,
          correctIndex: correctIndex ?? 0,
          points: challenge.points,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `quiz_challenges/${id}`);
      }
    }
    setChallenges((prev) => [publicChallenge, ...prev]);
    return { ok: true, message: 'Quiz question added (answer key isolated to quiz_questions).' };
  };

  const adminDeleteQuizChallenge = async (questionId: string): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    if (mode === 'firebase') {
      try {
        await deleteDoc(doc(db, 'quiz_challenges', questionId));
        await deleteDoc(doc(db, 'quiz_questions', questionId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `quiz_challenges/${questionId}`);
      }
    }
    setChallenges((prev) => prev.filter((c) => c.id !== questionId));
    return { ok: true, message: 'Quiz question deleted.' };
  };

  const adminProcessRecharge = async (
    requestId: string,
    status: 'completed' | 'rejected',
    reference?: string,
    note?: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    const target = recharges.find((r) => r.requestId === requestId);
    if (!target) return { ok: false, message: 'Recharge request not found.' };

    setRecharges((prev) =>
      prev.map((r) =>
        r.requestId === requestId
          ? {
              ...r,
              status,
              providerReference: reference || `MAN-${Date.now().toString().slice(-4)}`,
              adminNote: note,
              processedAt: new Date().toISOString(),
            }
          : r
      )
    );

    if (target.userId === user.uid || mode === 'sandbox') {
      if (status === 'completed') {
        setWallet((w) => ({
          ...w,
          pendingPoints: Math.max(0, w.pendingPoints - target.pointsRequired),
          redeemedPoints: w.redeemedPoints + target.pointsRequired,
          updatedAt: new Date().toISOString(),
        }));
      } else {
        setWallet((w) => ({
          ...w,
          pendingPoints: Math.max(0, w.pendingPoints - target.pointsRequired),
          availablePoints: w.availablePoints + target.pointsRequired,
          updatedAt: new Date().toISOString(),
        }));
      }
    }

    setAuditLogs((prev) => [
      {
        logId: `AUD-${Date.now().toString().slice(-5)}`,
        adminUid: user.uid,
        adminEmail: user.email,
        action: status === 'completed' ? 'FULFILL_RECHARGE' : 'REJECT_RECHARGE',
        targetPath: `recharge_requests/${requestId}`,
        summary: `Marked ${requestId} (${target.operator} ${target.amountBdt} BDT) as ${status}`,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    return { ok: true, message: `Recharge request marked ${status}.` };
  };

  const adminProcessGiftRedemption = async (
    redemptionId: string,
    status: 'fulfilled' | 'rejected',
    reference?: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    setGiftRedemptions((prev) =>
      prev.map((g) =>
        g.redemptionId === redemptionId
          ? {
              ...g,
              status,
              deliveryReference: reference || `SUP-${Date.now().toString().slice(-5)}`,
              fulfilledAt: new Date().toISOString(),
            }
          : g
      )
    );
    return { ok: true, message: `Gift card redemption marked ${status}.` };
  };

  const adminUpdateGiftCardStock = async (
    giftCardId: string,
    stockCount: number,
    pointsRequired: number,
    active: boolean
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    const card = giftCards.find((g) => g.id === giftCardId);
    if (!card) return { ok: false, message: 'Gift card not found.' };
    const updated = { ...card, stockCount, pointsRequired, active };
    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'gift_cards', giftCardId), updated);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `gift_cards/${giftCardId}`);
      }
    }
    setGiftCards((prev) => prev.map((g) => (g.id === giftCardId ? updated : g)));
    return { ok: true, message: 'Gift card inventory updated.' };
  };

  const adminAdjustUserPoints = async (
    targetUid: string,
    deltaPoints: number,
    reason: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    const txnId = `TXN-ADJ-${Date.now().toString().slice(-5)}`;
    setWallet((w) => ({
      ...w,
      availablePoints: Math.max(0, w.availablePoints + deltaPoints),
      lifetimeEarnedPoints: deltaPoints > 0 ? w.lifetimeEarnedPoints + deltaPoints : w.lifetimeEarnedPoints,
      updatedAt: new Date().toISOString(),
    }));
    setTransactions((prev) => [
      {
        transactionId: txnId,
        userId: targetUid,
        type: 'admin_adjustment',
        pointsAmount: deltaPoints,
        status: 'completed',
        referenceId: txnId,
        idempotencyKey: `adj_${txnId}`,
        description: `Admin adjustment: ${reason}`,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    return { ok: true, message: `Wallet adjusted by ${deltaPoints > 0 ? `+${deltaPoints}` : deltaPoints} pts.` };
  };

  const adminResolveFraudAlert = async (
    alertId: string,
    status: 'resolved' | 'dismissed'
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: 'Admin permission required.' };
    setFraudAlerts((prev) => prev.map((a) => (a.alertId === alertId ? { ...a, status } : a)));
    return { ok: true, message: `Fraud alert ${alertId} marked ${status}.` };
  };

  const adminSeedInitialData = async (): Promise<ActionResult> => {
    if (!user?.isAdmin || mode !== 'firebase') {
      return { ok: false, message: 'Requires authenticated Admin in Live Firebase mode.' };
    }
    try {
      for (const cat of INITIAL_QUIZ_CATEGORIES) {
        await setDoc(doc(db, 'quiz_categories', cat.id), cat);
      }
      for (const ch of INITIAL_QUIZ_CHALLENGES) {
        const { correctIndex, ...pub } = ch;
        await setDoc(doc(db, 'quiz_challenges', ch.id), pub);
        await setDoc(doc(db, 'quiz_questions', ch.id), {
          questionId: ch.id,
          correctIndex: correctIndex ?? 0,
          points: ch.points,
        });
      }
      for (const gc of INITIAL_GIFT_CARDS) {
        await setDoc(doc(db, 'gift_cards', gc.id), gc);
      }
      await setDoc(doc(db, 'app_settings', 'global'), INITIAL_APP_SETTINGS);
      if (firebaseUser) await loadFirebaseData(firebaseUser);
      return { ok: true, message: 'Seeded categories, quiz challenges, gift cards, and settings to Firestore.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'admin_seed');
    }
  };

  return (
    <RewardsContext.Provider
      value={{
        mode,
        authReady,
        firebaseUser,
        user,
        wallet,
        transactions,
        settings,
        categories,
        challenges,
        quizAttempts,
        checkins,
        referrals,
        socialVideos,
        recharges,
        giftCards,
        giftRedemptions,
        campaigns,
        fraudAlerts,
        notifications,
        leaderboard,
        auditLogs,
        busyAction,
        lastError,
        clearError,
        enterSandbox,
        exitToAuth,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendResetPassword,
        resendVerificationEmail,
        updateUserProfileData,
        submitQuizAnswer,
        claimDailyCheckin,
        submitSocialVideoUrl,
        syncSocialVideo,
        requestMobileRecharge,
        requestGiftCardRedemption,
        markNotificationRead,
        adminSaveSettings,
        adminAddQuizChallenge,
        adminDeleteQuizChallenge,
        adminProcessRecharge,
        adminProcessGiftRedemption,
        adminUpdateGiftCardStock,
        adminAdjustUserPoints,
        adminResolveFraudAlert,
        adminSeedInitialData,
      }}
    >
      {children}
    </RewardsContext.Provider>
  );
};

export function useRewards() {
  const ctx = useContext(RewardsContext);
  if (!ctx) throw new Error('useRewards must be used within a RewardsProvider');
  return ctx;
}
