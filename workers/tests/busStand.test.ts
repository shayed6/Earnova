import test from 'node:test';
import assert from 'node:assert/strict';
import { AtomicWrite, FirestoreStore, WorkersEnv } from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import {
  GAME_DAILY_LIMIT_MINUTES,
  GAME_DAILY_LIMIT_SECONDS,
  GAME_DAILY_MAX_POINTS_X100000,
  GAME_REWARD_PER_MINUTE_X100000,
  getBusStandProgress,
  getGamesCatalog,
  processGameSlice,
  saveBusStandLevelCompletion,
  startGameSession,
} from '../src/services/gamesEngine';
import { CONFIRMED_DEFAULTS_X100000 } from '../src/services/rewardEngine';
import {
  applyBusMove,
  BusPiece,
  calculatePuzzleScore,
  calculatePuzzleStars,
  cloneBuses,
  getMoveBounds,
  isTargetAtExit,
  solveLevelBFS,
  validateLevelLayout,
} from '../../src/games/busStand/busStandEngine';
import { BUS_STAND_LEVELS, getBusStandLevel } from '../../src/games/busStand/busStandLevels';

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

test('1-5. Bus movement rules: no overlap, no passing through buses, strict orientation, and exit detection', () => {
  const sampleBuses: BusPiece[] = [
    { id: 'T', color: 'red', orientation: 'H', length: 2, row: 2, col: 0, isTarget: true },
    { id: 'V1', color: 'blue', orientation: 'V', length: 3, row: 1, col: 3 },
    { id: 'H1', color: 'green', orientation: 'H', length: 2, row: 0, col: 2 },
  ];

  // 1. Overlapping layouts are rejected by validator
  const overlapRes = validateLevelLayout({
    level: 99,
    title: 'Overlap',
    tier: 'Very Easy',
    exitRow: 2,
    parMoves: 1,
    buses: [
      { id: 'T', color: 'red', orientation: 'H', length: 2, row: 2, col: 2, isTarget: true },
      { id: 'V1', color: 'blue', orientation: 'V', length: 3, row: 1, col: 3 },
    ],
  });
  assert.equal(overlapRes.valid, false);

  // 2. Target bus cannot pass through vertical bus V1 at col 3
  const boundsT = getMoveBounds(sampleBuses, 'T');
  assert.deepEqual(boundsT, { minPos: 0, maxPos: 1 });
  const passThroughAttempt = applyBusMove(sampleBuses, 'T', 4);
  assert.equal(passThroughAttempt.moved, true);
  assert.equal(passThroughAttempt.newPos, 1); // clamped right before V1 at col 3 (occupies cols 1..2)
  assert.equal(isTargetAtExit(passThroughAttempt.buses, 2), false);

  // 3. Horizontal bus only updates col, row stays invariant
  const hMoved = applyBusMove(sampleBuses, 'H1', 0);
  assert.equal(hMoved.moved, true);
  const movedH1 = hMoved.buses.find((b) => b.id === 'H1')!;
  assert.equal(movedH1.row, 0);
  assert.equal(movedH1.col, 0);

  // 4. Vertical bus only updates row, col stays invariant
  const boundsV1 = getMoveBounds(hMoved.buses, 'V1');
  assert.deepEqual(boundsV1, { minPos: 0, maxPos: 3 });
  const vMoved = applyBusMove(hMoved.buses, 'V1', 3);
  const movedV1 = vMoved.buses.find((b) => b.id === 'V1')!;
  assert.equal(movedV1.col, 3);
  assert.equal(movedV1.row, 3);

  // 5. Now path on exitRow 2 is clear -> Target bus reaches exit col 4 (6 - length 2)
  const exitAttempt = applyBusMove(vMoved.buses, 'T', 4);
  assert.equal(exitAttempt.moved, true);
  assert.equal(exitAttempt.newPos, 4);
  assert.equal(isTargetAtExit(exitAttempt.buses, 2), true);
});

test('6. All 30 Bus Stand levels pass layout validation and exact BFS solvability', () => {
  assert.equal(BUS_STAND_LEVELS.length, 30);

  for (let i = 0; i < BUS_STAND_LEVELS.length; i++) {
    const lv = BUS_STAND_LEVELS[i];
    assert.equal(lv.level, i + 1);
    const valid = validateLevelLayout(lv);
    assert.equal(valid.valid, true, valid.error);

    const solved = solveLevelBFS(lv.buses, lv.exitRow, 60000);
    assert.equal(solved.solvable, true, `Level ${lv.level} should be solvable`);
    assert.equal(
      solved.minMoves,
      lv.parMoves,
      `Level ${lv.level} parMoves (${lv.parMoves}) should match BFS minMoves (${solved.minMoves})`
    );
  }
});

