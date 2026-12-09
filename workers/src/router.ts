import { verifyFirebaseIdToken, VerifiedFirebaseToken } from './security/firebaseJwt';
import { checkRateLimit } from './security/rateLimit';
import { verifyTurnstileToken } from './security/turnstile';
import { FirestoreRestClient, FirestoreStore, WorkersEnv } from './repositories/firestoreRest';
import {
  bdtToRequiredPointsX100000,
  applyAtomicWalletLedger,
  CONFIRMED_DEFAULTS_X100000,
  evaluateReferralQualification,
  formatX100000,
  getDhakaDate,
  getGlobalSettings,
  getRewardVideoStatus,
  getSocialVideoFeed,
  normalizeTransactionToV2,
  normalizeWalletToV2,
  preflightRewardVideoSession,
  processDailyCheckin,
  processGuestQuizCheck,
  processQuizSubmission,
  processRewardVideoCallback,
  processSocialSync,
  readPointsUnits,
  registerReferralLink,
  submitSocialVideo,
} from './services/rewardEngine';
import {
  DEFAULT_GAME_SETTINGS,
  DEFAULT_GAMES_CATALOG,
  getBusStandProgress,
  getGamesCatalog,
  getGameSettings,
  getGamesSummary,
  processGameSlice,
  saveBusStandLevelCompletion,
  startGameSession,
} from './services/gamesEngine';
import {
  getAdminTvOverview,
  getPublicLiveTvBundle,
  getPublicTvChannelById,
  invalidateLiveTvCache,
  recordTvPlaybackEvent,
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
  db: FirestoreStore,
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

export async function handleApiRequest(
  request: Request,
  env: WorkersEnv,
  injectedDb?: FirestoreStore
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const corsOrigin = getAllowedCorsOrigin(request, env);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(corsOrigin) });
  }

  // Health probe
  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true, runtime: 'cloudflare-workers', plan: 'firebase-spark' }, 200, corsOrigin);
  }

  const db: FirestoreStore = injectedDb || new FirestoreRestClient(env);

  // Public leaderboard, videos, quiz catalog, games list, and entertainment-only guest quiz check (Zero PII, Zero Points)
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
    const [categories, rawChallenges] = await Promise.all([
      db.queryActive('quiz_categories', 20),
      db.queryActive('quiz_challenges', 100),
    ]);
    const challenges = rawChallenges.map((c) => ({
      ...c,
      points_x100000: readPointsUnits(c, 'points_x100000', 'points_x100', 5000),
    }));
    return jsonResponse({ ok: true, categories, challenges }, 200, corsOrigin);
  }

  if (path === '/api/games/list' && method === 'GET') {
    const [games, settings] = await Promise.all([getGamesCatalog(db), getGameSettings(db)]);
    return jsonResponse({ ok: true, games, settings }, 200, corsOrigin);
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

  // All remaining /api/* routes strictly require a verified Firebase ID Token (Guests blocked with 401)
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
    // 1. Auth Profile Initialization
    if (path === '/api/auth/profile' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { referralCode?: string };
      const existing = await db.getDoc('users', authUser.uid);
      const nowIso = new Date().toISOString();
      if (!existing) {
        const refCode = `CP${authUser.uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6).padEnd(6, 'X')}`;
        await db.setDoc('users', authUser.uid, {
          uid: authUser.uid,
          displayName: authUser.name || authUser.email?.split('@')[0] || 'Member',
          email: authUser.email || '',
          language: 'en',
          referralCode: refCode,
          status: 'active',
          role: 'user',
          emailVerified: authUser.emailVerified,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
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
        } catch {
          // Non-fatal on profile sync if referral was already bound or invalid
        }
      }
      return jsonResponse({ ok: true, uid: authUser.uid, wallet: normalizedWallet }, 200, corsOrigin);
    }

    // 2. Dashboard Summary
    if (path === '/api/dashboard' && method === 'GET') {
      const [rawWallet, rawTransactions, checkins, settings, adStatus, gamesSummary] = await Promise.all([
        db.getDoc('wallets', authUser.uid),
        db.queryByUser('wallet_transactions', 'userId', authUser.uid, 15),
        db.queryByUser('daily_checkins', 'userId', authUser.uid, 7),
        getGlobalSettings(db),
        getRewardVideoStatus(db, env, authUser.uid),
        getGamesSummary(db, authUser.uid),
      ]);
      const wallet = rawWallet ? normalizeWalletToV2(rawWallet, authUser.uid, getDhakaDate()) : null;
      const transactions = rawTransactions.map(normalizeTransactionToV2);
      return jsonResponse(
        { ok: true, wallet, transactions, checkins, settings, adStatus, gamesSummary },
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
          message: `Day ${result.streakCount} check-in complete! +${formatX100000(result.rewardPoints_x100000)} points.`,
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

    // 8B. Games Session Lifecycle, Verification & Rewards Summary
    if (path === '/api/games/session/start' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { gameId?: string };
      if (!body.gameId) {
        return jsonResponse({ ok: false, error: 'Missing gameId.' }, 400, corsOrigin);
      }
      const res = await startGameSession(db, authUser.uid, { gameId: body.gameId });
      return jsonResponse({ ok: true, ...res }, 200, corsOrigin);
    }

    if (
      (path === '/api/games/session/event' ||
        path === '/api/games/session/heartbeat' ||
        path === '/api/games/session/pause' ||
        path === '/api/games/session/resume' ||
        path === '/api/games/session/end') &&
      method === 'POST'
    ) {
      const body = (await request.json().catch(() => ({}))) as {
        sessionId?: string;
        sequence?: number;
        idempotencyKey?: string;
        eventType?: 'move' | 'new_game' | 'win' | 'game_over' | 'heartbeat' | 'pause' | 'resume' | 'end';
        boardChanged?: boolean;
        scoreDelta?: number;
        score?: number;
        isVisible?: boolean;
        isFocused?: boolean;
        isPaused?: boolean;
        isGameOver?: boolean;
        isShowingAd?: boolean;
      };

      if (!body.sessionId || typeof body.sequence !== 'number') {
        return jsonResponse({ ok: false, error: 'Invalid game session payload.' }, 400, corsOrigin);
      }

      const defaultEventType =
        path === '/api/games/session/heartbeat'
          ? 'heartbeat'
          : path === '/api/games/session/pause'
            ? 'pause'
            : path === '/api/games/session/resume'
              ? 'resume'
              : path === '/api/games/session/end'
                ? 'end'
                : body.eventType || 'move';

      const res = await processGameSlice(db, authUser.uid, {
        sessionId: body.sessionId,
        sequence: body.sequence,
        idempotencyKey: body.idempotencyKey,
        eventType: defaultEventType,
        boardChanged: Boolean(body.boardChanged),
        scoreDelta: Number(body.scoreDelta ?? 0),
        score: Number(body.score ?? 0),
        isVisible: body.isVisible !== false,
        isFocused: body.isFocused !== false,
        isPaused: Boolean(body.isPaused) || path === '/api/games/session/pause',
        isGameOver: Boolean(body.isGameOver),
        isShowingAd: Boolean(body.isShowingAd),
      });

      return jsonResponse({ ok: true, ...res }, 200, corsOrigin);
    }

    if (path === '/api/games/rewards/summary' && method === 'GET') {
      const summary = await getGamesSummary(db, authUser.uid);
      return jsonResponse({ ok: true, ...summary }, 200, corsOrigin);
    }

    if (path === '/api/games/rewards/history' && method === 'GET') {
      const limit = Math.min(50, Math.max(5, Number(url.searchParams.get('limit') || 25)));
      const [ledger, sessions] = await Promise.all([
        db.queryByUser('game_reward_ledger', 'userId', authUser.uid, limit),
        db.queryByUser('game_sessions', 'userId', authUser.uid, limit),
      ]);
      return jsonResponse({ ok: true, ledger, sessions }, 200, corsOrigin);
    }

    if (path === '/api/games/bus-stand/progress' && method === 'GET') {
      const progress = await getBusStandProgress(db, authUser.uid);
      return jsonResponse({ ok: true, progress }, 200, corsOrigin);
    }

    if (path === '/api/games/bus-stand/progress/complete' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        level?: number;
        moves?: number;
        stars?: number;
        score?: number;
      };
      const progress = await saveBusStandLevelCompletion(db, authUser.uid, {
        level: Number(body.level),
        moves: Number(body.moves),
        stars: Number(body.stars),
        score: Number(body.score ?? 0),
      });
      return jsonResponse({ ok: true, progress }, 200, corsOrigin);
    }

    // 9. Rewards Catalog & Redemptions
    if (path === '/api/rewards' && method === 'GET') {
      const settings = await getGlobalSettings(db);
      return jsonResponse({ ok: true, settings }, 200, corsOrigin);
    }

    if (path === '/api/redemptions' && method === 'GET') {
      const [recharges, giftRedemptions] = await Promise.all([
        db.queryByUser('recharge_requests', 'userId', authUser.uid, 20),
        db.queryByUser('gift_card_redemptions', 'userId', authUser.uid, 20),
      ]);
      return jsonResponse({ ok: true, recharges, giftRedemptions }, 200, corsOrigin);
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

      const body = (await request.json()) as {
        kind: 'recharge' | 'gift_card';
        operator?: string;
        phoneNumber?: string;
        amountBdt?: number;
        giftCardId?: string;
      };

      if (body.kind === 'recharge') {
        if (!body.operator || !['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'].includes(body.operator)) {
          return jsonResponse({ ok: false, error: 'Unsupported operator.' }, 400, corsOrigin);
        }
        if (!body.phoneNumber || !/^(\+?88)?01[3-9][0-9]{8}$/.test(body.phoneNumber)) {
          return jsonResponse({ ok: false, error: 'Invalid Bangladesh phone number.' }, 400, corsOrigin);
        }
        const amountBdt = Number(body.amountBdt || 0);
        if (amountBdt < 10 || amountBdt > 5000) {
          return jsonResponse({ ok: false, error: 'Invalid recharge amount.' }, 400, corsOrigin);
        }

        const settings = await getGlobalSettings(db);
        const pointsRequired_x100000 = bdtToRequiredPointsX100000(
          amountBdt,
          settings.conversionRateBdtPer100Pts
        );
        const requestId = `RCH_${authUser.uid.slice(0, 6)}_${Date.now()}`;

        await applyAtomicWalletLedger(db, {
          userId: authUser.uid,
          type: 'REDEMPTION',
          pointsDelta_x100000: -pointsRequired_x100000,
          pendingDelta_x100000: pointsRequired_x100000,
          source: 'mobile_recharge',
          referenceId: requestId,
          idempotencyKey: `rch_${requestId}`,
          description: `${body.operator} ${amountBdt} BDT recharge (${body.phoneNumber})`,
          status: 'pending',
          metadata: {
            kind: 'recharge',
            operator: body.operator,
            phoneNumber: body.phoneNumber,
            amountBdt,
          },
          extraWrites: [
            {
              collection: 'recharge_requests',
              docId: requestId,
              mustNotExist: true,
              data: {
                requestId,
                userId: authUser.uid,
                operator: body.operator,
                phoneNumber: body.phoneNumber,
                amountBdt,
                pointsRequired_x100000,
                status: 'pending',
                createdAt: new Date().toISOString(),
              },
            },
          ],
        });

        return jsonResponse({ ok: true, requestId, message: 'Recharge request submitted as Pending.' }, 200, corsOrigin);
      }

      if (body.kind === 'gift_card' && body.giftCardId) {
        const card = await db.getDoc('gift_cards', body.giftCardId);
        if (!card || !card.active || Number(card.stockCount ?? 0) <= 0) {
          return jsonResponse({ ok: false, error: 'Gift card unavailable or out of stock.' }, 400, corsOrigin);
        }
        const pointsRequired_x100000 = readPointsUnits(
          card,
          'pointsRequired_x100000',
          'pointsRequired_x100'
        );
        const redemptionId = `GCR_${authUser.uid.slice(0, 6)}_${Date.now()}`;

        await applyAtomicWalletLedger(db, {
          userId: authUser.uid,
          type: 'REDEMPTION',
          pointsDelta_x100000: -pointsRequired_x100000,
          pendingDelta_x100000: pointsRequired_x100000,
          source: 'gift_card_redemption',
          referenceId: redemptionId,
          idempotencyKey: `gcr_${redemptionId}`,
          description: `${card.title} (${card.valueLabel})`,
          status: 'pending',
          metadata: {
            kind: 'gift_card',
            giftCardId: body.giftCardId,
            title: card.title,
            valueLabel: card.valueLabel,
          },
          extraWrites: [
            {
              collection: 'gift_cards',
              docId: body.giftCardId,
              data: {
                ...card,
                pointsRequired_x100000,
                stockCount: Number(card.stockCount) - 1,
              },
            },
            {
              collection: 'gift_card_redemptions',
              docId: redemptionId,
              mustNotExist: true,
              data: {
                redemptionId,
                userId: authUser.uid,
                giftCardId: body.giftCardId,
                title: card.title,
                valueLabel: card.valueLabel,
                pointsRequired_x100000,
                status: 'pending',
                createdAt: new Date().toISOString(),
              },
            },
          ],
        });

        return jsonResponse(
          { ok: true, redemptionId, message: 'Gift card order queued for supplier fulfillment.' },
          200,
          corsOrigin
        );
      }

      return jsonResponse({ ok: false, error: 'Invalid redemption payload.' }, 400, corsOrigin);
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
          { ok: false, error: 'Admin access is not configured on the server.' },
          403,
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
        const [users, recharges, giftCards, giftRedemptions, campaigns, auditLogs, notifications] =
          await Promise.all([
            db.listCollection('users', 100),
            db.listCollection('recharge_requests', 100),
            db.listCollection('gift_cards', 50),
            db.listCollection('gift_card_redemptions', 100),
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
            giftCards: giftCards.map((g) => ({
              ...g,
              pointsRequired_x100000: readPointsUnits(g, 'pointsRequired_x100000', 'pointsRequired_x100'),
            })),
            giftRedemptions: giftRedemptions.map((g) => ({
              ...g,
              pointsRequired_x100000: readPointsUnits(g, 'pointsRequired_x100000', 'pointsRequired_x100'),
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
        const [transactions, quizAttempts, adRecords, referrals, socialSubmissions, socialSnapshots, fraudAlerts] =
          await Promise.all([
            db.listCollection('wallet_transactions', 200),
            db.listCollection('quiz_attempts', 100),
            db.listCollection('ad_reward_records', 100),
            db.listCollection('referrals', 100),
            db.listCollection('social_video_submissions', 100),
            db.listCollection('social_view_snapshots', 100),
            db.listCollection('fraud_alerts', 100),
          ]);

        const normalizedTransactions = transactions.map(normalizeTransactionToV2);
        const breakdown_x100000: Record<string, number> = {
          QUIZ_REWARD: 0,
          REWARD_VIDEO: 0,
          REFERRAL_REWARD: 0,
          SOCIAL_VIDEO_REWARD: 0,
          DAILY_CHECKIN: 0,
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
          },
          200,
          corsOrigin
        );
      }

      if (path === '/api/admin/games/overview' && method === 'GET') {
        const [settings, catalog, sessions, ledger] = await Promise.all([
          getGameSettings(db),
          getGamesCatalog(db),
          db.queryPaginatedDesc('game_sessions', 'startedAt', 50),
          db.queryPaginatedDesc('game_reward_ledger', 'createdAt', 50),
        ]);
        return jsonResponse({ ok: true, settings, catalog, sessions, ledger }, 200, corsOrigin);
      }

      if (path === '/api/admin/games/settings' && method === 'POST') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before updating Games settings.' },
            403,
            corsOrigin
          );
        }
        const body = (await request.json()) as Record<string, unknown>;
        const current = await getGameSettings(db);
        const rewardPerActiveMinute_x100000 = validateAdminIntegerSetting(
          body.rewardPerActiveMinute_x100000 ?? current.rewardPerActiveMinute_x100000,
          100,
          1000000,
          'rewardPerActiveMinute_x100000'
        );
        const dailyActiveLimitMinutes = validateAdminIntegerSetting(
          body.dailyActiveLimitMinutes ?? current.dailyActiveLimitMinutes,
          1,
          1440,
          'dailyActiveLimitMinutes'
        );
        const nextSettings = {
          rewardEnabled: typeof body.rewardEnabled === 'boolean' ? body.rewardEnabled : current.rewardEnabled,
          rewardPerActiveMinute_x100000,
          dailyActiveLimitMinutes,
          dailyActiveLimitSeconds: dailyActiveLimitMinutes * 60,
          dailyMaxPoints_x100000: dailyActiveLimitMinutes * rewardPerActiveMinute_x100000,
          advertisementEnabled:
            typeof body.advertisementEnabled === 'boolean'
              ? body.advertisementEnabled
              : current.advertisementEnabled,
          adProviderLabel: String(body.adProviderLabel || current.adProviderLabel),
          updatedAt: new Date().toISOString(),
        };

        await db.setDoc('game_settings', 'global', nextSettings);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'UPDATE_GAME_SETTINGS',
          targetPath: 'game_settings/global',
          summary: `Updated Games settings (${formatX100000(rewardPerActiveMinute_x100000)} pts/min, ${dailyActiveLimitMinutes} min/day, ads=${nextSettings.advertisementEnabled})`,
        });
        return jsonResponse({ ok: true, settings: nextSettings, message: 'Games settings updated.' }, 200, corsOrigin);
      }

      if (path === '/api/admin/games/catalog' && method === 'POST') {
        if (!isFreshAdminSession(authUser)) {
          return jsonResponse(
            { ok: false, error: 'REAUTH_REQUIRED', message: 'Please re-authenticate before editing the Games catalog.' },
            403,
            corsOrigin
          );
        }
        const payload = (await request.json()) as Record<string, unknown>;
        const gameId = String(payload.id || '').trim();
        if (!gameId || !/^[a-zA-Z0-9_-]{3,64}$/.test(gameId)) {
          return jsonResponse({ ok: false, error: 'Invalid game ID.' }, 400, corsOrigin);
        }
        const existingGame =
          (await db.getDoc('games', gameId)) ||
          DEFAULT_GAMES_CATALOG.find((g) => g.id === gameId) ||
          null;
        const updatedGame = {
          ...(existingGame || {}),
          id: gameId,
          slug: String(payload.slug ?? existingGame?.slug ?? gameId),
          title: String(payload.title ?? existingGame?.title ?? gameId),
          titleBn: String(payload.titleBn ?? existingGame?.titleBn ?? payload.title ?? gameId),
          category: String(payload.category ?? existingGame?.category ?? 'Arcade'),
          categoryBn: String(payload.categoryBn ?? existingGame?.categoryBn ?? 'আর্কেড'),
          description: String(payload.description ?? existingGame?.description ?? ''),
          descriptionBn: String(payload.descriptionBn ?? existingGame?.descriptionBn ?? ''),
          thumbnailUrl: String(payload.thumbnailUrl ?? existingGame?.thumbnailUrl ?? ''),
          status: payload.status === 'playable' ? 'playable' : existingGame?.status === 'playable' && payload.status === undefined ? 'playable' : 'coming_soon',
          active: typeof payload.active === 'boolean' ? payload.active : existingGame?.active ?? true,
          sortOrder: Number(payload.sortOrder ?? existingGame?.sortOrder ?? 10),
        };
        await db.setDoc('games', gameId, updatedGame);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'UPSERT_GAME_CATALOG',
          targetPath: `games/${gameId}`,
          summary: `Updated game ${updatedGame.title} (status=${updatedGame.status}, active=${updatedGame.active})`,
        });
        return jsonResponse({ ok: true, game: updatedGame }, 200, corsOrigin);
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

        const validated = {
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
            100000,
            50000000,
            'checkinDailyPoints_x100000'
          ),
          checkinWeeklyBonus_x100000: validateAdminIntegerSetting(
            body.checkinWeeklyBonus_x100000 ?? current.checkinWeeklyBonus_x100000,
            0,
            200000000,
            'checkinWeeklyBonus_x100000'
          ),
          checkinMonthlyBonus_x100000: validateAdminIntegerSetting(
            body.checkinMonthlyBonus_x100000 ?? current.checkinMonthlyBonus_x100000,
            0,
            500000000,
            'checkinMonthlyBonus_x100000'
          ),
          minRedemptionPoints_x100000: validateAdminIntegerSetting(
            body.minRedemptionPoints_x100000 ?? 20000000,
            100000,
            10000000000,
            'minRedemptionPoints_x100000'
          ),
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
            games: typeof toggles.games === 'boolean' ? toggles.games : current.campaignToggles.games,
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
          status: 'completed' | 'rejected';
          reference?: string;
          note?: string;
        };
        if (status !== 'completed' && status !== 'rejected') {
          return jsonResponse({ ok: false, error: 'Invalid status.' }, 400, corsOrigin);
        }
        const rDoc = await db.getDoc('recharge_requests', reqId);
        if (!rDoc) return jsonResponse({ ok: false, error: 'Recharge request not found.' }, 404, corsOrigin);
        if (rDoc.status !== 'pending') {
          return jsonResponse({ ok: false, error: 'Recharge request has already been processed.' }, 409, corsOrigin);
        }

        const targetUid = String(rDoc.userId || '');
        const pts_x100000 = readPointsUnits(rDoc, 'pointsRequired_x100000', 'pointsRequired_x100');
        const nowIso = new Date().toISOString();
        const rawWallet = targetUid ? await db.getDoc('wallets', targetUid) : null;
        const wallet = rawWallet ? normalizeWalletToV2(rawWallet, targetUid, getDhakaDate()) : null;
        const writes: Array<{ collection: string; docId: string; data: Record<string, unknown> }> = [
          {
            collection: 'recharge_requests',
            docId: reqId,
            data: {
              ...rDoc,
              pointsRequired_x100000: pts_x100000,
              status,
              providerReference: reference || `MAN-${Date.now().toString().slice(-5)}`,
              adminNote: note || '',
              processedAt: nowIso,
            },
          },
        ];

        if (wallet && targetUid && pts_x100000 > 0) {
          writes.push({
            collection: 'wallets',
            docId: targetUid,
            data: {
              ...wallet,
              pendingPoints_x100000: Math.max(0, Number(wallet.pendingPoints_x100000 ?? 0) - pts_x100000),
              redeemedPoints_x100000:
                status === 'completed'
                  ? Number(wallet.redeemedPoints_x100000 ?? 0) + pts_x100000
                  : Number(wallet.redeemedPoints_x100000 ?? 0),
              availablePoints_x100000:
                status === 'rejected'
                  ? Number(wallet.availablePoints_x100000 ?? 0) + pts_x100000
                  : Number(wallet.availablePoints_x100000 ?? 0),
              precisionVersion: 2,
              updatedAt: nowIso,
            },
          });
        }

        await db.commitAtomic(writes);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: status === 'completed' ? 'FULFILL_RECHARGE' : 'REJECT_RECHARGE',
          targetPath: `recharge_requests/${reqId}`,
          summary: `Marked recharge ${reqId} as ${status}`,
        });
        return jsonResponse({ ok: true, status }, 200, corsOrigin);
      }

      const giftCardMatch = path.match(/^\/api\/admin\/gift-cards\/([a-zA-Z0-9_-]+)$/);
      if (giftCardMatch && method === 'POST') {
        const giftCardId = giftCardMatch[1];
        const { stockCount, pointsRequired_x100000, active } = (await request.json()) as {
          stockCount: number;
          pointsRequired_x100000: number;
          active: boolean;
        };
        const existingCard = await db.getDoc('gift_cards', giftCardId);
        if (!existingCard) {
          return jsonResponse({ ok: false, error: 'Gift card not found.' }, 404, corsOrigin);
        }
        const safeStock = validateAdminIntegerSetting(stockCount, 0, 100000, 'stockCount');
        const safePts = validateAdminIntegerSetting(pointsRequired_x100000, 100000, 10000000000, 'pointsRequired_x100000');
        await db.setDoc('gift_cards', giftCardId, {
          ...existingCard,
          stockCount: safeStock,
          pointsRequired_x100000: safePts,
          active: Boolean(active),
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'UPDATE_GIFT_CARD',
          targetPath: `gift_cards/${giftCardId}`,
          summary: `Updated stock=${safeStock}, required=${formatX100000(safePts)} pts, active=${Boolean(active)}`,
        });
        return jsonResponse({ ok: true }, 200, corsOrigin);
      }

      const giftRedemptionMatch = path.match(/^\/api\/admin\/gift-redemptions\/([a-zA-Z0-9_-]+)\/process$/);
      if (giftRedemptionMatch && method === 'POST') {
        const redemptionId = giftRedemptionMatch[1];
        const { status, reference } = (await request.json()) as {
          status: 'fulfilled' | 'rejected';
          reference?: string;
        };
        if (status !== 'fulfilled' && status !== 'rejected') {
          return jsonResponse({ ok: false, error: 'Invalid status.' }, 400, corsOrigin);
        }
        const gDoc = await db.getDoc('gift_card_redemptions', redemptionId);
        if (!gDoc) return jsonResponse({ ok: false, error: 'Gift redemption not found.' }, 404, corsOrigin);
        if (gDoc.status !== 'pending') {
          return jsonResponse({ ok: false, error: 'Gift redemption already processed.' }, 409, corsOrigin);
        }
        const nowIso = new Date().toISOString();
        const targetUid = String(gDoc.userId || '');
        const pts_x100000 = readPointsUnits(gDoc, 'pointsRequired_x100000', 'pointsRequired_x100');
        const rawWallet = targetUid ? await db.getDoc('wallets', targetUid) : null;
        const wallet = rawWallet ? normalizeWalletToV2(rawWallet, targetUid, getDhakaDate()) : null;
        const writes: Array<{ collection: string; docId: string; data: Record<string, unknown> }> = [
          {
            collection: 'gift_card_redemptions',
            docId: redemptionId,
            data: {
              ...gDoc,
              pointsRequired_x100000: pts_x100000,
              status,
              deliveryReference: reference || `SUP-${Date.now().toString().slice(-5)}`,
              fulfilledAt: nowIso,
            },
          },
        ];
        if (wallet && targetUid && pts_x100000 > 0) {
          writes.push({
            collection: 'wallets',
            docId: targetUid,
            data: {
              ...wallet,
              pendingPoints_x100000: Math.max(0, Number(wallet.pendingPoints_x100000 ?? 0) - pts_x100000),
              redeemedPoints_x100000:
                status === 'fulfilled'
                  ? Number(wallet.redeemedPoints_x100000 ?? 0) + pts_x100000
                  : Number(wallet.redeemedPoints_x100000 ?? 0),
              availablePoints_x100000:
                status === 'rejected'
                  ? Number(wallet.availablePoints_x100000 ?? 0) + pts_x100000
                  : Number(wallet.availablePoints_x100000 ?? 0),
              precisionVersion: 2,
              updatedAt: nowIso,
            },
          });
        }
        await db.commitAtomic(writes);
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: status === 'fulfilled' ? 'FULFILL_GIFT_CARD' : 'REJECT_GIFT_CARD',
          targetPath: `gift_card_redemptions/${redemptionId}`,
          summary: `Marked gift redemption ${redemptionId} as ${status}`,
        });
        return jsonResponse({ ok: true, status }, 200, corsOrigin);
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
          giftCards?: Array<Record<string, unknown>>;
          videos?: Array<Record<string, unknown>>;
          games?: Array<Record<string, unknown>>;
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
        for (const gc of payload.giftCards || []) {
          if (gc.id) await db.setDoc('gift_cards', String(gc.id), gc);
        }
        for (const vid of payload.videos || []) {
          if (vid.id) await db.setDoc('video_campaigns', String(vid.id), { ...vid, createdAt: nowIso });
        }
        const gamesToSeed = Array.isArray(payload.games) && payload.games.length > 0 ? payload.games : DEFAULT_GAMES_CATALOG;
        for (const g of gamesToSeed) {
          if (g.id) await db.setDoc('games', String(g.id), g);
        }
        await db.setDoc('game_settings', 'global', {
          ...DEFAULT_GAME_SETTINGS,
          updatedAt: nowIso,
        });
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
          conversionRateBdtPer100Pts: CONFIRMED_DEFAULTS_X100000.conversionRateBdtPer100Pts,
          conversionRateV2: true,
          precisionVersion: 2,
          updatedAt: nowIso,
        });
        await writeAdminAuditLog(db, {
          adminUid: authUser.uid,
          action: 'SEED_CATALOG',
          targetPath: 'app_settings/global',
          summary: 'Seeded initial Firestore catalog, Games catalog, and points_x100000 precision via Workers',
        });
        return jsonResponse({ ok: true, message: 'Firestore catalog seeded via Workers.' }, 200, corsOrigin);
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

      if (path === '/api/admin/tv/settings' && method === 'PUT') {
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
          action: 'UPDATE_TV_SETTINGS',
          targetPath: 'tvSettings/global',
          summary: `Updated Live TV settings (enabled=${settings.enabled}, maintenance=${settings.maintenanceMode})`,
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
    const message = err instanceof Error ? err.message : 'Internal server error.';
    const status =
      message === 'INSUFFICIENT_POINTS' ||
      message === 'ALREADY_EXISTS' ||
      message === 'ALREADY_CHECKED_IN' ||
      message === 'DUPLICATE_QUIZ_ATTEMPT' ||
      message === 'DAILY_QUIZ_LIMIT_REACHED' ||
      message === 'DAILY_AD_LIMIT_REACHED' ||
      message === 'QUIZ_TIME_EXPIRED' ||
      message === 'QUESTION_NOT_FOUND' ||
      message === 'GAME_NOT_FOUND' ||
      message === 'GAME_NOT_PLAYABLE' ||
      message === 'GAME_SESSION_NOT_FOUND' ||
      message === 'GAME_SESSION_ENDED' ||
      message === 'STALE_GAME_EVENT' ||
      message === 'INVALID_PUZZLE_LEVEL' ||
      message === 'INVALID_PUZZLE_PAYLOAD' ||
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
      message === 'TV_CHANNEL_NOT_FOUND' ||
      message.startsWith('INVALID_TV_') ||
      message.startsWith('INVALID_SETTING_')
        ? message === 'TV_CHANNEL_NOT_FOUND'
          ? 404
          : 400
        : message === 'ACCOUNT_SUSPENDED' || message === 'FORBIDDEN' || message === 'LOCKED_PUZZLE_LEVEL'
          ? 403
          : 500;
    return jsonResponse({ ok: false, error: message }, status, corsOrigin);
  }
}
