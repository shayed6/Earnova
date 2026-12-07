export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string | null,
  secretKey?: string
): Promise<{ ok: boolean; reason?: string }> {
  if (!secretKey) {
    // Turnstile not configured in environment; skip verification transparently
    return { ok: true };
  }
  if (!token) {
    return { ok: false, reason: 'Cloudflare Turnstile challenge token missing.' };
  }

  const formData = new FormData();
  formData.append('secret', secretKey);
  formData.append('response', token);
  if (remoteIp) formData.append('remoteip', remoteIp);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    return { ok: false, reason: 'Turnstile verification service error.' };
  }

  const outcome = (await res.json()) as { success?: boolean };
  return outcome.success ? { ok: true } : { ok: false, reason: 'Turnstile challenge failed.' };
}
