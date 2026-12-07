import React from 'react';
import {
  AdsterraSocialFeedPlacements,
  getAdsterraProviderStatus,
} from '../config/adsterra';
import { SocialPlatform } from '../types/rewards';
import { AdsterraBanner, shouldRenderAdsterraBanner } from './AdsterraBanner';

export interface SocialBannerProviderConfig {
  configured: boolean;
  provider: 'adsterra' | 'unconfigured';
  providerName: string;
}

/**
 * Checks whether Adsterra is configured for Social Video Feed banner slots.
 * Never fabricates demo banners or simulated impressions when unconfigured.
 * Google AdSense client ID logic is intentionally excluded.
 */
export function getSocialBannerProviderConfig(
  envOverrides?: Record<string, string | undefined>,
  placementsOverride?: AdsterraSocialFeedPlacements
): SocialBannerProviderConfig {
  const status = getAdsterraProviderStatus(envOverrides, placementsOverride);
  return {
    configured: status.providerConfigured,
    provider: status.provider,
    providerName: status.providerName,
  };
}

/**
 * Generates a unique, dedicated banner ad unit ID per social video card.
 * Never shares a single ad unit across multiple video cards.
 */
export function buildSocialBannerAdUnitId(
  platform: SocialPlatform | string,
  videoId: string,
  submissionId: string,
  feedIndex: number
): string {
  const safeSub = submissionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  const safeVideo = videoId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  return `rewardly_social_banner_${String(platform).toLowerCase()}_${safeVideo}_${safeSub}_slot_${feedIndex + 1}`;
}

export function shouldRenderSocialBannerAd(params: {
  providerConfigured: boolean;
  placementAvailable?: boolean;
  adBlockLikelyBlocked: boolean;
  slotState: 'idle' | 'loading' | 'loaded' | 'error';
  context: 'social_feed' | 'reward_video_ads' | 'quiz';
}): boolean {
  return shouldRenderAdsterraBanner({
    providerConfigured: params.providerConfigured,
    placementAvailable: params.placementAvailable ?? params.providerConfigured,
    adBlockLikelyBlocked: params.adBlockLikelyBlocked,
    slotState: params.slotState,
    context: params.context,
  });
}

interface SocialFeedBannerAdProps {
  submissionId: string;
  platform: SocialPlatform;
  videoId: string;
  feedIndex: number;
  adBlockLikelyBlocked: boolean;
  shouldMountAd: boolean;
}

export const SocialFeedBannerAd: React.FC<SocialFeedBannerAdProps> = ({
  submissionId,
  platform,
  videoId,
  feedIndex,
  adBlockLikelyBlocked,
  shouldMountAd,
}) => {
  const adUnitId = buildSocialBannerAdUnitId(platform, videoId, submissionId, feedIndex);

  return (
    <AdsterraBanner
      submissionId={submissionId}
      platform={platform}
      videoId={videoId}
      feedIndex={feedIndex}
      adUnitId={adUnitId}
      adBlockLikelyBlocked={adBlockLikelyBlocked}
      shouldMountAd={shouldMountAd}
    />
  );
};
