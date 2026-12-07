import { AdStatusSummary } from '../types/rewards';

export type AdBlockDetectionStatus = 'checking' | 'clear' | 'likely_blocked' | 'inconclusive';

export type AdBlockReason =
  | 'none'
  | 'bait_and_script_blocked'
  | 'bait_blocked'
  | 'script_blocked'
  | 'tab_hidden_skipped'
  | 'offline_skipped'
  | 'server_asset_missing_or_error';

export interface AdBlockCheckResult {
  status: Exclude<AdBlockDetectionStatus, 'checking'>;
  advisoryOnly: true;
  likelyBlocked: boolean;
  falsePositiveMitigated: boolean;
  reason: AdBlockReason;
  checkedAt: string;
}

export type NetworkProbeOutcome = 'ok' | 'blocked' | 'asset_unavailable';

export interface AdBlockProbeAdapters {
  isDocumentHidden?: () => boolean;
  isOnline?: () => boolean;
  probeDomBait?: () => Promise<boolean>;
  probeNetworkBait?: () => Promise<NetworkProbeOutcome>;
}

async function defaultProbeDomBait(): Promise<boolean> {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const bait = document.createElement('div');
  bait.setAttribute('aria-hidden', 'true');
  bait.className = 'adsbox ad-banner ad-placement pub_300x250';
  bait.style.cssText =
    'width:1px;height:1px;position:absolute;left:-9999px;top:-9999px;pointer-events:none;opacity:0;';
  bait.innerHTML = '&nbsp;';

  try {
    document.body.appendChild(bait);
    await new Promise((resolve) => setTimeout(resolve, 35));
    const computed =
      typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(bait)
        : null;

    const collapsedByStyle =
      computed?.display === 'none' ||
      computed?.visibility === 'hidden' ||
      computed?.opacity === '0' && bait.offsetHeight === 0;
    const collapsedByLayout = bait.offsetHeight === 0 || bait.clientHeight === 0;

    // Only flag CSS display:none/visibility:hidden or zero-height layout collapse.
    // Note: opacity:0 alone is our own style, so require offsetHeight === 0 or display/visibility hiding.
    return (
      computed?.display === 'none' ||
      computed?.visibility === 'hidden' ||
      collapsedByLayout ||
      Boolean(collapsedByStyle && collapsedByLayout)
    );
  } catch {
    return false;
  } finally {
    if (bait.parentNode) {
      bait.parentNode.removeChild(bait);
    }
  }
}

