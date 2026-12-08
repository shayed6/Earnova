import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

type Direction = 'up' | 'down' | 'left' | 'right';
type Board = number[][];

const BEST_SCORE_STORAGE_KEY = 'rewardly_2048_best_score';

declare global {
  interface Window {
    onGameScore?: (payload: { game: string; score: number; delta: number; bestScore: number }) => void;
  }
}

function createEmptyBoard(): Board {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

function spawnRandomTile(board: Board): Board {
  const emptyCells: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) emptyCells.push([r, c]);
    }
  }
  if (emptyCells.length === 0) return board;
  const [row, col] = emptyCells[Math.floor(Math.random() * emptyCells.length)];
  const next = cloneBoard(board);
  next[row][col] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function initNewBoard(): Board {
  return spawnRandomTile(spawnRandomTile(createEmptyBoard()));
}

function slideAndMergeLine(line: number[]): { result: number[]; delta: number; moved: boolean } {
  const nonZero = line.filter((n) => n !== 0);
  const merged: number[] = [];
  let delta = 0;

  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const doubled = nonZero[i] * 2;
      merged.push(doubled);
      delta += doubled;
      i += 2;
    } else {
      merged.push(nonZero[i]);
      i += 1;
    }
  }

  while (merged.length < 4) {
    merged.push(0);
  }

  const moved = merged.some((val, idx) => val !== line[idx]);
  return { result: merged, delta, moved };
}

function applyBoardMove(board: Board, direction: Direction): {
  nextBoard: Board;
  scoreDelta: number;
  boardChanged: boolean;
} {
  const next = cloneBoard(board);
  let scoreDelta = 0;
  let boardChanged = false;

  if (direction === 'left' || direction === 'right') {
    for (let r = 0; r < 4; r++) {
      const source = direction === 'right' ? [...next[r]].reverse() : [...next[r]];
      const { result, delta, moved } = slideAndMergeLine(source);
      const finalRow = direction === 'right' ? result.reverse() : result;
      if (moved) boardChanged = true;
      scoreDelta += delta;
      next[r] = finalRow;
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [next[0][c], next[1][c], next[2][c], next[3][c]];
      const source = direction === 'down' ? [...col].reverse() : col;
      const { result, delta, moved } = slideAndMergeLine(source);
      const finalCol = direction === 'down' ? result.reverse() : result;
      if (moved) boardChanged = true;
      scoreDelta += delta;
      for (let r = 0; r < 4; r++) {
        next[r][c] = finalCol[r];
      }
    }
  }

  if (!boardChanged) {
    return { nextBoard: board, scoreDelta: 0, boardChanged: false };
  }

  return {
    nextBoard: spawnRandomTile(next),
    scoreDelta,
    boardChanged: true,
  };
}

function hasAnyMoves(board: Board): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const val = board[r][c];
      if (val === 0) return true;
      if (r < 3 && board[r + 1][c] === val) return true;
      if (c < 3 && board[r][c + 1] === val) return true;
    }
  }
  return false;
}

function has2048Tile(board: Board): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] >= 2048) return true;
    }
  }
  return false;
}

function getTileClasses(value: number): string {
  switch (value) {
    case 0:
      return 'bg-[#0B1F45]/6 text-transparent border border-[#174EA6]/8';
    case 2:
      return 'bg-white text-[#0B1F45] border border-[#174EA6]/15 shadow-xs';
    case 4:
      return 'bg-[#EAF1FC] text-[#0B1F45] border border-[#2878F0]/25 shadow-xs';
    case 8:
      return 'bg-[#cfe0fc] text-[#0B1F45] border border-[#2878F0]/35';
    case 16:
      return 'bg-[#93bbf9] text-[#0B1F45] border border-[#2878F0]/45';
    case 32:
      return 'bg-[#5a96f5] text-white border border-[#174EA6]/30 shadow-sm';
    case 64:
      return 'bg-[#2878F0] text-white border border-[#174EA6]/40 shadow-sm';
    case 128:
      return 'bg-[#174EA6] text-white border border-[#0B1F45]/30 shadow-md';
    case 256:
      return 'bg-[#0B1F45] text-white border border-[#2878F0]/40 shadow-md';
    case 512:
      return 'bg-[#F5A623] text-[#0B1F45] border border-[#D9820B]/40 shadow-md';
    case 1024:
      return 'bg-[#D9820B] text-white border border-[#0B1F45]/25 shadow-md';
    default:
      return 'bg-gradient-to-br from-[#F5A623] to-[#16A34A] text-white border border-white/40 shadow-lg';
  }
}

