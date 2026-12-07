import { auth } from '../lib/firebase';

const API_BASE = (import.meta.env.VITE_WORKERS_API_URL || '').replace(/\/$/, '');

async function requestWorkers<T>(path: string, init: RequestInit = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required for Cloudflare Workers API.');
  }

  const idToken = await user.getIdToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(init.headers || {}),
    },
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('WORKERS_NOT_MOUNTED');
  }

  const data = (await res.json()) as { ok?: boolean; error?: string } & T;
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `API request failed (${res.status})`);
  }
  return data;
}

export const workersApi = {
  syncProfile: () => requestWorkers<{ uid: string }>('/api/auth/profile', { method: 'POST' }),
  submitQuiz: (questionId: string, selectedIndex: number, durationMs: number) =>
    requestWorkers<{ isCorrect: boolean; pointsAwarded: number; message: string }>('/api/quiz/submit', {
      method: 'POST',
      body: JSON.stringify({ questionId, selectedIndex, durationMs }),
    }),
  claimCheckin: () =>
    requestWorkers<{ streakCount: number; rewardPoints: number; message: string }>('/api/checkin/claim', {
      method: 'POST',
    }),
  syncSocialVideo: (submissionId: string) =>
    requestWorkers<{ ok: boolean; message: string }>('/api/social/sync', {
      method: 'POST',
      body: JSON.stringify({ submissionId }),
    }),
  requestRecharge: (operator: string, phoneNumber: string, amountBdt: number) =>
    requestWorkers<{ requestId: string; message: string }>('/api/redeem', {
      method: 'POST',
      body: JSON.stringify({ kind: 'recharge', operator, phoneNumber, amountBdt }),
    }),
  requestGiftCard: (giftCardId: string) =>
    requestWorkers<{ redemptionId: string; message: string }>('/api/redeem', {
      method: 'POST',
      body: JSON.stringify({ kind: 'gift_card', giftCardId }),
    }),
};
