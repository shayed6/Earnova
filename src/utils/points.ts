export const POINTS_SCALE = 100;

/**
 * Confirmed Points-to-BDT Conversion Rate:
 * - 100 points = BDT 0.50
 * - 1 point = BDT 0.005
 * - BDT Value = Points * 0.005
 */
export const BDT_PER_POINT = 0.005;
export const BDT_PER_100_POINTS = 0.5;

export const CONFIRMED_REWARDS_X100 = {
  QUIZ_CORRECT: 5, // 0.05 points
  REWARD_VIDEO: 500, // 5.00 points
  REWARD_VIDEO_DAILY_LIMIT: 5,
  REWARD_VIDEO_DAILY_MAX: 2500, // 25.00 points
  REFERRAL_BONUS: 50000, // 500.00 points
  REFERRAL_THRESHOLD: 500000, // 5,000.00 qualifying points
  SOCIAL_PER_500_VIEWS: 3000, // 30.00 points per 500 verified views
  DAILY_CHECKIN_BASE: 1500, // 15.00 points (configurable)
  DAILY_CHECKIN_WEEKLY: 6000, // 60.00 points (configurable)
  DAILY_CHECKIN_MONTHLY: 25000, // 250.00 points (configurable)
} as const;

export function toPointsX100(points: number): number {
  if (!Number.isFinite(points)) return 0;
  return Math.round(points * POINTS_SCALE);
}

export function fromPointsX100(pointsX100: number): number {
  if (!Number.isFinite(pointsX100)) return 0;
  return pointsX100 / POINTS_SCALE;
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
 * Converts a point amount to BDT using exact decimal-safe math:
 * BDT Value = Points * (bdtPer100Pts / 100) = Points * 0.005 by default.
 */
export function pointsToBdt(
  points: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(points)) return 0;
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts) * 100);
  const pointsX100 = toPointsX100(points);
  const poisha = (pointsX100 * ratePoishaPer100Pts) / 10000;
  return Math.round(poisha) / 100;
}

/**
 * Converts integer hundredths (points_x100) to BDT using integer poisha arithmetic
 * to avoid IEEE-754 floating-point drift.
 */
export function pointsX100ToBdt(
  pointsX100: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(pointsX100)) return 0;
  const safeX100 = Math.trunc(pointsX100);
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts) * 100);
  const poisha = (safeX100 * ratePoishaPer100Pts) / 10000;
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
 * Formats integer points_x100 directly as a 2-decimal BDT string (e.g., 10000 -> "0.50" or "৳0.50").
 */
export function formatPointsX100AsBdt(
  pointsX100: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS,
  withSymbol = false
): string {
  return formatBdtAmount(pointsX100ToBdt(pointsX100, bdtPer100Pts), withSymbol);
}

/**
 * Calculates required points (in integer hundredths points_x100) to redeem a given BDT amount.
 * At default rate (100 pts = 0.50 BDT), 50 BDT requires 10,000 pts (1,000,000 points_x100).
 */
export function bdtToRequiredPointsX100(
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
 * Formats integer hundredths (points_x100) cleanly for display.
 * - Whole numbers (e.g., 500 -> "5", 50000 -> "500") show without trailing .00 unless alwaysDecimals is true.
 * - Fractional values (e.g., 5 -> "0.05", 50 -> "0.50", 250 -> "2.50") always show 2 decimal digits.
 */
export function formatPointsX100(
  pointsX100: number,
  options?: { alwaysDecimals?: boolean; signed?: boolean }
): string {
  const safe = Number.isFinite(pointsX100) ? Math.trunc(pointsX100) : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : options?.signed && safe > 0 ? '+' : '';
  const hasFraction = abs % 100 !== 0;

  if (hasFraction || options?.alwaysDecimals) {
    const whole = Math.floor(abs / 100);
    const frac = String(abs % 100).padStart(2, '0');
    return `${sign}${whole.toLocaleString('en-US')}.${frac}`;
  }

  return `${sign}${Math.floor(abs / 100).toLocaleString('en-US')}`;
}
