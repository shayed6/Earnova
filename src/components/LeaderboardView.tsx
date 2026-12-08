import React from 'react';
import { Award, Trophy } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { formatPointsX100000 } from '../utils/points';

export const LeaderboardView: React.FC = () => {
  const { t } = useLanguage();
  const { permissions, leaderboard, openAuthModal } = useRewards();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.leaderboardView.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.leaderboardView.subtitle}</p>
        </div>
      </div>

      {permissions.isGuest && (
        <div className="glossy-navy-card rounded-2xl p-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-[#F5A623] shrink-0" />
            <p className="text-xs sm:text-sm font-medium">{t.leaderboardView.guestCta}</p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('register', '/leaderboard')}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-white text-[#0B1F45] hover:bg-[#EAF1FC] text-xs font-bold whitespace-nowrap"
          >
            {t.guestHome.unlockRewardsCta}
          </button>
        </div>
      )}

      {/* Top 3 Podium */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {leaderboard.slice(0, 3).map((entry) => (
          <div
            key={entry.uid}
            className={`rounded-3xl p-6 ${
              entry.rank === 1 ? 'glossy-navy-card text-white' : 'glass-surface text-[#0B1F45]'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span
                className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg ${
                  entry.rank === 1 ? 'bg-white/15 text-white' : 'bg-[#EAF1FC] text-[#174EA6]'
                }`}
              >
                Rank #{entry.rank}
              </span>
              <Trophy
                className={`w-5 h-5 ${
                  entry.rank === 1 ? 'text-[#F5A623]' : 'text-[#174EA6]/60'
                }`}
              />
            </div>
            <div className="text-lg font-bold truncate">{entry.displayName}</div>
            <div className={`text-xs mt-0.5 ${entry.rank === 1 ? 'text-white/75' : 'text-[#0B1F45]/60'}`}>
              {entry.country} · {entry.quizzesWon} quiz wins
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-4">
              {formatPointsX100000(entry.points_x100000)} {t.common.pts}
            </div>
          </div>
        ))}
      </div>

      {/* Full Rankings Table */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10 flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#F5A623]" />
          <h3 className="text-sm font-bold text-[#0B1F45]">Verified Weekly Rankings</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#174EA6]/10 text-[11px] font-semibold text-[#0B1F45]/55">
                <th className="py-3 px-6">Rank</th>
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Region</th>
                <th className="py-3 px-4 text-right">Quizzes Won</th>
                <th className="py-3 px-6 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#174EA6]/8 text-xs">
              {leaderboard.map((entry) => (
                <tr key={entry.uid} className="hover:bg-[#EAF1FC]/35 transition-colors">
                  <td className="py-3.5 px-6 font-mono font-bold text-[#174EA6] tabular-nums">
                    #{entry.rank}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#0B1F45]">{entry.displayName}</td>
                  <td className="py-3.5 px-4 text-[#0B1F45]/65">{entry.country}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0B1F45]/75">
                    {entry.quizzesWon}
                  </td>
                  <td className="py-3.5 px-6 text-right font-mono font-bold text-[#16A36A] tabular-nums">
                    {formatPointsX100000(entry.points_x100000)} {t.common.pts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
