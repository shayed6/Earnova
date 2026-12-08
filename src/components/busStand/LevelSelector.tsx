import React from 'react';
import { ArrowLeft, CheckCircle2, Lock, Play, Star } from 'lucide-react';
import { BusStandProgress, LevelTier } from '../../games/busStand/busStandEngine';
import { BUS_STAND_LEVELS } from '../../games/busStand/busStandLevels';

interface LevelSelectorProps {
  progress: BusStandProgress;
  currentLevel: number;
  onSelectLevel: (level: number) => void;
  onBack: () => void;
}

const TIER_META: Record<LevelTier, { range: string; tone: string }> = {
  'Very Easy': { range: 'Levels 1–5', tone: 'text-[#16A34A]' },
  Easy: { range: 'Levels 6–10', tone: 'text-[#2878F0]' },
  Medium: { range: 'Levels 11–15', tone: 'text-[#174EA6]' },
  Hard: { range: 'Levels 16–20', tone: 'text-[#D97706]' },
  Advanced: { range: 'Levels 21–25', tone: 'text-[#EA580C]' },
  Expert: { range: 'Levels 26–30', tone: 'text-[#DC2626]' },
};

const TIERS: LevelTier[] = ['Very Easy', 'Easy', 'Medium', 'Hard', 'Advanced', 'Expert'];

export const LevelSelector: React.FC<LevelSelectorProps> = ({
  progress,
  currentLevel,
  onSelectLevel,
  onBack,
}) => {
  const completedCount = Object.keys(progress.completedLevels).length;
  const totalStars = Object.values(progress.completedLevels).reduce((sum, c) => sum + c.stars, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1F45]">
            Select Puzzle Level
          </h3>
          <p className="text-xs text-[#0B1F45]/65">
            {completedCount} / {BUS_STAND_LEVELS.length} Completed · {totalStars} / {BUS_STAND_LEVELS.length * 3} Stars
          </p>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] text-xs font-semibold text-[#0B1F45] inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>

      <div className="space-y-5">
        {TIERS.map((tier) => {
          const tierLevels = BUS_STAND_LEVELS.filter((l) => l.tier === tier);
          const meta = TIER_META[tier];

          return (
            <div key={tier} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#174EA6]/10 pb-1.5">
                <span className={`text-xs font-extrabold uppercase tracking-wider ${meta.tone}`}>
                  {tier}
                </span>
                <span className="text-[11px] text-[#0B1F45]/55">{meta.range}</span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {tierLevels.map((lv) => {
                  const completion = progress.completedLevels[String(lv.level)];
                  const isUnlocked = lv.level <= progress.unlockedLevel || Boolean(completion);
                  const isCurrent = lv.level === progress.unlockedLevel || lv.level === currentLevel;

                  return (
                    <button
                      key={lv.level}
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => isUnlocked && onSelectLevel(lv.level)}
                      className={`min-h-[78px] rounded-2xl p-2.5 flex flex-col items-center justify-between border text-center transition-transform ${
                        !isUnlocked
                          ? 'bg-[#F4F7FC] border-[#174EA6]/10 text-[#0B1F45]/40 cursor-not-allowed'
                          : isCurrent
                            ? 'bg-gradient-to-br from-[#EAF1FC] to-white border-[#2878F0] ring-2 ring-[#2878F0]/25 text-[#0B1F45] hover:-translate-y-0.5'
                            : completion
                              ? 'bg-white border-[#16A34A]/30 text-[#0B1F45] hover:-translate-y-0.5 shadow-xs'
                              : 'bg-white border-[#174EA6]/15 text-[#0B1F45] hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between text-[10px]">
                        <span className="font-mono font-bold text-[#0B1F45]/60">
                          #{lv.level}
                        </span>
                        {completion ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                        ) : !isUnlocked ? (
                          <Lock className="w-3 h-3 text-[#0B1F45]/40" />
                        ) : (
                          <Play className="w-3 h-3 text-[#2878F0] fill-current" />
                        )}
                      </div>

                      <div className="text-xs font-bold truncate w-full">{lv.title}</div>

                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((starIdx) => (
                          <Star
                            key={starIdx}
                            className={`w-3 h-3 ${
                              completion && starIdx <= completion.stars
                                ? 'text-[#F5A623] fill-[#F5A623]'
                                : 'text-[#0B1F45]/15'
                            }`}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
