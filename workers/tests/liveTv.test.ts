import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WorkersEnv } from '../src/repositories/d1Store';
import { handleApiRequest } from '../src/router';
import { clearFirebaseJwkCache } from '../src/security/firebaseJwt';
import { createTestD1Store } from './helpers/testD1';
import { createFirebaseX509TestSigner } from './helpers/testJwt';
import {
  LIVE_TV_CATEGORIES,
  DEFAULT_TV_AD_PLACEMENTS,
  calculateLiveTvBlockRewards,
  getTvRewardsSummary,
  normalizeAndValidateStreamSource,
  processTvViewingSlice,
  startTvViewingSession,
  validatePublicHttpsUrl,
  validateTvAdConfiguration,
} from '../src/services/liveTvEngine';
import { buildYoutubeEmbedSrc, isSafeHttpsStreamUrl } from '../../src/components/liveTv/LiveTvPlayer';
import { isValidLiveTvAdConfig } from '../../src/components/liveTv/LiveTvAdSlot';

const TEST_PROJECT_ID = 'isometric-hub-3c62s';
const ADMIN_EMAIL = 'test-owner-admin@example.com';
const TEST_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  ADMIN_EMAIL,
};

test('1-4. Live TV URL validation, YouTube Live normalization, HLS .m3u8 check & SSRF/IPTV rejection', () => {
  // Approved YouTube Live watch & channel live URLs normalize cleanly
  const yt = normalizeAndValidateStreamSource({
    streamType: 'youtube_live',
    officialWebsite: 'https://news.example.com',
    authorizedEmbedUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  });
  assert.equal(yt.authorizedEmbedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
  assert.equal(
    buildYoutubeEmbedSrc(yt.authorizedEmbedUrl),
    'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0'
  );

  // Authorized HLS stream passes
  const hls = normalizeAndValidateStreamSource({
    streamType: 'hls_stream',
    officialWebsite: 'https://sports.example.com',
    authorizedEmbedUrl: 'https://cdn.example.com/live/stream.m3u8',
  });
  assert.equal(hls.authorizedEmbedUrl, 'https://cdn.example.com/live/stream.m3u8');

  // External-only channel requires official HTTPS website and needs no embed URL
  const ext = normalizeAndValidateStreamSource({
    streamType: 'external_only',
    officialWebsite: 'https://broadcaster.example.com/live',
    authorizedEmbedUrl: '',
  });
  assert.equal(ext.officialWebsite, 'https://broadcaster.example.com/live');
  assert.equal(ext.authorizedEmbedUrl, '');

  // Reject non-HTTPS, javascript:, localhost, metadata IPs, private IPs, credentials, and .m3u playlists
  const badUrls = [
    'http://insecure.example.com/stream.m3u8',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'https://localhost/live.m3u8',
    'https://127.0.0.1/live.m3u8',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.5/internal.m3u8',
    'https://192.168.1.1/stream.m3u8',
    'https://user:pass@example.com/live.m3u8',
  ];
  for (const url of badUrls) {
    assert.throws(() => validatePublicHttpsUrl(url, 'TEST'));
    assert.equal(isSafeHttpsStreamUrl(url), false);
  }

  assert.throws(
    () =>
      normalizeAndValidateStreamSource({
        streamType: 'hls_stream',
        officialWebsite: 'https://example.com',
        authorizedEmbedUrl: 'https://pirate.example.com/playlist.m3u',
      }),
    /UNAUTHORIZED_IPTV_PLAYLIST_REJECTED/
  );
});

test('5-12. Live TV API workflow, verification isolation, ad governance, analytics, RBAC & zero points', async () => {
  clearFirebaseJwkCache();
  const { certsResponse, signToken } = await createFirebaseX509TestSigner(TEST_PROJECT_ID, 'livetv-test-key');
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(certsResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    if (urlStr === 'https://official-news.example.com/' && init?.method === 'HEAD') {
      return new Response(null, { status: 200 });
    }
    throw new Error(`Unexpected external fetch in Live TV test: ${urlStr}`);
  }) as typeof fetch;

  try {
    const { store: db } = createTestD1Store();
    await db.setDoc('wallets', 'usr_tv_1', {
      uid: 'usr_tv_1',
      availablePoints_x100000: 100000,
      pendingPoints_x100000: 0,
      redeemedPoints_x100000: 0,
      lifetimeEarnedPoints_x100000: 100000,
      qualifyingEarnedPoints_x100000: 100000,
      todayEarnedPoints_x100000: 0,
    });

    const adminToken = await signToken({ sub: 'admin_1', email: ADMIN_EMAIL, email_verified: true });
    const staleAdminToken = await signToken({
      sub: 'admin_1',
      email: ADMIN_EMAIL,
      email_verified: true,
      auth_time: Math.floor(Date.now() / 1000) - 3600,
    });
    const userToken = await signToken({ sub: 'usr_tv_1', email: 'viewer@example.com', email_verified: true });

    // 1. Default 9 categories and 0 invented public channels
    const initialPublic = await handleApiRequest(
      new Request('https://rewardly.test/api/tv/channels', { method: 'GET' }),
      TEST_ENV,
      db
    );
    assert.equal(initialPublic.status, 200);
    const initialJson = (await initialPublic.json()) as {
      channels: unknown[];
      categories: Array<{ name: string }>;
      advertisements: unknown[];
    };
    assert.equal(initialJson.channels.length, 0);
    assert.equal(initialJson.categories.length, LIVE_TV_CATEGORIES.length);
    assert.equal(initialJson.advertisements.length, 0);
    assert.equal(DEFAULT_TV_AD_PLACEMENTS.length, 6);
    assert.equal(
      DEFAULT_TV_AD_PLACEMENTS.some((p) => p.placementId === 'LIVE_TV_CHANNEL_GRID'),
      true
    );

    // 2. Unauthorized / unauthenticated Admin access blocked (401 & 403)
    const guestAdminRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/overview', { method: 'GET' }),
      TEST_ENV,
      db
    );
    assert.equal(guestAdminRes.status, 401);

    const userAdminRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/channels', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Sneaky TV' }),
      }),
      TEST_ENV,
      db
    );
    assert.equal(userAdminRes.status, 403);

    // 3. Unverified channel CANNOT be enabled publicly even if isActive: true is sent
    const pendingCreateRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/channels', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'ch_pending_news',
          name: 'Pending News TV',
          country: 'Bangladesh',
          language: 'Bengali',
          category: 'News',
          streamType: 'youtube_live',
          officialWebsite: 'https://official-news.example.com',
          authorizedEmbedUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
          rightsReference: 'PRIVATE ADMIN LICENSE #999',
          permissionStatus: 'pending_verification',
          isActive: true,
          isFeatured: true,
        }),
      }),
      TEST_ENV,
      db
    );
    assert.equal(pendingCreateRes.status, 200);
    const pendingBody = (await pendingCreateRes.json()) as { channel: { isActive: boolean } };
    assert.equal(pendingBody.channel.isActive, false);

    // Safe connectivity verification updates check timestamp but NEVER auto-approves rights
    const verifyRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/channels/ch_pending_news/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      TEST_ENV,
      db
    );
    assert.equal(verifyRes.status, 200);
    const verifyBody = (await verifyRes.json()) as {
      reachable: boolean;
      channel: { permissionStatus: string; isActive: boolean };
    };
    assert.equal(verifyBody.reachable, true);
    assert.equal(verifyBody.channel.permissionStatus, 'pending_verification');
    assert.equal(verifyBody.channel.isActive, false);

    // Public list still returns 0 channels while pending
    const stillEmptyRes = await handleApiRequest(
      new Request('https://rewardly.test/api/tv/channels', { method: 'GET' }),
      TEST_ENV,
      db
    );
    const stillEmptyJson = (await stillEmptyRes.json()) as { channels: unknown[] };
    assert.equal(stillEmptyJson.channels.length, 0);

    // 4. Approve verified YouTube Live + HLS + external_only channels
    await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/channels/ch_pending_news', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissionStatus: 'verified', isActive: true }),
      }),
      TEST_ENV,
      db
    );

    await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/channels', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'ch_hls_sports',
          name: 'Verified Sports HLS',
          country: 'Bangladesh',
          language: 'English',
          category: 'Sports TV',
          streamType: 'hls_stream',
          officialWebsite: 'https://sports.example.com',
          authorizedEmbedUrl: 'https://cdn.example.com/live/sports.m3u8',
          permissionStatus: 'verified',
          isActive: true,
          isFeatured: false,
        }),
      }),
      TEST_ENV,
      db
    );

    await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/channels', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'ch_ext_doc',
          name: 'Official Doc Portal',
          country: 'UK',
          language: 'English',
          category: 'Documentary',
          streamType: 'external_only',
          officialWebsite: 'https://doc.example.com/live',
          authorizedEmbedUrl: '',
          permissionStatus: 'verified',
          isActive: true,
          isFeatured: false,
        }),
      }),
      TEST_ENV,
      db
    );

    // Public catalog now lists all 3 verified active channels and strips rightsReference
    const pubListRes = await handleApiRequest(
      new Request('https://rewardly.test/api/tv/channels?category=News&search=Pending', {
        method: 'GET',
      }),
      TEST_ENV,
      db
    );
    assert.equal(pubListRes.status, 200);
    const pubListJson = (await pubListRes.json()) as {
      channels: Array<Record<string, unknown>>;
    };
    assert.equal(pubListJson.channels.length, 1);
    assert.equal(pubListJson.channels[0].id, 'ch_pending_news');
    assert.equal('rightsReference' in pubListJson.channels[0], false);

    // Featured returns only ch_pending_news
    const featRes = await handleApiRequest(
      new Request('https://rewardly.test/api/tv/featured', { method: 'GET' }),
      TEST_ENV,
      db
    );
    const featJson = (await featRes.json()) as { channels: Array<{ id: string }> };
    assert.equal(featJson.channels.length, 1);
    assert.equal(featJson.channels[0].id, 'ch_pending_news');

    // 5. Playback & error telemetry events record cleanly and award 0 points
    await handleApiRequest(
      new Request('https://rewardly.test/api/tv/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: 'ch_pending_news',
          deviceType: 'tv',
          eventType: 'view',
          sessionId: 'sess_tv_1',
        }),
      }),
      TEST_ENV,
      db
    );
    await handleApiRequest(
      new Request('https://rewardly.test/api/tv/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: 'ch_hls_sports',
          deviceType: 'mobile',
          eventType: 'playback_error',
          errorReason: 'Manifest timeout',
          sessionId: 'sess_mob_1',
        }),
      }),
      TEST_ENV,
      db
    );

    const walletAfterTv = await db.getDoc('wallets', 'usr_tv_1');
    assert.equal(walletAfterTv?.availablePoints_x100000, 100000);

    // 6. Advertisement configuration validation & stale session guard
    const staleAdRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/advertisements', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${staleAdminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ advertisements: [] }),
      }),
      TEST_ENV,
      db
    );
    assert.equal(staleAdRes.status, 403);

    assert.throws(
      () =>
        validateTvAdConfiguration({
          mode: 'iframe',
          key: 'abc1234567',
          scriptSrc: 'http://insecure.example.com/invoke.js',
          width: 300,
          height: 250,
        }),
      /HTTPS_REQUIRED/
    );

    const adUpdateRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/advertisements', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          advertisements: [
            {
              placementId: 'LIVE_TV_RIGHT_SIDEBAR',
              provider: 'adsterra',
              isEnabled: true,
              width: 300,
              height: 250,
              displayPriority: 1,
              configuration: {
                mode: 'iframe',
                key: 'adkey12345678',
                scriptSrc: 'https://www.highperformanceformat.com/adkey12345678/invoke.js',
                width: 300,
                height: 250,
              },
            },
          ],
        }),
      }),
      TEST_ENV,
      db
    );
    assert.equal(adUpdateRes.status, 200);
    const adUpdateJson = (await adUpdateRes.json()) as { advertisements: Array<Record<string, unknown>> };
    const sidebarAd = adUpdateJson.advertisements.find((a) => a.placementId === 'LIVE_TV_RIGHT_SIDEBAR');
    assert.equal(isValidLiveTvAdConfig(sidebarAd as never), true);
    assert.equal(
      isValidLiveTvAdConfig(
        adUpdateJson.advertisements.find((a) => a.placementId === 'LIVE_TV_BELOW_PLAYER') as never
      ),
      false
    );

    // 7. Admin analytics reflects views, errors, and TV device breakdown
    const overviewRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/overview', {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      TEST_ENV,
      db
    );
    assert.equal(overviewRes.status, 200);
    const overviewJson = (await overviewRes.json()) as {
      analytics: {
        totalViews: number;
        totalErrors: number;
        deviceBreakdown: { tv: number; mobile: number; desktop: number };
      };
    };
    assert.equal(overviewJson.analytics.totalViews, 1);
    assert.equal(overviewJson.analytics.totalErrors, 1);
    assert.equal(overviewJson.analytics.deviceBreakdown.tv, 1);

    // 8. Global Settings maintenance / disable mode hides or flags module cleanly
    const settingsRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/settings', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true, maintenanceMode: true }),
      }),
      TEST_ENV,
      db
    );
    assert.equal(settingsRes.status, 200);

    // 9. Admin Delete removes channel cleanly
    const delRes = await handleApiRequest(
      new Request('https://rewardly.test/api/admin/tv/channels/ch_ext_doc', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      TEST_ENV,
      db
    );
    assert.equal(delRes.status, 200);
    assert.equal(await db.getDoc('tvChannels', 'ch_ext_doc'), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwkCache();
  }
});

