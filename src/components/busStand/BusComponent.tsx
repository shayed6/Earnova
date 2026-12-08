import React from 'react';
import { BusColor, BusPiece } from '../../games/busStand/busStandEngine';

interface BusComponentProps {
  bus: BusPiece;
  cellPx: number;
  gapPx: number;
  dragOffsetPx: number;
  isDragging: boolean;
  isSelected: boolean;
  isHinted: boolean;
  isExiting?: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>, bus: BusPiece) => void;
  onSelect: (bus: BusPiece) => void;
}

const COLOR_STYLES: Record<
  BusColor,
  {
    body: string;
    roof: string;
    trim: string;
    glass: string;
    accent: string;
    label: string;
  }
> = {
  red: {
    body: 'from-[#EF4444] to-[#B91C1C]',
    roof: 'bg-[#FCA5A5]/35',
    trim: 'border-[#7F1D1D]/45',
    glass: 'bg-[#0F172A]/85',
    accent: 'bg-[#FDE047]',
    label: 'EXPRESS',
  },
  blue: {
    body: 'from-[#3B82F6] to-[#1D4ED8]',
    roof: 'bg-[#93C5FD]/35',
    trim: 'border-[#1E3A8A]/45',
    glass: 'bg-[#0F172A]/82',
    accent: 'bg-[#F8FAFC]',
    label: 'CITY',
  },
  yellow: {
    body: 'from-[#FACC15] to-[#D97706]',
    roof: 'bg-[#FEF08A]/45',
    trim: 'border-[#92400E]/45',
    glass: 'bg-[#1E293B]/85',
    accent: 'bg-[#FEF9C3]',
    label: 'METRO',
  },
  green: {
    body: 'from-[#22C55E] to-[#15803D]',
    roof: 'bg-[#86EFAC]/35',
    trim: 'border-[#14532D]/45',
    glass: 'bg-[#0F172A]/82',
    accent: 'bg-[#DCFCE7]',
    label: 'PARK',
  },
  orange: {
    body: 'from-[#FB923C] to-[#C2410C]',
    roof: 'bg-[#FED7AA]/40',
    trim: 'border-[#7C2D12]/45',
    glass: 'bg-[#0F172A]/85',
    accent: 'bg-[#FEF3C7]',
    label: 'LINK',
  },
  purple: {
    body: 'from-[#A855F7] to-[#6D28D9]',
    roof: 'bg-[#D8B4FE]/35',
    trim: 'border-[#4C1D95]/45',
    glass: 'bg-[#0F172A]/85',
    accent: 'bg-[#F3E8FF]',
    label: 'RAPID',
  },
};

