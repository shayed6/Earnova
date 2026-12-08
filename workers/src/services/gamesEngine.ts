import { AtomicWrite, FirestoreStore } from '../repositories/firestoreRest';
import {
  applyAtomicWalletLedger,
  formatX100000,
  getDhakaDate,
  getGlobalSettings,
} from './rewardEngine';

export const GAME_REWARD_PER_MINUTE_X100000 = 2500; // 0.025 points per verified active minute
export const GAME_DAILY_LIMIT_MINUTES = 500; // 500 active minutes / Asia/Dhaka day
export const GAME_DAILY_LIMIT_SECONDS = 30000; // 500 * 60 seconds
export const GAME_DAILY_MAX_POINTS_X100000 = 1250000; // 12.50 points
export const GAME_MAX_SLICE_SECONDS = 25; // Maximum server time slice accepted per single heartbeat/event
export const GAME_IDLE_THRESHOLD_MS = 35000; // Stop crediting time after 35s without genuine board-changing interaction

export interface GameSettingsDoc {
  rewardEnabled: boolean;
  rewardPerActiveMinute_x100000: number;
  dailyActiveLimitMinutes: number;
  dailyActiveLimitSeconds: number;
  dailyMaxPoints_x100000: number;
  advertisementEnabled: boolean;
  adProviderLabel: string;
  updatedAt: string;
}

