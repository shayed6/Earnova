import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  History,
  Loader2,
  PlaySquare,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { SocialVideoSubmission } from '../types/rewards';
import { detectAdBlockStatus } from '../utils/adBlockDetector';
import { formatPointsX100000 } from '../utils/points';
import {
  deduplicateSocialFeed,
  getSocialCanonicalKey,
  parseSocialVideoUrl,
} from '../utils/socialParser';
import { SocialFeedCard } from './SocialFeedCard';

const FEED_PAGE_SIZE = 4;

export const SocialVideoView: React.FC = () => {
  const { t } = useLanguage();
  const {
    user,
    socialVideos,
    socialSnapshots,
    settings,
    submitSocialVideoUrl,
    syncSocialVideo,
    loadSocialFeedPage,
    busyAction,
  } = useRewards();

  const [urlInput, setUrlInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Continuous vertical feed pagination state (cursor-based, lazy loaded)
  const [feedItems, setFeedItems] = useState<SocialVideoSubmission[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [adBlockLikelyBlocked, setAdBlockLikelyBlocked] = useState(false);

  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingLockRef = useRef(false);

  // One lightweight advisory AdBlock check for banner slot collapse protection
  useEffect(() => {
    let active = true;
    void detectAdBlockStatus().then((res) => {
      if (active) {
        setAdBlockLikelyBlocked(res.likelyBlocked);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Load initial page of feed items (avoiding loading all videos at once)
  useEffect(() => {
    let cancelled = false;
    setInitialLoading(true);
    loadingLockRef.current = true;
    void loadSocialFeedPage({ limit: FEED_PAGE_SIZE })
      .then((page) => {
        if (cancelled) return;
        setFeedItems(deduplicateSocialFeed(page.items));
        setHasMore(page.hasMore);
        setNextCursor(page.nextCursor);
      })
      .finally(() => {
        loadingLockRef.current = false;
        if (!cancelled) setInitialLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadSocialFeedPage]);

  const handleLoadMore = useCallback(async () => {
    if (loadingLockRef.current || !hasMore || !nextCursor) return;
    loadingLockRef.current = true;
    setLoadingMore(true);
    try {
      const seenKeys = feedItems.flatMap((i) => [i.submissionId, getSocialCanonicalKey(i)]);
      const page = await loadSocialFeedPage({
        cursor: nextCursor,
        limit: FEED_PAGE_SIZE,
        seenKeys,
      });
      setFeedItems((prev) => deduplicateSocialFeed([...prev, ...page.items]));
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
    } finally {
      loadingLockRef.current = false;
      setLoadingMore(false);
    }
  }, [feedItems, hasMore, loadSocialFeedPage, nextCursor]);

  // Trigger pagination automatically as user approaches the bottom of the vertical feed
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMore || initialLoading) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void handleLoadMore();
        }
      },
      { rootMargin: '360px 0px', threshold: 0.01 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [handleLoadMore, hasMore, initialLoading]);

  const detected = urlInput.trim() ? parseSocialVideoUrl(urlInput) : null;
  const mySubmissions = useMemo(
    () => (user ? socialVideos.filter((v) => v.userId === user.uid) : socialVideos),
    [socialVideos, user]
  );
  const totalVerifiedViews = mySubmissions.reduce((acc, v) => acc + v.verifiedViews, 0);
  const totalSocialPoints_x100000 = mySubmissions.reduce((acc, v) => acc + v.pointsEarned_x100000, 0);
  const rateLabel = formatPointsX100000(settings.socialPointsPer500Views_x100000);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (detected?.valid && detected.platform && detected.videoId) {
      const candidateKey = getSocialCanonicalKey({
        platform: detected.platform,
        videoId: detected.videoId,
      });
      const alreadyInFeed = feedItems.some((item) => getSocialCanonicalKey(item) === candidateKey);
      if (alreadyInFeed) {
        setFeedback({
          ok: false,
          text: 'Duplicate video blocked: this video is already present in the feed.',
        });
        return;
      }
    }

    const res = await submitSocialVideoUrl(urlInput);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setUrlInput('');
      if (res.submission) {
        setFeedItems((prev) => deduplicateSocialFeed([res.submission!, ...prev]));
      }
    }
  };

  const handleSyncVideo = async (submissionId: string) => {
    const res = await syncSocialVideo(submissionId);
    setFeedback({ ok: res.ok, text: res.message });
    // Reflect latest updated submission stats inside the active feed list
    setFeedItems((prev) =>
      prev.map((item) => {
        const updated = socialVideos.find((s) => s.submissionId === item.submissionId);
        return updated ? updated : item;
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.social.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">
            {t.social.subtitle} · Distinct from Reward Video Ads (no social account linking, no admin approval queue)
          </p>
        </div>
        <Link
          to="/watch-ads"
          className="text-xs font-semibold text-[#2878F0] hover:underline whitespace-nowrap"
        >
          Looking for Reward Video Ads (5 pts / video, max 5/day)?
        </Link>
      </div>

      {/* Video Statistics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.social.myLinks}</div>
          <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">{mySubmissions.length}</div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.social.totalVerifiedViews}</div>
          <div className="text-2xl font-bold text-[#174EA6] tabular-nums">
            {totalVerifiedViews.toLocaleString()}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.social.totalPointsEarned}</div>
          <div className="text-2xl font-bold text-[#16A36A] tabular-nums">
            +{formatPointsX100000(totalSocialPoints_x100000)} {t.common.pts}
          </div>
        </div>
      </div>

      {/* Submit URL Form */}
      <div className="glass-surface rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-base font-bold text-[#0B1F45]">{t.social.submitUrlTitle}</h3>
          <span className="text-xs font-medium text-[#174EA6]">
            YouTube · Facebook · TikTok · Instagram
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="url"
            required
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={t.social.urlPlaceholder}
            className="flex-1 h-12 px-4 rounded-xl bg-white border border-[#174EA6]/20 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
          />
          <button
            type="submit"
            disabled={busyAction === 'social_submit'}
            className="h-12 px-6 rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <PlaySquare className="w-4 h-4" />
            {t.social.submitBtn}
          </button>
        </form>

        {detected && (
          <div className="mt-3 text-xs font-medium">
            {detected.valid ? (
              <span className="text-[#16A36A]">
                Detected: {detected.platform?.toUpperCase()} · Video ID {detected.videoId} (Embed Preview Only · 0 pts on submit)
              </span>
            ) : (
              <span className="text-[#E34B5B]">{detected.error}</span>
            )}
          </div>
        )}

        {feedback && (
          <div
            className={`mt-4 rounded-xl p-3.5 text-xs font-medium border ${
              feedback.ok
                ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
                : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-[#174EA6]/10 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#0B1F45]/65">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#174EA6] shrink-0 mt-0.5" />
            <span>{t.social.zeroOnSubmitNote} Embedded playback does not credit views — automated API verification only.</span>
          </div>
          <div className="flex items-start gap-2">
            <PlaySquare className="w-4 h-4 text-[#2878F0] shrink-0 mt-0.5" />
            <span>
              Fixed Formula: 500 eligible verified views = {rateLabel} {t.common.pts} (e.g. 1,250 views = {formatPointsX100000(settings.socialPointsPer500Views_x100000 * 2)} {t.common.pts} + 250 remainder carried forward).
            </span>
          </div>
        </div>
      </div>

      {/* Platform Verification Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {settings.socialPlatforms.map((p) => (
          <div key={p.platform} className="glass-surface rounded-2xl p-4 text-xs">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[#0B1F45]">{p.label}</span>
              <span
                className={`font-semibold ${
                  !p.enabled
                    ? 'text-[#E34B5B]'
                    : p.verificationSupported && p.apiConfigured
                      ? 'text-[#16A36A]'
                      : 'text-[#F5A623]'
                }`}
              >
                {!p.enabled
                  ? 'Disabled'
                  : p.verificationSupported && p.apiConfigured
                    ? 'API Verified'
                    : 'Preview Only'}
              </span>
            </div>
            <p className="text-[11px] text-[#0B1F45]/60 leading-relaxed">{p.policySummary}</p>
          </div>
        ))}
      </div>

      {/* Continuous Vertical Scrollable Social Video Feed (1 Video Card + 1 Dedicated Banner Ad Slot) */}
      <section aria-label="Social Video Feed" className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#0B1F45]">Social Video Feed</h3>
            <p className="text-xs text-[#0B1F45]/60">
              Scroll vertically to browse submitted videos · Embeds lazy-load as you scroll
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#174EA6] tabular-nums">
            {feedItems.length} loaded
          </span>
        </div>

        {initialLoading ? (
          <div className="glass-surface rounded-3xl p-8 flex items-center justify-center gap-2 text-xs text-[#0B1F45]/65">
            <Loader2 className="w-4 h-4 animate-spin text-[#2878F0]" />
            <span>Loading social video feed...</span>
          </div>
        ) : feedItems.length === 0 ? (
          <div className="glass-surface rounded-3xl p-8 text-center text-xs text-[#0B1F45]/60">
            No social videos submitted yet. Paste a public YouTube, Facebook, TikTok, or Instagram link above to start.
          </div>
        ) : (
          <div className="space-y-6">
            {feedItems.map((sub, index) => (
              <SocialFeedCard
                key={sub.submissionId}
                submission={sub}
                feedIndex={index}
                isOwnerOrAdmin={Boolean(user?.isAdmin || (user && sub.userId === user.uid))}
                adBlockLikelyBlocked={adBlockLikelyBlocked}
                isSyncing={busyAction === `sync_${sub.submissionId}`}
                onSyncViews={handleSyncVideo}
              />
            ))}
          </div>
        )}

        {/* Bottom Scroll Sentinel & Manual Pagination Control */}
        <div ref={loadMoreSentinelRef} className="pt-2 flex flex-col items-center gap-3">
          {hasMore ? (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-white border border-[#174EA6]/20 hover:border-[#2878F0]/45 text-xs font-semibold text-[#174EA6] inline-flex items-center gap-2 disabled:opacity-50"
            >
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loadingMore ? 'Loading more videos...' : 'Load More Videos'}
            </button>
          ) : (
            feedItems.length > 0 && (
              <p className="text-xs text-[#0B1F45]/50 py-2">
                You have reached the end of the Social Video Feed.
              </p>
            )
          )}
        </div>
      </section>

      {/* Snapshot & Milestone Ledger */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10 flex items-center gap-2">
          <History className="w-4 h-4 text-[#174EA6]" />
          <h3 className="text-sm font-bold text-[#0B1F45]">Verified View Snapshot Audit Log</h3>
        </div>
        {socialSnapshots.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#0B1F45]/60">No view sync snapshots recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#174EA6]/10 text-[11px] font-semibold text-[#0B1F45]/55">
                  <th className="py-3 px-6">Video ID</th>
                  <th className="py-3 px-4">Previously Processed</th>
                  <th className="py-3 px-4">Newly Verified</th>
                  <th className="py-3 px-4">Milestones</th>
                  <th className="py-3 px-4">Remainder</th>
                  <th className="py-3 px-4">Provider Ref</th>
                  <th className="py-3 px-6 text-right">Points Awarded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#174EA6]/8">
                {socialSnapshots.map((s) => (
                  <tr key={s.snapshotId} className="hover:bg-[#EAF1FC]/30">
                    <td className="py-3 px-6 font-mono font-semibold text-[#0B1F45]">
                      {s.platform.toUpperCase()} · {s.videoId}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">{s.previouslyProcessedViews.toLocaleString()}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{s.newlyVerifiedViews.toLocaleString()}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{s.rewardedMilestones}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{s.remainingViews}</td>
                    <td className="py-3 px-4 font-mono text-[#0B1F45]/65">{s.providerReference}</td>
                    <td className="py-3 px-6 text-right font-mono font-bold text-[#16A36A] tabular-nums">
                      +{formatPointsX100000(s.pointsAwarded_x100000)} {t.common.pts}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
