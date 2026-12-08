import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  PlaySquare,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SocialVideoSubmission } from '../types/rewards';
import { formatPointsX100000 } from '../utils/points';
import { getSocialEmbedConfig, parseSocialVideoUrl } from '../utils/socialParser';
import { SocialFeedBannerAd } from './SocialFeedBannerAd';

interface SocialFeedCardProps {
  submission: SocialVideoSubmission;
  feedIndex: number;
  isOwnerOrAdmin: boolean;
  adBlockLikelyBlocked: boolean;
  isSyncing: boolean;
  onSyncViews: (submissionId: string) => void;
}

export const SocialFeedCard: React.FC<SocialFeedCardProps> = ({
  submission,
  feedIndex,
  isOwnerOrAdmin,
  adBlockLikelyBlocked,
  isSyncing,
  onSyncViews,
}) => {
  const { t } = useLanguage();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [inViewportWindow, setInViewportWindow] = useState(feedIndex < 2);

  useEffect(() => {
    if (inViewportWindow) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInViewportWindow(true);
      return;
    }
    const el = cardRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInViewportWindow(true);
          observer.disconnect();
        }
      },
      { rootMargin: '280px 0px', threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [inViewportWindow]);

  const parsed = parseSocialVideoUrl(submission.originalUrl);
  const embedConfig = getSocialEmbedConfig(submission.platform);
  const isApiVerified = submission.verificationMode === 'verified_api';
  const progressPct = Math.min(100, Math.round((submission.remainderViews / 500) * 100));

  return (
    <div ref={cardRef} className="w-full" data-social-feed-card={submission.submissionId}>
      <article className="glass-surface rounded-3xl overflow-hidden flex flex-col shadow-sm">
        {/* Reserved Player Container (prevents CLS & lazy-loads embed iframe near viewport) */}
        <div className="bg-[#0B1F45] w-full flex items-center justify-center">
          <div className={`${embedConfig.frameWrapperClass} bg-[#0B1F45] relative overflow-hidden`}>
            {parsed.embedUrl && inViewportWindow ? (
              <iframe
                src={parsed.embedUrl}
                title={submission.title}
                className="w-full h-full border-0"
                allow={embedConfig.allowPolicy}
                allowFullScreen
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center text-white/80">
                <PlaySquare className="w-8 h-8 text-[#2878F0]" />
                <span className="text-xs font-semibold">
                  {parsed.embedUrl
                    ? `Lazy-loading ${embedConfig.label} player...`
                    : 'Embed Preview Unavailable'}
                </span>
                <span className="text-[11px] text-white/55 max-w-xs line-clamp-1">
                  {submission.title}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Header & External Link */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B1F45]/60 mb-1.5">
              <span className="font-semibold uppercase tracking-wide text-[#174EA6]">
                {embedConfig.label} · {submission.creatorName}
              </span>
              <a
                href={submission.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#2878F0] font-semibold hover:underline"
              >
                {t.social.openOriginal}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <h4 className="text-base font-bold text-[#0B1F45]">{submission.title}</h4>
          </div>

          {/* Reward Verification Status & Cumulative Milestone Tracking */}
          {isApiVerified ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[#0B1F45]/55">{t.social.viewsLabel}</div>
                  <div className="font-mono font-bold text-sm text-[#0B1F45] tabular-nums">
                    {submission.verifiedViews.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[#0B1F45]/55">Milestones</div>
                  <div className="font-mono font-bold text-sm text-[#0B1F45] tabular-nums">
                    {submission.rewardedMilestones} × 500
                  </div>
                </div>
                <div>
                  <div className="text-[#0B1F45]/55">{t.social.remainderLabel}</div>
                  <div className="font-mono font-bold text-sm text-[#174EA6] tabular-nums">
                    {submission.remainderViews} / 500
                  </div>
                </div>
                <div>
                  <div className="text-[#0B1F45]/55">Earned</div>
                  <div className="font-mono font-bold text-sm text-[#16A36A] tabular-nums">
                    +{formatPointsX100000(submission.pointsEarned_x100000)} {t.common.pts}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-[#0B1F45]/60 mb-1 tabular-nums">
                  <span>{t.social.nextMilestone}</span>
                  <span>{500 - submission.remainderViews} views remaining</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#EAF1FC] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2878F0] transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#F5A623]/10 border border-[#F5A623]/25 p-3 flex items-start gap-2.5 text-xs text-[#0B1F45]/80">
              <AlertCircle className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />
              <span>{t.social.previewOnlyNotice} (0 pts)</span>
            </div>
          )}

          {/* Footer: Embed playback disclosure + Optional Owner Sync */}
          <div className="pt-3 border-t border-[#174EA6]/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-[11px] text-[#0B1F45]/60">
              <ShieldCheck className="w-3.5 h-3.5 text-[#174EA6] shrink-0" />
              <span>
                {isApiVerified ? t.social.verifiedApiBadge : 'External Embed Only · Rewards Disabled'}
                {' · Embedded playback does not credit views'}
                {submission.status === 'paused' ? ' · Paused' : ''}
              </span>
            </div>

            {isApiVerified && isOwnerOrAdmin && (
              <button
                type="button"
                onClick={() => onSyncViews(submission.submissionId)}
                disabled={isSyncing || submission.status === 'paused'}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-xs font-semibold text-[#174EA6] inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                Sync Verified Views
              </button>
            )}
          </div>
        </div>
      </article>

      {/* Dedicated Separate Banner Ad Slot Directly Below Each Video Card (collapses if unavailable/blocked) */}
      <SocialFeedBannerAd
        submissionId={submission.submissionId}
        platform={submission.platform}
        videoId={submission.videoId}
        feedIndex={feedIndex}
        adBlockLikelyBlocked={adBlockLikelyBlocked}
        shouldMountAd={inViewportWindow}
      />
    </div>
  );
};