export interface Game2048Props {
  isPausedExternally?: boolean;
  onValidMove: (event: {
    scoreDelta: number;
    score: number;
    isGameOver: boolean;
    isWin: boolean;
  }) => void;
  onNewGame?: (previousScore: number) => void;
  onPauseChange?: (paused: boolean) => void;
  onGameOver?: (score: number) => void;
  onWin?: (score: number) => void;
  betweenSessionsAd?: React.ReactNode;
}

export const Game2048: React.FC<Game2048Props> = ({
  isPausedExternally = false,
  onValidMove,
  onNewGame,
  onPauseChange,
  onGameOver,
  onWin,
  betweenSessionsAd,
}) => {
  const { t } = useLanguage();
  const [board, setBoard] = useState<Board>(() => initNewBoard());
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_SCORE_STORAGE_KEY) || 0);
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [isPaused, setIsPaused] = useState(false);
  const [hasWon, setHasWon] = useState(false);
  const [keepPlayingAfterWin, setKeepPlayingAfterWin] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);

  const effectivePaused = isPaused || isPausedExternally;

  const updateBestScore = useCallback((nextScore: number) => {
    setBestScore((prev) => {
      const updated = Math.max(prev, nextScore);
      if (updated !== prev) {
        try {
          localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(updated));
        } catch {
          // Ignore storage restrictions
        }
      }
      return updated;
    });
  }, []);

  const handleMove = useCallback(
    (direction: Direction) => {
      if (effectivePaused || isGameOver) return;
      if (hasWon && !keepPlayingAfterWin) return;

      const { nextBoard, scoreDelta, boardChanged } = applyBoardMove(board, direction);
      if (!boardChanged) {
        // Strict rule: no-op moves must never trigger active rewards
        return;
      }

      const nextScore = score + scoreDelta;
      const reached2048 = !hasWon && has2048Tile(nextBoard);
      const nextGameOver = !hasAnyMoves(nextBoard);

      setBoard(nextBoard);
      setScore(nextScore);
      const nextBest = Math.max(bestScore, nextScore);
      updateBestScore(nextScore);

      if (reached2048) {
        setHasWon(true);
        onWin?.(nextScore);
      }
      if (nextGameOver) {
        setIsGameOver(true);
        onGameOver?.(nextScore);
      }

      if (typeof window !== 'undefined' && typeof window.onGameScore === 'function') {
        try {
          window.onGameScore({
            game: '2048',
            score: nextScore,
            delta: scoreDelta,
            bestScore: nextBest,
          });
        } catch {
          // Ignore external hook errors
        }
      }

      onValidMove({
        scoreDelta,
        score: nextScore,
        isGameOver: nextGameOver,
        isWin: reached2048,
      });
    },
    [
      bestScore,
      board,
      effectivePaused,
      hasWon,
      isGameOver,
      keepPlayingAfterWin,
      onGameOver,
      onValidMove,
      onWin,
      score,
      updateBestScore,
    ]
  );

  const handleRestart = () => {
    const prevScore = score;
    setBoard(initNewBoard());
    setScore(0);
    setHasWon(false);
    setKeepPlayingAfterWin(false);
    setIsGameOver(false);
    setIsPaused(false);
    onPauseChange?.(false);
    onNewGame?.(prevScore);
  };

  const handleTogglePause = () => {
    if (isGameOver) return;
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    onPauseChange?.(nextPaused);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      let dir: Direction | null = null;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dir = 'up';
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dir = 'down';
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dir = 'left';
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dir = 'right';

      if (dir) {
        e.preventDefault();
        handleMove(dir);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleMove]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 24) return;

    if (absX > absY) {
      handleMove(dx > 0 ? 'right' : 'left');
    } else {
      handleMove(dy > 0 ? 'down' : 'up');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Score & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="px-4 py-2 rounded-xl bg-[#EAF1FC] border border-[#174EA6]/15">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#174EA6]">
              {t.games.scoreLabel}
            </div>
            <div className="text-lg font-extrabold text-[#0B1F45] font-mono tabular-nums">
              {score.toLocaleString()}
            </div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-white border border-[#174EA6]/15">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0B1F45]/60 inline-flex items-center gap-1">
              <Trophy className="w-3 h-3 text-[#F5A623]" />
              {t.games.bestScoreLabel}
            </div>
            <div className="text-lg font-extrabold text-[#0B1F45] font-mono tabular-nums">
              {bestScore.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePause}
            disabled={isGameOver}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#174EA6]/20 bg-white hover:bg-[#EAF1FC] text-xs font-semibold text-[#0B1F45] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {isPaused ? <Play className="w-3.5 h-3.5 text-[#16A34A]" /> : <Pause className="w-3.5 h-3.5" />}
            {isPaused ? t.games.resumeBtn : t.games.pauseBtn}
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className="min-h-[42px] px-4 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.games.newGameBtn}
          </button>
        </div>
      </div>

      {/* Interactive 4x4 2048 Board */}
      <div
        ref={boardContainerRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative mx-auto w-full max-w-[380px] aspect-square rounded-2xl bg-[#DCE8FB] border border-[#174EA6]/20 p-3 shadow-inner select-none touch-none"
      >
        <div className="grid grid-cols-4 grid-rows-4 gap-2.5 w-full h-full">
          {board.flatMap((row, r) =>
            row.map((cell, c) => (
              <div
                key={`${r}-${c}`}
                className={`rounded-xl flex items-center justify-center font-extrabold font-mono tabular-nums transition-transform duration-100 ${getTileClasses(
                  cell
                )} ${
                  cell >= 1024 ? 'text-lg sm:text-xl' : cell >= 128 ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                }`}
              >
                {cell > 0 ? cell : ''}
              </div>
            ))
          )}
        </div>

        {/* Pause Overlay */}
        {effectivePaused && !isGameOver && (
          <div className="absolute inset-0 rounded-2xl bg-[#0B1F45]/75 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
            <div className="text-lg font-bold mb-1">{t.games.pausedOverlayTitle}</div>
            <p className="text-xs text-white/80 mb-4 max-w-xs">{t.games.pausedOverlayDesc}</p>
            {!isPausedExternally && (
              <button
                type="button"
                onClick={handleTogglePause}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-white text-[#0B1F45] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 text-[#16A34A]" />
                {t.games.resumeBtn}
              </button>
            )}
          </div>
        )}

        {/* 2048 Win Overlay */}
        {hasWon && !keepPlayingAfterWin && !isGameOver && (
          <div className="absolute inset-0 rounded-2xl bg-[#0B1F45]/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
            <div className="text-2xl font-extrabold text-[#F5A623] mb-1">2048!</div>
            <div className="text-base font-bold mb-1">{t.games.winTitle}</div>
            <p className="text-xs text-white/80 mb-5">{t.games.winDesc}</p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setKeepPlayingAfterWin(true)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-[#0B1F45] text-xs font-bold"
              >
                {t.games.keepPlayingBtn}
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2878F0] text-white text-xs font-bold"
              >
                {t.games.newGameBtn}
              </button>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {isGameOver && (
          <div className="absolute inset-0 rounded-2xl bg-[#0B1F45]/85 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center text-white space-y-3">
            <div>
              <div className="text-xl font-extrabold mb-1">{t.games.gameOverTitle}</div>
              <p className="text-xs text-white/80">
                {t.games.scoreLabel}: <span className="font-mono font-bold text-[#F5A623]">{score.toLocaleString()}</span>
              </p>
            </div>
            {betweenSessionsAd}
            <button
              type="button"
              onClick={handleRestart}
              className="min-h-[42px] px-5 py-2 rounded-xl glossy-primary-btn text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.games.playAgainBtn}
            </button>
          </div>
        )}
      </div>

      {/* Mobile & Accessible Tap D-Pad + Instructions */}
      <div className="flex flex-col items-center gap-2">
        <div className="grid grid-cols-3 gap-1.5 w-40">
          <div />
          <button
            type="button"
            aria-label="Move Up"
            onClick={() => handleMove('up')}
            disabled={effectivePaused || isGameOver}
            className="min-h-[42px] rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] flex items-center justify-center text-[#0B1F45] disabled:opacity-40"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Move Left"
            onClick={() => handleMove('left')}
            disabled={effectivePaused || isGameOver}
            className="min-h-[42px] rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] flex items-center justify-center text-[#0B1F45] disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Move Down"
            onClick={() => handleMove('down')}
            disabled={effectivePaused || isGameOver}
            className="min-h-[42px] rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] flex items-center justify-center text-[#0B1F45] disabled:opacity-40"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Move Right"
            onClick={() => handleMove('right')}
            disabled={effectivePaused || isGameOver}
            className="min-h-[42px] rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] flex items-center justify-center text-[#0B1F45] disabled:opacity-40"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[11px] text-[#0B1F45]/65 text-center">{t.games.controlsHint}</p>
      </div>
    </div>
  );
};
