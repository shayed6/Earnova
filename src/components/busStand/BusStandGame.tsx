import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bus,
  Grid,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Star,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyBusMove,
  BusPiece,
  BusStandProgress,
  calculatePuzzleScore,
  calculatePuzzleStars,
  cloneBuses,
  getBestHintMove,
  isTargetAtExit,
} from '../../games/busStand/busStandEngine';
import { BUS_STAND_LEVELS, getBusStandLevel } from '../../games/busStand/busStandLevels';
import { BusStandBoard } from './BusStandBoard';
import { LevelCompleteModal } from './LevelCompleteModal';
import { LevelSelector } from './LevelSelector';

type ScreenMode = 'HOME' | 'LEVELS' | 'PLAYING' | 'COMPLETED';

const MAX_HINTS_PER_ROUND = 3;

interface BusStandGameProps {
  progress: BusStandProgress;
  isGuest: boolean;
  isPausedExternally?: boolean;
  dailyMinutesPlayed: number;
  dailyMinutesLimit: number;
  rewardsActive: boolean;
  betweenSessionsAd?: React.ReactNode;
  onValidMove: (payload: {
    scoreDelta: number;
    score: number;
    isGameOver: boolean;
    isWin: boolean;
  }) => void;
  onPauseChange?: (paused: boolean) => void;
  onLevelComplete: (payload: {
    level: number;
    moves: number;
    stars: 1 | 2 | 3;
    score: number;
  }) => Promise<void> | void;
}

function playTactileTone(enabled: boolean, freq: number, durationMs: number, type: OscillatorType = 'sine') {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
    window.setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, durationMs + 50);
  } catch {
    // Ignore audio context restriction errors
  }
}

