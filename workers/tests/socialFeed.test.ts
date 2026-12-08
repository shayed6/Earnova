import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AtomicWrite, FirestoreStore, WorkersEnv } from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import {
  CONFIRMED_DEFAULTS_X100000,
  getSocialVideoFeed,
  processSocialSync,
  submitSocialVideo,
} from '../src/services/rewardEngine';
import {
  deduplicateSocialFeed,
  getSocialEmbedConfig,
  parseSocialVideoUrl,
} from '../../src/utils/socialParser';
import {
  buildSocialBannerAdUnitId,
  getSocialBannerProviderConfig,
  shouldRenderSocialBannerAd,
} from '../../src/components/SocialFeedBannerAd';
import {
  buildOfficialAtOptions,
  enqueueAdsterraInit,
  resetAdsterraRuntimeForTests,
} from '../../src/components/AdsterraBanner';
import {
  ADSTERRA_SOCIAL_FEED_PLACEMENTS,
  getAdsterraProviderStatus,
  normalizeAdsterraScriptUrl,
  resolveResponsiveAdsterraPlacement,
  validateAdsterraPlacement,
} from '../../src/config/adsterra';
import { SocialVideoSubmission } from '../../src/types/rewards';

class InMemoryFirestoreStore implements FirestoreStore {
  public collections = new Map<string, Map<string, Record<string, unknown>>>();

  private col(name: string): Map<string, Record<string, unknown>> {
    let map = this.collections.get(name);
    if (!map) {
      map = new Map();
      this.collections.set(name, map);
    }
    return map;
  }

  async getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null> {
    const doc = this.col(collection).get(docId);
    return doc ? structuredClone(doc) : null;
  }

  async setDoc(collection: string, docId: string, data: Record<string, unknown>): Promise<void> {
    this.col(collection).set(docId, structuredClone(data));
  }

  async deleteDoc(collection: string, docId: string): Promise<void> {
    this.col(collection).delete(docId);
  }