export const BusComponent: React.FC<BusComponentProps> = ({
  bus,
  cellPx,
  gapPx,
  dragOffsetPx,
  isDragging,
  isSelected,
  isHinted,
  isExiting,
  onPointerDown,
  onSelect,
}) => {
  const palette = COLOR_STYLES[bus.color];
  const step = cellPx + gapPx;
  const baseLeft = bus.col * step;
  const baseTop = bus.row * step;
  const width = bus.orientation === 'H' ? bus.length * cellPx + (bus.length - 1) * gapPx : cellPx;
  const height = bus.orientation === 'V' ? bus.length * cellPx + (bus.length - 1) * gapPx : cellPx;

  const tx = isExiting ? step * 2.2 : bus.orientation === 'H' ? dragOffsetPx : 0;
  const ty = bus.orientation === 'V' ? dragOffsetPx : 0;

  const isHorizontal = bus.orientation === 'H';
  const windowCount = bus.length === 3 ? 4 : 2;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${bus.isTarget ? 'Target Red Bus' : `${bus.color} bus`} (${bus.orientation === 'H' ? 'horizontal' : 'vertical'}, ${bus.length} cells)`}
      onPointerDown={(e) => onPointerDown(e, bus)}
      onClick={() => onSelect(bus)}
      style={{
        left: `${baseLeft}px`,
        top: `${baseTop}px`,
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate3d(${tx}px, ${ty}px, 0) scale(${isDragging ? 1.03 : 1})`,
        transition: isDragging
          ? 'none'
          : isExiting
            ? 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1), opacity 380ms ease'
            : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
        touchAction: 'none',
        opacity: isExiting ? 0 : 1,
      }}
      className={`absolute select-none cursor-grab active:cursor-grabbing rounded-xl p-[3px] focus:outline-none ${
        isDragging ? 'z-30 shadow-xl' : isHinted ? 'z-20' : 'z-10 shadow-md'
      }`}
    >
      {/* Wheels under chassis (subtle top-down edge) */}
      {isHorizontal ? (
        <>
          <span className="absolute top-0 left-3 w-3.5 h-1 rounded-full bg-[#1E293B]" />
          <span className="absolute top-0 right-3 w-3.5 h-1 rounded-full bg-[#1E293B]" />
          <span className="absolute bottom-0 left-3 w-3.5 h-1 rounded-full bg-[#1E293B]" />
          <span className="absolute bottom-0 right-3 w-3.5 h-1 rounded-full bg-[#1E293B]" />
        </>
      ) : (
        <>
          <span className="absolute left-0 top-3 w-1 h-3.5 rounded-full bg-[#1E293B]" />
          <span className="absolute left-0 bottom-3 w-1 h-3.5 rounded-full bg-[#1E293B]" />
          <span className="absolute right-0 top-3 w-1 h-3.5 rounded-full bg-[#1E293B]" />
          <span className="absolute right-0 bottom-3 w-1 h-3.5 rounded-full bg-[#1E293B]" />
        </>
      )}

      {/* Main Rounded Bus Coach Shell */}
      <div
        className={`relative w-full h-full rounded-[10px] bg-gradient-to-br ${palette.body} border ${palette.trim} overflow-hidden flex ${
          isHorizontal ? 'flex-row items-center justify-between px-1.5 py-1' : 'flex-col items-center justify-between py-1.5 px-1'
        } ${
          isHinted
            ? 'ring-3 ring-[#FACC15] ring-offset-1 ring-offset-[#1E293B]'
            : isSelected
              ? 'ring-2 ring-white/95'
              : ''
        }`}
      >
        {/* Subtle Roof Vent Panel */}
        <div
          className={`pointer-events-none absolute inset-1.5 rounded-lg border border-white/25 ${palette.roof}`}
        />

        {/* Rear bumper / tail lights */}
        <div
          className={`relative z-10 flex ${
            isHorizontal ? 'flex-col gap-1.5 shrink-0' : 'flex-row gap-1.5 shrink-0'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
          <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
        </div>

        {/* Passenger Roof Windows + Target Directional Star/Arrow */}
        <div
          className={`relative z-10 flex items-center justify-center ${
            isHorizontal ? 'flex-row gap-1 flex-1 mx-1' : 'flex-col gap-1 flex-1 my-1'
          }`}
        >
          {bus.isTarget ? (
            <div className="flex items-center gap-1 bg-white/20 px-1.5 py-0.5 rounded-md">
              <span className="text-[9px] font-extrabold tracking-wider text-white drop-shadow-xs">
                EXIT
              </span>
              <svg
                viewBox="0 0 16 16"
                className="w-3 h-3 text-[#FDE047] fill-current shrink-0"
                aria-hidden="true"
              >
                <path d="M2 7h8.2L7 3.8 8.4 2.4 14 8l-5.6 5.6L7 12.2 10.2 9H2V7z" />
              </svg>
            </div>
          ) : (
            Array.from({ length: windowCount }).map((_, idx) => (
              <span
                key={idx}
                className={`${palette.glass} rounded-[3px] border border-white/20 ${
                  isHorizontal ? 'w-3 h-3.5' : 'w-3.5 h-3'
                }`}
              />
            ))
          )}
        </div>

        {/* Front Windshield + Headlights indicating forward orientation */}
        <div
          className={`relative z-10 flex items-center gap-1 shrink-0 ${
            isHorizontal ? 'flex-row' : 'flex-col'
          }`}
        >
          <div
            className={`${palette.glass} rounded-sm border border-white/30 ${
              isHorizontal ? 'w-2.5 h-6' : 'w-6 h-2.5'
            }`}
          />
          <div
            className={`flex ${isHorizontal ? 'flex-col gap-2' : 'flex-row gap-2'}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${palette.accent} shadow-xs`} />
            <span className={`w-1.5 h-1.5 rounded-full ${palette.accent} shadow-xs`} />
          </div>
        </div>
      </div>
    </div>
  );
};
