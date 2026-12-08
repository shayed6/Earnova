import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Gamepad2,
  HelpCircle,
  Play,
  PlaySquare,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { HERO_CRYSTAL_URL } from '../data/mockSandbox';
import { formatPointsX100000 } from '../utils/points';

export const GuestHomeView: React.FC = () => {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const {
    categories,
    challenges,
    publicVideos,
    leaderboard,
    openAuthModal,
  } = useRewards();

  return (
    <div className="space-y-8">
      {/* Hero Banner (Crystal White + Deep Blue) */}
      <section className="glossy-navy-card rounded-3xl p-6 md:p-10 text-white grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch overflow-hidden">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
          <div>
            <p className="text-xs font-semibold text-[#EAF1FC]/85 mb-2">
              {t.brandName} · {t.tagline}
            </p>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight leading-tight mb-4 [text-wrap:balance]">
              {t.guestHome.heroTitle}
            </h2>
            <p className="text-sm md:text-base text-white/80 leading-relaxed max-w-2xl">
              {t.guestHome.heroSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/quiz')}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-white text-[#0B1F45] hover:bg-[#EAF1FC] text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-[#0B1F45]" />
              {t.guestHome.playAsGuest}
            </button>

            <button
              type="button"
              onClick={() => navigate('/games')}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Gamepad2 className="w-4 h-4" />
              {t.nav.games}
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('login', '/dashboard')}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {t.guestHome.loginBtn}
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('register', '/dashboard')}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#2878F0] hover:bg-[#1e68db] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {t.guestHome.signUpBtn}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-white/15 bg-white/5 min-h-[220px]">
          <img
            src={HERO_CRYSTAL_URL}
            alt="Rewardly crystal emblem"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F45]/85 via-[#0B1F45]/25 to-transparent flex items-end p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-white/95">
              <ShieldCheck className="w-4 h-4 text-[#16A36A] shrink-0" />
              <span>Play free quizzes or watch public videos right away. Zero login required to explore.</span>
            </div>
          </div>
        </div>
      </section>

      {/* Public Leaderboard Preview */}
      <section className="glass-surface rounded-3xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-[#174EA6]/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#F5A623]" />
            <h3 className="text-sm font-bold text-[#0B1F45]">{t.nav.leaderboard}</h3>
          </div>
          <Link to="/leaderboard" className="text-xs font-semibold text-[#2878F0] hover:underline">
            View All
          </Link>
        </div>
        <div className="divide-y divide-[#174EA6]/8">
          {leaderboard.slice(0, 4).map((entry) => (
            <div key={entry.uid} className="px-6 py-3 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-mono font-bold flex items-center justify-center tabular-nums">
                  {entry.rank}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[#0B1F45] truncate">{entry.displayName}</div>
                  <div className="text-[11px] text-[#0B1F45]/55 truncate">{entry.country}</div>
                </div>
              </div>
              <span className="font-mono font-bold text-[#174EA6] tabular-nums shrink-0">
                {formatPointsX100000(entry.points_x100000)} {t.common.pts}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Browse Quiz Categories */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-[#0B1F45]">{t.guestHome.exploreCategories}</h3>
            <p className="text-xs text-[#0B1F45]/60">
              {challenges.filter((c) => c.active).length} published questions ready for Guest &amp; Registered play
            </p>
          </div>
          <Link to="/quiz" className="text-xs font-semibold text-[#2878F0] hover:underline inline-flex items-center gap-1">
            {t.guestHome.playAsGuest}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {categories.filter((c) => c.active).map((cat) => {
            const count = challenges.filter((q) => q.active && q.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/quiz?category=${encodeURIComponent(cat.id)}`)}
                className="glass-surface rounded-2xl p-5 text-left hover:border-[#2878F0]/40 hover:shadow-md transition-all group"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF1FC] text-[#174EA6] group-hover:bg-[#2878F0] group-hover:text-white flex items-center justify-center transition-colors">
                    <HelpCircle className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#174EA6] tabular-nums">
                    {count} Qs
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#0B1F45] mb-1">
                  {language === 'bn' ? cat.nameBn : cat.name}
                </h4>
                <p className="text-xs text-[#0B1F45]/65 line-clamp-2">{cat.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Public Videos Preview */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-[#0B1F45]">{t.guestHome.publicVideosTitle}</h3>
            <p className="text-xs text-[#0B1F45]/60">{t.guestHome.publicVideosSubtitle}</p>
          </div>
          <Link to="/videos" className="text-xs font-semibold text-[#2878F0] hover:underline inline-flex items-center gap-1">
            {t.nav.videos}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {publicVideos.filter((v) => v.active).slice(0, 3).map((vid) => (
            <Link
              key={vid.id}
              to="/videos"
              className="glass-surface rounded-2xl p-5 hover:border-[#2878F0]/40 transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-[11px] font-semibold text-[#174EA6] mb-1.5">
                  {language === 'bn' ? vid.categoryBn : vid.category} · {vid.durationLabel}
                </div>
                <h4 className="text-sm font-bold text-[#0B1F45] mb-1">
                  {language === 'bn' ? vid.titleBn : vid.title}
                </h4>
                <p className="text-xs text-[#0B1F45]/60">{vid.creatorName}</p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2878F0]">
                <PlaySquare className="w-4 h-4" />
                <span>Watch Public Video</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

    </div>
  );
};
