import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  PlaySquare,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { parseSocialVideoUrl } from '../utils/socialParser';

export const SocialVideoView: React.FC = () => {
  const { t } = useLanguage();
  const {
    socialVideos,
    settings,
    submitSocialVideoUrl,
    syncSocialVideo,
    busyAction,
  } = useRewards();

  const [urlInput, setUrlInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const detected = urlInput.trim() ? parseSocialVideoUrl(urlInput) : null;
  const totalVerifiedViews = socialVideos.reduce((acc, v) => acc + v.verifiedViews, 0);
  const totalSocialPoints = socialVideos.reduce((acc, v) => acc + v.pointsEarned, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await submitSocialVideoUrl(urlInput);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setUrlInput('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#0B1F45]">{t.social.title}</h2>
        <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.social.subtitle}</p>
      </div>

      {/* Video Statistics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.social.myLinks}</div>
          <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">{socialVideos.length}</div>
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
            +{totalSocialPoints.toLocaleString()} {t.common.pts}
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
            className="h-12 px-6 rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <PlaySquare className="w-4 h-4" />
            {t.social.submitBtn}
          </button>
        </form>

        {detected && (
          <div className="mt-3 text-xs font-medium">
            {detected.valid ? (
              <span className="text-[#16A36A]">
                Detected: {detected.platform?.toUpperCase()} · Video ID {detected.videoId}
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
            <span>{t.social.zeroOnSubmitNote}</span>
          </div>
          <div className="flex items-start gap-2">
            <PlaySquare className="w-4 h-4 text-[#2878F0] shrink-0 mt-0.5" />
            <span>{t.social.rewardFormulaNote}</span>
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

      {/* Submitted Videos Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {socialVideos.map((sub) => {
          const parsed = parseSocialVideoUrl(sub.originalUrl);
          const progressPct = Math.min(100, Math.round((sub.remainderViews / 500) * 100));
          const isApiVerified = sub.verificationMode === 'verified_api';

          return (
            <article key={sub.submissionId} className="glass-surface rounded-3xl overflow-hidden flex flex-col">
              {/* Official External Embed Preview (Never Hosted Locally) */}
              <div className="aspect-video bg-[#0B1F45] relative">
                {parsed.embedUrl ? (
                  <iframe
                    src={parsed.embedUrl}
                    title={sub.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/70 text-xs">
                    Embed Preview Unavailable
                  </div>
                )}
              </div>

              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#0B1F45]/60 mb-1.5">
                    <span className="font-semibold uppercase tracking-wide text-[#174EA6]">
                      {sub.platform} · {sub.creatorName}
                    </span>
                    <a
                      href={sub.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#2878F0] font-semibold hover:underline"
                    >
                      {t.social.openOriginal}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <h4 className="text-base font-bold text-[#0B1F45] mb-3">{sub.title}</h4>

                  {isApiVerified ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div>
                          <div className="text-[#0B1F45]/55">{t.social.viewsLabel}</div>
                          <div className="font-mono font-bold text-sm text-[#0B1F45] tabular-nums">
                            {sub.verifiedViews.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#0B1F45]/55">{t.social.remainderLabel}</div>
                          <div className="font-mono font-bold text-sm text-[#174EA6] tabular-nums">
                            {sub.remainderViews} / 500
                          </div>
                        </div>
                        <div>
                          <div className="text-[#0B1F45]/55">Earned</div>
                          <div className="font-mono font-bold text-sm text-[#16A36A] tabular-nums">
                            +{sub.pointsEarned} {t.common.pts}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] text-[#0B1F45]/60 mb-1 tabular-nums">
                          <span>{t.social.nextMilestone}</span>
                          <span>{500 - sub.remainderViews} views remaining</span>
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
                      <span>{t.social.previewOnlyNotice}</span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#174EA6]/10 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-[#0B1F45]/55">
                    {isApiVerified ? t.social.verifiedApiBadge : 'External Embed Only · 0 pts'}
                  </span>

                  {isApiVerified && (
                    <button
                      type="button"
                      onClick={() => syncSocialVideo(sub.submissionId)}
                      disabled={busyAction === `sync_${sub.submissionId}`}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-xs font-semibold text-[#174EA6] inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Sync Verified Views
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
