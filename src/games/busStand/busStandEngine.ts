export type BusOrientation = 'H' | 'V';
export type BusColor = 'red' | 'blue' | 'yellow' | 'green' | 'orange' | 'purple';
export type LevelTier = 'Very Easy' | 'Easy' | 'Medium' | 'Hard' | 'Advanced' | 'Expert';

export const BUS_BOARD_SIZE = 6;

export interface BusPiece {
  id: string;
  color: BusColor;
  orientation: BusOrientation;
  length: 2 | 3;
  row: number;
  col: number;
  isTarget?: boolean;
}

export interface BusStandLevel {
  level: number;
  title: string;
  tier: LevelTier;
  exitRow: number;
  parMoves: number;
  buses: BusPiece[];
}

export interface BusMoveBounds {
  minPos: number;
  maxPos: number;
}

export interface BusLevelCompletion {
  level: number;
  stars: 1 | 2 | 3;
  bestMoves: number;
  bestScore: number;
  completedAt: string;
}

export interface BusStandProgress {
  unlockedLevel: number;
  completedLevels: Record<string, BusLevelCompletion>;
  updatedAt: string;
}

export const EMPTY_BUS_STAND_PROGRESS: BusStandProgress = {
  unlockedLevel: 1,
  completedLevels: {},
  updatedAt: '',
};

export function cloneBuses(buses: BusPiece[]): BusPiece[] {
  return buses.map((b) => ({ ...b }));
}

/**
 * Validates that a level has a legal 6x6 layout:
 * - Every bus stays inside 0..5 bounds
 * - Lengths are strictly 2 or 3
 * - Zero overlapping cells
 * - Exactly 1 horizontal target bus sitting on level.exitRow
 */
export function validateLevelLayout(level: BusStandLevel): { valid: boolean; error?: string } {
  if (level.exitRow < 0 || level.exitRow >= BUS_BOARD_SIZE) {
    return { valid: false, error: `Level ${level.level}: invalid exitRow ${level.exitRow}` };
  }

  const grid: (string | null)[][] = Array.from({ length: BUS_BOARD_SIZE }, () =>
    Array(BUS_BOARD_SIZE).fill(null)
  );
  let targetCount = 0;
  const seenIds = new Set<string>();

  for (const bus of level.buses) {
    if (!bus.id || seenIds.has(bus.id)) {
      return { valid: false, error: `Level ${level.level}: duplicate or empty bus id "${bus.id}"` };
    }
    seenIds.add(bus.id);

    if (bus.length !== 2 && bus.length !== 3) {
      return { valid: false, error: `Level ${level.level}: bus "${bus.id}" invalid length ${bus.length}` };
    }

    if (bus.isTarget) {
      targetCount += 1;
      if (bus.orientation !== 'H' || bus.row !== level.exitRow) {
        return {
          valid: false,
          error: `Level ${level.level}: target bus "${bus.id}" must be horizontal on row ${level.exitRow}`,
        };
      }
    }

    for (let step = 0; step < bus.length; step++) {
      const r = bus.orientation === 'H' ? bus.row : bus.row + step;
      const c = bus.orientation === 'H' ? bus.col + step : bus.col;
      if (r < 0 || r >= BUS_BOARD_SIZE || c < 0 || c >= BUS_BOARD_SIZE) {
        return {
          valid: false,
          error: `Level ${level.level}: bus "${bus.id}" out of bounds at (${r},${c})`,
        };
      }
      if (grid[r][c] !== null) {
        return {
          valid: false,
          error: `Level ${level.level}: overlap at (${r},${c}) between "${grid[r][c]}" and "${bus.id}"`,
        };
      }
      grid[r][c] = bus.id;
    }
  }

  if (targetCount !== 1) {
    return { valid: false, error: `Level ${level.level}: expected 1 target bus, found ${targetCount}` };
  }

  return { valid: true };
}

export function buildOccupancyGrid(buses: BusPiece[], excludeBusId?: string): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: BUS_BOARD_SIZE }, () =>
    Array(BUS_BOARD_SIZE).fill(null)
  );
  for (const bus of buses) {
    if (bus.id === excludeBusId) continue;
    for (let i = 0; i < bus.length; i++) {
      const r = bus.orientation === 'H' ? bus.row : bus.row + i;
      const c = bus.orientation === 'H' ? bus.col + i : bus.col;
      if (r >= 0 && r < BUS_BOARD_SIZE && c >= 0 && c < BUS_BOARD_SIZE) {
        grid[r][c] = bus.id;
      }
    }
  }
  return grid;
}

/**
 * Returns the exact [minPos, maxPos] coordinate (col for H, row for V)
 * that a bus can legally slide to without jumping through or overlapping another bus.
 */
export function getMoveBounds(buses: BusPiece[], busId: string): BusMoveBounds {
  const bus = buses.find((b) => b.id === busId);
  if (!bus) return { minPos: 0, maxPos: 0 };

  const grid = buildOccupancyGrid(buses, busId);
  const current = bus.orientation === 'H' ? bus.col : bus.row;
  let minPos = current;
  let maxPos = current;

  if (bus.orientation === 'H') {
    while (minPos > 0 && grid[bus.row][minPos - 1] === null) {
      minPos -= 1;
    }
    while (maxPos + bus.length < BUS_BOARD_SIZE && grid[bus.row][maxPos + bus.length] === null) {
      maxPos += 1;
    }
  } else {
    while (minPos > 0 && grid[minPos - 1][bus.col] === null) {
      minPos -= 1;
    }
    while (maxPos + bus.length < BUS_BOARD_SIZE && grid[maxPos + bus.length][bus.col] === null) {
      maxPos += 1;
    }
  }

  return { minPos, maxPos };
}

