import { verifyFirebaseIdToken, VerifiedFirebaseToken } from './security/firebaseJwt';
import { checkRateLimit } from './security/rateLimit';
import { verifyTurnstileToken } from './security/turnstile';
import {
  ConfigMissingError,
  D1DatabaseStore,
  DataStore,
  WorkersEnv,
} from './repositories/d1Store';
import {
  applyAtomicWalletLedger,
  CONFIRMED_DEFAULTS_X100000,
  DEFAULT_WITHDRAWAL_METHODS,
  evaluateReferralQualification,
  formatX100000,
  getDhakaDate,
  getGlobalSettings,
  getRewardVideoStatus,
  getSocialVideoFeed,
  MIN_RECHARGE_POINTS_X100000,
  MIN_WITHDRAWAL_POINTS_X100000,
  normalizeTransactionToV2,
  normalizeWalletToV2,
  preflightRewardVideoSession,
  processAdminRechargeStatus,
  processAdminWithdrawalStatus,
  processDailyCheckin,
  processGuestQuizCheck,
  processQuizSubmission,
  processRewardVideoCallback,
  processSocialSync,
  readPointsUnits,
  registerReferralLink,
  requestCashWithdrawal,
  requestMobileRecharge,
  submitSocialVideo,
  SUPPORTED_BD_OPERATORS,
  WithdrawalMethodConfig,
} from './services/rewardEngine';
import {
  getAdminTvOverview,
  getPublicLiveTvBundle,
  getPublicTvChannelById,
  getTvRewardsSummary,
  invalidateLiveTvCache,
  processTvViewingSlice,
  recordTvPlaybackEvent,
  startTvViewingSession,
  TvAdPlacementId,
  TvDeviceType,
  updateTvAdvertisements,
  updateTvGlobalSettings,
  upsertAdminTvChannel,
  verifyChannelOfficialSource,
} from './services/liveTvEngine';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://earnova.quizze.workers.dev',
  'https://earnova.pages.dev',
  'https://crestpoints.pages.dev',
  'https://ais-dev-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
  'https://ais-pre-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
  'http://localhost:3000',
];

function buildCorsHeaders(corsOrigin?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'X-Content-Type-Options': 'nosniff',
  };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, X-Turnstile-Token';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
    headers['Access-Control-Max-Age'] = '86400';
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function jsonResponse(data: unknown, status = 200, corsOrigin?: string): Response {
  const headers = buildCorsHeaders(corsOrigin);
  if (status === 204) {
    return new Response(null, { status: 204, headers });
  }
  headers['Content-Type'] = 'application/json; charset=utf-8';
  return new Response(JSON.stringify(data), { status, headers });
}

function getAllowedCorsOrigin(request: Request, env: WorkersEnv): string | undefined {
  const origin = request.headers.get('Origin');
  if (!origin) return undefined;
  const configured = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowlist = configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
  if (allowlist.includes(origin)) return origin;
  const reqOrigin = new URL(request.url).origin;
  if (origin === reqOrigin) return origin;
  return undefined;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isAdminUser(env: WorkersEnv, auth: VerifiedFirebaseToken): boolean {
  const configuredAdmin = (env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!configuredAdmin) return false;
  if (!auth.emailVerified || !auth.email) return false;
  return constantTimeEqual(auth.email.trim().toLowerCase(), configuredAdmin);
}

function isFreshAdminSession(auth: VerifiedFirebaseToken, maxAgeSec = 1800): boolean {
  const authTime = auth.authTime ?? auth.iat;
  if (!authTime || !Number.isFinite(authTime)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  return nowSec - authTime <= maxAgeSec;
}

async function writeAdminAuditLog(
  db: DataStore,
  params: {
    adminUid: string;
    action: string;
    targetPath: string;
    summary: string;
    actorLabel?: string;
  }
) {
  const logId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await db.setDoc('admin_audit_logs', logId, {
    logId,
    adminUid: params.adminUid,
    adminEmail: params.actorLabel || 'single_owner_admin',
    action: params.action,
    targetPath: params.targetPath,
    summary: params.summary,
    createdAt: new Date().toISOString(),
  });
}

function validateAdminIntegerSetting(value: unknown, min: number, max: number, field: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`INVALID_SETTING_${field.toUpperCase()}`);
  }
  return n;
}

function validateAdminDecimalSetting(value: unknown, min: number, max: number, field: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`INVALID_SETTING_${field.toUpperCase()}`);
  }
  return Math.round(n * 100) / 100;
}

function hasEnvValue(value?: string): boolean {
  return Boolean((value || '').trim());
}

function hasValidProjectId(value?: string): boolean {
  const clean = (value || '').trim();
  return Boolean(clean && clean !== 'REPLACE_ME');
}

function hasDbBinding(env: WorkersEnv, injectedDb?: DataStore): boolean {
  return Boolean(env.DB || injectedDb);
}

function resolveDb(env: WorkersEnv, injectedDb?: DataStore): DataStore {
  if (injectedDb) return injectedDb;
  if (!env.DB) {
    throw new ConfigMissingError(['DB'], 503);
  }
  return new D1DatabaseStore(env.DB);
}