export const DEFAULT_GAME_SETTINGS: GameSettingsDoc = {
  rewardEnabled: true,
  rewardPerActiveMinute_x100000: GAME_REWARD_PER_MINUTE_X100000,
  dailyActiveLimitMinutes: GAME_DAILY_LIMIT_MINUTES,
  dailyActiveLimitSeconds: GAME_DAILY_LIMIT_SECONDS,
  dailyMaxPoints_x100000: GAME_DAILY_MAX_POINTS_X100000,
  advertisementEnabled: false,
  adProviderLabel: 'Games Banner Provider (Disabled by Default)',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_GAMES_CATALOG = [
  {
    id: 'game_2048',
    slug: '2048',
    title: '2048 Classic',
    titleBn: '২০৪৮ ক্লাসিক',
    category: 'Logic & Numbers',
    categoryBn: 'যুক্তি ও সংখ্যা',
    description: 'Slide and merge matching crystal tiles to reach 2048. Earn 0.025 pts per active minute.',
    descriptionBn: 'একই সংখ্যার টাইল মিলিয়ে ২০৪৮ তৈরি করুন। প্রতি সক্রিয় মিনিটে ০.০২৫ পয়েন্ট।',
    thumbnailUrl: '/src/assets/images/game_thumb_2048_1796719061144.jpg',
    status: 'playable',
    active: true,
    sortOrder: 1,
    featured: true,
  },
  {
    id: 'game_bus_stand',
    slug: 'bus-stand',
    title: 'Bus Stand: Short Puzzle',
    titleBn: 'বাস স্ট্যান্ড: শর্ট পাজল',
    category: 'Parking & Traffic Puzzle',
    categoryBn: 'পার্কিং ও ট্রাফিক পাজল',
    description: 'Slide parked buses out of the crowded stand to clear the exit path across 30 levels.',
    descriptionBn: 'ভিড়ের বাস স্ট্যান্ড থেকে বাসগুলো সরিয়ে ৩০টি লেভেলে লাল বাস বের করার পথ পরিষ্কার করুন।',
    thumbnailUrl: '/src/assets/images/game_thumb_bus_stand_1796721338985.jpg',
    status: 'playable',
    active: true,
    sortOrder: 2,
    featured: true,
  },
  {
    id: 'game_word_puzzle',
    slug: 'word-puzzle',
    title: 'Word Sprint',
    titleBn: 'ওয়ার্ড স্প্রিন্ট',
    category: 'Word & Vocabulary',
    categoryBn: 'শব্দ ও ভোকাবুলারি',
    description: 'Build crisp English and Bangla word chains before the round timer resets.',
    descriptionBn: 'সময়ের মধ্যে সঠিক ইংরেজি ও বাংলা শব্দের চেইন তৈরি করুন।',
    thumbnailUrl: '/src/assets/images/game_thumb_word_puzzle_1796719063709.jpg',
    status: 'coming_soon',
    active: true,
    sortOrder: 3,
  },
  {
    id: 'game_memory_match',
    slug: 'memory-match',
    title: 'Memory Match',
    titleBn: 'মেমোরি ম্যাচ',
    category: 'Brain Training',
    categoryBn: 'মস্তিষ্ক চর্চা',
    description: 'Flip crystal cards and pair identical emblems with the fewest moves.',
    descriptionBn: 'সর্বনিম্ন চালে একই প্রতীকের কার্ডগুলো মিলিয়ে নিন।',
    thumbnailUrl: '/src/assets/images/game_thumb_memory_match_1796719060727.jpg',
    status: 'coming_soon',
    active: true,
    sortOrder: 4,
  },
  {
    id: 'game_sudoku_sprint',
    slug: 'sudoku-sprint',
    title: 'Sudoku Grid',
    titleBn: 'সুডোকু গ্রিড',
    category: 'Classic Puzzle',
    categoryBn: 'ক্লাসিক পাজল',
    description: 'Daily 9x9 logic puzzles designed for focus and calm mental clarity.',
    descriptionBn: 'মনোযোগ ও যুক্তিবোধ বাড়াতে দৈনিক ৯×৯ সুডোকু চ্যালেঞ্জ।',
    thumbnailUrl: '/src/assets/images/game_thumb_sudoku_1796719061842.jpg',
    status: 'coming_soon',
    active: true,
    sortOrder: 5,
  },
];

export async function getGameSettings(db: FirestoreStore): Promise<GameSettingsDoc> {
  const doc = await db.getDoc('game_settings', 'global');
  if (!doc) return { ...DEFAULT_GAME_SETTINGS };
  const rewardPerActiveMinute_x100000 = Math.max(
    0,
    Math.trunc(Number(doc.rewardPerActiveMinute_x100000 ?? GAME_REWARD_PER_MINUTE_X100000))
  );
  const dailyActiveLimitMinutes = Math.max(
    1,
    Math.trunc(Number(doc.dailyActiveLimitMinutes ?? GAME_DAILY_LIMIT_MINUTES))
  );
  return {
    rewardEnabled: doc.rewardEnabled !== false,
    rewardPerActiveMinute_x100000,
    dailyActiveLimitMinutes,
    dailyActiveLimitSeconds: dailyActiveLimitMinutes * 60,
    dailyMaxPoints_x100000: dailyActiveLimitMinutes * rewardPerActiveMinute_x100000,
    advertisementEnabled: doc.advertisementEnabled === true,
    adProviderLabel: String(doc.adProviderLabel || DEFAULT_GAME_SETTINGS.adProviderLabel),
    updatedAt: String(doc.updatedAt || DEFAULT_GAME_SETTINGS.updatedAt),
  };
}

export async function getGamesCatalog(db: FirestoreStore) {
  const rows = await db.listCollection('games', 50);
  if (!rows || rows.length === 0) {
    return DEFAULT_GAMES_CATALOG;
  }
  const byId = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    if (row.id) byId.set(String(row.id), row);
  }
  for (const def of DEFAULT_GAMES_CATALOG) {
    if (def.status === 'playable' && !byId.has(def.id)) {
      byId.set(def.id, def);
    }
  }
  return Array.from(byId.values())
    .filter((r) => r.active !== false)
    .sort((a, b) => Number(a.sortOrder ?? 99) - Number(b.sortOrder ?? 99));
}