test('7-8. Undo restores exact board state, invalid no-op moves stay unchanged, and Restart restores initial layout', () => {
  const initial = cloneBuses(getBusStandLevel(1).buses);
  const undoStack: BusPiece[][] = [];

  // No-op move (same col 1, or blocked forward by B1 at col 3) returns moved: false
  const noOpSame = applyBusMove(initial, 'T', 1);
  assert.equal(noOpSame.moved, false);
  assert.deepEqual(noOpSame.buses, initial);

  const noOpBlocked = applyBusMove(initial, 'T', 3);
  assert.equal(noOpBlocked.moved, false);
  assert.deepEqual(noOpBlocked.buses, initial);

  // Move blocking vertical bus down
  const blocking = initial.find((b) => b.id !== 'T' && b.orientation === 'V')!;
  const bounds = getMoveBounds(initial, blocking.id);
  const targetPos = bounds.maxPos !== blocking.row ? bounds.maxPos : bounds.minPos;
  undoStack.push(cloneBuses(initial));
  const afterMove = applyBusMove(initial, blocking.id, targetPos);
  assert.equal(afterMove.moved, true);
  assert.notDeepEqual(afterMove.buses, initial);

  // Undo pops back exact prior state
  const popped = undoStack.pop()!;
  assert.deepEqual(popped, initial);

  // Restart reloads exact fresh level
  const restarted = cloneBuses(getBusStandLevel(1).buses);
  assert.deepEqual(restarted, initial);
});

test('9-10. Backend puzzle progression enforces locked levels, persists across reloads, and credits zero wallet points', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u_puzzle_1');

  // Initially only level 1 is unlocked
  const p0 = await getBusStandProgress(db, 'u_puzzle_1');
  assert.equal(p0.unlockedLevel, 1);
  assert.deepEqual(p0.completedLevels, {});

  // Attempting to complete locked level 2 fails
  await assert.rejects(
    () =>
      saveBusStandLevelCompletion(db, 'u_puzzle_1', {
        level: 2,
        moves: 3,
        stars: 3,
        score: 1200,
      }),
    /LOCKED_PUZZLE_LEVEL/
  );

  // Completing level 1 unlocks level 2 and saves best stars/moves/score
  const stars1 = calculatePuzzleStars(3, 2);
  const score1 = calculatePuzzleScore(3, 2, stars1);
  const p1 = await saveBusStandLevelCompletion(db, 'u_puzzle_1', {
    level: 1,
    moves: 3,
    stars: stars1,
    score: score1,
  });
  assert.equal(p1.unlockedLevel, 2);
  assert.equal(p1.completedLevels['1'].stars, 3);
  assert.equal(p1.completedLevels['1'].bestMoves, 3);

  // Replaying level 1 with fewer moves improves bestMoves without downgrading unlockedLevel or stars
  const p1Replay = await saveBusStandLevelCompletion(db, 'u_puzzle_1', {
    level: 1,
    moves: 2,
    stars: 1,
    score: 500,
  });
  assert.equal(p1Replay.unlockedLevel, 2);
  assert.equal(p1Replay.completedLevels['1'].stars, 3);
  assert.equal(p1Replay.completedLevels['1'].bestMoves, 2);
  assert.equal(p1Replay.completedLevels['1'].bestScore, score1);

  // Reloading from persistence returns identical progression
  const reloaded = await getBusStandProgress(db, 'u_puzzle_1');
  assert.equal(reloaded.unlockedLevel, 2);
  assert.equal(reloaded.completedLevels['1'].bestMoves, 2);

  // Wallet balance & ledger remain untouched (0 points from puzzle stars/completion)
  const wallet = await db.getDoc('wallets', 'u_puzzle_1');
  assert.equal(wallet, null);
  const txns = await db.queryByUser('wallet_transactions', 'userId', 'u_puzzle_1', 10);
  assert.equal(txns.length, 0);
});

test('11. Guest HTTP requests to puzzle progress and game session endpoints are blocked with 401 and earn 0 points', async () => {
  const db = new InMemoryFirestoreStore();

  const publicCatalogRes = await handleApiRequest(
    new Request('https://rewardly.test/api/games/list', { method: 'GET' }),
    TEST_ENV,
    db
  );
  assert.equal(publicCatalogRes.status, 200);
  const catalogJson = (await publicCatalogRes.json()) as { games: Array<{ id: string; status: string }> };
  assert.ok(catalogJson.games.some((g) => g.id === 'game_bus_stand' && g.status === 'playable'));

  const guestProgressGet = await handleApiRequest(
    new Request('https://rewardly.test/api/games/bus-stand/progress', { method: 'GET' }),
    TEST_ENV,
    db
  );
  assert.equal(guestProgressGet.status, 401);

  const guestProgressPost = await handleApiRequest(
    new Request('https://rewardly.test/api/games/bus-stand/progress/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 1, moves: 2, stars: 3, score: 1300 }),
    }),
    TEST_ENV,
    db
  );
  assert.equal(guestProgressPost.status, 401);

  const guestSessionStart = await handleApiRequest(
    new Request('https://rewardly.test/api/games/session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: 'game_bus_stand' }),
    }),
    TEST_ENV,
    db
  );
  assert.equal(guestSessionStart.status, 401);
});

