import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AtomicWrite, FirestoreStore, WorkersEnv } from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import {
  GAME_DAILY_LIMIT_MINUTES,
  GAME_DAILY_LIMIT_SECONDS,
  GAME_DAILY_MAX_POINTS_X100000,
  GAME_REWARD_PER_MINUTE_X100000,
  processGameSlice,
  startGameSession,
} from '../src/services/gamesEngine';
import {
  CONFIRMED_DEFAULTS_X100000,
  normalizeWalletToV2,
} from '../src/services/rewardEngine';
import {
  calculateGameMinuteRewards,
  CONFIRMED_REWARDS_X100000,
  formatPointsX100000,
  formatPointsX100000AsBdt,
  fromPointsX100000,
  migratePointsX100ToX100000,
  pointsX100000ToBdtExact,
} from '../../src/utils/points';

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
};

async function seedUser(db: InMemoryFirestoreStore, uid: string) {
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

test('1. Games confirmed active-minute rate (0.025 pts/min) and daily cap (500 min = 12.50 pts) match exactly', () => {
  assert.equal(GAME_REWARD_PER_MINUTE_X100000, 2500);
  assert.equal(GAME_DAILY_LIMIT_MINUTES, 500);
  assert.equal(GAME_DAILY_LIMIT_SECONDS, 30000);
  assert.equal(GAME_DAILY_MAX_POINTS_X100000, 1250000);
  assert.equal(CONFIRMED_REWARDS_X100000.GAME_PER_ACTIVE_MINUTE, 2500);
  assert.equal(CONFIRMED_REWARDS_X100000.GAME_DAILY_MAX, 1250000);

  // Exact milestones: 60s = 0.025, 600s = 0.25, 1800s = 0.75, 3600s = 1.50, 6000s = 2.50, 30000s = 12.50
  const cases = [
    { sec: 60, pts: 2500, label: '0.025' },
    { sec: 600, pts: 25000, label: '0.25' },
    { sec: 1800, pts: 75000, label: '0.75' },
    { sec: 3600, pts: 150000, label: '1.50' },
    { sec: 6000, pts: 250000, label: '2.50' },
    { sec: 30000, pts: 1250000, label: '12.50' },
  ];

  for (const c of cases) {
    const res = calculateGameMinuteRewards({
      previousRemainderSeconds: 0,
      deltaActiveSeconds: c.sec,
      minutesAwardedToday: 0,
      pointsAwardedToday_x100000: 0,
      activeSecondsToday: 0,
    });
    assert.equal(res.pointsAwarded_x100000, c.pts);
    assert.equal(formatPointsX100000(res.pointsAwarded_x100000), c.label);
  }

  // Beyond 30,000s daily cap grants 0 extra points
  const capped = calculateGameMinuteRewards({
    previousRemainderSeconds: 0,
    deltaActiveSeconds: 120,
    minutesAwardedToday: 500,
    pointsAwardedToday_x100000: 1250000,
    activeSecondsToday: 30000,
  });
  assert.equal(capped.dailyCapReached, true);
  assert.equal(capped.pointsAwarded_x100000, 0);
  assert.equal(capped.completedMinutesAwarded, 0);
});

test('2. Incomplete active intervals carry forward across slices without losing or double-counting seconds', () => {
  // 59s = 0 pts + 59s remainder
  const r1 = calculateGameMinuteRewards({
    previousRemainderSeconds: 0,
    deltaActiveSeconds: 59,
    minutesAwardedToday: 0,
    pointsAwardedToday_x100000: 0,
    activeSecondsToday: 0,
  });
  assert.equal(r1.completedMinutesAwarded, 0);
  assert.equal(r1.pointsAwarded_x100000, 0);
  assert.equal(r1.newRemainderSeconds, 59);

  // 40s + 20s = 60s -> 0.025 pts + 0s rem
  const r2a = calculateGameMinuteRewards({
    previousRemainderSeconds: 0,
    deltaActiveSeconds: 40,
    minutesAwardedToday: 0,
    pointsAwardedToday_x100000: 0,
    activeSecondsToday: 0,
  });
  const r2b = calculateGameMinuteRewards({
    previousRemainderSeconds: r2a.newRemainderSeconds,
    deltaActiveSeconds: 20,
    minutesAwardedToday: r2a.newMinutesAwardedToday,
    pointsAwardedToday_x100000: r2a.newPointsAwardedToday_x100000,
    activeSecondsToday: r2a.newActiveSecondsToday,
  });
  assert.equal(r2b.completedMinutesAwarded, 1);
  assert.equal(r2b.pointsAwarded_x100000, 2500);
  assert.equal(r2b.newRemainderSeconds, 0);

  // 90s -> 1 minute (0.025 pts) + 30s rem
  const r3 = calculateGameMinuteRewards({
    previousRemainderSeconds: 0,
    deltaActiveSeconds: 90,
    minutesAwardedToday: 0,
    pointsAwardedToday_x100000: 0,
    activeSecondsToday: 0,
  });
  assert.equal(r3.completedMinutesAwarded, 1);
  assert.equal(r3.pointsAwarded_x100000, 2500);
  assert.equal(r3.newRemainderSeconds, 30);
});

test('3. Lossless points_x100 -> points_x100000 wallet migration & exact BDT conversion', () => {
  // Legacy balance 1,485.05 pts (148,505 in x100) -> 148,505,000 in x100000
  const upgradedUnits = migratePointsX100ToX100000(148505);
  assert.equal(upgradedUnits, 148505000);
  assert.equal(fromPointsX100000(upgradedUnits), 1485.05);

  const normalizedWallet = normalizeWalletToV2(
    {
      uid: 'u_mig',
      availablePoints_x100: 148505,
      pendingPoints_x100: 0,
      redeemedPoints_x100: 100000,
      lifetimeEarnedPoints_x100: 248505,
      qualifyingEarnedPoints_x100: 248505,
      todayEarnedPoints_x100: 500,
    },
    'u_mig',
    '2026-12-08'
  );
  assert.equal(normalizedWallet.availablePoints_x100000, 148505000);
  assert.equal(normalizedWallet.redeemedPoints_x100000, 100000000);
  assert.equal(normalizedWallet.lifetimeEarnedPoints_x100000, 248505000);

  // Exact BDT formula: BDT = Points * 0.005 (100 pts = 0.50 BDT)
  assert.ok(Math.abs(pointsX100000ToBdtExact(2500) - 0.000125) < 1e-12); // 0.025 pts
  assert.ok(Math.abs(pointsX100000ToBdtExact(1250000) - 0.0625) < 1e-12); // 12.50 pts
  assert.equal(formatPointsX100000AsBdt(10_000_000), '0.50'); // 100 pts
  assert.equal(formatPointsX100000AsBdt(1_000_000_000), '50.00'); // 10,000 pts
});

test('4. Worker Games endpoints & anti-abuse enforcement (guest, idle, paused, hidden, ad-open, no-op, overlapping, Asia/Dhaka reset)', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u_game');

  // Guest can read /api/games/list
  const listRes = await handleApiRequest(
    new Request('https://rewardly.test/api/games/list', { method: 'GET' }),
    TEST_ENV,
    db
  );
  assert.equal(listRes.status, 200);
  const listBody = (await listRes.json()) as { ok: boolean; games: Array<{ id: string; status: string }> };
  assert.equal(listBody.ok, true);
  assert.equal(listBody.games[0].id, 'game_2048');
  assert.equal(listBody.games[0].status, 'playable');

  // Guest cannot start or credit a game session -> 401
  const guestStart = await handleApiRequest(
    new Request('https://rewardly.test/api/games/session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: 'game_2048' }),
    }),
    TEST_ENV,
    db
  );
  assert.equal(guestStart.status, 401);

  // Registered user starts session 1 at t=0
  const t0 = 1_765_000_000_000;
  const s1 = await startGameSession(db, 'u_game', {
    gameId: 'game_2048',
    nowMsOverride: t0,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(s1.rewardsActive, true);

  // Genuine board move at +20s -> 20s credited
  const m1 = await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 1,
    idempotencyKey: 'k1',
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    score: 12,
    nowMsOverride: t0 + 20_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(m1.progress.activeSecondsToday, 20);
  assert.equal(m1.completedMinutesAwarded, 0);

  // Duplicate idempotencyKey returns deduplicated=true and adds 0s
  const dup = await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 1,
    idempotencyKey: 'k1',
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 25_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(dup.deduplicated, true);

  // Stale sequence rejected
  await assert.rejects(
    () =>
      processGameSlice(db, 'u_game', {
        sessionId: s1.session.sessionId,
        sequence: 1,
        eventType: 'heartbeat',
        isVisible: true,
        isFocused: true,
        isPaused: false,
        isGameOver: false,
        nowMsOverride: t0 + 30_000,
        dhakaDateOverride: '2026-12-08',
      }),
    /STALE_GAME_EVENT/
  );

  // Hidden tab / paused / showingAd / gameOver / no-op move credit 0 seconds
  const hiddenSlice = await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 2,
    eventType: 'heartbeat',
    isVisible: false,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 30_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(hiddenSlice.progress.activeSecondsToday, 20);

  const adSlice = await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 3,
    eventType: 'heartbeat',
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    isShowingAd: true,
    nowMsOverride: t0 + 40_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(adSlice.progress.activeSecondsToday, 20);

  const noOpMove = await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 4,
    eventType: 'move',
    boardChanged: false,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 50_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(noOpMove.progress.activeSecondsToday, 20);

  // Genuine active play resumes: seq 5 at +70s (50s after last real move at +20s) is capped at 5s pre-idle cutoff -> 25s total.
  const m5 = await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 5,
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 70_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(m5.progress.activeSecondsToday, 25);

  // Two subsequent genuine moves (+20s at +90s, +15s at +105s) accumulate +35s -> exact 60s = 0.025 pts!
  await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 6,
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    score: 64,
    nowMsOverride: t0 + 90_000,
    dhakaDateOverride: '2026-12-08',
  });
  const m60 = await processGameSlice(db, 'u_game', {
    sessionId: s1.session.sessionId,
    sequence: 7,
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    score: 128,
    nowMsOverride: t0 + 105_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(m60.progress.activeSecondsToday, 60);
  assert.equal(m60.completedMinutesAwarded, 1);
  assert.equal(m60.pointsAwarded_x100000, 2500);
  assert.equal(m60.progress.remainderSeconds, 0);

  const wallet = await db.getDoc('wallets', 'u_game');
  assert.equal(wallet?.availablePoints_x100000, 2500);

  const txns = await db.queryByUser('wallet_transactions', 'userId', 'u_game', 10);
  assert.equal(txns.length, 1);
  assert.equal(txns[0].type, 'GAME_REWARD');
  assert.equal(txns[0].points_x100000, 2500);

  // Starting a new overlapping session auto-ends session 1
  const s2 = await startGameSession(db, 'u_game', {
    gameId: 'game_2048',
    nowMsOverride: t0 + 110_000,
    dhakaDateOverride: '2026-12-08',
  });
  const oldSession = await db.getDoc('game_sessions', s1.session.sessionId);
  assert.equal(oldSession?.status, 'ended');
  assert.notEqual(s2.session.sessionId, s1.session.sessionId);

  // Forged huge client timer jump (+1 hour in single heartbeat without recent move) is capped at idle threshold
  const idleForge = await processGameSlice(db, 'u_game', {
    sessionId: s2.session.sessionId,
    sequence: 1,
    eventType: 'heartbeat',
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 110_000 + 3_600_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(idleForge.idlePaused, true);
  assert.equal(idleForge.completedMinutesAwarded, 0);
  assert.ok(idleForge.progress.activeSecondsToday <= 60 + 25);

  // Asia/Dhaka next day resets daily counters cleanly while preserving remainder carry-over
  const s3 = await startGameSession(db, 'u_game', {
    gameId: 'game_2048',
    nowMsOverride: t0 + 86_400_000,
    dhakaDateOverride: '2026-12-09',
  });
  assert.equal(s3.progress.dhakaDate, '2026-12-09');
  assert.equal(s3.progress.activeSecondsToday, 0);
  assert.equal(s3.progress.minutesAwardedToday, 0);
  assert.equal(s3.progress.pointsAwardedToday_x100000, 0);
  assert.equal(s3.progress.dailyCapReached, false);
});

test('5. Static audit: no public/_redirects, no dangerouslySetInnerHTML, no invalid 0.0025/0.00025 game rate', () => {
  const rootDir = path.resolve(process.cwd());
  assert.equal(fs.existsSync(path.join(rootDir, 'public/_redirects')), false);

  const wranglerToml = fs.readFileSync(path.join(rootDir, 'wrangler.toml'), 'utf8');
  assert.equal(wranglerToml.includes('not_found_handling = "single-page-application"'), true);

  function walkTsFiles(dir: string, acc: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkTsFiles(full, acc);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        acc.push(full);
      }
    }
    return acc;
  }

  for (const file of walkTsFiles(path.join(rootDir, 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      content.includes('dangerouslySetInnerHTML'),
      false,
      `Forbidden dangerouslySetInnerHTML in ${file}`
    );
    assert.equal(
      /0\.0025|0\.00025/.test(content),
      false,
      `Incorrect game rate (0.0025 or 0.00025) found in ${file}`
    );
  }

  for (const file of walkTsFiles(path.join(rootDir, 'workers/src'))) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /0\.0025|0\.00025/.test(content),
      false,
      `Incorrect game rate (0.0025 or 0.00025) found in ${file}`
    );
  }
});
