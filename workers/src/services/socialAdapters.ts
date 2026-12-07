import { WorkersEnv } from '../repositories/firestoreRest';

export type SupportedPlatform = 'youtube' | 'facebook' | 'tiktok' | 'instagram';

export interface SocialMetricResult {
  platform: SupportedPlatform;
  verificationSupported: boolean;
  verifiedViews: number | null;
  title?: string;
  creatorName?: string;
  reason?: string;
}

export async function fetchOfficialSocialMetrics(
  platform: SupportedPlatform,
  videoId: string,
  env: WorkersEnv
): Promise<SocialMetricResult> {
  if (platform === 'youtube') {
    if (!env.YOUTUBE_DATA_API_KEY) {
      return {
        platform: 'youtube',
        verificationSupported: false,
        verifiedViews: null,
        reason: 'YOUTUBE_DATA_API_KEY secret is not configured in Cloudflare Workers.',
      };
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return {
        platform: 'youtube',
        verificationSupported: false,
        verifiedViews: null,
        reason: 'Invalid YouTube video ID.',
      };
    }

    const endpoint = new URL('https://www.googleapis.com/youtube/v3/videos');
    endpoint.searchParams.set('part', 'snippet,statistics,status');
    endpoint.searchParams.set('id', videoId);
    endpoint.searchParams.set('key', env.YOUTUBE_DATA_API_KEY);

    const res = await fetch(endpoint.toString());
    if (!res.ok) {
      return {
        platform: 'youtube',
        verificationSupported: false,
        verifiedViews: null,
        reason: `YouTube Data API error (HTTP ${res.status}).`,
      };
    }

    const data = (await res.json()) as {
      items?: Array<{
        snippet?: { title?: string; channelTitle?: string };
        statistics?: { viewCount?: string };
        status?: { privacyStatus?: string };
      }>;
    };

    const item = data.items?.[0];
    if (!item || item.status?.privacyStatus !== 'public' || !item.statistics?.viewCount) {
      return {
        platform: 'youtube',
        verificationSupported: false,
        verifiedViews: null,
        reason: 'Video is unavailable, private, or public viewCount is hidden.',
      };
    }

    return {
      platform: 'youtube',
      verificationSupported: true,
      verifiedViews: Number(item.statistics.viewCount),
      title: item.snippet?.title || 'YouTube Video',
      creatorName: item.snippet?.channelTitle || 'YouTube Creator',
    };
  }

  // Facebook, TikTok, and Instagram remain embed preview_only (0 pts) unless official creator analytics
  // permissions are granted AND incentivized view rewards are permitted by platform terms.
  return {
    platform,
    verificationSupported: false,
    verifiedViews: null,
    reason:
      'Rewards disabled for this platform: official API view verification is unavailable or incentivized views are prohibited.',
  };
}