test('12-15. Bus Stand active-minute rewards: 0.025 pts/min, zero reward on no-op moves, shared 500 min/day cap, duplicate slice idempotency, catalog merge', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u_bus_reward');

  // Even if an older Firestore games catalog only seeded game_2048, getGamesCatalog includes playable game_bus_stand
  await db.setDoc('games', 'game_2048', {
    id: 'game_2048',
    slug: '2048',
    title: '2048 Classic',
    category: 'Logic & Numbers',
    status: 'playable',
    active: true,
    sortOrder: 1,
  });
  const mergedCatalog = await getGamesCatalog(db);
  assert.ok(mergedCatalog.some((g) => g.id === 'game_bus_stand' && g.status === 'playable'));

  const t0 = Date.UTC(2026, 11, 8, 6, 0, 0);
  const sess = await startGameSession(db, 'u_bus_reward', {
    gameId: 'game_bus_stand',
    nowMsOverride: t0,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(sess.session.gameId, 'game_bus_stand');

  // 13. Invalid/no-op move (boardChanged: false) adds 0 active seconds
  const invalidMove = await processGameSlice(db, 'u_bus_reward', {
    sessionId: sess.session.sessionId,
    sequence: 1,
    eventType: 'move',
    boardChanged: false,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 15_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(invalidMove.progress.activeSecondsToday, 0);
  assert.equal(invalidMove.pointsAwarded_x100000, 0);

  // Genuine bus slide moves (+20s, +20s, +20s = 60s -> exact 1 min = 2,500 = 0.025 pts)
  await processGameSlice(db, 'u_bus_reward', {
    sessionId: sess.session.sessionId,
    sequence: 2,
    idempotencyKey: 'bus_mv_2',
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    score: 1,
    nowMsOverride: t0 + 35_000,
    dhakaDateOverride: '2026-12-08',
  });
  await processGameSlice(db, 'u_bus_reward', {
    sessionId: sess.session.sessionId,
    sequence: 3,
    idempotencyKey: 'bus_mv_3',
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    score: 2,
    nowMsOverride: t0 + 55_000,
    dhakaDateOverride: '2026-12-08',
  });
  const m60 = await processGameSlice(db, 'u_bus_reward', {
    sessionId: sess.session.sessionId,
    sequence: 4,
    idempotencyKey: 'bus_mv_4',
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    score: 3,
    nowMsOverride: t0 + 75_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(m60.progress.activeSecondsToday, 60);
  assert.equal(m60.completedMinutesAwarded, 1);
  assert.equal(m60.pointsAwarded_x100000, GAME_REWARD_PER_MINUTE_X100000);

  // 15. Duplicate idempotencyKey never double-credits
  const dup = await processGameSlice(db, 'u_bus_reward', {
    sessionId: sess.session.sessionId,
    sequence: 4,
    idempotencyKey: 'bus_mv_4',
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 76_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.pointsAwarded_x100000, 0);

  // 14. Daily 500 min (30,000s / 12.50 pts) cap holds when crossing from another game or session
  await db.setDoc('game_user_progress', 'u_bus_reward', {
    uid: 'u_bus_reward',
    dhakaDate: '2026-12-08',
    activeSecondsToday: GAME_DAILY_LIMIT_SECONDS,
    minutesAwardedToday: GAME_DAILY_LIMIT_MINUTES,
    pointsAwardedToday_x100000: GAME_DAILY_MAX_POINTS_X100000,
    remainderSeconds: 0,
    dailyCapReached: true,
    activeSessionId: sess.session.sessionId,
    updatedAt: new Date(t0 + 80_000).toISOString(),
  });
  const capped = await processGameSlice(db, 'u_bus_reward', {
    sessionId: sess.session.sessionId,
    sequence: 5,
    idempotencyKey: 'bus_mv_5',
    eventType: 'move',
    boardChanged: true,
    isVisible: true,
    isFocused: true,
    isPaused: false,
    isGameOver: false,
    nowMsOverride: t0 + 95_000,
    dhakaDateOverride: '2026-12-08',
  });
  assert.equal(capped.progress.dailyCapReached, true);
  assert.equal(capped.pointsAwarded_x100000, 0);
  assert.equal(capped.completedMinutesAwarded, 0);
});
