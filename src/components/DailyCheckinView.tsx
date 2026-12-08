import React, { useEffect, useState } from 'react';
import { CalendarCheck2, CheckCircle2, Flame } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { getDhakaDateString } from '../data/mockSandbox';
import { formatPointsX100000 } from '../utils/points';

export const DailyCheckinView: React.FC = () => {
  const { t } = useLanguage();
  const { checkins, settings, claimDailyCheckin, busyAction } = useRewards();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [dhakaClock, setDhakaClock] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      setDhakaClock(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Dhaka',
          dateStyle: 'medium',
          timeStyle: 'medium',
        }).format(new Date())
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  const todayDhaka = getDhakaDateString();
  const claimedToday = checkins.some((c) => c.dhakaDate === todayDhaka);
  const currentStreak = checkins[0]?.streakCount ?? 0;

  const handleClaim = async () => {
    const res = await claimDailyCheckin();
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.checkin.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.checkin.subtitle}</p>
        </div>
        <div className="glass-surface rounded-xl px-4 py-2 text-xs font-mono text-[#174EA6] tabular-nums">
          {t.common.dhakaTime}: {dhakaClock}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-4 border text-sm font-semibold ${
            feedback.ok
              ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
              : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Streak Hero */}
      <div className="glossy-navy-card rounded-3xl p-6 md:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Flame className="w-8 h-8 text-[#F5A623]" />
          </div>
          <div>
            <div className="text-xs text-white/75 mb-1">{t.checkin.currentStreak}</div>
            <div className="text-3xl font-bold tabular-nums">
              {currentStreak} {t.checkin.days}
            </div>
            <div className="text-xs text-white/75 mt-1">
              Date Key: <span className="font-mono">{todayDhaka}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClaim}
          disabled={claimedToday || busyAction === 'checkin'}
          className={`min-h-[48px] px-6 py-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] ${
            claimedToday
              ? 'bg-white/15 text-white/80 cursor-default'
              : 'bg-white text-[#0B1F45] hover:bg-[#EAF1FC]'
          }`}
        >
          {claimedToday ? <CheckCircle2 className="w-4 h-4 text-[#16A36A]" /> : <CalendarCheck2 className="w-4 h-4" />}
          {claimedToday ? t.checkin.claimedToday : t.checkin.claimNow}
        </button>
      </div>

      {/* 7-Day Visual Streak Strip */}
      <div className="grid grid-cols-3 sm:grid-cols-7 gap-3">
        {[1, 2, 3, 4, 5, 6, 7].map((day) => {
          const completed = day <= (currentStreak % 7 || (currentStreak > 0 ? 7 : 0));
          const isWeekly = day === 7;
          const pts_x100000 = isWeekly
            ? settings.checkinDailyPoints_x100000 + settings.checkinWeeklyBonus_x100000
            : settings.checkinDailyPoints_x100000;
          return (
            <div
              key={day}
              className={`rounded-2xl p-4 text-center border transition-colors ${
                completed
                  ? 'bg-[#16A36A]/10 border-[#16A36A]/30 text-[#0B1F45]'
                  : 'glass-surface text-[#0B1F45]/75'
              }`}
            >
              <div className="text-xs font-semibold mb-1">Day {day}</div>
              <div className="text-base font-bold font-mono tabular-nums text-[#174EA6]">
                +{formatPointsX100000(pts_x100000)}
              </div>
              <div className="text-[11px] text-[#0B1F45]/55 mt-1">
                {completed ? 'Claimed' : isWeekly ? 'Weekly Bonus' : 'Daily'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Reward Tiers */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.checkin.dailyReward}</div>
          <div className="text-xl font-bold text-[#0B1F45] tabular-nums">
            +{formatPointsX100000(settings.checkinDailyPoints_x100000)} {t.common.pts}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.checkin.weeklyBonus}</div>
          <div className="text-xl font-bold text-[#174EA6] tabular-nums">
            +{formatPointsX100000(settings.checkinWeeklyBonus_x100000)} {t.common.pts}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.checkin.monthlyBonus}</div>
          <div className="text-xl font-bold text-[#16A36A] tabular-nums">
            +{formatPointsX100000(settings.checkinMonthlyBonus_x100000)} {t.common.pts}
          </div>
        </div>
      </div>

      {/* History */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10">
          <h3 className="text-sm font-bold text-[#0B1F45]">{t.checkin.history}</h3>
        </div>
        {checkins.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#0B1F45]/60">No check-in history yet.</div>
        ) : (
          <div className="divide-y divide-[#174EA6]/8">
            {checkins.map((c) => (
              <div key={c.checkinId} className="px-6 py-3.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-[#0B1F45]">
                    {c.dhakaDate} · Streak Day {c.streakCount}
                  </div>
                  <div className="text-[#0B1F45]/55 capitalize">{c.bonusType} reward</div>
                </div>
                <span className="font-mono font-bold text-[#16A36A] tabular-nums">
                  +{formatPointsX100000(c.rewardPoints_x100000)} {t.common.pts}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
