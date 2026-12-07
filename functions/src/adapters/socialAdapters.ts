/**
 * Official Social Platform Adapters (Server-Side Only)
 *
 * STRICT TECHNICAL & POLICY RULES:
 * - Use ONLY official APIs and permitted public data access.
 * - Do NOT scrape HTML, bypass logins, or fabricate view counts.
 * - If reliable public view verification is unavailable without creator authorization,
 *   explicitly return { verificationSupported: false } so the frontend displays
 *   "Preview Available — Reward Verification Unavailable".
 */

export type SupportedPlatform = 'youtube' | 'facebook' | 'tiktok' | 'instagram';

export interface SocialAdapterResult {
  platform: SupportedPlatform;
  verificationSupported: boolean;
  verifiedViews: number | null;
  title?: string;
  creatorName?: string;
  reason?: string;
}

export interface SocialPlatformAdapter {
  platform: SupportedPlatform;
  fetchVerifiedMetrics(videoId: string): Promise<SocialAdapterResult>;
}

/**
 * 1. YouTube Data API v3 Adapter
 * Requires YOUTUBE_DATA_API_KEY configured via Firebase Secret Manager.
 * Note: Only activate campaigns compliant with YouTube Terms of Service
 * (do NOT incentivize artificial views, likes, or subscriptions).
 */
export class YouTubeAdapter implements SocialPlatformAdapter {
  platform: SupportedPlatform = 'youtube';

  async fetchVerifiedMetrics(videoId: string): Promise<SocialAdapterResult> {
    const apiKey = process.env.YOUTUBE_DATA_API_KEY;
    if (!apiKey) {
      return {
        platform: 'youtube',
        verificationSupported: false,
        verifiedViews: null,
        reason: 'YOUTUBE_DATA_API_KEY secret is not configured.',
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
    endpoint.searchParams.set('key', apiKey);

    const response = await fetch(endpoint.toString());
    if (!response.ok) {
      return {
        platform: 'youtube',
        verificationSupported: false,
        verifiedViews: null,
        reason: `YouTube Data API error: HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as {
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
        reason: 'Video is unavailable, private, or public viewCount is disabled.',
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
}

/**
 * 2. Facebook Graph API Adapter
 * Public video view counts are not accessible without Page/Creator OAuth permissions.
 */
export class FacebookAdapter implements SocialPlatformAdapter {
  platform: SupportedPlatform = 'facebook';

  async fetchVerifiedMetrics(_videoId: string): Promise<SocialAdapterResult> {
    const token = process.env.META_GRAPH_APP_TOKEN;
    if (!token) {
      return {
        platform: 'facebook',
        verificationSupported: false,
        verifiedViews: null,
        reason: 'Preview Available — Reward Verification Unavailable (Meta Graph Creator Token required).',
      };
    }
    return {
      platform: 'facebook',
      verificationSupported: false,
      verifiedViews: null,
      reason: 'Facebook Graph API does not expose third-party public video views without creator authorization.',
    };
  }
}

/**
 * 3. TikTok Official API Adapter
 * Requires approved TikTok Research API or creator Display API OAuth access.
 */
export class TikTokAdapter implements SocialPlatformAdapter {
  platform: SupportedPlatform = 'tiktok';

  async fetchVerifiedMetrics(_videoId: string): Promise<SocialAdapterResult> {
    return {
      platform: 'tiktok',
      verificationSupported: false,
      verifiedViews: null,
      reason: 'Preview Available — Reward Verification Unavailable (Requires approved TikTok Research/Display API).',
    };
  }
}

/**
 * 4. Instagram Graph API Adapter
 * Requires Instagram Business/Creator Graph API authorization.
 */
export class InstagramAdapter implements SocialPlatformAdapter {
  platform: SupportedPlatform = 'instagram';

  async fetchVerifiedMetrics(_videoId: string): Promise<SocialAdapterResult> {
    return {
      platform: 'instagram',
      verificationSupported: false,
      verifiedViews: null,
      reason: 'Preview Available — Reward Verification Unavailable (Instagram Graph API requires creator OAuth).',
    };
  }
}

export function getSocialAdapter(platform: SupportedPlatform): SocialPlatformAdapter {
  switch (platform) {
    case 'youtube':
      return new YouTubeAdapter();
    case 'facebook':
      return new FacebookAdapter();
    case 'tiktok':
      return new TikTokAdapter();
    case 'instagram':
      return new InstagramAdapter();
  }
}