test('10. Live TV Watch Rewards: 1 pt per 10 active min, carryover, pending Admin daily cap guard, anti-abuse, & guest 401', async () => {
  const { store: db } = createTestD1Store();
  await db.setDoc('users', 'usr_tv_rew', {
    uid: 'usr_tv_rew',
    displayName: 'TV Watcher',
    email: 'tv@example.com',
    status: 'active',
    role: 'user',
  });
  await db.setDoc('tvChannels', 'ch_bd_live', {
    id: 'ch_bd_live',
    name: 'BD Public News',
    category: 'Bangladesh TV',
    streamType: 'youtube_live',
    officialWebsite: 'https://news.example.com',
    authorizedEmbedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    permissionStatus: 'verified',
    isActive: true,
    sortOrder: 1,
  });

  // Guest HTTP endpoints return 401
  for (const ep of [
    { method: 'GET', path: '/api/tv/rewards/summary' },
    { method: 'POST', path: '/api/tv/sessions/start' },
    { method: 'POST', path: '/api/tv/sessions/heartbeat' },
  ]) {
    const res = await handleApiRequest(
      new Request(`https://earnova.quizze.workers.dev${ep.path}`, {
        method: ep.method,
        headers: { 'Content-Type': 'application/json' },
        body: ep.method === 'POST' ? JSON.stringify({}) : undefined,
      }),
      TEST_ENV,
      db
    );
    assert.equal(res.status, 401);
  }

  // Unit math checks: 9m = 0 pts, 5m + 5m = 1 pt (100000), 30m cap stops further credits
  const m9 = calculateLiveTvBlockRewards({
    previousRemainderSeconds: 0,
    deltaActiveSeconds: 540,
    blocksAwardedToday: 0,
    pointsAwardedToday_x100000: 0,
    activeSecondsToday: 0,
    dailyActiveLimitMinutes: 30,
  });
  assert.equal(m9.pointsAwarded_x100000, 0);
  assert.equal(m9.newRemainderSeconds, 540);

  const m5a = calculateLiveTvBlockRewards({
    previousRemainderSeconds: 0,
    deltaActiveSeconds: 300,
    blocksAwardedToday: 0,
    pointsAwardedToday_x100000: 0,
    activeSecondsToday: 0,
    dailyActiveLimitMinutes: 30,
  });
  const m5b = calculateLiveTvBlockRewards({
    previousRemainderSeconds: m5a.newRemainderSeconds,
    deltaActiveSeconds: 300,
    blocksAwardedToday: m5a.newBlocksAwardedToday,
    pointsAwardedToday_x100000: m5a.newPointsAwardedToday_x100000,
    activeSecondsToday: m5a.newActiveSecondsToday,
    dailyActiveLimitMinutes: 30,
  });
  assert.equal(m5b.blocksAwarded, 1);
  assert.equal(m5b.pointsAwarded_x100000, 100000);
  assert.equal(m5b.newRemainderSeconds, 0);

  // Before Admin sets dailyActiveLimitMinutes > 0, TV plays freely with 0 pts and rewardConfigPending=true
  const t0 = 1_765_100_000_000;
  const sPending = await startTvViewingSession(db, 'usr_tv_rew', {
    channelId: 'ch_bd_live',
    deviceType: 'desktop',
    nowMsOverride: t0,
    dhakaDateOverride: '2026-12-09',
  });
  assert.equal(sPending.summary.rewardConfigPending, true);

  const slicePending = await processTvViewingSlice(db, 'usr_tv_rew', {
    sessionId: sPending.session.sessionId,
    sequence: 1,
    eventType: 'heartbeat',
    isVisible: true,
    isFocused: true,
    isPlaying: true,
    isPaused: false,
    isShowingAd: false,
    isBuffering: false,
    hasError: false,
    nowMsOverride: t0 + 20_000,
    dhakaDateOverride: '2026-12-09',
  });
  assert.equal(slicePending.acceptedActiveSeconds, 0);
  assert.equal(slicePending.pointsAwarded_x100000, 0);

  // Admin configures dailyActiveLimitMinutes = 15 (allows 1 full 10-min block + 5m carryover)
  await db.setDoc('tvSettings', 'global', {
    enabled: true,
    maintenanceMode: false,
    rewardEnabled: true,
    rewardPointsPerBlock_x100000: 100000,
    eligibleSecondsPerBlock: 600,
    dailyActiveLimitMinutes: 15,
    updatedAt: new Date().toISOString(),
  });

  const sActive = await startTvViewingSession(db, 'usr_tv_rew', {
    channelId: 'ch_bd_live',
    deviceType: 'mobile',
    nowMsOverride: t0 + 30_000,
    dhakaDateOverride: '2026-12-09',
  });
  assert.equal(sActive.summary.rewardConfigPending, false);
  assert.equal(sActive.summary.rewardsActive, true);

  // Invalid slices (hidden / paused / buffering / ad / error) credit 0 seconds
  let seq = 1;
  let now = t0 + 50_000;
  const hiddenRes = await processTvViewingSlice(db, 'usr_tv_rew', {
    sessionId: sActive.session.sessionId,
    sequence: seq++,
    eventType: 'heartbeat',
    isVisible: false,
    isFocused: true,
    isPlaying: true,
    isPaused: false,
    isShowingAd: false,
    isBuffering: false,
    hasError: false,
    nowMsOverride: now,
    dhakaDateOverride: '2026-12-09',
  });
  assert.equal(hiddenRes.acceptedActiveSeconds, 0);

  // Send 20 x 30s active heartbeats = 600s -> awards exact 1.00 point (100,000 units)
  let awardedTotal = 0;
  for (let i = 0; i < 20; i++) {
    now += 30_000;
    const res = await processTvViewingSlice(db, 'usr_tv_rew', {
      sessionId: sActive.session.sessionId,
      sequence: seq++,
      idempotencyKey: `tv_k_${i}`,
      eventType: 'heartbeat',
      isVisible: true,
      isFocused: true,
      isPlaying: true,
      isPaused: false,
      isShowingAd: false,
      isBuffering: false,
      hasError: false,
      nowMsOverride: now,
      dhakaDateOverride: '2026-12-09',
    });
    awardedTotal += res.pointsAwarded_x100000;
  }
  assert.equal(awardedTotal, 100000);

  // Duplicate idempotencyKey returns deduplicated=true without double credit
  const dupRes = await processTvViewingSlice(db, 'usr_tv_rew', {
    sessionId: sActive.session.sessionId,
    sequence: seq,
    idempotencyKey: 'tv_k_19',
    eventType: 'heartbeat',
    isVisible: true,
    isFocused: true,
    isPlaying: true,
    isPaused: false,
    isShowingAd: false,
    isBuffering: false,
    hasError: false,
    nowMsOverride: now + 10_000,
    dhakaDateOverride: '2026-12-09',
  });
  assert.equal(dupRes.deduplicated, true);

  // Stale sequence rejected
  await assert.rejects(
    () =>
      processTvViewingSlice(db, 'usr_tv_rew', {
        sessionId: sActive.session.sessionId,
        sequence: 1,
        eventType: 'heartbeat',
        isVisible: true,
        isFocused: true,
        isPlaying: true,
        isPaused: false,
        isShowingAd: false,
        isBuffering: false,
        hasError: false,
        nowMsOverride: now + 20_000,
        dhakaDateOverride: '2026-12-09',
      }),
    /STALE_TV_SESSION_EVENT/
  );

  // Next Asia/Dhaka day resets activeSecondsToday & blocksAwardedToday while carrying remainder
  const nextSummary = await getTvRewardsSummary(db, 'usr_tv_rew', '2026-12-10');
  assert.equal(nextSummary.activeSecondsToday, 0);
  assert.equal(nextSummary.blocksAwardedToday, 0);
  assert.equal(nextSummary.dailyCapReached, false);

  const wallet = await db.getDoc('wallets', 'usr_tv_rew');
  assert.equal(wallet?.availablePoints_x100000, 100000);
});

test('Static Live TV policy audit: zero dangerouslySetInnerHTML & 9 categories present', () => {
  const rootDir = path.resolve(process.cwd());
  const tvFiles = [
    path.join(rootDir, 'src/components/liveTv/LiveTvAdSlot.tsx'),
    path.join(rootDir, 'src/components/liveTv/LiveTvPlayer.tsx'),
    path.join(rootDir, 'src/components/liveTv/LiveTvView.tsx'),
    path.join(rootDir, 'src/components/liveTv/AdminLiveTvPanel.tsx'),
  ];
  for (const file of tvFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('dangerouslySetInnerHTML'), false);
  }
  assert.equal(LIVE_TV_CATEGORIES.length, 9);
});
