import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUS_BOARD_SIZE,
  BusPiece,
  getMoveBounds,
} from '../../games/busStand/busStandEngine';
import { BusComponent } from './BusComponent';

interface BusStandBoardProps {
  buses: BusPiece[];
  exitRow: number;
  selectedBusId: string | null;
  hintMove: { busId: string; targetPos: number } | null;
  isDisabled: boolean;
  isExitingWin: boolean;
  onSelectBus: (busId: string) => void;
  onCommitMove: (busId: string, newPos: number) => void;
}

interface DragState {
  busId: string;
  orientation: 'H' | 'V';
  startPos: number;
  minPos: number;
  maxPos: number;
  startClientX: number;
  startClientY: number;
  offsetPx: number;
  pointerId: number;
}

export const BusStandBoard: React.FC<BusStandBoardProps> = ({
  buses,
  exitRow,
  selectedBusId,
  hintMove,
  isDisabled,
  isExitingWin,
  onSelectBus,
  onCommitMove,
}) => {
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const [boardWidthPx, setBoardWidthPx] = useState<number>(336);
  const [dragState, setDragState] = useState<DragState | null>(null);

  // Measure available board width cleanly for responsive mobile & desktop precision
  useEffect(() => {
    const el = boardContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setBoardWidthPx(Math.floor(rect.width));
      }
    };
    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const gapPx = 6;
  const paddingPx = 10;
  const innerWidth = Math.max(220, boardWidthPx - paddingPx * 2);
  const cellPx = Math.floor((innerWidth - gapPx * (BUS_BOARD_SIZE - 1)) / BUS_BOARD_SIZE);
  const exactInnerPx = cellPx * BUS_BOARD_SIZE + gapPx * (BUS_BOARD_SIZE - 1);
  const stepPx = cellPx + gapPx;

  const draggedBusBounds = useMemo(() => {
    if (!dragState) return null;
    const bus = buses.find((b) => b.id === dragState.busId);
    if (!bus) return null;
    return { bus, minPos: dragState.minPos, maxPos: dragState.maxPos };
  }, [buses, dragState]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, bus: BusPiece) => {
      if (isDisabled || isExitingWin) return;
      e.preventDefault();
      onSelectBus(bus.id);

      const bounds = getMoveBounds(buses, bus.id);
      const startPos = bus.orientation === 'H' ? bus.col : bus.row;

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable in synthetic test environments
      }

      setDragState({
        busId: bus.id,
        orientation: bus.orientation,
        startPos,
        minPos: bounds.minPos,
        maxPos: bounds.maxPos,
        startClientX: e.clientX,
        startClientY: e.clientY,
        offsetPx: 0,
        pointerId: e.pointerId,
      });
    },
    [buses, isDisabled, isExitingWin, onSelectBus]
  );

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerId !== dragState.pointerId) return;
      const rawDelta =
        dragState.orientation === 'H'
          ? e.clientX - dragState.startClientX
          : e.clientY - dragState.startClientY;

      const minPx = (dragState.minPos - dragState.startPos) * stepPx;
      const maxPx = (dragState.maxPos - dragState.startPos) * stepPx;
      const clampedPx = Math.max(minPx, Math.min(maxPx, rawDelta));

      setDragState((prev) => (prev ? { ...prev, offsetPx: clampedPx } : null));
    };

    const finishDrag = (e: PointerEvent) => {
      if (e.pointerId !== dragState.pointerId) return;
      const cellsDelta = Math.round(dragState.offsetPx / stepPx);
      const nextPos = Math.max(
        dragState.minPos,
        Math.min(dragState.maxPos, dragState.startPos + cellsDelta)
      );
      const busId = dragState.busId;
      const changed = nextPos !== dragState.startPos;
      setDragState(null);
      if (changed) {
        onCommitMove(busId, nextPos);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [dragState, onCommitMove, stepPx]);

  // Highlight hint target footprint
  const hintGhostStyle = useMemo(() => {
    if (!hintMove) return null;
    const bus = buses.find((b) => b.id === hintMove.busId);
    if (!bus) return null;
    const col = bus.orientation === 'H' ? hintMove.targetPos : bus.col;
    const row = bus.orientation === 'V' ? hintMove.targetPos : bus.row;
    return {
      left: `${col * stepPx}px`,
      top: `${row * stepPx}px`,
      width: `${bus.orientation === 'H' ? bus.length * cellPx + (bus.length - 1) * gapPx : cellPx}px`,
      height: `${bus.orientation === 'V' ? bus.length * cellPx + (bus.length - 1) * gapPx : cellPx}px`,
    };
  }, [buses, cellPx, gapPx, hintMove, stepPx]);

  // Exit Gate positioning aligned exactly with exitRow on right wall
  const exitTopPx = paddingPx + exitRow * stepPx;

  return (
    <div className="relative mx-auto w-full max-w-[396px] select-none">
      {/* Asphalt Bus Terminal Enclosure */}
      <div
        ref={boardContainerRef}
        style={{ touchAction: 'none' }}
        className="relative w-full aspect-square rounded-2xl bg-[#1E293B] border-4 border-[#334155] shadow-lg overflow-visible"
      >
        {/* Right Wall Exit Gate Cutout */}
        <div
          style={{
            top: `${exitTopPx - 2}px`,
            height: `${cellPx + 4}px`,
          }}
          className="absolute -right-[14px] w-[18px] rounded-r-lg bg-[#16A34A] border-y-2 border-r-2 border-[#86EFAC] flex items-center justify-center shadow-md z-20"
          title="Exit Gate"
        >
          <span className="text-[9px] font-black tracking-tight text-white -rotate-90">
            EXIT
          </span>
        </div>

        {/* Exact Grid Canvas */}
        <div
          style={{
            padding: `${paddingPx}px`,
            width: `${exactInnerPx + paddingPx * 2}px`,
            height: `${exactInnerPx + paddingPx * 2}px`,
          }}
          className="relative mx-auto"
        >
          {/* 6x6 Marked Parking Bays */}
          <div
            style={{
              width: `${exactInnerPx}px`,
              height: `${exactInnerPx}px`,
              gap: `${gapPx}px`,
              gridTemplateColumns: `repeat(${BUS_BOARD_SIZE}, ${cellPx}px)`,
              gridTemplateRows: `repeat(${BUS_BOARD_SIZE}, ${cellPx}px)`,
            }}
            className="grid relative"
          >
            {Array.from({ length: BUS_BOARD_SIZE * BUS_BOARD_SIZE }).map((_, idx) => {
              const row = Math.floor(idx / BUS_BOARD_SIZE);
              const isExitLane = row === exitRow;
              return (
                <div
                  key={idx}
                  className={`rounded-lg border ${
                    isExitLane
                      ? 'bg-[#334155]/90 border-[#22C55E]/25'
                      : 'bg-[#0F172A]/55 border-white/8'
                  }`}
                />
              );
            })}

            {/* Legal Slide Rail Indicator while dragging a bus */}
            {draggedBusBounds && (
              <div
                style={{
                  left: `${
                    (draggedBusBounds.bus.orientation === 'H'
                      ? draggedBusBounds.minPos
                      : draggedBusBounds.bus.col) * stepPx
                  }px`,
                  top: `${
                    (draggedBusBounds.bus.orientation === 'V'
                      ? draggedBusBounds.minPos
                      : draggedBusBounds.bus.row) * stepPx
                  }px`,
                  width: `${
                    draggedBusBounds.bus.orientation === 'H'
                      ? (draggedBusBounds.maxPos -
                          draggedBusBounds.minPos +
                          draggedBusBounds.bus.length) *
                          cellPx +
                        (draggedBusBounds.maxPos -
                          draggedBusBounds.minPos +
                          draggedBusBounds.bus.length -
                          1) *
                          gapPx
                      : cellPx
                  }px`,
                  height: `${
                    draggedBusBounds.bus.orientation === 'V'
                      ? (draggedBusBounds.maxPos -
                          draggedBusBounds.minPos +
                          draggedBusBounds.bus.length) *
                          cellPx +
                        (draggedBusBounds.maxPos -
                          draggedBusBounds.minPos +
                          draggedBusBounds.bus.length -
                          1) *
                          gapPx
                      : cellPx
                  }px`,
                }}
                className="pointer-events-none absolute rounded-xl bg-white/10 border border-dashed border-white/35 z-0"
              />
            )}

            {/* Optimal Hint Destination Outline */}
            {hintGhostStyle && (
              <div
                style={hintGhostStyle}
                className="pointer-events-none absolute rounded-xl border-2 border-dashed border-[#FACC15] bg-[#FACC15]/15 z-15 animate-pulse"
              />
            )}

            {/* All Buses */}
            {buses.map((bus) => {
              const isThisDragging = dragState?.busId === bus.id;
              return (
                <BusComponent
                  key={bus.id}
                  bus={bus}
                  cellPx={cellPx}
                  gapPx={gapPx}
                  dragOffsetPx={isThisDragging ? dragState.offsetPx : 0}
                  isDragging={isThisDragging}
                  isSelected={selectedBusId === bus.id}
                  isHinted={hintMove?.busId === bus.id}
                  isExiting={isExitingWin && Boolean(bus.isTarget)}
                  onPointerDown={handlePointerDown}
                  onSelect={(b) => onSelectBus(b.id)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