function normalizeDailyProgress(
  doc: Record<string, unknown> | null,
  uid: string,
  dhakaDate: string,
  settings: GameSettingsDoc
) {
  const sameDay = doc && doc.dhakaDate === dhakaDate;
  const activeSecondsToday = sameDay ? Math.max(0, Math.trunc(Number(doc?.activeSecondsToday ?? 0))) : 0;
  const minutesAwardedToday = sameDay ? Math.max(0, Math.trunc(Number(doc?.minutesAwardedToday ?? 0))) : 0;
  const pointsAwardedToday_x100000 = sameDay
    ? Math.max(0, Math.trunc(Number(doc?.pointsAwardedToday_x100000 ?? 0)))
    : 0;
  const remainderSeconds = Math.max(0, Math.min(59, Math.trunc(Number(doc?.remainderSeconds ?? 0))));
  const dailyCapReached =
    minutesAwardedToday >= settings.dailyActiveLimitMinutes ||
    pointsAwardedToday_x100000 >= settings.dailyMaxPoints_x100000 ||
    activeSecondsToday >= settings.dailyActiveLimitSeconds;

  return {
    uid,
    dhakaDate,
    activeSecondsToday,
    minutesAwardedToday,
    pointsAwardedToday_x100000,
    remainderSeconds: dailyCapReached ? 0 : remainderSeconds,
    dailyLimitMinutes: settings.dailyActiveLimitMinutes,
    dailyMaxPoints_x100000: settings.dailyMaxPoints_x100000,
    rewardPerActiveMinute_x100000: settings.rewardPerActiveMinute_x100000,
    dailyCapReached,
    activeSessionId: doc?.activeSessionId ? String(doc.activeSessionId) : null,
    updatedAt: String(doc?.updatedAt || new Date().toISOString()),
  };
}

export async function getGamesSummary(
  db: FirestoreStore,
  uid: string,
  dhakaDateOverride?: string
) {
  const [settings, progressDoc, games, recentLedger] = await Promise.all([
    getGameSettings(db),
    db.getDoc('game_user_progress', uid),
    getGamesCatalog(db),
    db.queryByUser('game_reward_ledger', 'userId', uid, 20),
  ]);
  const dhakaDate = dhakaDateOverride || getDhakaDate();
  const progress = normalizeDailyProgress(progressDoc, uid, dhakaDate, settings);
  return {
    settings,
    progress,
    games,
    recentLedger,
  };
}

