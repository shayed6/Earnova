import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Clock, Info, RotateCw, ShieldCheck, Tv } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { formatPointsX100000 } from '../utils/points';
import {
  AdBlockCheckResult,
  detectAdBlockStatus,
  evaluateRewardAdAvailability,
} from '../utils/adBlockDetector';
import { AdBlockNoticeCard } from './AdBlockNoticeCard';

export const RewardedAdsView: React.FC = () => {
  const { t } = useLanguage();
  const { adStatus, adRewardRecords, transactions, preflightRewardAd, busyAction } = useRewards();

  const [checkingAdBlock, setCheckingAdBlock] = useState(true);
  const [adBlockResult, setAdBlockResult] = useState<AdBlockCheckResult | null>(null);
  const [preflightFeedback, setPreflightFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const runDetection = useCallback(async () => {
    setCheckingAdBlock(true);
    try {
      const result = await detectAdBlockStatus();
      setAdBlockResult(result);
      return result;
    } finally {
      setCheckingAdBlock(false);
    }
  }, []);

  useEffect(() => {
    void runDetection();
  }, [runDetection]);

  // If initial check ran while tab was hidden (false-positive guard), re-check automatically when tab becomes visible
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && adBlockResult?.reason === 'tab_hidden_skipped') {
        void runDetection();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [adBlockResult?.reason, runDetection]);

  const availability = useMemo(
    () => evaluateRewardAdAvailability({ adStatus, adBlockResult }),
    [adStatus, adBlockResult]
  );

  const handleWatchRewardAd = async () => {
    setPreflightFeedback(null);
    const freshCheck = await runDetection();
    if (freshCheck.likelyBlocked) {
      return;
    }
    const res = await preflightRewardAd();
    setPreflightFeedback({ ok: res.ok, text: res.message });
  };

  const adTxns = transactions.filter((tx) => tx.type === 'REWARD_VIDEO');

  const buttonLabel = checkingAdBlock
    ? t.ads.retryingDetection
    : availability.disabledReason === 'adblock_detected'
      ? t.ads.adBlockBlockedBtn
      : availability.disabledReason === 'provider_unavailable'
        ? t.common.unavailable
        : availability.disabledReason === 'campaign_disabled'
          ? 'Paused by Admin'
          : availability.disabledReason === 'daily_limit_reached'
            ? 'Daily Cap Reached'
            : t.ads.watchBtn;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.ads.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">
            {t.ads.subtitle} · Distinct from Social Video Sharing (SSV Ad Network completions only)
          </p>
        </div>
        <Link
          to="/social-video"
          className="text-xs font-semibold text-[#2878F0] hover:underline whitespace-nowrap"
        >
          Looking for Social Video Sharing (30 pts / 500 views)?
        </Link>
      </div>

      {/* Friendly Advisory Notice when AdBlock is likely enabled */}
      {adBlockResult?.likelyBlocked && (
        <AdBlockNoticeCard
          checking={checkingAdBlock}
          onRetryDetection={() => void runDetection()}
        />
      )}

      {/* Non-blocking advisory note when detection was inconclusive (false-positive mitigated) */}
      {!adBlockResult?.likelyBlocked && adBlockResult?.status === 'inconclusive' && (
        <div className="rounded-2xl bg-[#EAF1FC] border border-[#174EA6]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#174EA6]">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0" />
            <span>{t.ads.inconclusiveNote}</span>
          </div>
          <button
            type="button"
            disabled={checkingAdBlock}
            onClick={() => void runDetection()}
            className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F45] hover:underline disabled:opacity-50"
          >
            <RotateCw className={`w-3.5 h-3.5 ${checkingAdBlock ? 'animate-spin' : ''}`} />
            {t.ads.retryDetectionBtn}
          </button>
        </div>
      )}

      {/* Confirmed Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.ads.rewardPerAd}</div>
          <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">
            {formatPointsX100000(adStatus.rewardPerAd_x100000)} {t.common.pts}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">Videos Completed Today</div>
          <div className="text-2xl font-bold text-[#174EA6] tabular-nums">
            {adStatus.completedToday} / {adStatus.dailyLimit}
          </div>
          <div className="text-[11px] text-[#0B1F45]/55 mt-1">
            {adStatus.remainingToday} videos remaining
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">Daily Points Earned</div>
          <div className="text-2xl font-bold text-[#16A36A] tabular-nums">
            {formatPointsX100000(adStatus.pointsEarnedToday_x100000)} / {formatPointsX100000(adStatus.dailyMaxPoints_x100000)} {t.common.pts}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">Daily Reset Schedule</div>
          <div className="text-base font-bold text-[#0B1F45] flex items-center gap-1.5 mt-1">
            <Clock className="w-4 h-4 text-[#2878F0]" />
            <span>00:00 {adStatus.resetTimezone}</span>
          </div>
          <div className="text-[11px] font-mono text-[#0B1F45]/55 mt-1">{adStatus.dhakaDate}</div>
        </div>
      </div>

      {/* Honest Provider Status & Watch Placement */}
      <div className="glass-surface rounded-3xl p-6 md:p-8 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div
              className={`inline-flex items-center gap-2 text-xs font-semibold ${
                adStatus.providerConfigured ? 'text-[#16A36A]' : 'text-[#F5A623]'
              }`}
            >
              <AlertCircle className="w-4 h-4" />
              <span>
                {adStatus.providerConfigured
                  ? adStatus.campaignEnabled === false
                    ? t.ads.campaignDisabledNotice
                    : 'SSV Provider Connected'
                  : t.ads.unavailableTitle}
              </span>
            </div>
            <p className="text-sm text-[#0B1F45]/75 leading-relaxed">
              {adStatus.providerConfigured
                ? `Verified completions via ${adStatus.providerName} submit HMAC-SHA256 server-side callbacks to Cloudflare Workers (/api/ads/ssv-callback) with strict replay protection and daily 5-video limits.`
                : t.ads.unavailableDesc}
            </p>
            <div className="pt-2 flex items-center gap-2 text-xs text-[#174EA6] font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Active Adapter: {adStatus.providerName} · Max {adStatus.dailyLimit} videos /{' '}
                {formatPointsX100000(adStatus.dailyMaxPoints_x100000)} {t.common.pts} per Asia/Dhaka day
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={checkingAdBlock || !availability.canWatchRewardAd || busyAction === 'reward_ad_preflight'}
            onClick={() => void handleWatchRewardAd()}
            className="min-h-[48px] px-6 py-3 rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <Tv className="w-4 h-4" />
            {buttonLabel}
          </button>
        </div>

        {preflightFeedback && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-medium border ${
              preflightFeedback.ok
                ? 'bg-[#EAF1FC] border-[#2878F0]/25 text-[#0B1F45]'
                : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
            }`}
          >
            {preflightFeedback.text}
          </div>
        )}
      </div>

      {/* Verified Ad History */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10">
          <h3 className="text-sm font-bold text-[#0B1F45]">{t.ads.historyTitle}</h3>
        </div>
        {adRewardRecords.length === 0 && adTxns.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#0B1F45]/60">
            No server-verified ad completions recorded yet.
          </div>
        ) : adRewardRecords.length > 0 ? (
          <div className="divide-y divide-[#174EA6]/8">
            {adRewardRecords.map((rec) => (
              <div key={rec.recordId} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-[#0B1F45]">
                    {rec.provider} · {rec.placementId}
                  </div>
                  <div className="font-mono text-[#0B1F45]/55">
                    {rec.providerTransactionId} · {rec.dhakaDate} · {new Date(rec.createdAt).toLocaleString()}
                  </div>
                </div>
                <span className="font-mono font-bold text-[#16A36A] tabular-nums shrink-0">
                  +{formatPointsX100000(rec.rewardPoints_x100000)} {t.common.pts}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-[#174EA6]/8">
            {adTxns.map((tx) => (
              <div key={tx.transactionId} className="px-6 py-3.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-[#0B1F45]">{tx.description}</div>
                  <div className="text-[#0B1F45]/50">
                    {tx.referenceId} · {new Date(tx.createdAt).toLocaleString()}
                  </div>
                </div>
                <span className="font-mono font-bold text-[#16A36A] tabular-nums">
                  {formatPointsX100000(tx.points_x100000, { signed: true })} {t.common.pts}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
