export const POINTS_SCALE = 100000;
export const LEGACY_POINTS_SCALE = 100;
export const LEGACY_TO_V2_MULTIPLIER = 1000;

/**
 * Confirmed Points-to-BDT Conversion Rate:
 * - 100 points = BDT 0.50
 * - 1 point = BDT 0.005
 * - BDT Value = Points * 0.005
 */
export const BDT_PER_POINT = 0.005;
export const BDT_PER_100_POINTS = 0.5;

export const CONFIRMED_REWARDS_X100000 = {
  QUIZ_CORRECT: 5000, // 0.05 points
  REWARD_VIDEO: 500000, // 5.00 points
  REWARD_VIDEO_DAILY_LIMIT: 5,
  REWARD_VIDEO_DAILY_MAX: 2500000, // 25.00 points
  REFERRAL_BONUS: 50000000, // 500.00 points
  REFERRAL_THRESHOLD: 500000000, // 5,000.00 qualifying points
  SOCIAL_PER_500_VIEWS: 3000000, // 30.00 points per 500 verified views
  DAILY_CHECKIN_BASE: 1500000, // 15.00 points (configurable)
  DAILY_CHECKIN_WEEKLY: 6000000, // 60.00 points (configurable)
  DAILY_CHECKIN_MONTHLY: 25000000, // 250.00 points (configurable)
  GAME_PER_ACTIVE_MINUTE: 2500, // 0.025 points per complete active minute
  GAME_DAILY_ACTIVE_MINUTES_LIMIT: 500, // 500 minutes/day
  GAME_DAILY_ACTIVE_SECONDS_LIMIT: 30000, // 500 * 60 seconds/day
  GAME_DAILY_MAX: 1250000, // 12.50 points/day (500 * 0.025)
} as const;

export function toPointsX100000(points: number): number {
  if (!Number.isFinite(points)) return 0;
  return Math.round(points * POINTS_SCALE);
}

export function fromPointsX100000(pointsX100000: number): number {
  if (!Number.isFinite(pointsX100000)) return 0;
  return pointsX100000 / POINTS_SCALE;
}

/**
 * Deterministic, lossless upgrade from legacy integer hundredths (points_x100)
 * to 5-decimal fixed-point integers (points_x100000): new = old * 1000.
 */
export function migratePointsX100ToX100000(oldPointsX100: number): number {
  if (!Number.isFinite(oldPointsX100)) return 0;
  return Math.trunc(oldPointsX100) * LEGACY_TO_V2_MULTIPLIER;
}

export function readPointsUnits(
  doc: Record<string, unknown> | undefined | null,
  v2Key: string,
  legacyKey: string
): number {
  if (!doc) return 0;
  const v2 = Number(doc[v2Key]);
  if (Number.isFinite(v2)) {
    return Math.trunc(v2);
  }
  const legacy = Number(doc[legacyKey]);
  if (Number.isFinite(legacy)) {
    return migratePointsX100ToX100000(legacy);
  }
  return 0;
}

/**
 * Resolves the effective BDT per 100 points rate, normalizing any legacy rate (25) to 0.50.
 */
export function resolveEffectiveBdtPer100Pts(
  configuredRate?: number | null,
  conversionRateV2?: unknown
): number {
  if (
    typeof configuredRate !== 'number' ||
    !Number.isFinite(configuredRate) ||
    configuredRate <= 0 ||
    (configuredRate === 25 && conversionRateV2 !== true)
  ) {
    return BDT_PER_100_POINTS;
  }
  return Math.round(configuredRate * 100) / 100;
}

/**
 * Exact BDT value from points_x100000 without premature 2-decimal rounding.
 * Useful for micro-payouts like 0.025 pts = 0.000125 BDT or 12.50 pts = 0.0625 BDT.
 */
export function pointsX100000ToBdtExact(
  pointsX100000: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(pointsX100000)) return 0;
  const safeUnits = Math.trunc(pointsX100000);
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts) * 100);
  return (safeUnits * ratePoishaPer100Pts) / 1_000_000_000;
}