/**
 * Applies a slide move along the bus's permitted orientation.
 * - Rejects moves onto occupied cells or outside contiguous clear path.
 * - Does NOT mutate original array.
 * - Returns `moved: false` if position did not actually change.
 */
export function applyBusMove(
  buses: BusPiece[],
  busId: string,
  requestedPos: number
): { buses: BusPiece[]; moved: boolean; newPos: number } {
  const idx = buses.findIndex((b) => b.id === busId);
  if (idx === -1) {
    return { buses, moved: false, newPos: 0 };
  }

  const bus = buses[idx];
  const current = bus.orientation === 'H' ? bus.col : bus.row;
  const rounded = Math.round(requestedPos);
  const bounds = getMoveBounds(buses, busId);
  const clamped = Math.max(bounds.minPos, Math.min(bounds.maxPos, rounded));

  if (clamped === current) {
    return { buses, moved: false, newPos: current };
  }

  const next = cloneBuses(buses);
  if (bus.orientation === 'H') {
    next[idx].col = clamped;
  } else {
    next[idx].row = clamped;
  }

  return { buses: next, moved: true, newPos: clamped };
}

/**
 * Checks whether the target bus has reached the exit opening on exitRow with a clear path.
 */
export function isTargetAtExit(buses: BusPiece[], exitRow: number): boolean {
  const target = buses.find((b) => b.isTarget);
  if (!target || target.orientation !== 'H' || target.row !== exitRow) return false;
  return target.col === BUS_BOARD_SIZE - target.length;
}

export function calculatePuzzleStars(movesUsed: number, parMoves: number): 1 | 2 | 3 {
  if (movesUsed <= parMoves + 1) return 3;
  if (movesUsed <= Math.ceil(parMoves * 1.45) + 2) return 2;
  return 1;
}

export function calculatePuzzleScore(movesUsed: number, parMoves: number, stars: 1 | 2 | 3): number {
  const starBonus = stars * 300;
  const efficiencyBonus = Math.max(0, (parMoves * 2 - movesUsed) * 40);
  return 400 + starBonus + efficiencyBonus;
}

function encodeState(buses: BusPiece[]): string {
  return buses.map((b) => (b.orientation === 'H' ? b.col : b.row)).join(',');
}

/**
 * Exact Breadth-First Search solver that finds the shortest valid sequence of bus slides
 * to move the target bus to the exit gate on `exitRow`.
 * Used both to guarantee all 30 levels are solvable and to power real-time optimal Hints.
 */
export function solveLevelBFS(
  buses: BusPiece[],
  exitRow: number,
  maxVisitedStates = 60000
): {
  solvable: boolean;
  minMoves: number;
  nextHint?: { busId: string; targetPos: number };
} {
  if (isTargetAtExit(buses, exitRow)) {
    return { solvable: true, minMoves: 0 };
  }

  interface QueueNode {
    positions: number[];
    depth: number;
    firstMove?: { busId: string; targetPos: number };
  }

  const initialPos = buses.map((b) => (b.orientation === 'H' ? b.col : b.row));
  const visited = new Set<string>([initialPos.join(',')]);
  const queue: QueueNode[] = [{ positions: initialPos, depth: 0 }];
  let head = 0;

  while (head < queue.length && visited.size < maxVisitedStates) {
    const node = queue[head++];
    const currentBuses = buses.map((b, i) => ({
      ...b,
      row: b.orientation === 'V' ? node.positions[i] : b.row,
      col: b.orientation === 'H' ? node.positions[i] : b.col,
    }));

    const grid = buildOccupancyGrid(currentBuses);

    for (let i = 0; i < currentBuses.length; i++) {
      const bus = currentBuses[i];
      const cur = node.positions[i];

      // Compute clear range in O(6)
      let minP = cur;
      let maxP = cur;
      if (bus.orientation === 'H') {
        while (minP > 0 && grid[bus.row][minP - 1] === null) minP -= 1;
        while (maxP + bus.length < BUS_BOARD_SIZE && grid[bus.row][maxP + bus.length] === null) maxP += 1;
      } else {
        while (minP > 0 && grid[minP - 1][bus.col] === null) minP -= 1;
        while (maxP + bus.length < BUS_BOARD_SIZE && grid[maxP + bus.length][bus.col] === null) maxP += 1;
      }

      for (let pos = minP; pos <= maxP; pos++) {
        if (pos === cur) continue;

        const nextPos = [...node.positions];
        nextPos[i] = pos;
        const firstMove = node.firstMove ?? { busId: bus.id, targetPos: pos };

        // Goal check immediately when target bus hits exit gate
        if (bus.isTarget && pos === BUS_BOARD_SIZE - bus.length) {
          return {
            solvable: true,
            minMoves: node.depth + 1,
            nextHint: firstMove,
          };
        }

        const key = nextPos.join(',');
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({
            positions: nextPos,
            depth: node.depth + 1,
            firstMove,
          });
        }
      }
    }
  }

  return { solvable: false, minMoves: -1 };
}

export function getBestHintMove(
  buses: BusPiece[],
  exitRow: number
): { busId: string; targetPos: number } | null {
  const solved = solveLevelBFS(buses, exitRow, 45000);
  if (solved.solvable && solved.nextHint) {
    return solved.nextHint;
  }
  return null;
}

export function encodeBusesStateForUndo(buses: BusPiece[]): string {
  return encodeState(buses);
}