export async function startGameSession(
  db: FirestoreStore,
  uid: string,
  params: {
    gameId: string;
    nowMsOverride?: number;
    dhakaDateOverride?: string;
  }
) {
  const userDoc = await db.getDoc('users', uid);
  if (userDoc && userDoc.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const [globalSettings, gameSettings, catalog, progressDoc] = await Promise.all([
    getGlobalSettings(db),
    getGameSettings(db),
    getGamesCatalog(db),
    db.getDoc('game_user_progress', uid),
  ]);

  const gameItem = catalog.find((g) => String(g.id) === params.gameId);
  if (!gameItem || gameItem.active === false) {
    throw new Error('GAME_NOT_FOUND');
  }
  if (gameItem.status !== 'playable') {
    throw new Error('GAME_NOT_PLAYABLE');
  }

  const nowMs = params.nowMsOverride ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dhakaDate = params.dhakaDateOverride || getDhakaDate(new Date(nowMs));
  const progress = normalizeDailyProgress(progressDoc, uid, dhakaDate, gameSettings);

  const writes: AtomicWrite[] = [];

  // Close any overlapping active/paused session so two concurrent tabs never stack points
  if (progress.activeSessionId) {
    const prevSession = await db.getDoc('game_sessions', progress.activeSessionId);
    if (prevSession && prevSession.status !== 'ended') {
      writes.push({
        collection: 'game_sessions',
        docId: progress.activeSessionId,
        data: {
          ...prevSession,
          status: 'ended',
          endedAt: nowIso,
          updatedAt: nowIso,
        },
      });
    }
  }

  const sessionId = `gsess_${uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12)}_${nowMs}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  const sessionDoc = {
    sessionId,
    userId: uid,
    gameId: params.gameId,
    status: 'active',
    dhakaDate,
    startedAt: nowIso,
    lastInteractionAt: nowIso,
    lastInteractionAtMs: nowMs,
    lastAccountedAtMs: nowMs,
    lastHeartbeatAt: nowIso,
    lastSequence: 0,
    lastIdempotencyKey: '',
    verifiedActiveSeconds: 0,
    awardedMinutes: 0,
    awardedPoints_x100000: 0,
    bestScore: 0,
    moveCount: 0,
    updatedAt: nowIso,
  };

  const nextProgress = {
    ...progress,
    activeSessionId: sessionId,
    updatedAt: nowIso,
  };

  writes.push(
    {
      collection: 'game_sessions',
      docId: sessionId,
      mustNotExist: true,
      data: sessionDoc,
    },
    {
      collection: 'game_user_progress',
      docId: uid,
      data: nextProgress,
    }
  );

  await db.commitAtomic(writes);

  return {
    session: sessionDoc,
    progress: nextProgress,
    settings: gameSettings,
    rewardsActive: globalSettings.campaignToggles.games && gameSettings.rewardEnabled,
  };
}

interface ActiveSliceInput {
  sessionId: string;
  sequence: number;
  idempotencyKey?: string;
  eventType?: 'move' | 'new_game' | 'win' | 'game_over' | 'heartbeat' | 'pause' | 'resume' | 'end';
  boardChanged?: boolean;
  scoreDelta?: number;
  score?: number;
  isVisible: boolean;
  isFocused: boolean;
  isPaused: boolean;
  isGameOver: boolean;
  isShowingAd?: boolean;
  nowMsOverride?: number;
  dhakaDateOverride?: string;
}

export async function processGameSlice(
  db: FirestoreStore,
  uid: string,
  input: ActiveSliceInput
) {
  const session = await db.getDoc('game_sessions', input.sessionId);
  if (!session) {
    throw new Error('GAME_SESSION_NOT_FOUND');
  }
  if (session.userId !== uid) {
    throw new Error('FORBIDDEN');
  }
  if (session.status === 'ended') {
    throw new Error('GAME_SESSION_ENDED');
  }

  const lastSeq = Number(session.lastSequence ?? 0);
  if (
    input.idempotencyKey &&
    session.lastIdempotencyKey &&
    input.idempotencyKey === session.lastIdempotencyKey
  ) {
    const [settings, progressDoc] = await Promise.all([
      getGameSettings(db),
      db.getDoc('game_user_progress', uid),
    ]);
    const dhakaDate = input.dhakaDateOverride || getDhakaDate(new Date(input.nowMsOverride ?? Date.now()));
    return {
      deduplicated: true,
      session,
      progress: normalizeDailyProgress(progressDoc, uid, dhakaDate, settings),
      pointsAwarded_x100000: 0,
      completedMinutesAwarded: 0,
      idlePaused: false,
    };
  }

  if (!Number.isInteger(input.sequence) || input.sequence <= lastSeq) {
    throw new Error('STALE_GAME_EVENT');
  }

  const [globalSettings, gameSettings, progressDoc] = await Promise.all([
    getGlobalSettings(db),
    getGameSettings(db),
    db.getDoc('game_user_progress', uid),
  ]);

  const nowMs = input.nowMsOverride ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dhakaDate = input.dhakaDateOverride || getDhakaDate(new Date(nowMs));
  const progress = normalizeDailyProgress(progressDoc, uid, dhakaDate, gameSettings);

  const prevAccountedMs = Number(session.lastAccountedAtMs ?? nowMs);
  const prevInteractionMs = Number(session.lastInteractionAtMs ?? nowMs);
  const rawElapsedSec = Math.max(0, Math.floor((nowMs - prevAccountedMs) / 1000));

  const isMoveEvent = input.eventType === 'move';
  const genuineBoardMove = isMoveEvent && input.boardChanged === true && !input.isPaused && !input.isGameOver;

  // Compute bounded, verified active seconds without trusting client timers
  const rewardsEnabled = globalSettings.campaignToggles.games && gameSettings.rewardEnabled;
  const sessionCurrentlyActive = session.status === 'active' || input.eventType === 'resume';
  const isPlayableState =
    rewardsEnabled &&
    sessionCurrentlyActive &&
    input.isVisible === true &&
    input.isFocused === true &&
    input.isPaused !== true &&
    input.isGameOver !== true &&
    input.isShowingAd !== true;

  let eligibleSliceSeconds = 0;
  let idlePaused = false;

  if (isPlayableState && rawElapsedSec > 0 && !progress.dailyCapReached) {
    if (genuineBoardMove) {
      // Genuine move: credit up to IDLE_THRESHOLD window since previous interaction, bounded by MAX_SLICE_SECONDS
      const maxWindowSincePrevMove = Math.max(
        0,
        Math.floor((prevInteractionMs + GAME_IDLE_THRESHOLD_MS - prevAccountedMs) / 1000)
      );
      eligibleSliceSeconds = Math.min(rawElapsedSec, GAME_MAX_SLICE_SECONDS, maxWindowSincePrevMove);
    } else if (input.eventType !== 'move') {
      // Heartbeat / pause / end: only credit if genuine move occurred within idle threshold
      const msSinceInteraction = nowMs - prevInteractionMs;
      if (msSinceInteraction <= GAME_IDLE_THRESHOLD_MS) {
        eligibleSliceSeconds = Math.min(rawElapsedSec, GAME_MAX_SLICE_SECONDS);
      } else {
        // Only credit leftover seconds up to idle cutoff, then flag idlePaused
        const remainingBeforeIdleMs = prevInteractionMs + GAME_IDLE_THRESHOLD_MS - prevAccountedMs;
        eligibleSliceSeconds = Math.max(
          0,
          Math.min(rawElapsedSec, GAME_MAX_SLICE_SECONDS, Math.floor(remainingBeforeIdleMs / 1000))
        );
        idlePaused = true;
      }
    }
  }

  // Cap & calculate minute milestones + carryover
  const remainingSecondsQuota = Math.max(
    0,
    gameSettings.dailyActiveLimitSeconds - progress.activeSecondsToday
  );
  const addedEligibleSeconds = Math.min(eligibleSliceSeconds, remainingSecondsQuota);
  const accumulatedSeconds = progress.remainderSeconds + addedEligibleSeconds;
  const rawMinutes = Math.floor(accumulatedSeconds / 60);
  const remainingMinutesQuota = Math.max(
    0,
    gameSettings.dailyActiveLimitMinutes - progress.minutesAwardedToday
  );
  const completedMinutesAwarded = Math.min(rawMinutes, remainingMinutesQuota);
  const pointsAwarded_x100000 = completedMinutesAwarded * gameSettings.rewardPerActiveMinute_x100000;

  const newActiveSecondsToday = progress.activeSecondsToday + addedEligibleSeconds;
  const newMinutesAwardedToday = progress.minutesAwardedToday + completedMinutesAwarded;
  const newPointsAwardedToday_x100000 = Math.min(
    gameSettings.dailyMaxPoints_x100000,
    progress.pointsAwardedToday_x100000 + pointsAwarded_x100000
  );
  const dailyCapReached =
    newMinutesAwardedToday >= gameSettings.dailyActiveLimitMinutes ||
    newPointsAwardedToday_x100000 >= gameSettings.dailyMaxPoints_x100000 ||
    newActiveSecondsToday >= gameSettings.dailyActiveLimitSeconds;
  const newRemainderSeconds = dailyCapReached ? 0 : accumulatedSeconds % 60;

  const nextStatus =
    input.eventType === 'end'
      ? 'ended'
      : input.eventType === 'pause' || input.isPaused
        ? 'paused'
        : input.eventType === 'resume'
          ? 'active'
          : String(session.status || 'active');

  const newInteractionMs =
    genuineBoardMove || input.eventType === 'resume' || input.eventType === 'new_game'
      ? nowMs
      : prevInteractionMs;

  const newSessionAwardedMinutes = Number(session.awardedMinutes ?? 0) + completedMinutesAwarded;
  const updatedSession = {
    ...session,
    status: nextStatus,
    dhakaDate,
    lastInteractionAt: new Date(newInteractionMs).toISOString(),
    lastInteractionAtMs: newInteractionMs,
    lastAccountedAtMs: nowMs,
    lastHeartbeatAt: nowIso,
    lastSequence: input.sequence,
    lastIdempotencyKey: input.idempotencyKey || `${input.sequence}`,
    verifiedActiveSeconds: Number(session.verifiedActiveSeconds ?? 0) + addedEligibleSeconds,
    awardedMinutes: newSessionAwardedMinutes,
    awardedPoints_x100000: Number(session.awardedPoints_x100000 ?? 0) + pointsAwarded_x100000,
    bestScore: Math.max(Number(session.bestScore ?? 0), Math.trunc(Number(input.score ?? 0))),
    moveCount: Number(session.moveCount ?? 0) + (genuineBoardMove ? 1 : 0),
    ...(nextStatus === 'ended' ? { endedAt: nowIso } : {}),
    updatedAt: nowIso,
  };

  const updatedProgress = {
    ...progress,
    dhakaDate,
    activeSecondsToday: newActiveSecondsToday,
    minutesAwardedToday: newMinutesAwardedToday,
    pointsAwardedToday_x100000: newPointsAwardedToday_x100000,
    remainderSeconds: newRemainderSeconds,
    dailyCapReached,
    activeSessionId: nextStatus === 'ended' ? null : input.sessionId,
    updatedAt: nowIso,
  };

  if (completedMinutesAwarded > 0 && pointsAwarded_x100000 > 0) {
    const ledgerId = `gled_${uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12)}_${input.sessionId.slice(-10)}_${newSessionAwardedMinutes}`;
    const idempotencyKey = `game_${input.sessionId}_${newSessionAwardedMinutes}`;
    const txnId = idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

    const ledgerWrite: AtomicWrite = {
      collection: 'game_reward_ledger',
      docId: ledgerId,
      mustNotExist: true,
      data: {
        ledgerId,
        userId: uid,
        gameId: String(session.gameId || 'game_2048'),
        sessionId: input.sessionId,
        dhakaDate,
        minutesAwarded: completedMinutesAwarded,
        pointsAwarded_x100000,
        transactionId: txnId,
        createdAt: nowIso,
      },
    };

    await applyAtomicWalletLedger(db, {
      userId: uid,
      type: 'GAME_REWARD',
      pointsDelta_x100000: pointsAwarded_x100000,
      source: `games_${String(session.gameId || '2048')}`,
      referenceId: input.sessionId,
      idempotencyKey,
      description: `Games active play reward (${completedMinutesAwarded} min · +${formatX100000(pointsAwarded_x100000)} pts)`,
      descriptionBn: `গেমস সক্রিয় খেলার রিওয়ার্ড (${completedMinutesAwarded} মিনিট · +${formatX100000(pointsAwarded_x100000)} পয়েন্ট)`,
      metadata: {
        gameId: session.gameId,
        sessionId: input.sessionId,
        minutesAwarded: completedMinutesAwarded,
        dhakaDate,
      },
      extraWrites: [
        ledgerWrite,
        { collection: 'game_sessions', docId: input.sessionId, data: updatedSession },
        { collection: 'game_user_progress', docId: uid, data: updatedProgress },
      ],
      dhakaDateOverride: dhakaDate,
    });
  } else {
    await db.commitAtomic([
      { collection: 'game_sessions', docId: input.sessionId, data: updatedSession },
      { collection: 'game_user_progress', docId: uid, data: updatedProgress },
    ]);
  }

  return {
    deduplicated: false,
    session: updatedSession,
    progress: updatedProgress,
    pointsAwarded_x100000,
    completedMinutesAwarded,
    idlePaused,
  };
}

export const BUS_STAND_TOTAL_LEVELS = 30;

export interface BusLevelCompletionRecord {
  level: number;
  stars: 1 | 2 | 3;
  bestMoves: number;
  bestScore: number;
  completedAt: string;
}

export interface BusStandProgressDoc {
  progressId: string;
  userId: string;
  gameId: 'game_bus_stand';
  unlockedLevel: number;
  completedLevels: Record<string, BusLevelCompletionRecord>;
  updatedAt: string;
}

function getBusStandProgressDocId(uid: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${safeUid}__game_bus_stand`;
}

