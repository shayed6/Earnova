import React, { useState } from 'react';
import { ExternalLink, Lock, PlaySquare, ShieldCheck, Tv } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { RewardedAdsView } from './RewardedAdsView';
import { SocialVideoView } from './SocialVideoView';
import { formatPointsX100000 } from '../utils/points';

export const VideosHubView: React.FC<{ initialTab?: 'public' | 'ads' | 'social' }> = ({
  initialTab = 'public',
}) => {
  const { language, t } = useLanguage();
  const { permissions, publicVideos, settings, requireAuthOrPrompt } = useRewards();
  const [tab, setTab] = useState<'public' | 'ads' | 'social'>(initialTab);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.videosHub.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.videosHub.subtitle}</p>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="inline-flex flex-wrap p-1 bg-white rounded-xl border border-[#174EA6]/15 gap-1">
        <button
          type="button"
          onClick={() => setTab('public')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            tab === 'public' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/75 hover:bg-[#EAF1FC]'
          }`}
        >
          <PlaySquare className="w-4 h-4" />
          {t.videosHub.publicTab}
        </button>
        <button
          type="button"
          onClick={() => setTab('ads')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            tab === 'ads' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/75 hover:bg-[#EAF1FC]'
          }`}
        >
          <Tv className="w-4 h-4" />
          {t.videosHub.adsTab}
          {permissions.isGuest && <Lock className="w-3 h-3 opacity-70" />}
        </button>
        <button
          type="button"
          onClick={() => setTab('social')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            tab === 'social' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/75 hover:bg-[#EAF1FC]'
          }`}
        >
          <PlaySquare className="w-4 h-4" />
          {t.videosHub.socialTab}
          {permissions.isGuest && <Lock className="w-3 h-3 opacity-70" />}
        </button>
      </div>

      {tab === 'public' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#EAF1FC] border border-[#174EA6]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#174EA6] font-medium">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.videosHub.guestWatchNote}</span>
            </div>
            {permissions.isGuest && (
              <button
                type="button"
                onClick={() => requireAuthOrPrompt('/videos', t.videosHub.adsTab)}
                className="px-3 py-1.5 rounded-lg bg-[#0B1F45] text-white text-xs font-semibold whitespace-nowrap"
              >
                {t.guestHome.unlockRewardsCta}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {publicVideos.filter((v) => v.active).map((video) => (
              <article key={video.id} className="glass-surface rounded-3xl overflow-hidden flex flex-col">
                <div className="aspect-video bg-[#0B1F45]">
                  <iframe
                    src={`https://www.youtube.com/embed/${encodeURIComponent(video.videoId)}`}
                    title={video.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold text-[#174EA6] mb-1">
                      {language === 'bn' ? video.categoryBn : video.category} · {video.durationLabel}
                    </div>
                    <h3 className="text-sm font-bold text-[#0B1F45] mb-1">
                      {language === 'bn' ? video.titleBn : video.title}
                    </h3>
                    <div className="text-xs text-[#0B1F45]/60">{video.creatorName}</div>
                  </div>
                  <div className="pt-3 border-t border-[#174EA6]/10 flex items-center justify-between text-xs">
                    <span className="text-[#0B1F45]/55">Public Stream · 0 pts</span>
                    <a
                      href={video.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#2878F0] hover:underline"
                    >
                      YouTube
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'ads' && (
        permissions.isGuest ? (
          <div className="glass-surface rounded-3xl p-8 text-center max-w-xl mx-auto space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF1FC] text-[#174EA6] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-[#0B1F45]">{t.conversionModal.title}</h3>
            <p className="text-xs text-[#0B1F45]/70 leading-relaxed">
              {t.videosHub.claimPointsLockNote} Eligible users earn {formatPointsX100000(settings.adPointsPerCompletion_x100000)} {t.common.pts} per server-verified ad completion (max {settings.dailyAdLimit}/day).
            </p>
            <button
              type="button"
              onClick={() => requireAuthOrPrompt('/watch-ads', t.videosHub.adsTab)}
              className="min-h-[44px] px-6 py-2.5 rounded-xl glossy-primary-btn text-white text-xs font-bold"
            >
              {t.conversionModal.createAccountBtn}
            </button>
          </div>
        ) : (
          <RewardedAdsView />
        )
      )}

      {tab === 'social' && (
        permissions.isGuest ? (
          <div className="glass-surface rounded-3xl p-8 text-center max-w-xl mx-auto space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF1FC] text-[#174EA6] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-[#0B1F45]">{t.conversionModal.title}</h3>
            <p className="text-xs text-[#0B1F45]/70 leading-relaxed">
              {t.videosHub.claimPointsLockNote} Verified view milestones credit {formatPointsX100000(settings.socialPointsPer500Views_x100000)} {t.common.pts} per 500 views.
            </p>
            <button
              type="button"
              onClick={() => requireAuthOrPrompt('/social-video', t.videosHub.socialTab)}
              className="min-h-[44px] px-6 py-2.5 rounded-xl glossy-primary-btn text-white text-xs font-bold"
            >
              {t.conversionModal.createAccountBtn}
            </button>
          </div>
        ) : (
          <SocialVideoView />
        )
      )}
    </div>
  );
};