  async queryByUser(
    collectionId: string,
    fieldPath: string,
    uid: string,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .filter((d) => d[fieldPath] === uid)
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryByField(
    collectionId: string,
    fieldPath: string,
    value: string | boolean | number,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .filter((d) => d[fieldPath] === value)
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryActive(collectionId: string, limitCount = 30): Promise<Array<Record<string, unknown>>> {
    return this.queryByField(collectionId, 'active', true, limitCount);
  }

  async listCollection(collectionId: string, limitCount = 100): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryPaginatedDesc(
    collectionId: string,
    orderField: string,
    limitCount: number,
    cursorValue?: string
  ): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .sort((a, b) => String(b[orderField] || '').localeCompare(String(a[orderField] || '')))
      .filter((d) => (cursorValue ? String(d[orderField] || '') < cursorValue : true))
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async commitAtomic(writes: AtomicWrite[]): Promise<void> {
    for (const w of writes) {
      if (w.mustNotExist && this.col(w.collection).has(w.docId)) {
        throw new Error('ALREADY_EXISTS');
      }
    }
    for (const w of writes) {
      this.col(w.collection).set(w.docId, structuredClone(w.data));
    }
  }
}

const TEST_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
  FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
  YOUTUBE_DATA_API_KEY: 'test-youtube-key',
};

async function seedSocialTestUser(db: InMemoryFirestoreStore, uid: string) {
  const now = new Date().toISOString();
  await db.setDoc('app_settings', 'global', {
    ...CONFIRMED_DEFAULTS_X100000,
    updatedAt: now,
  });
  await db.setDoc('users', uid, {
    uid,
    displayName: `User ${uid}`,
    email: `${uid}@example.com`,
    referralCode: `RW${uid.toUpperCase()}`,
    status: 'active',
    role: 'user',
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
}

test('1. Multi-platform embed parser generates non-autoplay official embed URLs and reserved player dimensions', () => {
  const yt = parseSocialVideoUrl('https://youtu.be/M7lc1UVf-VE');
  const fb = parseSocialVideoUrl('https://www.facebook.com/watch/?v=10153231379946729');
  const tt = parseSocialVideoUrl('https://www.tiktok.com/@scout2015/video/6718335390845095173');
  const ig = parseSocialVideoUrl('https://www.instagram.com/reel/C5xExample01/');

  assert.equal(yt.valid, true);
  assert.equal(yt.platform, 'youtube');
  assert.ok(yt.embedUrl?.includes('youtube-nocookie.com/embed/M7lc1UVf-VE'));
  assert.equal(yt.embedUrl?.includes('autoplay=1'), false);

  assert.equal(fb.valid, true);
  assert.equal(fb.platform, 'facebook');
  assert.ok(fb.embedUrl?.includes('facebook.com/plugins/video.php'));

  assert.equal(tt.valid, true);
  assert.equal(tt.platform, 'tiktok');
  assert.ok(tt.embedUrl?.includes('tiktok.com/embed/v2/6718335390845095173'));

  assert.equal(ig.valid, true);
  assert.equal(ig.platform, 'instagram');
  assert.ok(ig.embedUrl?.includes('instagram.com/p/C5xExample01/embed'));

  assert.equal(getSocialEmbedConfig('youtube').aspectClass, 'aspect-video');
  assert.equal(getSocialEmbedConfig('tiktok').aspectClass, 'aspect-[9/16]');
});

test('2. Duplicate video submissions across URL variants and feed pages are strictly prevented', async () => {
  const db = new InMemoryFirestoreStore();
  await seedSocialTestUser(db, 'u_dup_soc');

  const first = await submitSocialVideo(db, 'u_dup_soc', 'https://www.youtube.com/watch?v=M7lc1UVf-VE');
  assert.equal(first.pointsEarned_x100000, 0);

  // Same video via short URL must be rejected
  await assert.rejects(
    () => submitSocialVideo(db, 'u_dup_soc', 'https://youtu.be/M7lc1UVf-VE'),
    (err: Error) => err.message === 'DUPLICATE_SOCIAL_VIDEO'
  );

  // Feed deduplication collapses canonical duplicates
  const itemA: SocialVideoSubmission = {
    submissionId: 'sub_youtube_M7lc1UVf-VE',
    userId: 'u_dup_soc',
    platform: 'youtube',
    originalUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    videoId: 'M7lc1UVf-VE',
    title: 'Demo',
    creatorName: 'Creator',
    verificationMode: 'preview_only',
    status: 'preview_only',
    verifiedViews: 0,
    creditedViews: 0,
    remainderViews: 0,
    rewardedMilestones: 0,
    pointsEarned_x100000: 0,
    createdAt: '2026-12-07T08:00:00.000Z',
  };
  const deduped = deduplicateSocialFeed([itemA, { ...itemA, submissionId: 'alt_sub_id' }]);
  assert.equal(deduped.length, 1);
});

test('3. Social Video Feed uses cursor-based pagination without loading all videos at once', async () => {
  const db = new InMemoryFirestoreStore();
  await seedSocialTestUser(db, 'u_feed');

  // Seed 6 unique videos across platforms with distinct timestamps
  const ids = [
    'sub_youtube_vid1',
    'sub_tiktok_vid2',
    'sub_instagram_vid3',
    'sub_facebook_vid4',
    'sub_youtube_vid5',
    'sub_youtube_vid6',
  ];
  for (let i = 0; i < ids.length; i++) {
    const [_, platform, videoId] = ids[i].split('_');
    await db.setDoc('social_video_submissions', ids[i], {
      submissionId: ids[i],
      userId: 'u_feed',
      platform,
      originalUrl: `https://example.com/${videoId}`,
      videoId,
      title: `Feed Video ${i + 1}`,
      creatorName: 'Creator',
      verificationMode: 'preview_only',
      status: 'preview_only',
      verifiedViews: 0,
      creditedViews: 0,
      remainderViews: 0,
      rewardedMilestones: 0,
      pointsEarned_x100000: 0,
      createdAt: `2026-12-07T0${i + 1}:00:00.000Z`,
    });
  }

  const page1 = await getSocialVideoFeed(db, { limit: 4 });
  assert.equal(page1.items.length, 4);
  assert.equal(page1.hasMore, true);
  assert.ok(page1.nextCursor);

  const page2 = await getSocialVideoFeed(db, {
    limit: 4,
    cursor: page1.nextCursor!,
    seenKeys: page1.items.map((x) => String(x.submissionId)),
  });
  assert.equal(page2.items.length, 2);
  assert.equal(page2.hasMore, false);
  assert.equal(page2.nextCursor, null);

  const allIds = new Set([...page1.items, ...page2.items].map((x) => x.submissionId));
  assert.equal(allIds.size, 6);

  // Guest HTTP access to /api/social/feed is blocked with 401
  const guestRes = await handleApiRequest(
    new Request('https://rewardly.test/api/social/feed', { method: 'GET' }),
    TEST_ENV,
    db
  );
  assert.equal(guestRes.status, 401);
});

test('4. Dedicated per-video Adsterra banner ad units are unique, exclusive to social feed, and collapse when unconfigured or blocked', () => {
  const unit1 = buildSocialBannerAdUnitId('youtube', 'M7lc1UVf-VE', 'sub_1', 0);
  const unit2 = buildSocialBannerAdUnitId('tiktok', '6718335390', 'sub_2', 1);
  assert.notEqual(unit1, unit2);

  // Unconfigured Adsterra placements collapse cleanly instead of fabricating ads
  const unconfigured = getSocialBannerProviderConfig(
    { VITE_SOCIAL_BANNER_PROVIDER: 'adsterra' },
    { desktop: null, mobile: null }
  );
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.provider, 'unconfigured');
  assert.equal(
    shouldRenderSocialBannerAd({
      providerConfigured: unconfigured.configured,
      adBlockLikelyBlocked: false,
      slotState: 'loaded',
      context: 'social_feed',
    }),
    false
  );

  // Google AdSense env vars must NOT activate banner ads
  const adsenseIgnored = getSocialBannerProviderConfig(
    {
      VITE_ADSENSE_CLIENT_ID: 'ca-pub-1234567890123456',
      VITE_SOCIAL_BANNER_CLIENT_ID: 'ca-pub-1234567890123456',
    },
    { desktop: null, mobile: null }
  );
  assert.equal(adsenseIgnored.configured, false);

  // Valid Adsterra placement + VITE_SOCIAL_BANNER_PROVIDER=adsterra activates banner slot
  const validPlacements = {
    desktop: {
      key: 'abc12345def67890abc12345def67890',
      scriptSrc: 'https://www.highperformanceformat.com/abc12345def67890abc12345def67890/invoke.js',
      mode: 'iframe' as const,
      format: 'iframe' as const,
      width: 728,
      height: 90,
      params: {},
    },
    mobile: {
      key: 'mob12345def67890mob12345def67890',
      scriptSrc: 'https://www.highperformanceformat.com/mob12345def67890mob12345def67890/invoke.js',
      mode: 'iframe' as const,
      format: 'iframe' as const,
      width: 320,
      height: 50,
      params: {},
    },
  };

  const configured = getSocialBannerProviderConfig(
    { VITE_SOCIAL_BANNER_PROVIDER: 'adsterra' },
    validPlacements
  );
  assert.equal(configured.configured, true);
  assert.equal(configured.provider, 'adsterra');
  assert.equal(configured.providerName, 'Adsterra');

  assert.equal(
    shouldRenderSocialBannerAd({
      providerConfigured: true,
      adBlockLikelyBlocked: false,
      slotState: 'loaded',
      context: 'social_feed',
    }),
    true
  );

  // AdBlock or script error collapses slot
  assert.equal(
    shouldRenderSocialBannerAd({
      providerConfigured: true,
      adBlockLikelyBlocked: true,
      slotState: 'loaded',
      context: 'social_feed',
    }),
    false
  );
  assert.equal(
    shouldRenderSocialBannerAd({
      providerConfigured: true,
      adBlockLikelyBlocked: false,
      slotState: 'error',
      context: 'social_feed',
    }),
    false
  );

  // Banner ads NEVER belong below Reward Video Ads or Quiz views
  assert.equal(
    shouldRenderSocialBannerAd({
      providerConfigured: true,
      adBlockLikelyBlocked: false,
      slotState: 'loaded',
      context: 'reward_video_ads',
    }),
    false
  );
  assert.equal(
    shouldRenderSocialBannerAd({
      providerConfigured: true,
      adBlockLikelyBlocked: false,
      slotState: 'loaded',
      context: 'quiz',
    }),
    false
  );

  const rewardAdsView = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/RewardedAdsView.tsx'),
    'utf8'
  );
  const quizView = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuizChallengeView.tsx'),
    'utf8'
  );
  const bannerWrapper = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SocialFeedBannerAd.tsx'),
    'utf8'
  );
  const adsterraComponent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdsterraBanner.tsx'),
    'utf8'
  );
  const envExample = fs.readFileSync(
    path.resolve(process.cwd(), '.env.example'),
    'utf8'
  );

  assert.equal(rewardAdsView.includes('SocialFeedBannerAd'), false);
  assert.equal(rewardAdsView.includes('AdsterraBanner'), false);
  assert.equal(quizView.includes('SocialFeedBannerAd'), false);
  assert.equal(quizView.includes('AdsterraBanner'), false);
  assert.equal(bannerWrapper.includes('adsbygoogle'), false);
  assert.equal(bannerWrapper.includes('VITE_ADSENSE_CLIENT_ID'), false);
  assert.equal(adsterraComponent.includes('adsbygoogle'), false);
  assert.ok(envExample.includes('VITE_SOCIAL_BANNER_PROVIDER="adsterra"'));
  assert.equal(envExample.includes('VITE_SOCIAL_BANNER_CLIENT_ID'), false);
});