export async function handleApiRequest(
  request: Request,
  env: WorkersEnv,
  injectedDb?: DataStore
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const corsOrigin = getAllowedCorsOrigin(request, env);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(corsOrigin) });
  }

  // Health probe (no-store boolean readiness flags; never exposes values)
  if (path === '/api/health' && method === 'GET') {
    const adminEmailOk = hasEnvValue(env.ADMIN_EMAIL);
    const projectIdOk = hasValidProjectId(env.FIREBASE_PROJECT_ID);
    const dbOk = hasDbBinding(env, injectedDb);
    return jsonResponse(
      {
        ok: adminEmailOk && projectIdOk && dbOk,
        ADMIN_EMAIL: adminEmailOk,
        FIREBASE_PROJECT_ID: projectIdOk,
        DB: dbOk,
      },
      200,
      corsOrigin
    );
  }

  // Explicitly reject removed Games and Gift Card routes with 404
  if (
    path === '/api/games' ||
    path.startsWith('/api/games/') ||
    path === '/api/giftcards' ||
    path.startsWith('/api/giftcards/') ||
    path.startsWith('/api/admin/games/') ||
    path.startsWith('/api/admin/giftcards/')
  ) {
    return jsonResponse({ ok: false, error: 'Feature removed.' }, 404, corsOrigin);
  }

  let db: DataStore;
  try {
    db = resolveDb(env, injectedDb);
  } catch (err) {
    if (err instanceof ConfigMissingError) {
      const missing = [...err.missing];
      if (!hasValidProjectId(env.FIREBASE_PROJECT_ID)) {
        missing.push('FIREBASE_PROJECT_ID');
      }
      return jsonResponse({ error: 'config_missing', missing }, 503, corsOrigin);
    }
    throw err;
  }

  // Public leaderboard, videos, quiz catalog, and entertainment-only guest quiz check (Zero PII, Zero Points)
  if (path === '/api/leaderboard' && method === 'GET') {
    const lb = await db.getDoc('leaderboards', 'weekly');
    const entries = Array.isArray(lb?.entries)
      ? lb.entries.map((e) => {
          const item = e as Record<string, unknown>;
          return {
            ...item,
            points_x100000: readPointsUnits(item, 'points_x100000', 'points_x100'),
          };
        })
      : [];
    return jsonResponse({ ok: true, leaderboard: entries }, 200, corsOrigin);
  }

  if (path === '/api/public/videos' && method === 'GET') {
    const videos = await db.queryActive('video_campaigns', 24);
    return jsonResponse({ ok: true, videos }, 200, corsOrigin);
  }

  if (path === '/api/public/quiz' && method === 'GET') {
    const [categories, rawChallenges, settings] = await Promise.all([
      db.queryActive('quiz_categories', 20),
      db.queryActive('quiz_challenges', 100),
      getGlobalSettings(db),
    ]);
    const challenges = rawChallenges.map((c) => {
      const custom = c.customPointsOverride === true;
      const pts = custom
        ? readPointsUnits(c, 'points_x100000', 'points_x100', settings.quizPointsPerCorrect_x100000)
        : settings.quizPointsPerCorrect_x100000;
      const { answer_key: _a, correctIndex: _ci, ...safeChallenge } = c;
      return {
        ...safeChallenge,
        points_x100000: pts,
      };
    });
    return jsonResponse(
      {
        ok: true,
        categories,
        challenges,
        quizSettings: {
          quizPointsPerCorrect_x100000: settings.quizPointsPerCorrect_x100000,
          dailyQuizLimit: settings.dailyQuizLimit,
          quizAdEveryQuestions: settings.quizAdEveryQuestions,
          quizAdPlacement: settings.quizAdPlacement,
        },
      },
      200,
      corsOrigin
    );
  }

  if (path === '/api/public/catalog' && method === 'GET') {
    const [categories, rawChallenges, videos, lb, settings] = await Promise.all([
      db.queryActive('quiz_categories', 20),
      db.queryActive('quiz_challenges', 60),
      db.queryActive('video_campaigns', 24),
      db.getDoc('leaderboards', 'weekly'),
      getGlobalSettings(db),
    ]);
    const challenges = rawChallenges.map((c) => {
      const custom = c.customPointsOverride === true;
      const pts = custom
        ? readPointsUnits(c, 'points_x100000', 'points_x100', settings.quizPointsPerCorrect_x100000)
        : settings.quizPointsPerCorrect_x100000;
      const { answer_key: _a, correctIndex: _ci, ...safeChallenge } = c;
      return {
        ...safeChallenge,
        points_x100000: pts,
      };
    });
    const leaderboard = Array.isArray(lb?.entries)
      ? lb.entries.map((e) => {
          const item = e as Record<string, unknown>;
          return {
            ...item,
            points_x100000: readPointsUnits(item, 'points_x100000', 'points_x100'),
          };
        })
      : [];
    return jsonResponse(
      {
        ok: true,
        categories,
        challenges,
        videos,
        leaderboard,
        settings,
      },
      200,
      corsOrigin
    );
  }

  // Public Rewardly Live TV Catalog, Categories, Featured Channels & Playback Telemetry (0 points earned)
  if (path === '/api/tv/channels' && method === 'GET') {
    const bundle = await getPublicLiveTvBundle(db);
    const categoryFilter = (url.searchParams.get('category') || '').trim().toLowerCase();
    const searchFilter = (url.searchParams.get('search') || '').trim().toLowerCase();
    let channels = bundle.channels;
    if (categoryFilter && categoryFilter !== 'all') {
      channels = channels.filter((c) => String(c.category || '').toLowerCase() === categoryFilter);
    }
    if (searchFilter) {
      channels = channels.filter((c) => {
        const name = String(c.name || '').toLowerCase();
        const country = String(c.country || '').toLowerCase();
        const language = String(c.language || '').toLowerCase();
        const category = String(c.category || '').toLowerCase();
        return (
          name.includes(searchFilter) ||
          country.includes(searchFilter) ||
          language.includes(searchFilter) ||
          category.includes(searchFilter)
        );
      });
    }
    return jsonResponse(
      {
        ok: true,
        channels,
        categories: bundle.categories,
        advertisements: bundle.advertisements,
        settings: bundle.settings,
      },
      200,
      corsOrigin
    );
  }

  if (path === '/api/tv/categories' && method === 'GET') {
    const bundle = await getPublicLiveTvBundle(db);
    return jsonResponse(
      { ok: true, categories: bundle.categories, settings: bundle.settings },
      200,
      corsOrigin
    );
  }

  if (path === '/api/tv/featured' && method === 'GET') {
    const bundle = await getPublicLiveTvBundle(db);
    const featured = bundle.channels.filter((c) => c.isFeatured === true);
    return jsonResponse({ ok: true, channels: featured }, 200, corsOrigin);
  }

  const publicTvChannelMatch = path.match(/^\/api\/tv\/channels\/([a-zA-Z0-9_-]+)$/);
  if (publicTvChannelMatch && method === 'GET') {
    const channel = await getPublicTvChannelById(db, publicTvChannelMatch[1]);
    if (!channel) {
      return jsonResponse({ ok: false, error: 'Channel not found or unavailable.' }, 404, corsOrigin);
    }
    return jsonResponse({ ok: true, channel }, 200, corsOrigin);
  }

  if (path === '/api/tv/events' && method === 'POST') {
    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    const tvEventRateOk = checkRateLimit(`tv_evt:${clientIp}`, 60, 60_000);
    if (!tvEventRateOk) {
      return jsonResponse({ ok: false, error: 'Too many Live TV telemetry events.' }, 429, corsOrigin);
    }
    try {
      const body = (await request.json().catch(() => ({}))) as {
        channelId?: string;
        deviceType?: TvDeviceType;
        eventType?: 'view' | 'playback_error' | 'retry' | 'ad_slot_impression';
        placementId?: TvAdPlacementId;
        errorReason?: string;
        sessionId?: string;
      };
      const event = await recordTvPlaybackEvent(db, {
        channelId: String(body.channelId || ''),
        deviceType: (body.deviceType || 'desktop') as TvDeviceType,
        eventType: body.eventType || 'view',
        placementId: body.placementId,
        errorReason: body.errorReason,
        sessionId: String(body.sessionId || `anon_${Date.now()}`),
      });
      return jsonResponse({ ok: true, eventId: event.eventId }, 200, corsOrigin);
    } catch (err) {
      return jsonResponse(
        { ok: false, error: err instanceof Error ? err.message : 'Invalid Live TV event payload.' },
        400,
        corsOrigin
      );
    }
  }

  if (path === '/api/quiz/guest-check' && method === 'POST') {
    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    const guestRateOk = checkRateLimit(`guest_quiz:${clientIp}`, 30, 60_000);
    if (!guestRateOk) {
      return jsonResponse({ ok: false, error: 'Too many quiz requests. Please wait a moment.' }, 429, corsOrigin);
    }
    try {
      const { questionId, selectedIndex } = (await request.json()) as {
        questionId?: string;
        selectedIndex?: number;
      };
      if (!questionId || typeof selectedIndex !== 'number') {
        return jsonResponse({ ok: false, error: 'Invalid guest quiz payload.' }, 400, corsOrigin);
      }
      const res = await processGuestQuizCheck(db, questionId, selectedIndex);
      return jsonResponse(
        {
          ok: true,
          ...res,
          message: res.isCorrect
            ? 'Correct! Guest mode awards 0 points. Create a free account to earn rewards.'
            : 'Incorrect answer.',
        },
        200,
        corsOrigin
      );
    } catch (err) {
      return jsonResponse(
        { ok: false, error: err instanceof Error ? err.message : 'Unable to check quiz answer.' },
        400,
        corsOrigin
      );
    }
  }

  // Server-to-Server (SSV) Reward Video Ad Callback (Verified via HMAC-SHA256, NEVER trusts user Bearer auth)
  if (path === '/api/ads/ssv-callback' && (method === 'POST' || method === 'GET')) {
    try {
      let payload: {
        userId: string;
        providerTransactionId: string;
        placementId: string;
        timestamp: string | number;
        signature: string;
        providerName?: string;
      };

      if (method === 'GET') {
        payload = {
          userId: url.searchParams.get('user_id') || url.searchParams.get('userId') || '',
          providerTransactionId:
            url.searchParams.get('transaction_id') || url.searchParams.get('providerTransactionId') || '',
          placementId: url.searchParams.get('ad_unit') || url.searchParams.get('placementId') || '',
          timestamp: url.searchParams.get('timestamp') || '',
          signature: url.searchParams.get('signature') || '',
          providerName: url.searchParams.get('provider') || 'ssv_network',
        };
      } else {
        payload = (await request.json()) as typeof payload;
      }

      const result = await processRewardVideoCallback(db, env, payload);
      return jsonResponse(
        {
          ok: true,
          ...result,
          message: `Reward Video verified (+${formatX100000(result.pointsAwarded_x100000)} pts).`,
        },
        200,
        corsOrigin
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'SSV callback failed.';
      const status =
        message === 'AD_PROVIDER_NOT_CONFIGURED'
          ? 503
          : message === 'INVALID_AD_SIGNATURE' || message === 'ACCOUNT_SUSPENDED'
            ? 403
            : message === 'DUPLICATE_AD_CALLBACK' || message === 'DAILY_AD_LIMIT_REACHED'
              ? 409
              : 400;
      return jsonResponse({ ok: false, error: message }, status, corsOrigin);
    }
  }

  // All remaining /api/* routes strictly require valid config & verified Firebase ID Token
  const missingConfig: string[] = [];
  if (!hasDbBinding(env, injectedDb)) missingConfig.push('DB');
  if (!hasValidProjectId(env.FIREBASE_PROJECT_ID)) missingConfig.push('FIREBASE_PROJECT_ID');
  if (missingConfig.length > 0) {
    return jsonResponse(
      {
        ok: false,
        error: 'config_missing',
        missing: missingConfig,
      },
      503,
      corsOrigin
    );
  }

  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ ok: false, error: 'Unauthorized: Missing Bearer token.' }, 401, corsOrigin);
  }

  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';

  let authUser: VerifiedFirebaseToken;
  try {
    authUser = await verifyFirebaseIdToken(authHeader.slice(7).trim(), env.FIREBASE_PROJECT_ID);
  } catch (err) {
    const authFailAllowed = checkRateLimit(`auth_fail:${clientIp}`, 30, 60_000);
    if (!authFailAllowed) {
      return jsonResponse({ ok: false, error: 'Too many authentication attempts. Try again shortly.' }, 429, corsOrigin);
    }
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : 'Invalid Firebase ID token.' },
      401,
      corsOrigin
    );
  }

  // Per-UID Rate Limiting
  const rateOk = checkRateLimit(`uid:${authUser.uid}`, 90, 60_000);
  if (!rateOk) {
    return jsonResponse({ ok: false, error: 'Rate limit exceeded. Try again shortly.' }, 429, corsOrigin);
  }

  try {
    // 1. Auth Profile Initialization & Update
    if (path === '/api/auth/profile' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { referralCode?: string };
      let userDoc = await db.getDoc('users', authUser.uid);
      const nowIso = new Date().toISOString();
      if (!userDoc) {
        const refCode = `CP${authUser.uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6).padEnd(6, 'X')}`;
        userDoc = {
          uid: authUser.uid,
          displayName: (authUser.name || authUser.email?.split('@')[0] || 'RewardlyMember').slice(0, 80),
          email: authUser.email || '',
          phone: '',
          country: 'Bangladesh',
          language: 'en',
          referralCode: refCode,
          referredBy: '',
          referredByUid: '',
          status: 'active',
          role: 'user',
          emailVerified: authUser.emailVerified,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await db.setDoc('users', authUser.uid, userDoc);
      } else if (authUser.emailVerified && userDoc.emailVerified !== true) {
        userDoc = {
          ...userDoc,
          emailVerified: true,
          updatedAt: nowIso,
        };
        await db.setDoc('users', authUser.uid, userDoc);
      }
      const existingWallet = await db.getDoc('wallets', authUser.uid);
      const dhakaToday = getDhakaDate();
      const normalizedWallet = normalizeWalletToV2(existingWallet, authUser.uid, dhakaToday);
      if (!existingWallet || Number(existingWallet.precisionVersion ?? 1) < 2) {
        await db.setDoc('wallets', authUser.uid, normalizedWallet);
      }
      if (body.referralCode) {
        try {
          await registerReferralLink(db, authUser.uid, body.referralCode);
          userDoc = (await db.getDoc('users', authUser.uid)) || userDoc;
        } catch {
          // Non-fatal on profile sync if referral was already bound or invalid
        }
      }
      return jsonResponse({ ok: true, uid: authUser.uid, user: userDoc, wallet: normalizedWallet }, 200, corsOrigin);
    }

    if (path === '/api/auth/profile' && method === 'PATCH') {
      const body = (await request.json().catch(() => ({}))) as {
        displayName?: string;
        phone?: string;
        country?: string;
        language?: 'en' | 'bn';
      };
      const existing = await db.getDoc('users', authUser.uid);
      if (!existing) {
        return jsonResponse({ ok: false, error: 'USER_NOT_FOUND' }, 404, corsOrigin);
      }
      const updated = {
        ...existing,
        displayName:
          body.displayName !== undefined
            ? String(body.displayName).trim().slice(0, 80) || String(existing.displayName || 'Member')
            : existing.displayName,
        phone: body.phone !== undefined ? String(body.phone).trim().slice(0, 32) : existing.phone,
        country: body.country !== undefined ? String(body.country).trim().slice(0, 64) : existing.country,
        language: body.language === 'bn' ? 'bn' : body.language === 'en' ? 'en' : existing.language,
        updatedAt: new Date().toISOString(),
      };
      await db.setDoc('users', authUser.uid, updated);
      return jsonResponse({ ok: true, user: updated }, 200, corsOrigin);
    }

    // 2. Dashboard Summary (replaces all direct client Firestore reads)
    if (path === '/api/dashboard' && method === 'GET') {
      const [
        userDoc,
        rawWallet,
        rawTransactions,
        quizAttempts,
        checkins,
        referrals,
        myReferralRecord,
        socialVideos,
        recharges,
        withdrawals,
        adRewardRecords,
        notifications,
        settings,
        adStatus,
        tvRewardsSummary,
      ] = await Promise.all([
        db.getDoc('users', authUser.uid),
        db.getDoc('wallets', authUser.uid),
        db.queryByUser('wallet_transactions', 'userId', authUser.uid, 25),
        db.queryByUser('quiz_attempts', 'userId', authUser.uid, 25),
        db.queryByUser('daily_checkins', 'userId', authUser.uid, 14),
        db.queryByUser('referrals', 'referrerUid', authUser.uid, 25),
        db.getDoc('referrals', authUser.uid),
        db.queryByUser('social_video_submissions', 'userId', authUser.uid, 20),
        db.queryByUser('recharge_requests', 'userId', authUser.uid, 20),
        db.queryByUser('withdrawal_requests', 'userId', authUser.uid, 20),
        db.queryByUser('ad_reward_records', 'userId', authUser.uid, 20),
        db.queryByUser('notifications', 'userId', authUser.uid, 25),
        getGlobalSettings(db),
        getRewardVideoStatus(db, env, authUser.uid),
        getTvRewardsSummary(db, authUser.uid),
      ]);
      const wallet = rawWallet ? normalizeWalletToV2(rawWallet, authUser.uid, getDhakaDate()) : null;
      const transactions = rawTransactions.map(normalizeTransactionToV2);
      return jsonResponse(
        {
          ok: true,
          user: userDoc,
          wallet,
          transactions,
          quizAttempts,
          checkins,
          referrals,
          myReferralRecord,
          socialVideos,
          recharges,
          withdrawals,
          adRewardRecords,
          notifications,
          settings,
          adStatus,
          tvRewardsSummary,
        },
        200,
        corsOrigin
      );
    }

    // 3. Wallet & Transactions
    if (path === '/api/wallet' && method === 'GET') {
      const rawWallet = await db.getDoc('wallets', authUser.uid);
      const wallet = rawWallet ? normalizeWalletToV2(rawWallet, authUser.uid, getDhakaDate()) : null;
      return jsonResponse({ ok: true, wallet }, 200, corsOrigin);
    }

    if (path === '/api/transactions' && method === 'GET') {
      const limitCount = Math.min(50, Math.max(5, Number(url.searchParams.get('limit') || 25)));
      const rawTransactions = await db.queryByUser('wallet_transactions', 'userId', authUser.uid, limitCount);
      const transactions = rawTransactions.map(normalizeTransactionToV2);
      return jsonResponse({ ok: true, transactions }, 200, corsOrigin);
    }

    // Notification read acknowledgement
    const notifReadMatch = path.match(/^\/api\/notifications\/([a-zA-Z0-9_-]+)\/read$/);
    if (notifReadMatch && method === 'POST') {
      const notifId = notifReadMatch[1];
      if (db instanceof D1DatabaseStore) {
        await db.markNotificationRead(authUser.uid, notifId);
      } else {
        const existing = await db.getDoc('notifications', notifId);
        if (existing && existing.userId === authUser.uid) {
          await db.setDoc('notifications', notifId, { ...existing, read: true });
        }
      }
      return jsonResponse({ ok: true, notificationId: notifId }, 200, corsOrigin);
    }

    // 4. Quiz Start & Submit
    if (path === '/api/quiz/start' && method === 'POST') {
      const { questionId } = (await request.json()) as { questionId: string };
      const challenge = await db.getDoc('quiz_challenges', questionId);
      if (!challenge) return jsonResponse({ ok: false, error: 'Question not found.' }, 404, corsOrigin);
      return jsonResponse(
        { ok: true, questionId, startedAt: Date.now(), timeLimitSec: challenge.timeLimitSec },
        200,
        corsOrigin
      );
    }

    if (path === '/api/quiz/submit' && method === 'POST') {
      const { questionId, selectedIndex, durationMs } = (await request.json()) as {
        questionId: string;
        selectedIndex: number;
        durationMs: number;
      };
      const result = await processQuizSubmission(db, authUser.uid, questionId, selectedIndex, durationMs);
      return jsonResponse(
        {
          ok: true,
          ...result,
          message: result.isCorrect
            ? `Verified! +${formatX100000(result.pointsAwarded_x100000)} points credited.`
            : 'Incorrect answer.',
        },
        200,
        corsOrigin
      );
    }

    // 5. Reward Video Status, Preflight & Client-Claim Rejection
    if (path === '/api/ads/status' && method === 'GET') {
      const status = await getRewardVideoStatus(db, env, authUser.uid);
      return jsonResponse({ ok: true, ...status }, 200, corsOrigin);
    }

    if (path === '/api/ads/preflight' && method === 'POST') {
      try {
        const preflight = await preflightRewardVideoSession(db, env, authUser.uid);
        return jsonResponse({ ok: true, ...preflight }, 200, corsOrigin);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AD_PREFLIGHT_FAILED';
        const code =
          msg === 'AD_PROVIDER_NOT_CONFIGURED'
            ? 503
            : msg === 'DAILY_AD_LIMIT_REACHED'
              ? 409
              : msg === 'CAMPAIGN_DISABLED' || msg === 'ACCOUNT_SUSPENDED'
                ? 403
                : 400;
        return jsonResponse({ ok: false, error: msg }, code, corsOrigin);
      }
    }

    if ((path === '/api/ads/claim' || path === '/api/ads/complete') && method === 'POST') {
      return jsonResponse(
        {
          ok: false,
          error: 'CLIENT_AD_COMPLETION_REJECTED',
          message:
            'Client-side ad completion claims are never accepted. Authentic provider SSV verification is required.',
        },
        403,
        corsOrigin
      );
    }

    // 6. Daily Check-in (Asia/Dhaka)
    if (path === '/api/checkin/claim' && method === 'POST') {
      const result = await processDailyCheckin(db, authUser.uid);
      return jsonResponse(
        {
          ok: true,
          ...result,
          message: result.deduplicated
            ? 'Already claimed today (Asia/Dhaka).'
            : `Daily login reward claimed! +${formatX100000(result.rewardPoints_x100000)} points.`,
        },
        200,
        corsOrigin
      );
    }

    // 7. Referral Overview, Registration & Qualification
    if (path === '/api/referral' && method === 'GET') {
      const [referrals, myReferralDoc, settings] = await Promise.all([
        db.queryByUser('referrals', 'referrerUid', authUser.uid, 50),
        db.getDoc('referrals', authUser.uid),
        getGlobalSettings(db),
      ]);
      return jsonResponse(
        {
          ok: true,
          referrals,
          myReferralDoc,
          rewardPoints_x100000: settings.referralRewardPoints_x100000,
          qualificationThreshold_x100000: settings.referralQualificationThreshold_x100000,
        },
        200,
        corsOrigin
      );
    }

    if (path === '/api/referral/register' && method === 'POST') {
      const { referralCode } = (await request.json()) as { referralCode?: string };
      if (!referralCode) {
        return jsonResponse({ ok: false, error: 'Missing referral code.' }, 400, corsOrigin);
      }
      const referral = await registerReferralLink(db, authUser.uid, referralCode);
      return jsonResponse({ ok: true, referral }, 200, corsOrigin);
    }

    if (path === '/api/referral/evaluate' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { referredUid?: string };
      const targetUid = body.referredUid && isAdminUser(env, authUser) ? body.referredUid : authUser.uid;
      const referral = await evaluateReferralQualification(db, targetUid);
      return jsonResponse({ ok: true, referral }, 200, corsOrigin);
    }

    // 8. Social Video Feed (Paginated), Submit, List & Sync
    if (path === '/api/social/feed' && method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 4);
      const cursor = url.searchParams.get('cursor') || undefined;
      const seenKeys = (url.searchParams.get('seen') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const feed = await getSocialVideoFeed(db, { limit, cursor, seenKeys });
      return jsonResponse({ ok: true, ...feed }, 200, corsOrigin);
    }

    if (path === '/api/social/submissions' && method === 'GET') {
      const submissions = await db.queryByUser('social_video_submissions', 'userId', authUser.uid, 25);
      return jsonResponse({ ok: true, submissions }, 200, corsOrigin);
    }

    if (path === '/api/social/submit' && method === 'POST') {
      const { originalUrl } = (await request.json()) as { originalUrl?: string };
      if (!originalUrl) {
        return jsonResponse({ ok: false, error: 'Missing social video URL.' }, 400, corsOrigin);
      }
      const submission = await submitSocialVideo(db, authUser.uid, originalUrl);
      return jsonResponse(
        {
          ok: true,
          submission,
          message: 'Video submitted for tracking (0 initial points). Sync verified views to unlock milestones.',
        },
        200,
        corsOrigin
      );
    }

    if (path === '/api/social/sync' && method === 'POST') {
      const { submissionId } = (await request.json()) as { submissionId: string };
      const adminFlag = isAdminUser(env, authUser);
      const res = await processSocialSync(db, env, submissionId, authUser.uid, adminFlag);
      return jsonResponse(res, 200, corsOrigin);
    }

    // 8B. Live TV Watch Rewards Session Lifecycle, Summary & History (Registered users only; 1 pt / 10 active min)
    if (path === '/api/tv/session/start' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        channelId?: string;
        deviceType?: TvDeviceType;
      };
      if (!body.channelId) {
        return jsonResponse({ ok: false, error: 'Missing channelId.' }, 400, corsOrigin);
      }
      const res = await startTvViewingSession(db, authUser.uid, {
        channelId: String(body.channelId),
        deviceType: body.deviceType,
      });
      return jsonResponse({ ok: true, ...res }, 200, corsOrigin);
    }

    if (
      (path === '/api/tv/session/heartbeat' ||
        path === '/api/tv/session/pause' ||
        path === '/api/tv/session/resume' ||
        path === '/api/tv/session/end') &&
      method === 'POST'
    ) {
      const body = (await request.json().catch(() => ({}))) as {
        sessionId?: string;
        sequence?: number;
        idempotencyKey?: string;
        isVisible?: boolean;
        isFocused?: boolean;
        isPlaying?: boolean;
        isPaused?: boolean;
        isShowingAd?: boolean;
        isBuffering?: boolean;
        hasError?: boolean;
      };
      if (!body.sessionId || typeof body.sequence !== 'number') {
        return jsonResponse({ ok: false, error: 'Invalid Live TV session payload.' }, 400, corsOrigin);
      }
      const eventType =
        path === '/api/tv/session/pause'
          ? 'pause'
          : path === '/api/tv/session/resume'
            ? 'resume'
            : path === '/api/tv/session/end'
              ? 'end'
              : 'heartbeat';

      const res = await processTvViewingSlice(db, authUser.uid, {
        sessionId: body.sessionId,
        sequence: body.sequence,
        idempotencyKey: body.idempotencyKey,
        eventType,
        isVisible: body.isVisible !== false,
        isFocused: body.isFocused !== false,
        isPlaying: body.isPlaying !== false && eventType !== 'pause',
        isPaused: Boolean(body.isPaused) || eventType === 'pause',
        isShowingAd: Boolean(body.isShowingAd),
        isBuffering: Boolean(body.isBuffering),
        hasError: Boolean(body.hasError),
      });
      return jsonResponse({ ok: true, ...res }, 200, corsOrigin);
    }

    if (path === '/api/tv/rewards/summary' && method === 'GET') {
      const summary = await getTvRewardsSummary(db, authUser.uid);
      return jsonResponse({ ok: true, summary }, 200, corsOrigin);
    }

    if (path === '/api/tv/rewards/history' && method === 'GET') {
      const limit = Math.min(50, Math.max(5, Number(url.searchParams.get('limit') || 25)));
      const [ledger, sessions] = await Promise.all([
        db.queryByUser('tvRewardLedger', 'userId', authUser.uid, limit),
        db.queryByUser('tvViewingSessions', 'userId', authUser.uid, limit),
      ]);
      return jsonResponse({ ok: true, ledger, sessions }, 200, corsOrigin);
    }

    // 9. Rewards Catalog, Mobile Recharge (>= 10,000 pts) & Cash Withdrawal (>= 100,000 pts)
    if (path === '/api/rewards' && method === 'GET') {
      const settings = await getGlobalSettings(db);
      return jsonResponse({ ok: true, settings }, 200, corsOrigin);
    }

    if (path === '/api/redemptions' && method === 'GET') {
      const [recharges, withdrawals] = await Promise.all([
        db.queryByUser('recharge_requests', 'userId', authUser.uid, 20),
        db.queryByUser('withdrawal_requests', 'userId', authUser.uid, 20),
      ]);
      return jsonResponse({ ok: true, recharges, withdrawals }, 200, corsOrigin);
    }

    if (path === '/api/withdrawals' && method === 'GET') {
      const withdrawals = await db.queryByUser('withdrawal_requests', 'userId', authUser.uid, 25);
      return jsonResponse({ ok: true, withdrawals }, 200, corsOrigin);
    }

    if (path === '/api/redeem' && method === 'POST') {
      const turnstileToken = request.headers.get('X-Turnstile-Token') || undefined;
      const turnstileCheck = await verifyTurnstileToken(
        turnstileToken,
        request.headers.get('CF-Connecting-IP'),
        env.TURNSTILE_SECRET_KEY
      );
      if (!turnstileCheck.ok) {
        return jsonResponse({ ok: false, error: turnstileCheck.reason }, 403, corsOrigin);
      }

      const body = (await request.json().catch(() => ({}))) as {
        kind?: string;
        operator?: string;
        phoneNumber?: string;
        amountBdt?: number;
        idempotencyKey?: string;
      };

      if (body.kind && body.kind !== 'recharge') {
        return jsonResponse(
          { ok: false, error: 'Gift card redemptions have been removed. Use Mobile Recharge or Cash Withdrawal.' },
          400,
          corsOrigin
        );
      }

      const rechargeDoc = await requestMobileRecharge(db, authUser.uid, {
        operator: String(body.operator || ''),
        phoneNumber: String(body.phoneNumber || ''),
        amountBdt: Number(body.amountBdt || 0),
        idempotencyKey: body.idempotencyKey,
      });

      return jsonResponse(
        {
          ok: true,
          requestId: rechargeDoc.requestId,
          recharge: rechargeDoc,
          message: 'Mobile recharge request submitted as Pending (manually processed by Admin).',
        },
        200,
        corsOrigin
      );
    }

    if (path === '/api/withdraw' && method === 'POST') {
      const turnstileToken = request.headers.get('X-Turnstile-Token') || undefined;
      const turnstileCheck = await verifyTurnstileToken(
        turnstileToken,
        request.headers.get('CF-Connecting-IP'),
        env.TURNSTILE_SECRET_KEY
      );
      if (!turnstileCheck.ok) {
        return jsonResponse({ ok: false, error: turnstileCheck.reason }, 403, corsOrigin);
      }

      const body = (await request.json().catch(() => ({}))) as {
        methodId?: string;
        accountNumber?: string;
        pointsToRedeem?: number;
        amountBdt?: number;
        idempotencyKey?: string;
      };

      const withdrawalDoc = await requestCashWithdrawal(db, authUser.uid, {
        methodId: String(body.methodId || ''),
        accountNumber: String(body.accountNumber || ''),
        pointsToRedeem: typeof body.pointsToRedeem === 'number' ? body.pointsToRedeem : undefined,
        amountBdt: typeof body.amountBdt === 'number' ? body.amountBdt : undefined,
        idempotencyKey: body.idempotencyKey,
      });

      return jsonResponse(
        {
          ok: true,
          withdrawalId: withdrawalDoc.withdrawalId,
          withdrawal: withdrawalDoc,
          message: 'Cash withdrawal request submitted as Pending (manually verified by Admin).',
        },
        200,
        corsOrigin
      );
    }

    // --- Single-Owner Private Admin Routes (Strict Server-Side RBAC & Audit Logging) ---
    if (path.startsWith('/api/admin/')) {
      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      const adminRateOk = checkRateLimit(`admin:${clientIp}:${authUser.uid}`, 40, 60_000);
      if (!adminRateOk) {
        return jsonResponse({ ok: false, error: 'Admin rate limit exceeded.' }, 429, corsOrigin);
      }

      if (!(env.ADMIN_EMAIL || '').trim()) {
        return jsonResponse(
          {
            ok: false,
            error: 'config_missing',
            missing: ['ADMIN_EMAIL'],
          },
          503,
          corsOrigin
        );
      }

      const adminAllowed = isAdminUser(env, authUser);
      if (!adminAllowed) {
        const failAllowed = checkRateLimit(`admin_fail:${clientIp}`, 10, 60_000);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          actorLabel: 'unauthorized_probe',
          action: 'UNAUTHORIZED_ADMIN_ACCESS',
          targetPath: path,
          summary: `Blocked unauthorized ${method} request from IP ${clientIp}`,
        }).catch(() => undefined);
        if (!failAllowed) {
          return jsonResponse({ ok: false, error: 'Too many unauthorized attempts.' }, 429, corsOrigin);
        }
        return jsonResponse({ ok: false, error: 'Forbidden: Single-owner admin authorization required.' }, 403, corsOrigin);
      }

      if ((path === '/api/admin/me' || path === '/api/admin/session') && method === 'GET') {
        return jsonResponse(
          {
            ok: true,
            isAdmin: true,
            authorized: true,
            uid: authUser.uid,
            authTime: authUser.authTime ?? authUser.iat,
          },
          200,
          corsOrigin
        );
      }

      if (path === '/api/admin/dashboard' && method === 'GET') {
        const settings = await getGlobalSettings(db);
        return jsonResponse({ ok: true, settings }, 200, corsOrigin);
      }

      if (path === '/api/admin/overview' && method === 'GET') {
        const [users, recharges, withdrawals, campaigns, auditLogs, notifications] =
          await Promise.all([
            db.listCollection('users', 100),
            db.listCollection('recharge_requests', 100),
            db.listCollection('withdrawal_requests', 100),
            db.listCollection('reward_campaigns', 50),
            db.queryPaginatedDesc('admin_audit_logs', 'createdAt', 50),
            db.queryPaginatedDesc('notifications', 'createdAt', 50),
          ]);
        return jsonResponse(
          {
            ok: true,
            users,
            recharges: recharges.map((r) => ({
              ...r,
              pointsRequired_x100000: readPointsUnits(r, 'pointsRequired_x100000', 'pointsRequired_x100'),
            })),
            withdrawals: withdrawals.map((w) => ({
              ...w,
              pointsRequired_x100000: readPointsUnits(w, 'pointsRequired_x100000', 'pointsRequired_x100'),
            })),
            campaigns,
            auditLogs,
            notifications,
          },
          200,
          corsOrigin
        );
      }

      if (path === '/api/admin/analytics' && method === 'GET') {
        const [transactions, quizAttempts, adRecords, referrals, socialSubmissions, socialSnapshots, fraudAlerts, tvLedger] =
          await Promise.all([
            db.listCollection('wallet_transactions', 200),
            db.listCollection('quiz_attempts', 100),
            db.listCollection('ad_reward_records', 100),
            db.listCollection('referrals', 100),
            db.listCollection('social_video_submissions', 100),
            db.listCollection('social_view_snapshots', 100),
            db.listCollection('fraud_alerts', 100),
            db.listCollection('tvRewardLedger', 100),
          ]);

        const normalizedTransactions = transactions.map(normalizeTransactionToV2);
        const breakdown_x100000: Record<string, number> = {
          QUIZ_REWARD: 0,
          REWARD_VIDEO: 0,
          REFERRAL_REWARD: 0,
          SOCIAL_VIDEO_REWARD: 0,
          DAILY_CHECKIN: 0,
          LIVE_TV_REWARD: 0,
          GAME_REWARD: 0,
          ADMIN_ADJUSTMENT: 0,
        };
        let totalIssuedPoints_x100000 = 0;

        for (const tx of normalizedTransactions) {
          const pts = Number(tx.points_x100000 ?? 0);
          const type = String(tx.type ?? '');
          if (pts > 0 && type !== 'REDEMPTION') {
            totalIssuedPoints_x100000 += pts;
            breakdown_x100000[type] = (breakdown_x100000[type] || 0) + pts;
          }
        }

        return jsonResponse(
          {
            ok: true,
            totalIssuedPoints_x100000,
            breakdown_x100000,
            transactions: normalizedTransactions,
            quizAttempts,
            adRecords,
            referrals,
            socialSubmissions,
            socialSnapshots,
            fraudAlerts,
            tvLedger,
          },
          200,
          corsOrigin
        );
      }

      if (path === '/api/admin/rewards/configure' && method === 'POST') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before updating economy settings.' },
            403,
            corsOrigin
          );
        }
        const body = (await request.json()) as Record<string, unknown>;
        const current = await getGlobalSettings(db);
        const toggles = (body.campaignToggles as Partial<typeof current.campaignToggles> | undefined) || {};

        const enabledRechargeOperators = Array.isArray(body.enabledRechargeOperators)
          ? body.enabledRechargeOperators
              .map((op) => String(op).trim())
              .filter((op) => (SUPPORTED_BD_OPERATORS as readonly string[]).includes(op))
          : current.enabledRechargeOperators;

        const rawMethods = Array.isArray(body.withdrawalMethods)
          ? (body.withdrawalMethods as Array<Record<string, unknown>>)
          : current.withdrawalMethods;

        const withdrawalMethods: WithdrawalMethodConfig[] = DEFAULT_WITHDRAWAL_METHODS.map((def) => {
          const match = rawMethods.find((m) => String((m as Record<string, unknown>).id || '').toLowerCase() === def.id) as Record<string, unknown> | undefined;
          if (!match) return { ...def };
          const fee = Number(match.feeBdt ?? def.feeBdt);
          return {
            id: def.id,
            label: String(match.label || def.label).slice(0, 32),
            enabled: Boolean(match.enabled),
            feeBdt: Number.isFinite(fee) && fee >= 0 && fee <= 100 ? Math.round(fee * 100) / 100 : def.feeBdt,
            accountPlaceholder: String(match.accountPlaceholder || def.accountPlaceholder).slice(0, 32),
            instructions: match.instructions ? String(match.instructions).slice(0, 200) : def.instructions,
          };
        });

        const validated = {
          economyVersion: 3,
          quizPointsPerCorrect_x100000: validateAdminIntegerSetting(
            body.quizPointsPerCorrect_x100000 ?? current.quizPointsPerCorrect_x100000,
            100,
            10000000,
            'quizPointsPerCorrect_x100000'
          ),
          dailyQuizLimit: validateAdminIntegerSetting(
            body.dailyQuizLimit ?? current.dailyQuizLimit,
            1,
            500,
            'dailyQuizLimit'
          ),
          adPointsPerCompletion_x100000: validateAdminIntegerSetting(
            body.adPointsPerCompletion_x100000 ?? current.adPointsPerCompletion_x100000,
            10000,
            10000000,
            'adPointsPerCompletion_x100000'
          ),
          dailyAdLimit: validateAdminIntegerSetting(
            body.dailyAdLimit ?? current.dailyAdLimit,
            1,
            50,
            'dailyAdLimit'
          ),
          adDailyMaxPoints_x100000: validateAdminIntegerSetting(
            body.adDailyMaxPoints_x100000 ?? current.adDailyMaxPoints_x100000,
            10000,
            100000000,
            'adDailyMaxPoints_x100000'
          ),
          referralRewardPoints_x100000: validateAdminIntegerSetting(
            body.referralRewardPoints_x100000 ?? current.referralRewardPoints_x100000,
            100000,
            500000000,
            'referralRewardPoints_x100000'
          ),
          referralQualificationThreshold_x100000: validateAdminIntegerSetting(
            body.referralQualificationThreshold_x100000 ?? current.referralQualificationThreshold_x100000,
            1000000,
            5000000000,
            'referralQualificationThreshold_x100000'
          ),
          socialPointsPer500Views_x100000: validateAdminIntegerSetting(
            body.socialPointsPer500Views_x100000 ?? current.socialPointsPer500Views_x100000,
            100000,
            100000000,
            'socialPointsPer500Views_x100000'
          ),
          checkinDailyPoints_x100000: validateAdminIntegerSetting(
            body.checkinDailyPoints_x100000 ?? current.checkinDailyPoints_x100000,
            100,
            50000000,
            'checkinDailyPoints_x100000'
          ),
          rechargeEnabled:
            typeof body.rechargeEnabled === 'boolean' ? body.rechargeEnabled : current.rechargeEnabled,
          minRechargePoints_x100000: validateAdminIntegerSetting(
            body.minRechargePoints_x100000 ?? current.minRechargePoints_x100000,
            MIN_RECHARGE_POINTS_X100000,
            100000000000,
            'minRechargePoints_x100000'
          ),
          enabledRechargeOperators,
          withdrawalEnabled:
            typeof body.withdrawalEnabled === 'boolean' ? body.withdrawalEnabled : current.withdrawalEnabled,
          minWithdrawalPoints_x100000: validateAdminIntegerSetting(
            body.minWithdrawalPoints_x100000 ?? current.minWithdrawalPoints_x100000,
            MIN_WITHDRAWAL_POINTS_X100000,
            100000000000,
            'minWithdrawalPoints_x100000'
          ),
          withdrawalMethods,
          quizAdEveryQuestions: validateAdminIntegerSetting(
            body.quizAdEveryQuestions ?? current.quizAdEveryQuestions ?? 10,
            0,
            50,
            'quizAdEveryQuestions'
          ),
          quizAdPlacement:
            body.quizAdPlacement !== undefined ? body.quizAdPlacement : current.quizAdPlacement,
          dailyEarnCapPoints_x100000: validateAdminIntegerSetting(
            body.dailyEarnCapPoints_x100000 ?? 100000000,
            100000,
            10000000000,
            'dailyEarnCapPoints_x100000'
          ),
          conversionRateBdtPer100Pts: validateAdminDecimalSetting(
            body.conversionRateBdtPer100Pts ??
              current.conversionRateBdtPer100Pts ??
              CONFIRMED_DEFAULTS_X100000.conversionRateBdtPer100Pts,
            0.01,
            1000,
            'conversionRateBdtPer100Pts'
          ),
          conversionRateV2: true,
          precisionVersion: 2,
          campaignToggles: {
            quiz: typeof toggles.quiz === 'boolean' ? toggles.quiz : current.campaignToggles.quiz,
            ads: typeof toggles.ads === 'boolean' ? toggles.ads : current.campaignToggles.ads,
            checkin: typeof toggles.checkin === 'boolean' ? toggles.checkin : current.campaignToggles.checkin,
            referral: typeof toggles.referral === 'boolean' ? toggles.referral : current.campaignToggles.referral,
            social: typeof toggles.social === 'boolean' ? toggles.social : current.campaignToggles.social,
          },
          ...(Array.isArray(body.socialPlatforms)
            ? { socialPlatforms: body.socialPlatforms }
            : current.socialPlatforms
              ? { socialPlatforms: current.socialPlatforms }
              : {}),
          updatedAt: new Date().toISOString(),
        };

        const logId = `aud_${Date.now()}`;
        await db.commitAtomic([
          {
            collection: 'app_settings',
            docId: 'global',
            data: validated,
          },
          {
            collection: 'admin_audit_logs',
            docId: logId,
            mustNotExist: true,
            data: {
              logId,
              adminUid: authUser.uid,
              adminEmail: 'single_owner_admin',
              action: 'UPDATE_SETTINGS',
              targetPath: 'app_settings/global',
              summary: `Updated reward rates & economy (100 pts = ${validated.conversionRateBdtPer100Pts.toFixed(2)} BDT)`,
              createdAt: new Date().toISOString(),
            },
          },
        ]);
        return jsonResponse({ ok: true, settings: validated, message: 'Settings updated.' }, 200, corsOrigin);
      }

      if (path === '/api/admin/quiz' && method === 'POST') {
        const payload = (await request.json()) as {
          id?: string;
          categoryId: string;
          difficulty: string;
          prompt: string;
          promptBn?: string;
          options: string[];
          optionsBn?: string[];
          points_x100000?: number;
          timeLimitSec: number;
          correctIndex: number;
        };
        if (!payload.prompt?.trim() || !Array.isArray(payload.options) || payload.options.length < 2) {
          return jsonResponse({ ok: false, error: 'Invalid quiz payload.' }, 400, corsOrigin);
        }
        const settings = await getGlobalSettings(db);
        const points_x100000 = validateAdminIntegerSetting(
          payload.points_x100000 ?? settings.quizPointsPerCorrect_x100000,
          100,
          50000000,
          'points_x100000'
        );
        const correctIndex = validateAdminIntegerSetting(
          payload.correctIndex,
          0,
          payload.options.length - 1,
          'correctIndex'
        );
        const timeLimitSec = validateAdminIntegerSetting(payload.timeLimitSec ?? 25, 5, 120, 'timeLimitSec');
        const qId = payload.id || `q_${Date.now()}`;
        await db.commitAtomic([
          {
            collection: 'quiz_challenges',
            docId: qId,
            data: {
              id: qId,
              categoryId: payload.categoryId,
              difficulty: payload.difficulty,
              prompt: payload.prompt.trim(),
              promptBn: (payload.promptBn || payload.prompt).trim(),
              options: payload.options,
              optionsBn: payload.optionsBn || payload.options,
              points_x100000,
              timeLimitSec,
              active: true,
            },
          },
          {
            collection: 'quiz_questions',
            docId: qId,
            data: {
              questionId: qId,
              correctIndex,
              points_x100000,
            },
          },
        ]);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'ADD_QUIZ_QUESTION',
          targetPath: `quiz_challenges/${qId}`,
          summary: `Added quiz challenge ${qId} (+${formatX100000(points_x100000)} pts)`,
        });
        return jsonResponse({ ok: true, questionId: qId }, 200, corsOrigin);
      }

      const deleteQuizMatch = path.match(/^\/api\/admin\/quiz\/([a-zA-Z0-9_-]+)$/);
      if (deleteQuizMatch && method === 'DELETE') {
        const questionId = deleteQuizMatch[1];
        await Promise.all([
          db.deleteDoc('quiz_challenges', questionId),
          db.deleteDoc('quiz_questions', questionId),
        ]);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'DELETE_QUIZ_QUESTION',
          targetPath: `quiz_challenges/${questionId}`,
          summary: `Deleted quiz challenge ${questionId}`,
        });
        return jsonResponse({ ok: true, questionId }, 200, corsOrigin);
      }

      const rechargeMatch = path.match(/^\/api\/admin\/redemptions\/([a-zA-Z0-9_-]+)\/process$/);
      if (rechargeMatch && method === 'POST') {
        const reqId = rechargeMatch[1];
        const { status, reference, note } = (await request.json()) as {
          status: 'processing' | 'completed' | 'rejected';
          reference?: string;
          note?: string;
        };
        const updated = await processAdminRechargeStatus(db, authUser.uid, reqId, {
          status,
          reference,
          note,
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action:
            status === 'completed'
              ? 'FULFILL_RECHARGE'
              : status === 'processing'
                ? 'PROCESS_RECHARGE'
                : 'REJECT_RECHARGE',
          targetPath: `recharge_requests/${reqId}`,
          summary: `Marked recharge ${reqId} as ${status}`,
        });
        return jsonResponse({ ok: true, status: updated.status, recharge: updated }, 200, corsOrigin);
      }

      const withdrawalMatch = path.match(/^\/api\/admin\/withdrawals\/([a-zA-Z0-9_-]+)\/process$/);
      if (withdrawalMatch && method === 'POST') {
        const withdrawalId = withdrawalMatch[1];
        const { status, reference, note } = (await request.json()) as {
          status: 'processing' | 'completed' | 'rejected';
          reference?: string;
          note?: string;
        };
        const updated = await processAdminWithdrawalStatus(db, authUser.uid, withdrawalId, {
          status,
          reference,
          note,
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action:
            status === 'completed'
              ? 'FULFILL_WITHDRAWAL'
              : status === 'processing'
                ? 'PROCESS_WITHDRAWAL'
                : 'REJECT_WITHDRAWAL',
          targetPath: `withdrawal_requests/${withdrawalId}`,
          summary: `Marked withdrawal ${withdrawalId} as ${status}`,
        });
        return jsonResponse({ ok: true, status: updated.status, withdrawal: updated }, 200, corsOrigin);
      }

      const adjustMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/adjust-points$/);
      if (adjustMatch && method === 'POST') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before adjusting wallet points.' },
            403,
            corsOrigin
          );
        }
        const targetUid = adjustMatch[1];
        const body = (await request.json()) as {
          deltaPoints_x100000?: number;
          deltaPoints_x100?: number;
          reason: string;
        };
        const deltaPoints_x100000 =
          typeof body.deltaPoints_x100000 === 'number'
            ? body.deltaPoints_x100000
            : typeof body.deltaPoints_x100 === 'number'
              ? Math.trunc(body.deltaPoints_x100) * 1000
              : 0;
        const { reason } = body;
        if (!Number.isInteger(deltaPoints_x100000) || deltaPoints_x100000 === 0 || Math.abs(deltaPoints_x100000) > 10000000000) {
          return jsonResponse({ ok: false, error: 'Invalid point adjustment amount.' }, 400, corsOrigin);
        }
        if (!reason || reason.trim().length < 3) {
          return jsonResponse({ ok: false, error: 'Audit reason is required.' }, 400, corsOrigin);
        }
        const adjId = `adj_${targetUid}_${Date.now()}`;
        const ledger = await applyAtomicWalletLedger(db, {
          userId: targetUid,
          type: 'ADMIN_ADJUSTMENT',
          pointsDelta_x100000: deltaPoints_x100000,
          source: 'admin_console',
          referenceId: adjId,
          idempotencyKey: adjId,
          description: `Admin adjustment: ${reason.trim()}`,
          metadata: { adminUid: authUser.uid, reason: reason.trim() },
          skipReferralEvaluation: true,
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'ADJUST_USER_POINTS',
          targetPath: `wallets/${targetUid}`,
          summary: `Adjusted ${targetUid} by ${formatX100000(deltaPoints_x100000)} pts (${reason.trim()})`,
        });
        return jsonResponse({ ok: true, ...ledger }, 200, corsOrigin);
      }

      const statusMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/status$/);
      if (statusMatch && method === 'PATCH') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before changing account status.' },
            403,
            corsOrigin
          );
        }
        const targetUid = statusMatch[1];
        if (targetUid === authUser.uid) {
          return jsonResponse({ ok: false, error: 'Cannot alter own administrator account status.' }, 400, corsOrigin);
        }
        const { status } = (await request.json()) as { status: 'active' | 'suspended' | 'flagged' };
        if (!['active', 'suspended', 'flagged'].includes(status)) {
          return jsonResponse({ ok: false, error: 'Invalid account status.' }, 400, corsOrigin);
        }
        const targetUser = await db.getDoc('users', targetUid);
        if (!targetUser) return jsonResponse({ ok: false, error: 'User not found.' }, 404, corsOrigin);
        await db.setDoc('users', targetUid, {
          ...targetUser,
          role: 'user',
          status,
          updatedAt: new Date().toISOString(),
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'UPDATE_USER_STATUS',
          targetPath: `users/${targetUid}`,
          summary: `Changed status of ${targetUid} to ${status}`,
        });
        return jsonResponse({ ok: true, status }, 200, corsOrigin);
      }

      const fraudMatch = path.match(/^\/api\/admin\/fraud\/([a-zA-Z0-9_-]+)\/resolve$/);
      if (fraudMatch && method === 'POST') {
        const alertId = fraudMatch[1];
        const { status } = (await request.json()) as { status: 'resolved' | 'dismissed' };
        if (status !== 'resolved' && status !== 'dismissed') {
          return jsonResponse({ ok: false, error: 'Invalid fraud resolution status.' }, 400, corsOrigin);
        }
        const alertDoc = await db.getDoc('fraud_alerts', alertId);
        if (!alertDoc) return jsonResponse({ ok: false, error: 'Fraud alert not found.' }, 404, corsOrigin);
        await db.setDoc('fraud_alerts', alertId, {
          ...alertDoc,
          status,
          resolvedAt: new Date().toISOString(),
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'RESOLVE_FRAUD_ALERT',
          targetPath: `fraud_alerts/${alertId}`,
          summary: `Marked alert ${alertId} as ${status}`,
        });
        return jsonResponse({ ok: true, status }, 200, corsOrigin);
      }

      if (path === '/api/admin/notifications' && method === 'POST') {
        const { userId, title, titleBn, body, bodyBn, type } = (await request.json()) as {
          userId: string;
          title: string;
          titleBn?: string;
          body: string;
          bodyBn?: string;
          type?: 'reward' | 'redemption' | 'system' | 'security';
        };
        if (!userId?.trim() || !title?.trim() || !body?.trim()) {
          return jsonResponse({ ok: false, error: 'userId, title, and body are required.' }, 400, corsOrigin);
        }
        const notificationId = `not_${Date.now()}`;
        const item = {
          notificationId,
          userId: userId.trim(),
          title: title.trim(),
          titleBn: (titleBn || title).trim(),
          body: body.trim(),
          bodyBn: (bodyBn || body).trim(),
          read: false,
          type: type && ['reward', 'redemption', 'system', 'security'].includes(type) ? type : 'system',
          createdAt: new Date().toISOString(),
        };
        await db.setDoc('notifications', notificationId, item);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'SEND_NOTIFICATION',
          targetPath: `notifications/${notificationId}`,
          summary: `Sent ${item.type} notification to ${item.userId}`,
        });
        return jsonResponse({ ok: true, notification: item }, 200, corsOrigin);
      }

      if (path === '/api/admin/seed' && method === 'POST') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before seeding catalog data.' },
            403,
            corsOrigin
          );
        }
        const payload = (await request.json().catch(() => ({}))) as {
          categories?: Array<Record<string, unknown>>;
          challenges?: Array<Record<string, unknown> & { correctIndex?: number }>;
          videos?: Array<Record<string, unknown>>;
          leaderboard?: Array<Record<string, unknown>>;
          settings?: Record<string, unknown>;
        };
        const nowIso = new Date().toISOString();

        for (const cat of payload.categories || []) {
          if (cat.id) await db.setDoc('quiz_categories', String(cat.id), cat);
        }
        for (const ch of payload.challenges || []) {
          if (ch.id) {
            const { correctIndex, ...pub } = ch;
            const pts = readPointsUnits(
              ch,
              'points_x100000',
              'points_x100',
              CONFIRMED_DEFAULTS_X100000.quizPointsPerCorrect_x100000
            );
            await db.setDoc('quiz_challenges', String(ch.id), { ...pub, points_x100000: pts });
            await db.setDoc('quiz_questions', String(ch.id), {
              questionId: String(ch.id),
              correctIndex: Number(correctIndex ?? 0),
              points_x100000: pts,
            });
          }
        }
        for (const vid of payload.videos || []) {
          if (vid.id) await db.setDoc('video_campaigns', String(vid.id), { ...vid, createdAt: nowIso });
        }
        if (Array.isArray(payload.leaderboard)) {
          await db.setDoc('leaderboards', 'weekly', {
            period: 'weekly',
            entries: payload.leaderboard,
            updatedAt: nowIso,
          });
        }
        await db.setDoc('app_settings', 'global', {
          ...CONFIRMED_DEFAULTS_X100000,
          ...(payload.settings || {}),
          economyVersion: 3,
          conversionRateBdtPer100Pts: CONFIRMED_DEFAULTS_X100000.conversionRateBdtPer100Pts,
          conversionRateV2: true,
          precisionVersion: 2,
          updatedAt: nowIso,
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'SEED_CATALOG',
          targetPath: 'app_settings/global',
          summary: 'Seeded initial Cloudflare D1 catalog and points_x100000 economy v3 via Workers',
        });
        return jsonResponse({ ok: true, message: 'Catalog seeded in Cloudflare D1 via Workers.' }, 200, corsOrigin);
      }

      // Live TV Single-Owner Admin Routes
      if (path === '/api/admin/tv/overview' && method === 'GET') {
        const overview = await getAdminTvOverview(db);
        return jsonResponse({ ok: true, ...overview }, 200, corsOrigin);
      }

      if (path === '/api/admin/tv/channels' && method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const channel = await upsertAdminTvChannel(db, body);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'CREATE_TV_CHANNEL',
          targetPath: `tvChannels/${channel.id}`,
          summary: `Saved Live TV channel ${channel.name} (${channel.permissionStatus}, active=${channel.isActive})`,
        });
        return jsonResponse({ ok: true, channel }, 200, corsOrigin);
      }

      const adminTvChannelMatch = path.match(/^\/api\/admin\/tv\/channels\/([a-zA-Z0-9_-]+)$/);
      if (adminTvChannelMatch && method === 'PUT') {
        const channelId = adminTvChannelMatch[1];
        const existing = await db.getDoc('tvChannels', channelId);
        if (!existing) {
          return jsonResponse({ ok: false, error: 'TV_CHANNEL_NOT_FOUND' }, 404, corsOrigin);
        }
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const channel = await upsertAdminTvChannel(db, { ...body, id: channelId });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'UPDATE_TV_CHANNEL',
          targetPath: `tvChannels/${channelId}`,
          summary: `Updated Live TV channel ${channel.name} (${channel.permissionStatus}, active=${channel.isActive})`,
        });
        return jsonResponse({ ok: true, channel }, 200, corsOrigin);
      }

      if (adminTvChannelMatch && method === 'DELETE') {
        const channelId = adminTvChannelMatch[1];
        const existing = await db.getDoc('tvChannels', channelId);
        if (!existing) {
          return jsonResponse({ ok: false, error: 'TV_CHANNEL_NOT_FOUND' }, 404, corsOrigin);
        }
        await db.deleteDoc('tvChannels', channelId);
        invalidateLiveTvCache(db);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'DELETE_TV_CHANNEL',
          targetPath: `tvChannels/${channelId}`,
          summary: `Deleted Live TV channel ${existing.name || channelId}`,
        });
        return jsonResponse({ ok: true, channelId }, 200, corsOrigin);
      }

      const adminTvVerifyMatch = path.match(/^\/api\/admin\/tv\/channels\/([a-zA-Z0-9_-]+)\/verify$/);
      if (adminTvVerifyMatch && method === 'POST') {
        const channelId = adminTvVerifyMatch[1];
        const verification = await verifyChannelOfficialSource(db, channelId);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'VERIFY_TV_CHANNEL_SOURCE',
          targetPath: `tvChannels/${channelId}`,
          summary: verification.note,
        });
        return jsonResponse({ ok: true, ...verification }, 200, corsOrigin);
      }

      if ((path === '/api/admin/tv/settings' || path === '/api/admin/tv/reward-settings') && method === 'PUT') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before updating Live TV settings.' },
            403,
            corsOrigin
          );
        }
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const settings = await updateTvGlobalSettings(db, body);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: path === '/api/admin/tv/reward-settings' ? 'UPDATE_TV_REWARD_SETTINGS' : 'UPDATE_TV_SETTINGS',
          targetPath: 'tvSettings/global',
          summary: `Updated Live TV settings (enabled=${settings.enabled}, rewardEnabled=${settings.rewardEnabled}, dailyLimit=${settings.dailyActiveLimitMinutes}m)`,
        });
        return jsonResponse({ ok: true, settings }, 200, corsOrigin);
      }

      if (path === '/api/admin/tv/advertisements' && method === 'PUT') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before updating Live TV ads.' },
            403,
            corsOrigin
          );
        }
        const body = (await request.json().catch(() => ({}))) as {
          advertisements?: Array<Record<string, unknown>>;
        };
        const items = Array.isArray(body.advertisements)
          ? body.advertisements
          : body && typeof body === 'object' && 'placementId' in body
            ? [body as Record<string, unknown>]
            : [];
        if (items.length === 0) {
          return jsonResponse({ ok: false, error: 'INVALID_TV_AD_PAYLOAD' }, 400, corsOrigin);
        }
        const advertisements = await updateTvAdvertisements(db, items);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'UPDATE_TV_ADVERTISEMENTS',
          targetPath: 'tvAdvertisements',
          summary: `Updated ${items.length} Live TV advertisement placement(s)`,
        });
        return jsonResponse({ ok: true, advertisements }, 200, corsOrigin);
      }
    }

    return jsonResponse({ ok: false, error: 'Route not found.' }, 404, corsOrigin);
  } catch (err) {
    if (err instanceof ConfigMissingError) {
      return jsonResponse(
        {
          ok: false,
          error: 'config_missing',
          missing: err.missing,
        },
        err.httpStatus,
        corsOrigin
      );
    }
    const message = err instanceof Error ? err.message : 'Internal server error.';
    const status =
      message === 'TV_CHANNEL_NOT_FOUND' ||
      message === 'TV_SESSION_NOT_FOUND' ||
      message === 'RECHARGE_NOT_FOUND' ||
      message === 'WITHDRAWAL_NOT_FOUND'
        ? 404
        : message === 'ALREADY_PROCESSED' ||
            message === 'DUPLICATE_RECHARGE_REQUEST' ||
            message === 'DUPLICATE_WITHDRAWAL_REQUEST'
          ? 409
          : message === 'ACCOUNT_SUSPENDED' || message === 'FORBIDDEN'
            ? 403
            : message === 'INSUFFICIENT_POINTS' ||
                message === 'ALREADY_EXISTS' ||
                message === 'ALREADY_CHECKED_IN' ||
                message === 'DUPLICATE_QUIZ_ATTEMPT' ||
                message === 'DAILY_QUIZ_LIMIT_REACHED' ||
                message === 'DAILY_AD_LIMIT_REACHED' ||
                message === 'QUIZ_TIME_EXPIRED' ||
                message === 'QUESTION_NOT_FOUND' ||
                message === 'TV_SESSION_ENDED' ||
                message === 'STALE_TV_SESSION_EVENT' ||
                message === 'RECHARGE_DISABLED' ||
                message === 'UNSUPPORTED_OPERATOR' ||
                message === 'INVALID_PHONE_NUMBER' ||
                message === 'INVALID_RECHARGE_AMOUNT' ||
                message === 'MIN_RECHARGE_NOT_MET' ||
                message === 'INVALID_REDEMPTION_STATUS' ||
                message === 'WITHDRAWAL_DISABLED' ||
                message === 'WITHDRAWAL_METHOD_UNAVAILABLE' ||
                message === 'INVALID_ACCOUNT_NUMBER' ||
                message === 'INVALID_WITHDRAWAL_AMOUNT' ||
                message === 'MIN_WITHDRAWAL_NOT_MET' ||
                message === 'INVALID_WITHDRAWAL_STATUS' ||
                message === 'INVALID_REFERRAL_CODE' ||
                message === 'REFERRAL_CODE_NOT_FOUND' ||
                message === 'REFERRAL_ALREADY_BOUND' ||
                message === 'SELF_REFERRAL_NOT_ALLOWED' ||
                message === 'REFERRAL_LOOP_DETECTED' ||
                message === 'INVALID_SOCIAL_URL' ||
                message === 'INVALID_YOUTUBE_ID' ||
                message === 'UNSUPPORTED_SOCIAL_URL' ||
                message === 'DUPLICATE_SOCIAL_VIDEO' ||
                message === 'VIEW_REGRESSION_DETECTED' ||
                message === 'CAMPAIGN_DISABLED' ||
                message === 'UNAUTHORIZED_IPTV_PLAYLIST_REJECTED' ||
                message === 'MISSING_TV_AUTHORIZED_STREAM_URL' ||
                message.startsWith('INVALID_TV_') ||
                message.startsWith('INVALID_SETTING_')
              ? 400
              : 500;
    return jsonResponse({ ok: false, error: message }, status, corsOrigin);
  }
}