function normalizeBusStandProgress(
  doc: Record<string, unknown> | null,
  uid: string
): BusStandProgressDoc {
  const docId = getBusStandProgressDocId(uid);
  const rawCompleted =
    doc && typeof doc.completedLevels === 'object' && doc.completedLevels !== null
      ? (doc.completedLevels as Record<string, Record<string, unknown>>)
      : {};
  const completedLevels: Record<string, BusLevelCompletionRecord> = {};
  let highestCompleted = 0;

  for (const [key, val] of Object.entries(rawCompleted)) {
    const lvl = Number(val?.level ?? key);
    if (!Number.isInteger(lvl) || lvl < 1 || lvl > BUS_STAND_TOTAL_LEVELS) continue;
    const rawStars = Number(val?.stars ?? 1);
    const stars: 1 | 2 | 3 = rawStars >= 3 ? 3 : rawStars === 2 ? 2 : 1;
    completedLevels[String(lvl)] = {
      level: lvl,
      stars,
      bestMoves: Math.max(1, Math.trunc(Number(val?.bestMoves ?? 1))),
      bestScore: Math.max(0, Math.trunc(Number(val?.bestScore ?? 0))),
      completedAt: String(val?.completedAt || new Date().toISOString()),
    };
    if (lvl > highestCompleted) highestCompleted = lvl;
  }

  const storedUnlocked = Math.trunc(Number(doc?.unlockedLevel ?? 1));
  const unlockedLevel = Math.min(
    BUS_STAND_TOTAL_LEVELS,
    Math.max(1, storedUnlocked, highestCompleted + 1)
  );

  return {
    progressId: docId,
    userId: uid,
    gameId: 'game_bus_stand',
    unlockedLevel,
    completedLevels,
    updatedAt: String(doc?.updatedAt || new Date().toISOString()),
  };
}

