import * as crypto from 'crypto';

export interface VerifiedAdCallback {
  valid: boolean;
  provider: string;
  userId?: string;
  transactionId?: string;
  rewardAmount?: number;
  reason?: string;
}

/**
 * Compliant Server-Side Verification (SSV) Adapter for Rewarded Video Ads.
 * Never simulates completion or trusts client-side ad callbacks.
 */
export function verifyAdMobSsvCallback(query: Record<string, string | undefined>): VerifiedAdCallback {
  const ssvEnabled = process.env.ADMOB_SSV_ENABLED === 'true';
  if (!ssvEnabled) {
    return {
      valid: false,
      provider: 'admob_ssv',
      reason: 'Ad provider SSV credentials are not configured.',
    };
  }

  const { user_id, transaction_id, signature, key_id } = query;
  if (!user_id || !transaction_id || !signature || !key_id) {
    return {
      valid: false,
      provider: 'admob_ssv',
      reason: 'Missing required SSV query parameters.',
    };
  }

  // Production implementation fetches Google AdMob public keys from:
  // https://www.gstatic.com/admob/reward/verifier-keys.json
  // and verifies ECDSA-SHA256 over the canonical query string before key_id/signature.
  const secretFallback = process.env.AD_PROVIDER_HMAC_SECRET;
  if (!secretFallback) {
    return {
      valid: false,
      provider: 'admob_ssv',
      reason: 'Configure ECDSA AdMob verifier or AD_PROVIDER_HMAC_SECRET before accepting callbacks.',
    };
  }

  const expected = crypto
    .createHmac('sha256', secretFallback)
    .update(`${user_id}:${transaction_id}`)
    .digest('hex');

  const isMatch = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!isMatch) {
    return { valid: false, provider: 'admob_ssv', reason: 'Invalid SSV signature.' };
  }

  return {
    valid: true,
    provider: 'admob_ssv',
    userId: user_id,
    transactionId: transaction_id,
  };
}
