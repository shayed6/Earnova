function encodeDerLength(len: number): number[] {
  if (len < 0x80) return [len];
  const bytes: number[] = [];
  let remaining = len;
  while (remaining > 0) {
    bytes.unshift(remaining & 0xff);
    remaining >>= 8;
  }
  return [0x80 | bytes.length, ...bytes];
}

function derTlv(tag: number, content: Uint8Array): Uint8Array {
  const lenBytes = encodeDerLength(content.length);
  const out = new Uint8Array(1 + lenBytes.length + content.length);
  out[0] = tag;
  out.set(lenBytes, 1);
  out.set(content, 1 + lenBytes.length);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function buildSelfSignedStubX509Pem(spkiDer: ArrayBuffer): string {
  // Valid ASN.1 DER X.509 v3 Certificate layout for extractSpkiFromX509CertificatePem:
  // Certificate ::= SEQUENCE { tbsCertificate, signatureAlgorithm, signatureValue }
  const version = derTlv(0xa0, derTlv(0x02, new Uint8Array([2])));
  const serial = derTlv(0x02, new Uint8Array([1]));
  const sigAlg = derTlv(0x30, new Uint8Array([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]));
  const issuer = derTlv(0x30, new Uint8Array([]));
  const validity = derTlv(0x30, new Uint8Array([]));
  const subject = derTlv(0x30, new Uint8Array([]));
  const spki = new Uint8Array(spkiDer);

  const tbsCertificate = derTlv(
    0x30,
    concatBytes(version, serial, sigAlg, issuer, validity, subject, spki)
  );
  const signatureValue = derTlv(0x03, new Uint8Array([0x00, 0x01]));
  const certDer = derTlv(0x30, concatBytes(tbsCertificate, sigAlg, signatureValue));
  const b64 = Buffer.from(certDer).toString('base64');
  const lines = b64.match(/.{1,64}/g)?.join('\n') || b64;
  return `-----BEGIN CERTIFICATE-----\n${lines}\n-----END CERTIFICATE-----`;
}

export function toBase64Url(input: Uint8Array | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface TestTokenClaims {
  alg?: string;
  kid?: string;
  iss?: string;
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean;
  auth_time?: number;
  iat?: number;
  exp?: number;
}

export async function createFirebaseX509TestSigner(projectId: string, kid = 'test-x509-kid') {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const spki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const certPem = buildSelfSignedStubX509Pem(spki);
  const certsResponse: Record<string, string> = { [kid]: certPem };

  async function signToken(claims: TestTokenClaims = {}): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const header = {
      alg: claims.alg ?? 'RS256',
      kid: claims.kid ?? kid,
      typ: 'JWT',
    };
    const payload = {
      iss: claims.iss ?? `https://securetoken.google.com/${projectId}`,
      aud: claims.aud ?? projectId,
      sub: claims.sub ?? 'uid_default',
      ...(claims.email !== undefined ? { email: claims.email } : {}),
      email_verified: claims.email_verified ?? false,
      auth_time: claims.auth_time ?? now,
      iat: claims.iat ?? now,
      exp: claims.exp ?? now + 3600,
    };
    const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
    if (header.alg === 'none') {
      return `${signingInput}.`;
    }
    const signature = await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );
    return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
  }

  return { kid, certPem, certsResponse, signToken };
}
