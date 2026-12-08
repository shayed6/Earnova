import React from 'react';
import { ArrowRight, Grid, RotateCcw, Star, Trophy } from 'lucide-react';

interface LevelCompleteModalProps {
  levelNumber: number;
  levelTitle: string;
  movesUsed: number;
  parMoves: number;
  stars: 1 | 2 | 3;
  puzzleScore: number;
  hasNextLevel: boolean;
  betweenSessionsAd?: React.ReactNode;
  onNextLevel: () => void;
  onReplay: () => void;
  onBackToLevels: () => void;
}

export const LevelCompleteModal: React.FC<LevelCompleteModalProps> = ({
  levelNumber,
  levelTitle,
  movesUsed,
  parMoves,
  stars,
  puzzleScore,
  hasNextLevel,
  betweenSessionsAd,
  onNextLevel,
  onReplay,
  onBackToLevels,
}) => {
  return (
    <div className="rounded-3xl bg-gradient-to-b from-[#0B1F45] to-[#132F63] text-white p-6 sm:p-8 text-center space-y-5 shadow-xl border border-white/15">
      <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#16A34A]/20 border border-[#22C55E]/40 text-[#4ADE80] mx-auto">
        <Trophy className="w-7 h-7" />
      </div>

      <div className="space-y-1">
        <div className="text-xs font-bold uppercase tracking-wider text-[#93C5FD]">
          Level {levelNumber} Cleared
        </div>
        <h3 className="text-2xl font-extrabold">{levelTitle}</h3>
      </div>

      {/* Stars Earned */}
      <div className="flex items-center justify-center gap-2 py-1">
        {[1, 2, 3].map((idx) => (
          <Star
            key={idx}
            className={`w-9 h-9 transition-transform duration-300 ${
              idx <= stars
                ? 'text-[#FACC15] fill-[#FACC15] scale-105 drop-shadow'
                : 'text-white/20'
            }`}
          />
        ))}
      </div>

      {/* Puzzle Performance Stats (Separate from Rewardly Wallet Points) */}
      <div className="grid grid-cols-3 gap-2.5 max-w-sm mx-auto text-xs">
        <div className="rounded-xl bg-white/10 p-3">
          <div className="text-white/65 text-[11px]">Moves Used</div>
          <div className="text-base font-extrabold font-mono tabular-nums mt-0.5">
            {movesUsed}
          </div>
        </div>
        <div className="rounded-xl bg-white/10 p-3">
          <div className="text-white/65 text-[11px]">Par Moves</div>
          <div className="text-base font-extrabold font-mono tabular-nums mt-0.5 text-[#93C5FD]">
            {parMoves}
          </div>
        </div>
        <div className="rounded-xl bg-white/10 p-3">
          <div className="text-white/65 text-[11px]">Puzzle Score</div>
          <div className="text-base font-extrabold font-mono tabular-nums mt-0.5 text-[#FACC15]">
            {puzzleScore}
          </div>
        </div>
      </div>

      {betweenSessionsAd}

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {hasNextLevel && (
          <button
            type="button"
            onClick={onNextLevel}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-2 shadow-md"
          >
            <span>Next Level</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onReplay}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Replay
        </button>

        <button
          type="button"
          onClick={onBackToLevels}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-[#0B1F45] hover:bg-[#EAF1FC] text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Grid className="w-3.5 h-3.5" />
          Back to Levels
        </button>
      </div>
    </div>
  );
};
