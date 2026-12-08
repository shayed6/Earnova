import React, { useEffect } from 'react';
import { GameSettings } from '../types/rewards';
import { useLanguage } from '../context/LanguageContext';

interface GamesAdSlotProps {
  settings: GameSettings;
  placement: 'landing' | 'between_sessions';
  onAdVisibilityChange?: (visible: boolean) => void;
}

/**
 * Optional Games Banner Advertisement Slot:
 * - Renders ONLY when Admin explicitly enables `gameSettings.advertisementEnabled`.
 * - Never renders fake/placeholder ads or simulates impressions.
 * - Never awards points for banners or blocks gameplay/replay.
 * - Notifies active game session whenever an ad slot becomes visible so timers pause cleanly.
 */
export const GamesAdSlot: React.FC<GamesAdSlotProps> = ({
  settings,
  placement,
  onAdVisibilityChange,
}) => {
  const { t } = useLanguage();
  const enabled = Boolean(settings.advertisementEnabled);

  useEffect(() => {
    onAdVisibilityChange?.(enabled);
    return () => {
      onAdVisibilityChange?.(false);
    };
  }, [enabled, onAdVisibilityChange]);

  if (!enabled) {
    return null;
  }

  return (
    <div
      data-games-ad-placement={placement}
      className="rounded-2xl border border-[#174EA6]/15 bg-white/85 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B1F45]/75 shadow-xs"
    >
      <div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#174EA6] mr-2">
          {t.games.adSlotBadge}
        </span>
        <span className="font-medium">{settings.adProviderLabel || t.games.adSlotLabel}</span>
      </div>
      <span className="text-[11px] text-[#0B1F45]/55">{t.games.adZeroPointsNote}</span>
    </div>
  );
};