/**
 * Converts a point amount to BDT using exact decimal-safe math:
 * BDT Value = Points * (bdtPer100Pts / 100) = Points * 0.005 by default.
 */
export function pointsToBdt(
  points: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(points)) return 0;
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts) * 100);
  const units = toPointsX100000(points);
  const poisha = (units * ratePoishaPer100Pts) / 10_000_000;
  return Math.round(poisha) / 100;
}

/**
 * Converts integer points_x100000 to BDT rounded to 2 decimal places (poisha precision)
 * for payout and summary display.
 */
export function pointsX100000ToBdt(
  pointsX100000: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(pointsX100000)) return 0;
  const safeUnits = Math.trunc(pointsX100000);
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts) * 100);
  const poisha = (safeUnits * ratePoishaPer100Pts) / 10_000_000;
  return Math.round(poisha) / 100;
}

/**
 * Formats a BDT numeric amount consistently with two decimal places (e.g. "0.50", "50.00").
 */
export function formatBdtAmount(amountBdt: number, withSymbol = false): string {
  const safe = Number.isFinite(amountBdt) ? amountBdt : 0;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withSymbol ? `৳${formatted}` : formatted;
}

/**
 * Formats integer points_x100000 directly as a 2-decimal BDT string (e.g., 10000000 -> "0.50" or "৳0.50").
 */
export function formatPointsX100000AsBdt(
  pointsX100000: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS,
  withSymbol = false
): string {
  return formatBdtAmount(pointsX100000ToBdt(pointsX100000, bdtPer100Pts), withSymbol);
}

/**
 * Calculates required points (in points_x100000) to redeem a given BDT amount.
 * At default rate (100 pts = 0.50 BDT), 50 BDT requires 10,000 pts (1,000,000,000 points_x100000).
 */
export function bdtToRequiredPointsX100000(
  amountBdt: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(amountBdt) || amountBdt <= 0) return 0;
  const amountPoisha = Math.round(amountBdt * 100);
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts) * 100);
  const requiredWholePoints = Math.ceil((amountPoisha * 100) / ratePoishaPer100Pts);
  return requiredWholePoints * POINTS_SCALE;
}

/**
 * Formats integer points_x100000 cleanly for display:
 * - Whole numbers: "5", "500" (unless minDecimals >= 2 / alwaysDecimals)
 * - 2 decimals (e.g., 0.05, 12.50): "0.05", "12.50"
 * - 3 decimals (e.g., 0.025, 0.075): "0.025", "0.075"
 * - Higher fractional values trim unnecessary trailing zeros up to 5 decimals.
 */
export function formatPointsX100000(
  pointsX100000: number,
  options?: { alwaysDecimals?: boolean; minDecimals?: number; signed?: boolean }
): string {
  const safe = Number.isFinite(pointsX100000) ? Math.trunc(pointsX100000) : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : options?.signed && safe > 0 ? '+' : '';
  const whole = Math.floor(abs / POINTS_SCALE);
  const rem = abs % POINTS_SCALE;

  if (rem === 0 && !options?.alwaysDecimals && !(options?.minDecimals && options.minDecimals > 0)) {
    return `${sign}${whole.toLocaleString('en-US')}`;
  }

  const rawFrac = String(rem).padStart(5, '0');
  const minDec = options?.minDecimals ?? (options?.alwaysDecimals ? 2 : 0);
  const trimmed = rawFrac.replace(/0+$/, '');
  let frac = trimmed;

  // Keep clean 2 decimal places when fractional part is in hundredths (e.g. .05, .50)
  if (rem % 1000 === 0 && frac.length < 2) {
    frac = rawFrac.slice(0, 2);
  } else if (frac.length < minDec) {
    frac = rawFrac.slice(0, minDec);
  }

  if (!frac) {
    return `${sign}${whole.toLocaleString('en-US')}`;
  }

  return `${sign}${whole.toLocaleString('en-US')}.${frac}`;
}

export interface GameMinuteCalculationResult {
  addedEligibleSeconds: number;
  completedMinutesAwarded: number;
  newRemainderSeconds: number;
  pointsAwarded_x100000: number;
  newMinutesAwardedToday: number;
  newPointsAwardedToday_x100000: number;
  newActiveSecondsToday: number;
  dailyCapReached: boolean;
}