test('5. Social video rewards: 500 verified views = 30 pts, 0 on embed/submit, disabled if platform verification unavailable', async () => {
  const db = new InMemoryFirestoreStore();
  await seedSocialTestUser(db, 'u_rew');

  const ytSub = await submitSocialVideo(db, 'u_rew', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert.equal(ytSub.pointsEarned_x100000, 0);

  const syncRes = await processSocialSync(db, TEST_ENV, ytSub.submissionId, 'u_rew', false, async () => ({
    verificationSupported: true,
    verifiedViews: 1250,
    title: 'Blender',
    creatorName: 'Studio',
  }));
  assert.equal(syncRes.pointsAwarded_x100000, 6000000); // 60.00 pts
  assert.equal(syncRes.remainderViews, 250);

  // Disable YouTube in app_settings -> subsequent sync refuses to credit rewards
  const currentSettings = await db.getDoc('app_settings', 'global');
  await db.setDoc('app_settings', 'global', {
    ...currentSettings,
    socialPlatforms: [{ platform: 'youtube', enabled: false, verificationSupported: false }],
  });

  const disabledRes = await processSocialSync(
    db,
    TEST_ENV,
    ytSub.submissionId,
    'u_rew',
    false,
    async () => ({ verificationSupported: true, verifiedViews: 2000 })
  );
  assert.equal(disabledRes.ok, false);
  assert.equal(disabledRes.verificationSupported, false);
  assert.equal(disabledRes.pointsAwarded_x100000, 0);

  const wallet = await db.getDoc('wallets', 'u_rew');
  assert.equal(wallet?.availablePoints_x100000, 6000000);
});

test('6. Adsterra safe config validation, responsive placement selection, parameter preservation, and sequential init queue', async () => {
  // Default unconfigured state in repo shows zero fake ads
  const defaultStatus = getAdsterraProviderStatus(
    { VITE_SOCIAL_BANNER_PROVIDER: 'adsterra' },
    ADSTERRA_SOCIAL_FEED_PLACEMENTS
  );
  assert.equal(defaultStatus.providerConfigured, false);

  // Reject unsafe script URLs or HTML script injection attempts
  assert.equal(normalizeAdsterraScriptUrl('<script>alert(1)</script>'), null);
  assert.equal(normalizeAdsterraScriptUrl('javascript:alert(1)'), null);
  assert.equal(normalizeAdsterraScriptUrl('http://insecure.example/key/invoke.js'), null);
  assert.equal(
    normalizeAdsterraScriptUrl('//www.highperformanceformat.com/abc12345def67890/invoke.js'),
    'https://www.highperformanceformat.com/abc12345def67890/invoke.js'
  );

  // Reject placeholder keys
  assert.equal(
    validateAdsterraPlacement({
      key: 'YOUR_OFFICIAL_KEY',
      scriptSrc: 'https://www.highperformanceformat.com/YOUR_OFFICIAL_KEY/invoke.js',
      mode: 'iframe',
      format: 'iframe',
      width: 728,
      height: 90,
      params: {},
    }),
    null
  );

  // Responsive selection preserves exact required official Adsterra parameters
  const desktop = validateAdsterraPlacement({
    key: '11112222333344445555666677778888',
    scriptSrc: 'https://www.highperformanceformat.com/11112222333344445555666677778888/invoke.js',
    mode: 'iframe',
    format: 'iframe',
    width: 728,
    height: 90,
    params: { subid: 'feed' },
  });
  const mobile = validateAdsterraPlacement({
    key: 'aaaa2222bbbb4444cccc6666dddd8888',
    scriptSrc: 'https://www.highperformanceformat.com/aaaa2222bbbb4444cccc6666dddd8888/invoke.js',
    mode: 'iframe',
    format: 'iframe',
    width: 320,
    height: 50,
    params: {},
  });
  assert.ok(desktop && mobile);

  const selectedDesktop = resolveResponsiveAdsterraPlacement({ desktop, mobile }, false);
  const selectedMobile = resolveResponsiveAdsterraPlacement({ desktop, mobile }, true);
  assert.equal(selectedDesktop?.width, 728);
  assert.equal(selectedDesktop?.height, 90);
  assert.equal(selectedMobile?.width, 320);
  assert.equal(selectedMobile?.height, 50);

  // Preserves official atOptions parameters without modification
  const atOpts = buildOfficialAtOptions(selectedDesktop!);
  assert.deepEqual(atOpts, {
    key: '11112222333344445555666677778888',
    format: 'iframe',
    width: 728,
    height: 90,
    params: { subid: 'feed' },
  });

  // Sequential queue runs tasks strictly in order without overlapping window.atOptions
  resetAdsterraRuntimeForTests();
  const order: string[] = [];
  await Promise.all([
    enqueueAdsterraInit(async () => {
      order.push('start-1');
      await new Promise((r) => setTimeout(r, 15));
      order.push('end-1');
    }),
    enqueueAdsterraInit(async () => {
      order.push('start-2');
      order.push('end-2');
    }),
  ]);
  assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'end-2']);
});