export async function getBusStandProgress(
  db: FirestoreStore,
  uid: string
): Promise<BusStandProgressDoc> {
  const docId = getBusStandProgressDocId(uid);
  const doc = await db.getDoc('game_puzzle_progress', docId);
  return normalizeBusStandProgress(doc, uid);
}

export async function saveBusStandLevelCompletion(
  db: FirestoreStore,
  uid: string,
  input: {
    level: number;
    moves: number;
    stars: number;
    score: number;
  }
): Promise<BusStandProgressDoc> {
  if (!Number.isInteger(input.level) || input.level < 1 || input.level > BUS_STAND_TOTAL_LEVELS) {
    throw new Error('INVALID_PUZZLE_LEVEL');
  }
  if (!Number.isInteger(input.moves) || input.moves < 1 || input.moves > 1000) {
    throw new Error('INVALID_PUZZLE_PAYLOAD');
  }
  if (!Number.isInteger(input.stars) || input.stars < 1 || input.stars > 3) {
    throw new Error('INVALID_PUZZLE_PAYLOAD');
  }

  const current = await getBusStandProgress(db, uid);
  const key = String(input.level);
  if (input.level > current.unlockedLevel && !current.completedLevels[key]) {
    throw new Error('LOCKED_PUZZLE_LEVEL');
  }

  const nowIso = new Date().toISOString();
  const prev = current.completedLevels[key];
  const nextStars = Math.max(prev?.stars ?? 1, input.stars) as 1 | 2 | 3;
  const nextBestMoves = prev ? Math.min(prev.bestMoves, input.moves) : input.moves;
  const nextBestScore = Math.max(prev?.bestScore ?? 0, Math.max(0, Math.trunc(Number(input.score || 0))));

  const nextCompleted = {
    ...current.completedLevels,
    [key]: {
      level: input.level,
      stars: nextStars,
      bestMoves: nextBestMoves,
      bestScore: nextBestScore,
      completedAt: nowIso,
    },
  };

  const nextUnlocked = Math.min(
    BUS_STAND_TOTAL_LEVELS,
    Math.max(current.unlockedLevel, input.level + 1)
  );

  const nextDoc: BusStandProgressDoc = {
    progressId: current.progressId,
    userId: uid,
    gameId: 'game_bus_stand',
    unlockedLevel: nextUnlocked,
    completedLevels: nextCompleted,
    updatedAt: nowIso,
  };

  // Puzzle stars and level unlocks stay strictly isolated from wallet points / wallet_transactions.
  await db.setDoc('game_puzzle_progress', current.progressId, nextDoc as unknown as Record<string, unknown>);
  return nextDoc;
}
