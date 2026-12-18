/**
 * Verifies Firebase Authentication ID Tokens inside Cloudflare Workers
 * using Web Crypto API (RS256) against Google's X.509 certificates.
 * Zero Node-only dependencies, zero Firebase Admin SDK or Service Account key required.
 */

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
  iat: number;
  exp: number;
  authTime?: number;
}

const X509_CERT_ENDPOINT =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCacheEntry {
  certs: Record<string, string>;
  keys: Map<string, CryptoKey>;
  expiresAt: number;
}

let cachedCerts: CertCacheEntry | null = null;

export function clearFirebaseJwkCache(): void {
  cachedCerts = null;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart<T>(part: string): T {
  const bytes = base64UrlToUint8Array(part);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

function pemCertificateToDer(pem: string): Uint8Array {
  const stripped = pem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');
  if (!stripped) {
    throw new Error('Empty X.509 certificate');
  }
  const binary = atob(stripped);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface DerTlv {
  tag: number;
  offset: number;
  contentStart: number;
  end: number;
}

function readDerTlv(bytes: Uint8Array, offset: number): DerTlv {
  if (offset >= bytes.length) {
    throw new Error('Unexpected end of ASN.1 DER data');
  }
  const tag = bytes[offset];
  let cursor = offset + 1;
  if (cursor >= bytes.length) {
    throw new Error('Truncated ASN.1 DER length');
  }
  const lenByte = bytes[cursor++];
  let length = 0;
  if ((lenByte & 0x80) === 0) {
    length = lenByte;
  } else {
    const numOctets = lenByte & 0x7f;
    if (numOctets === 0 || numOctets > 4 || cursor + numOctets > bytes.length) {
      throw new Error('Unsupported ASN.1 DER length encoding');
    }
    for (let i = 0; i < numOctets; i++) {
      length = (length << 8) | bytes[cursor++];
    }
  }
  const end = cursor + length;
  if (end > bytes.length) {
    throw new Error('ASN.1 DER element exceeds buffer');
  }
  return { tag, offset, contentStart: cursor, end };
}

/**
 * Extracts the SubjectPublicKeyInfo (SPKI) DER slice from an X.509 Certificate
 * so Web Crypto `crypto.subtle.importKey('spki', ...)` can import it directly.
 */
export function extractSpkiFromX509CertificatePem(pem: string): ArrayBuffer {
  const der = pemCertificateToDer(pem);
  const certSeq = readDerTlv(der, 0);
  if (certSeq.tag !== 0x30) {
    throw new Error('Invalid X.509 certificate outer SEQUENCE');
  }

  const tbsCert = readDerTlv(der, certSeq.contentStart);
  if (tbsCert.tag !== 0x30) {
    throw new Error('Invalid tbsCertificate SEQUENCE');
  }

  let cursor = tbsCert.contentStart;
  const firstChild = readDerTlv(der, cursor);
  // Optional [0] EXPLICIT version tag (0xA0)
  let skipCount = firstChild.tag === 0xa0 ? 6 : 5;
  if (firstChild.tag === 0xa0) {
    cursor = firstChild.end;
    skipCount = 5;
  }
  // Skip serialNumber, signature, issuer, validity, subject
  for (let i = 0; i < skipCount; i++) {
    const elem = readDerTlv(der, cursor);
    cursor = elem.end;
  }

  const spki = readDerTlv(der, cursor);
  if (spki.tag !== 0x30) {
    throw new Error('Invalid SubjectPublicKeyInfo SEQUENCE in X.509 certificate');
  }

  return der.slice(spki.offset, spki.end).buffer;
}

function parseCacheTtlMs(cacheControlHeader: string | null): number {
  const raw = (cacheControlHeader || '').toLowerCase();
  if (raw.includes('no-store') || raw.includes('no-cache')) {
    return 0;
  }
  const match = raw.match(/(?:s-)?max-age=(\d+)/);
  if (!match) {
    return 3600 * 1000;
  }
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 0;
  }
  return seconds * 1000;
}

async function fetchGooglePublicKey(kid: string): Promise<CryptoKey> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    const cachedKey = cachedCerts.keys.get(kid);
    if (cachedKey) return cachedKey;
    const cachedPem = cachedCerts.certs[kid];
    if (cachedPem) {
      const imported = await crypto.subtle.importKey(
        'spki',
        extractSpkiFromX509CertificatePem(cachedPem),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      cachedCerts.keys.set(kid, imported);
      return imported;
    }
    throw new Error('Matching Google public signing key not found');
  }

  const res = await fetch(X509_CERT_ENDPOINT);
  if (!res.ok) {
    throw new Error(`Unable to fetch Google public certificates (HTTP ${res.status})`);
  }

  const ttlMs = parseCacheTtlMs(res.headers.get('cache-control'));
  const certs = (await res.json()) as Record<string, string>;
  if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
    throw new Error('No X.509 certificates returned by Google securetoken endpoint');
  }

  const entry: CertCacheEntry = {
    certs,
    keys: new Map<string, CryptoKey>(),
    expiresAt: ttlMs > 0 ? now + ttlMs : 0,
  };
  if (ttlMs > 0) {
    cachedCerts = entry;
  } else {
    cachedCerts = null;
  }

  const pem = certs[kid];
  if (!pem || typeof pem !== 'string') {
    throw new Error('Matching Google public signing key not found');
  }

  const imported = await crypto.subtle.importKey(
    'spki',
    extractSpkiFromX509CertificatePem(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
  if (ttlMs > 0) {
    entry.keys.set(kid, imported);
  }
  return imported;
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<VerifiedFirebaseToken> {
  const cleanProjectId = (projectId || '').trim();
  if (!cleanProjectId || cleanProjectId === 'REPLACE_ME') {
    throw new Error('FIREBASE_PROJECT_ID is not configured');
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Invalid JWT format');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJwtPart<{ alg?: string; kid?: string; typ?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid || typeof header.kid !== 'string') {
    throw new Error('Unsupported JWT algorithm or missing key ID');
  }

  const payload = decodeJwtPart<{
    iss?: string;
    aud?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    iat?: number;
    exp?: number;
    auth_time?: number;
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${cleanProjectId}`;

  if (payload.iss !== expectedIssuer) {
    throw new Error('Invalid token issuer');
  }
  if (payload.aud !== cleanProjectId) {
    throw new Error('Invalid token audience');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error('Invalid token subject');
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat <= 0 || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at time invalid');
  }
  if (payload.auth_time !== undefined) {
    if (
      typeof payload.auth_time !== 'number' ||
      !Number.isFinite(payload.auth_time) ||
      payload.auth_time <= 0 ||
      payload.auth_time > nowSec
    ) {
      throw new Error('Token auth_time is in the future or invalid');
    }
  }

  const cryptoKey = await fetchGooglePublicKey(header.kid);
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlToUint8Array(sigB64);
  const validSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, data);

  if (!validSig) {
    throw new Error('Invalid JWT signature');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    iat: payload.iat,
    exp: payload.exp,
    authTime: typeof payload.auth_time === 'number' ? payload.auth_time : payload.iat,
  };
}
