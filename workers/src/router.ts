import { verifyFirebaseIdToken, VerifiedFirebaseToken } from './security/firebaseJwt';
import { checkRateLimit } from './security/rateLimit';
import { verifyTurnstileToken } from './security/turnstile';
import { FirestoreRestClient, WorkersEnv } from './repositories/firestoreRest';
import {
  applyAtomicWalletLedger,
  getDhakaDate,
  processDailyCheckin,
  processQuizSubmission,
  processSocialSync,
} from './services/rewardEngine';

const ADMIN_BOOTSTRAP_EMAIL = 'shayedafride@gmail.com';

function jsonResponse(data: unknown, status = 200, corsOrigin?: string): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'X-Content-Type-Options': 'nosniff',
  };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, X-Turnstile-Token';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, DELETE, OPTIONS';
    headers['Vary'] = 'Origin';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function getAllowedCorsOrigin(request: Request, env: WorkersEnv): string | undefined {
  const origin = request.headers.get('Origin');
  if (!origin) return undefined;
  const allowlist = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowlist.includes(origin)) return origin;
  const reqOrigin = new URL(request.url).origin;
  if (origin === reqOrigin) return origin;
  return undefined;
}

async function isAdminUser(db: FirestoreRestClient, auth: VerifiedFirebaseToken): Promise<boolean> {
  if (auth.emailVerified && auth.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL) return true;
  if (!auth.emailVerified) return false;
  const adminDoc = await db.getDoc('admin_users', auth.uid);
  return Boolean(adminDoc);
}