async function defaultProbeNetworkBait(): Promise<NetworkProbeOutcome> {
  if (typeof fetch !== 'function') {
    return 'asset_unavailable';
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 2500) : null;

  try {
    const res = await fetch('/ads.js', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      signal: controller?.signal,
    });
    if (res.ok) {
      return 'ok';
    }
    // 404 / 5xx indicates missing asset or server fault rather than client AdBlock extension
    return 'asset_unavailable';
  } catch (err) {
    // Aborted timeout shouldn't falsely accuse the user of AdBlock
    if (err instanceof Error && err.name === 'AbortError') {
      return 'asset_unavailable';
    }
    // TypeError / network block while browser is online usually corresponds to ERR_BLOCKED_BY_CLIENT
    return 'blocked';
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Lightweight, privacy-friendly client-side AdBlock check.
 * - Collects zero browser history, extension lists, or fingerprint attributes.
 * - Strictly advisory; handles background tabs, offline state, server 404/5xx, and layout glitches
 *   as false-positive mitigated inconclusive results instead of falsely blocking users.
 */
export async function detectAdBlockStatus(
  adapters: AdBlockProbeAdapters = {}
): Promise<AdBlockCheckResult> {
  const checkedAt = new Date().toISOString();
  const isDocumentHidden =
    adapters.isDocumentHidden ??
    (() => typeof document !== 'undefined' && document.visibilityState === 'hidden');
  const isOnline =
    adapters.isOnline ??
    (() => (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true));
  const probeDomBait = adapters.probeDomBait ?? defaultProbeDomBait;
  const probeNetworkBait = adapters.probeNetworkBait ?? defaultProbeNetworkBait;

  if (isDocumentHidden()) {
    return {
      status: 'inconclusive',
      advisoryOnly: true,
      likelyBlocked: false,
      falsePositiveMitigated: true,
      reason: 'tab_hidden_skipped',
      checkedAt,
    };
  }

  if (!isOnline()) {
    return {
      status: 'inconclusive',
      advisoryOnly: true,
      likelyBlocked: false,
      falsePositiveMitigated: true,
      reason: 'offline_skipped',
      checkedAt,
    };
  }

  const [baitBlocked, networkOutcome] = await Promise.all([probeDomBait(), probeNetworkBait()]);

  if (baitBlocked && networkOutcome === 'blocked') {
    return {
      status: 'likely_blocked',
      advisoryOnly: true,
      likelyBlocked: true,
      falsePositiveMitigated: false,
      reason: 'bait_and_script_blocked',
      checkedAt,
    };
  }

  if (networkOutcome === 'blocked') {
    return {
      status: 'likely_blocked',
      advisoryOnly: true,
      likelyBlocked: true,
      falsePositiveMitigated: false,
      reason: 'script_blocked',
      checkedAt,
    };
  }

  // False-positive mitigation: if the ad network probe loaded cleanly (HTTP 200)
  // while only an offscreen CSS bait reported zero height (e.g., reader mode / custom stylesheet),
  // treat it gracefully as inconclusive rather than falsely flagging an AdBlocker.
  if (baitBlocked && networkOutcome === 'ok') {
    return {
      status: 'inconclusive',
      advisoryOnly: true,
      likelyBlocked: false,
      falsePositiveMitigated: true,
      reason: 'none',
      checkedAt,
    };
  }

  if (baitBlocked && networkOutcome === 'asset_unavailable') {
    return {
      status: 'likely_blocked',
      advisoryOnly: true,
      likelyBlocked: true,
      falsePositiveMitigated: false,
      reason: 'bait_blocked',
      checkedAt,
    };
  }

  if (!baitBlocked && networkOutcome === 'asset_unavailable') {
    return {
      status: 'inconclusive',
      advisoryOnly: true,
      likelyBlocked: false,
      falsePositiveMitigated: true,
      reason: 'server_asset_missing_or_error',
      checkedAt,
    };
  }

  return {
    status: 'clear',
    advisoryOnly: true,
    likelyBlocked: false,
    falsePositiveMitigated: false,
    reason: 'none',
    checkedAt,
  };
}

export type RewardAdDisabledReason =
  | 'adblock_detected'
  | 'provider_unavailable'
  | 'campaign_disabled'
  | 'daily_limit_reached'
  | null;

export interface RewardAdAvailability {
  canWatchRewardAd: boolean;
  disabledReason: RewardAdDisabledReason;
  adBlockAdvisoryBlocked: boolean;
  providerAvailable: boolean;
  allowNormalBrowsing: true;
  suspendOrBanUser: false;
}

export function evaluateRewardAdAvailability(params: {
  adStatus: Pick<AdStatusSummary, 'providerConfigured' | 'remainingToday' | 'campaignEnabled'>;
  adBlockResult: Pick<AdBlockCheckResult, 'likelyBlocked'> | null;
}): RewardAdAvailability {
  const campaignEnabled = params.adStatus.campaignEnabled ?? true;
  const providerAvailable = Boolean(params.adStatus.providerConfigured) && campaignEnabled;
  const adBlockAdvisoryBlocked = Boolean(params.adBlockResult?.likelyBlocked);

  let disabledReason: RewardAdDisabledReason = null;
  if (adBlockAdvisoryBlocked) {
    disabledReason = 'adblock_detected';
  } else if (!params.adStatus.providerConfigured) {
    disabledReason = 'provider_unavailable';
  } else if (!campaignEnabled) {
    disabledReason = 'campaign_disabled';
  } else if (params.adStatus.remainingToday <= 0) {
    disabledReason = 'daily_limit_reached';
  }

  return {
    canWatchRewardAd: disabledReason === null,
    disabledReason,
    adBlockAdvisoryBlocked,
    providerAvailable,
    allowNormalBrowsing: true,
    suspendOrBanUser: false,
  };
}