/**
 * Pure active-minute game reward calculation (0.025 pts = 2,500 units per complete 60s block).
 * - Only complete 60-second intervals earn points.
 * - Incomplete remainder seconds carry over seamlessly across plays until a full minute completes.
 * - Strictly capped at dailyMinutesLimit (500 minutes / 30,000s / 12.50 points) per Asia/Dhaka day.
 */
export function calculateGameMinuteRewards(params: {
  previousRemainderSeconds: number;
  deltaActiveSeconds: number;
  minutesAwardedToday: number;
  pointsAwardedToday_x100000: number;
  activeSecondsToday: number;
  dailyMinutesLimit?: number;
  rewardPerMinute_x100000?: number;
}): GameMinuteCalculationResult {
  const dailyMinutesLimit = Math.max(
    1,
    Math.trunc(params.dailyMinutesLimit ?? CONFIRMED_REWARDS_X100000.GAME_DAILY_ACTIVE_MINUTES_LIMIT)
  );
  const rewardPerMinute = Math.max(
    0,
    Math.trunc(params.rewardPerMinute_x100000 ?? CONFIRMED_REWARDS_X100000.GAME_PER_ACTIVE_MINUTE)
  );
  const prevRem = Math.max(0, Math.min(59, Math.trunc(params.previousRemainderSeconds || 0)));
  const safeDelta = Math.max(0, Math.trunc(params.deltaActiveSeconds || 0));
  const currentMinutesToday = Math.max(0, Math.trunc(params.minutesAwardedToday || 0));
  const currentPointsToday = Math.max(0, Math.trunc(params.pointsAwardedToday_x100000 || 0));
  const currentActiveToday = Math.max(0, Math.trunc(params.activeSecondsToday || 0));
  const dailySecondsLimit = dailyMinutesLimit * 60;
  const dailyMaxPoints = dailyMinutesLimit * rewardPerMinute;

  if (
    currentMinutesToday >= dailyMinutesLimit ||
    currentPointsToday >= dailyMaxPoints ||
    currentActiveToday >= dailySecondsLimit
  ) {
    return {
      addedEligibleSeconds: 0,
      completedMinutesAwarded: 0,
      newRemainderSeconds: 0,
      pointsAwarded_x100000: 0,
      newMinutesAwardedToday: currentMinutesToday,
      newPointsAwardedToday_x100000: currentPointsToday,
      newActiveSecondsToday: currentActiveToday,
      dailyCapReached: true,
    };
  }

  const remainingSecondsQuota = Math.max(0, dailySecondsLimit - currentActiveToday);
  const addedEligibleSeconds = Math.min(safeDelta, remainingSecondsQuota);
  const accumulated = prevRem + addedEligibleSeconds;
  const rawCompletedMinutes = Math.floor(accumulated / 60);
  const remainingMinutesQuota = Math.max(0, dailyMinutesLimit - currentMinutesToday);
  const completedMinutesAwarded = Math.min(rawCompletedMinutes, remainingMinutesQuota);
  const newActiveSecondsToday = currentActiveToday + addedEligibleSeconds;
  const newMinutesAwardedToday = currentMinutesToday + completedMinutesAwarded;
  const pointsAwarded_x100000 = completedMinutesAwarded * rewardPerMinute;
  const newPointsAwardedToday_x100000 = Math.min(
    dailyMaxPoints,
    currentPointsToday + pointsAwarded_x100000
  );
  const dailyCapReached =
    newMinutesAwardedToday >= dailyMinutesLimit ||
    newPointsAwardedToday_x100000 >= dailyMaxPoints ||
    newActiveSecondsToday >= dailySecondsLimit;

  const newRemainderSeconds = dailyCapReached ? 0 : accumulated % 60;

  return {
    addedEligibleSeconds,
    completedMinutesAwarded,
    newRemainderSeconds,
    pointsAwarded_x100000,
    newMinutesAwardedToday,
    newPointsAwardedToday_x100000,
    newActiveSecondsToday,
    dailyCapReached,
  };
}