export const BusStandGame: React.FC<BusStandGameProps> = ({
  progress,
  isGuest,
  isPausedExternally = false,
  dailyMinutesPlayed,
  dailyMinutesLimit,
  rewardsActive,
  betweenSessionsAd,
  onValidMove,
  onPauseChange,
  onLevelComplete,
}) => {
  const [screen, setScreen] = useState<ScreenMode>('HOME');
  const [activeLevelNum, setActiveLevelNum] = useState<number>(() =>
    Math.min(BUS_STAND_LEVELS.length, Math.max(1, progress.unlockedLevel || 1))
  );
  const [buses, setBuses] = useState<BusPiece[]>(() =>
    cloneBuses(getBusStandLevel(progress.unlockedLevel || 1).buses)
  );
  const [undoStack, setUndoStack] = useState<BusPiece[][]>([]);
  const [moves, setMoves] = useState<number>(0);
  const [selectedBusId, setSelectedBusId] = useState<string | null>('T');
  const [hintsRemaining, setHintsRemaining] = useState<number>(MAX_HINTS_PER_ROUND);
  const [activeHint, setActiveHint] = useState<{ busId: string; targetPos: number } | null>(null);
  const [isUserPaused, setIsUserPaused] = useState<boolean>(false);
  const [isExitingWin, setIsExitingWin] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [lastWinResult, setLastWinResult] = useState<{
    level: number;
    title: string;
    moves: number;
    parMoves: number;
    stars: 1 | 2 | 3;
    score: number;
  } | null>(null);

  const winTimerRef = useRef<number | null>(null);

  const levelDef = useMemo(() => getBusStandLevel(activeLevelNum), [activeLevelNum]);
  const completedCount = Object.keys(progress.completedLevels).length;
  const totalStars = Object.values(progress.completedLevels).reduce((s, c) => s + c.stars, 0);

  // Sync active gameplay pause state to Rewardly heartbeat controller:
  // Any non-PLAYING screen or user pause pauses verified active-minute timing.
  const isRewardTimerPaused = screen !== 'PLAYING' || isUserPaused || isPausedExternally || isExitingWin;

  useEffect(() => {
    onPauseChange?.(isRewardTimerPaused);
  }, [isRewardTimerPaused, onPauseChange]);

  useEffect(() => {
    return () => {
      if (winTimerRef.current !== null) {
        window.clearTimeout(winTimerRef.current);
      }
    };
  }, []);

  const loadLevel = useCallback((lvlNum: number) => {
    if (winTimerRef.current !== null) {
      window.clearTimeout(winTimerRef.current);
      winTimerRef.current = null;
    }
    const clamped = Math.min(BUS_STAND_LEVELS.length, Math.max(1, lvlNum));
    const maxAllowed = Math.max(1, progress.unlockedLevel);
    if (clamped > maxAllowed && !progress.completedLevels[String(clamped)]) {
      return;
    }
    const def = getBusStandLevel(clamped);
    setActiveLevelNum(clamped);
    setBuses(cloneBuses(def.buses));
    setUndoStack([]);
    setMoves(0);
    setSelectedBusId('T');
    setHintsRemaining(MAX_HINTS_PER_ROUND);
    setActiveHint(null);
    setIsUserPaused(false);
    setIsExitingWin(false);
    setLastWinResult(null);
    setScreen('PLAYING');
  }, [progress.completedLevels, progress.unlockedLevel]);

  const handleRestart = useCallback(() => {
    loadLevel(activeLevelNum);
  }, [activeLevelNum, loadLevel]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || isUserPaused || isPausedExternally || isExitingWin) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setBuses(cloneBuses(prev));
    setActiveHint(null);
    playTactileTone(soundEnabled, 320, 60);
  }, [isExitingWin, isPausedExternally, isUserPaused, soundEnabled, undoStack]);

  const handleHint = useCallback(() => {
    if (hintsRemaining <= 0 || isUserPaused || isPausedExternally || isExitingWin) return;
    const hint = getBestHintMove(buses, levelDef.exitRow);
    if (hint) {
      setActiveHint(hint);
      setSelectedBusId(hint.busId);
      setHintsRemaining((h) => Math.max(0, h - 1));
      playTactileTone(soundEnabled, 580, 90);
    }
  }, [buses, hintsRemaining, isExitingWin, isPausedExternally, isUserPaused, levelDef.exitRow, soundEnabled]);

  const handleCommitMove = useCallback(
    (busId: string, targetPos: number) => {
      if (screen !== 'PLAYING' || isUserPaused || isPausedExternally || isExitingWin) return;

      const result = applyBusMove(buses, busId, targetPos);
      if (!result.moved) {
        // Invalid or unchanged move must NEVER mutate state, increment moves, or trigger active verification
        return;
      }

      const nextMoves = moves + 1;
      const reachedExit = isTargetAtExit(result.buses, levelDef.exitRow);

      setUndoStack((prev) => [...prev, cloneBuses(buses)]);
      setBuses(result.buses);
      setMoves(nextMoves);
      setActiveHint(null);

      if (reachedExit) {
        playTactileTone(soundEnabled, 523.25, 110);
        window.setTimeout(() => playTactileTone(soundEnabled, 659.25, 140), 90);
        window.setTimeout(() => playTactileTone(soundEnabled, 783.99, 200), 180);

        const stars = calculatePuzzleStars(nextMoves, levelDef.parMoves);
        const puzzleScore = calculatePuzzleScore(nextMoves, levelDef.parMoves, stars);

        onValidMove({
          scoreDelta: puzzleScore,
          score: puzzleScore,
          isGameOver: true,
          isWin: true,
        });

        setIsExitingWin(true);
        const completionPayload = {
          level: levelDef.level,
          moves: nextMoves,
          stars,
          score: puzzleScore,
        };
        Promise.resolve(onLevelComplete(completionPayload)).catch(() => undefined);

        setLastWinResult({
          level: levelDef.level,
          title: levelDef.title,
          moves: nextMoves,
          parMoves: levelDef.parMoves,
          stars,
          score: puzzleScore,
        });

        winTimerRef.current = window.setTimeout(() => {
          setIsExitingWin(false);
          setScreen('COMPLETED');
        }, 420);
      } else {
        playTactileTone(soundEnabled, 410, 55);
        onValidMove({
          scoreDelta: 1,
          score: nextMoves,
          isGameOver: false,
          isWin: false,
        });
      }
    },
    [
      buses,
      isExitingWin,
      isPausedExternally,
      isUserPaused,
      levelDef,
      moves,
      onLevelComplete,
      onValidMove,
      screen,
      soundEnabled,
    ]
  );

  // Keyboard directional controls for selected bus + Z for Undo
  useEffect(() => {
    if (screen !== 'PLAYING') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isUserPaused || isPausedExternally || isExitingWin) return;
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

      if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (!selectedBusId) return;
      const selected = buses.find((b) => b.id === selectedBusId);
      if (!selected) return;

      let delta = 0;
      if (selected.orientation === 'H') {
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') delta = 1;
        else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') delta = -1;
      } else {
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') delta = 1;
        else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') delta = -1;
      }

      if (delta !== 0) {
        e.preventDefault();
        const currentPos = selected.orientation === 'H' ? selected.col : selected.row;
        handleCommitMove(selected.id, currentPos + delta);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    buses,
    handleCommitMove,
    handleUndo,
    isExitingWin,
    isPausedExternally,
    isUserPaused,
    screen,
    selectedBusId,
  ]);

  if (screen === 'HOME') {
    const resumeLvl = Math.min(BUS_STAND_LEVELS.length, Math.max(1, progress.unlockedLevel || 1));
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="rounded-3xl bg-gradient-to-br from-[#0B1F45] to-[#174EA6] text-white p-6 sm:p-8 shadow-lg space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#93C5FD]">
                <Bus className="w-4 h-4 text-[#FACC15]" />
                <span>30-Level Traffic Puzzle</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Bus Stand: Short Puzzle
              </h3>
              <p className="text-xs sm:text-sm text-white/80 max-w-md">
                Slide parked commuter coaches horizontally or vertically along their bays to clear a straight path for the Red Express Bus to exit.
              </p>
            </div>
          </div>

          {/* Progress Snapshot */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-white/10 p-3">
              <div className="text-[11px] text-white/70">Next Level</div>
              <div className="text-lg font-extrabold font-mono tabular-nums mt-0.5">
                #{resumeLvl}
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 p-3">
              <div className="text-[11px] text-white/70">Completed</div>
              <div className="text-lg font-extrabold font-mono tabular-nums mt-0.5 text-[#4ADE80]">
                {completedCount} / 30
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 p-3">
              <div className="text-[11px] text-white/70">Stars Earned</div>
              <div className="text-lg font-extrabold font-mono tabular-nums mt-0.5 text-[#FACC15] inline-flex items-center justify-center gap-1">
                <Star className="w-4 h-4 fill-current" />
                {totalStars}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => loadLevel(resumeLvl)}
              className="min-h-[46px] flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md"
            >
              <Play className="w-4 h-4 fill-current" />
              {completedCount > 0 ? `Continue Level ${resumeLvl}` : 'Play Level 1'}
            </button>

            <button
              type="button"
              onClick={() => setScreen('LEVELS')}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white text-[#0B1F45] hover:bg-[#EAF1FC] text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              <Grid className="w-4 h-4 text-[#174EA6]" />
              Select Level (30)
            </button>
          </div>
        </div>

        {/* Reward Information */}
        <div className="rounded-2xl bg-[#F4F7FC] border border-[#174EA6]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0B1F45]/80">
          <div className="space-y-0.5">
            <div className="font-bold text-[#0B1F45]">
              {isGuest
                ? 'Guest Mode (Entertainment Only · 0 Points)'
                : rewardsActive
                  ? 'Verified Active Play: 0.025 pts / min (Max 500 min / 12.50 pts daily)'
                  : 'Game Rewards Currently Paused by Admin'}
            </div>
            <div className="text-[11px] text-[#0B1F45]/65">
              Only genuine puzzle moves while the tab is active and focused count toward daily active minutes. Puzzle stars never convert directly into wallet points.
            </div>
          </div>
          {!isGuest && (
            <span className="font-mono font-bold text-[#174EA6] shrink-0">
              {dailyMinutesPlayed} / {dailyMinutesLimit} min today
            </span>
          )}
        </div>
      </div>
    );
  }

  if (screen === 'LEVELS') {
    return (
      <LevelSelector
        progress={progress}
        currentLevel={activeLevelNum}
        onSelectLevel={(lvl) => loadLevel(lvl)}
        onBack={() => setScreen('HOME')}
      />
    );
  }

  if (screen === 'COMPLETED' && lastWinResult) {
    return (
      <div className="max-w-lg mx-auto">
        <LevelCompleteModal
          levelNumber={lastWinResult.level}
          levelTitle={lastWinResult.title}
          movesUsed={lastWinResult.moves}
          parMoves={lastWinResult.parMoves}
          stars={lastWinResult.stars}
          puzzleScore={lastWinResult.score}
          hasNextLevel={lastWinResult.level < BUS_STAND_LEVELS.length}
          betweenSessionsAd={betweenSessionsAd}
          onNextLevel={() => loadLevel(lastWinResult.level + 1)}
          onReplay={() => loadLevel(lastWinResult.level)}
          onBackToLevels={() => setScreen('LEVELS')}
        />
      </div>
    );
  }

  // === PLAYING SCREEN ===
  const effectivePaused = isUserPaused || isPausedExternally;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* Top Level & Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScreen('LEVELS')}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] text-xs font-semibold text-[#0B1F45] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Levels
          </button>
          <div>
            <div className="text-xs font-extrabold text-[#0B1F45]">
              Level {levelDef.level}: {levelDef.title}
            </div>
            <div className="text-[11px] text-[#0B1F45]/60">
              {levelDef.tier} · Par {levelDef.parMoves} moves
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="rounded-xl bg-[#EAF1FC] border border-[#174EA6]/15 px-3 py-1.5 text-center">
            <div className="text-[10px] font-bold uppercase text-[#174EA6]">Moves</div>
            <div className="text-sm font-extrabold font-mono tabular-nums text-[#0B1F45]">
              {moves}
            </div>
          </div>

          {!isGuest && (
            <div className="rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/20 px-3 py-1.5 text-right">
              <div className="text-[10px] font-bold uppercase text-[#16A34A]">Reward Cap</div>
              <div className="text-xs font-extrabold font-mono tabular-nums text-[#0B1F45]">
                {dailyMinutesPlayed}/{dailyMinutesLimit}m
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Puzzle Board Wrapper with Optional Pause Overlay */}
      <div className="relative">
        <BusStandBoard
          buses={buses}
          exitRow={levelDef.exitRow}
          selectedBusId={selectedBusId}
          hintMove={activeHint}
          isDisabled={effectivePaused}
          isExitingWin={isExitingWin}
          onSelectBus={(id) => setSelectedBusId(id)}
          onCommitMove={handleCommitMove}
        />

        {effectivePaused && !isExitingWin && (
          <div className="absolute inset-0 max-w-[396px] mx-auto rounded-2xl bg-[#0B1F45]/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white z-40">
            <Trophy className="w-8 h-8 text-[#FACC15] mb-2" />
            <div className="text-lg font-bold mb-1">Puzzle Paused</div>
            <p className="text-xs text-white/80 mb-4 max-w-xs">
              Active gameplay timing is paused until you resume.
            </p>
            {!isPausedExternally && (
              <button
                type="button"
                onClick={() => setIsUserPaused(false)}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-white text-[#0B1F45] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 text-[#16A34A] fill-current" />
                Resume
              </button>
            )}
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0 || effectivePaused || isExitingWin}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] disabled:opacity-40 text-xs font-bold text-[#0B1F45] inline-flex items-center gap-1.5"
        >
          <Undo2 className="w-3.5 h-3.5" />
          Undo ({undoStack.length})
        </button>

        <button
          type="button"
          onClick={handleRestart}
          disabled={isExitingWin}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] disabled:opacity-40 text-xs font-bold text-[#0B1F45] inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restart
        </button>

        <button
          type="button"
          onClick={handleHint}
          disabled={hintsRemaining <= 0 || effectivePaused || isExitingWin}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/35 hover:bg-[#FDE68A] disabled:opacity-40 text-xs font-bold text-[#92400E] inline-flex items-center gap-1.5"
        >
          <Lightbulb className="w-3.5 h-3.5" />
          Hint ({hintsRemaining})
        </button>

        <button
          type="button"
          onClick={() => setIsUserPaused((p) => !p)}
          disabled={isExitingWin}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] text-xs font-bold text-[#0B1F45] inline-flex items-center gap-1.5"
        >
          {isUserPaused ? <Play className="w-3.5 h-3.5 text-[#16A34A]" /> : <Pause className="w-3.5 h-3.5" />}
          {isUserPaused ? 'Resume' : 'Pause'}
        </button>

        <button
          type="button"
          aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          onClick={() => setSoundEnabled((s) => !s)}
          className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] text-xs font-bold text-[#0B1F45] inline-flex items-center justify-center"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#0B1F45]/50" />}
        </button>
      </div>

      <p className="text-center text-[11px] text-[#0B1F45]/60">
        Drag any bus along its lane (or tap a bus and use Arrow keys / WASD) to clear the exit path for the Red Bus.
      </p>
    </div>
  );
};