export async function handleApiRequest(request: Request, env: WorkersEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const corsOrigin = getAllowedCorsOrigin(request, env);

  if (method === 'OPTIONS') {
    return jsonResponse({ ok: true }, 204, corsOrigin);
  }

  // Health probe
  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true, runtime: 'cloudflare-workers', plan: 'firebase-spark' }, 200, corsOrigin);
  }

  // Public leaderboard (no PII)
  const db = new FirestoreRestClient(env);
  if (path === '/api/leaderboard' && method === 'GET') {
    const lb = await db.getDoc('leaderboards', 'weekly');
    return jsonResponse({ ok: true, leaderboard: lb?.entries || [] }, 200, corsOrigin);
  }

  // All remaining /api/* routes require a verified Firebase ID Token
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ ok: false, error: 'Unauthorized: Missing Bearer token.' }, 401, corsOrigin);
  }

  let authUser: VerifiedFirebaseToken;
  try {
    authUser = await verifyFirebaseIdToken(authHeader.slice(7).trim(), env.FIREBASE_PROJECT_ID);
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : 'Invalid Firebase ID token.' },
      401,
      corsOrigin
    );
  }

  // Per-UID Rate Limiting
  const rateOk = checkRateLimit(`uid:${authUser.uid}`, 60, 60_000);
  if (!rateOk) {
    return jsonResponse({ ok: false, error: 'Rate limit exceeded. Try again shortly.' }, 429, corsOrigin);
  }

  try {
    // 1. Auth Profile Initialization
    if (path === '/api/auth/profile' && method === 'POST') {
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
      let wallet = await db.getDoc('wallets', authUser.uid);
      if (!wallet) {
        wallet = {
          uid: authUser.uid,
          availablePoints: 0,
          pendingPoints: 0,
          redeemedPoints: 0,
          lifetimeEarnedPoints: 0,
          todayEarnedPoints: 0,
          lastEarnedDate: getDhakaDate(),
          updatedAt: nowIso,
        };
        await db.setDoc('wallets', authUser.uid, wallet);
      }
      return jsonResponse({ ok: true, uid: authUser.uid, wallet }, 200, corsOrigin);
    }

    // 2. Dashboard Summary
    if (path === '/api/dashboard' && method === 'GET') {
      const [wallet, transactions, checkins] = await Promise.all([
        db.getDoc('wallets', authUser.uid),
        db.queryByUser('wallet_transactions', 'userId', authUser.uid, 10),
        db.queryByUser('daily_checkins', 'userId', authUser.uid, 7),
      ]);
      return jsonResponse({ ok: true, wallet, transactions, checkins }, 200, corsOrigin);
    }

    // 3. Wallet & Transactions
    if (path === '/api/wallet' && method === 'GET') {
      const wallet = await db.getDoc('wallets', authUser.uid);
      return jsonResponse({ ok: true, wallet }, 200, corsOrigin);
    }

    if (path === '/api/transactions' && method === 'GET') {
      const limitCount = Math.min(50, Math.max(5, Number(url.searchParams.get('limit') || 25)));
      const transactions = await db.queryByUser('wallet_transactions', 'userId', authUser.uid, limitCount);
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
            ? `Verified! +${result.pointsAwarded} points credited.`
            : 'Incorrect answer.',
        },
        200,
        corsOrigin
      );
    }

    // 5. Daily Check-in (Asia/Dhaka)
    if (path === '/api/checkin/claim' && method === 'POST') {
      const result = await processDailyCheckin(db, authUser.uid);
      return jsonResponse(
        {
          ok: true,
          ...result,
          message: `Day ${result.streakCount} check-in complete! +${result.rewardPoints} points.`,
        },
        200,
        corsOrigin
      );
    }

    // 6. Referral Overview & Qualification
    if (path === '/api/referral' && method === 'GET') {
      const referrals = await db.queryByUser('referrals', 'referrerUid', authUser.uid, 25);
      return jsonResponse({ ok: true, referrals }, 200, corsOrigin);
    }

    if (path === '/api/referral/claim' && method === 'POST') {
      const { referralCode } = (await request.json()) as { referralCode: string };
      if (!referralCode || referralCode.length < 4) {
        return jsonResponse({ ok: false, error: 'Invalid referral code.' }, 400, corsOrigin);
      }
      return jsonResponse(
        { ok: false, error: 'Referral qualification runs automatically once email verification and first activity complete.' },
        400,
        corsOrigin
      );
    }

    // 7. Social Video Submit, List & Sync
    if (path === '/api/social/submissions' && method === 'GET') {
      const submissions = await db.queryByUser('social_video_submissions', 'userId', authUser.uid, 25);
      return jsonResponse({ ok: true, submissions }, 200, corsOrigin);
    }

    if (path === '/api/social/sync' && method === 'POST') {
      const { submissionId } = (await request.json()) as { submissionId: string };
      const adminFlag = await isAdminUser(db, authUser);
      const res = await processSocialSync(db, env, submissionId, authUser.uid, adminFlag);
      return jsonResponse(res, 200, corsOrigin);
    }

    // 8. Rewards Catalog & Redemptions
    if (path === '/api/rewards' && method === 'GET') {
      const settings = await db.getDoc('app_settings', 'global');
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

        const settings = (await db.getDoc('app_settings', 'global')) || {};
        const rate = Number(settings.conversionRateBdtPer100Pts ?? 25);
        const pointsRequired = Math.ceil((amountBdt / rate) * 100);
        const requestId = `RCH_${authUser.uid.slice(0, 6)}_${Date.now()}`;

        await applyAtomicWalletLedger(db, {
          userId: authUser.uid,
          type: 'mobile_recharge',
          pointsDelta: -pointsRequired,
          pendingDelta: pointsRequired,
          referenceId: requestId,
          idempotencyKey: `rch_${requestId}`,
          description: `${body.operator} ${amountBdt} BDT recharge (${body.phoneNumber})`,
          status: 'pending',
        });

        await db.setDoc('recharge_requests', requestId, {
          requestId,
          userId: authUser.uid,
          operator: body.operator,
          phoneNumber: body.phoneNumber,
          amountBdt,
          pointsRequired,
          status: 'pending',
          createdAt: new Date().toISOString(),
        });

        return jsonResponse({ ok: true, requestId, message: 'Recharge request submitted as Pending.' }, 200, corsOrigin);
      }

      if (body.kind === 'gift_card' && body.giftCardId) {
        const card = await db.getDoc('gift_cards', body.giftCardId);
        if (!card || !card.active || Number(card.stockCount ?? 0) <= 0) {
          return jsonResponse({ ok: false, error: 'Gift card unavailable or out of stock.' }, 400, corsOrigin);
        }
        const pointsRequired = Number(card.pointsRequired);
        const redemptionId = `GCR_${authUser.uid.slice(0, 6)}_${Date.now()}`;

        await applyAtomicWalletLedger(db, {
          userId: authUser.uid,
          type: 'gift_card_redemption',
          pointsDelta: -pointsRequired,
          pendingDelta: pointsRequired,
          referenceId: redemptionId,
          idempotencyKey: `gcr_${redemptionId}`,
          description: `${card.title} (${card.valueLabel})`,
          status: 'pending',
        });

        await db.setDoc('gift_cards', body.giftCardId, {
          ...card,
          stockCount: Number(card.stockCount) - 1,
        });

        await db.setDoc('gift_card_redemptions', redemptionId, {
          redemptionId,
          userId: authUser.uid,
          giftCardId: body.giftCardId,
          title: card.title,
          valueLabel: card.valueLabel,
          pointsRequired,
          status: 'pending',
          createdAt: new Date().toISOString(),
        });

        return jsonResponse({ ok: true, redemptionId, message: 'Gift card order queued for supplier fulfillment.' }, 200, corsOrigin);
      }

      return jsonResponse({ ok: false, error: 'Invalid redemption payload.' }, 400, corsOrigin);
    }

    // --- Admin Routes (Strict Server-Side RBAC) ---
    if (path.startsWith('/api/admin/')) {
      const adminAllowed = await isAdminUser(db, authUser);
      if (!adminAllowed) {
        return jsonResponse({ ok: false, error: 'Forbidden: Admin authorization required.' }, 403, corsOrigin);
      }

      if (path === '/api/admin/dashboard' && method === 'GET') {
        const settings = await db.getDoc('app_settings', 'global');
        return jsonResponse({ ok: true, settings, adminEmail: authUser.email }, 200, corsOrigin);
      }

      if (path === '/api/admin/rewards/configure' && method === 'POST') {
        const nextSettings = (await request.json()) as Record<string, unknown>;
        await db.setDoc('app_settings', 'global', {
          ...nextSettings,
          updatedAt: new Date().toISOString(),
        });
        await db.setDoc('admin_audit_logs', `aud_${Date.now()}`, {
          logId: `aud_${Date.now()}`,
          adminUid: authUser.uid,
          adminEmail: authUser.email || '',
          action: 'UPDATE_SETTINGS',
          targetPath: 'app_settings/global',
          summary: 'Updated reward economy settings via Cloudflare Workers Admin API',
          createdAt: new Date().toISOString(),
        });
        return jsonResponse({ ok: true, message: 'Settings updated.' }, 200, corsOrigin);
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
          points: number;
          timeLimitSec: number;
          correctIndex: number;
        };
        const qId = payload.id || `q_${Date.now()}`;
        await db.setDoc('quiz_challenges', qId, {
          id: qId,
          categoryId: payload.categoryId,
          difficulty: payload.difficulty,
          prompt: payload.prompt,
          promptBn: payload.promptBn || payload.prompt,
          options: payload.options,
          optionsBn: payload.optionsBn || payload.options,
          points: payload.points,
          timeLimitSec: payload.timeLimitSec,
          active: true,
        });
        await db.setDoc('quiz_questions', qId, {
          questionId: qId,
          correctIndex: payload.correctIndex,
          points: payload.points,
        });
        return jsonResponse({ ok: true, questionId: qId }, 200, corsOrigin);
      }

      const rechargeMatch = path.match(/^\/api\/admin\/redemptions\/([a-zA-Z0-9_-]+)\/process$/);
      if (rechargeMatch && method === 'POST') {
        const reqId = rechargeMatch[1];
        const { status, reference, note } = (await request.json()) as {
          status: 'completed' | 'rejected';
          reference?: string;
          note?: string;
        };
        const rDoc = await db.getDoc('recharge_requests', reqId);
        if (!rDoc) return jsonResponse({ ok: false, error: 'Recharge request not found.' }, 404, corsOrigin);

        await db.setDoc('recharge_requests', reqId, {
          ...rDoc,
          status,
          providerReference: reference || `MAN-${Date.now().toString().slice(-5)}`,
          adminNote: note || '',
          processedAt: new Date().toISOString(),
        });
        return jsonResponse({ ok: true, status }, 200, corsOrigin);
      }

      const statusMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/status$/);
      if (statusMatch && method === 'PATCH') {
        const targetUid = statusMatch[1];
        const { status } = (await request.json()) as { status: 'active' | 'suspended' | 'flagged' };
        const targetUser = await db.getDoc('users', targetUid);
        if (!targetUser) return jsonResponse({ ok: false, error: 'User not found.' }, 404, corsOrigin);
        await db.setDoc('users', targetUid, { ...targetUser, status, updatedAt: new Date().toISOString() });
        return jsonResponse({ ok: true, status }, 200, corsOrigin);
      }
    }

    return jsonResponse({ ok: false, error: 'Route not found.' }, 404, corsOrigin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    const status =
      message === 'INSUFFICIENT_POINTS' || message === 'ALREADY_EXISTS' || message === 'ALREADY_CHECKED_IN'
        ? 400
        : 500;
    return jsonResponse({ ok: false, error: message }, status, corsOrigin);
  }
}
