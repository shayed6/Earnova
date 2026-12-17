import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AtomicWrite, FirestoreStore, WorkersEnv } from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import {
  CONFIRMED_DEFAULTS_X100000,
  normalizeWalletToV2,
  processAdminRechargeStatus,
  processAdminWithdrawalStatus,
  requestCashWithdrawal,
  requestMobileRecharge,
} from '../src/services/rewardEngine';
import {
  formatPointsX100000AsBdt,
  fromPointsX100000,
  migratePointsX100ToX100000,
  pointsX100000ToBdtExact,
} from '../../src/utils/points';

class InMemoryFirestoreStore implements FirestoreStore {
  public collections = new Map<string, Map<string, Record<string, unknown>>>();

  private col(name: string): Map<string, Record<string, unknown>> {
    let map = this.collections.get(name);
    if (!map) {
      map = new Map();
      this.collections.set(name, map);
    }
    return map;
  }

  async getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null> {
    const doc = this.col(collection).get(docId);
    return doc ? structuredClone(doc) : null;
  }

  async setDoc(collection: string, docId: string, data: Record<string, unknown>): Promise<void> {
    this.col(collection).set(docId, structuredClone(data));
  }

  async deleteDoc(collection: string, docId: string): Promise<void> {
    this.col(collection).delete(docId);
  }

  async queryByUser(
    collectionId: string,
    fieldPath: string,
    uid: string,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .filter((d) => d[fieldPath] === uid)
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryByField(
    collectionId: string,
    fieldPath: string,
    value: string | boolean | number,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .filter((d) => d[fieldPath] === value)
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryActive(collectionId: string, limitCount = 30): Promise<Array<Record<string, unknown>>> {
    return this.queryByField(collectionId, 'active', true, limitCount);
  }

  async listCollection(collectionId: string, limitCount = 100): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryPaginatedDesc(
    collectionId: string,
    orderField: string,
    limitCount: number,
    cursorValue?: string
  ): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .sort((a, b) => String(b[orderField] || '').localeCompare(String(a[orderField] || '')))
      .filter((d) => (cursorValue ? String(d[orderField] || '') < cursorValue : true))
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async commitAtomic(writes: AtomicWrite[]): Promise<void> {
    for (const w of writes) {
      if (w.mustNotExist && this.col(w.collection).has(w.docId)) {
        throw new Error('ALREADY_EXISTS');
      }
    }
    for (const w of writes) {
      this.col(w.collection).set(w.docId, structuredClone(w.data));
    }
  }
}

const TEST_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
  FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
};

async function seedUserWithWallet(
  db: InMemoryFirestoreStore,
  uid: string,
  availablePoints_x100000: number
) {
  const now = new Date().toISOString();
  await db.setDoc('app_settings', 'global', {
    ...CONFIRMED_DEFAULTS_X100000,
    updatedAt: now,
  });
  await db.setDoc('users', uid, {
    uid,
    displayName: `User ${uid}`,
    email: `${uid}@example.com`,
    referralCode: `RW${uid.toUpperCase()}`,
    status: 'active',
    role: 'user',
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  await db.setDoc('wallets', uid, {
    uid,
    availablePoints_x100000,
    pendingPoints_x100000: 0,
    redeemedPoints_x100000: 0,
    lifetimeEarnedPoints_x100000: availablePoints_x100000,
    qualifyingEarnedPoints_x100000: availablePoints_x100000,
    todayEarnedPoints_x100000: 0,
    lastEarnedDate: '2026-12-09',
    rewardedVideosToday: 0,
    rewardedVideoDate: '2026-12-09',
    precisionVersion: 2,
    updatedAt: now,
  });
}

test('1. Lossless points_x100 -> points_x100000 wallet migration & exact BDT conversion (100 pts = 0.50 BDT)', () => {
  const upgradedUnits = migratePointsX100ToX100000(148505);
  assert.equal(upgradedUnits, 148505000);
  assert.equal(fromPointsX100000(upgradedUnits), 1485.05);

  const normalizedWallet = normalizeWalletToV2(
    {
      uid: 'u_mig',
      availablePoints_x100: 148505,
      pendingPoints_x100: 0,
      redeemedPoints_x100: 100000,
      lifetimeEarnedPoints_x100: 248505,
      qualifyingEarnedPoints_x100: 248505,
      todayEarnedPoints_x100: 500,
    },
    'u_mig',
    '2026-12-09'
  );
  assert.equal(normalizedWallet.availablePoints_x100000, 148505000);
  assert.equal(normalizedWallet.redeemedPoints_x100000, 100000000);
  assert.equal(normalizedWallet.lifetimeEarnedPoints_x100000, 248505000);

  assert.ok(Math.abs(pointsX100000ToBdtExact(2000) - 0.0001) < 1e-12); // 0.02 pts (daily login)
  assert.ok(Math.abs(pointsX100000ToBdtExact(25000) - 0.00125) < 1e-12); // 0.25 pts (quiz)
  assert.equal(formatPointsX100000AsBdt(10_000_000), '0.50'); // 100 pts
  assert.equal(formatPointsX100000AsBdt(1_000_000_000), '50.00'); // 10,000 pts
  assert.equal(formatPointsX100000AsBdt(10_000_000_000), '500.00'); // 100,000 pts
});

test('2. Removed Games & Gift Card endpoints reject requests cleanly', async () => {
  const db = new InMemoryFirestoreStore();
  const removedRoutes: Array<{ method: string; path: string }> = [
    { method: 'GET', path: '/api/games/list' },
    { method: 'POST', path: '/api/games/session/start' },
    { method: 'POST', path: '/api/games/session/heartbeat' },
    { method: 'GET', path: '/api/giftcards/catalog' },
    { method: 'GET', path: '/api/admin/games/overview' },
    { method: 'POST', path: '/api/admin/giftcards/stock' },
  ];

  for (const ep of removedRoutes) {
    const res = await handleApiRequest(
      new Request(`https://earnova.quizze.workers.dev${ep.path}`, {
        method: ep.method,
      }),
      TEST_ENV,
      db
    );
    assert.equal(res.status, 404, `${ep.method} ${ep.path} must return 404 after removal`);
  }
});

test('3. Mobile Recharge enforces >= 10,000 pts, enabled operators, duplicate guard, hold & single refund on rejection', async () => {
  const db = new InMemoryFirestoreStore();
  // Seed user with 25,000 pts (2,500,000,000 units)
  await seedUserWithWallet(db, 'u_rch', 2_500_000_000);

  // Below BDT 50 (10,000 pts) rejected
  await assert.rejects(
    () =>
      requestMobileRecharge(db, 'u_rch', {
        operator: 'Grameenphone',
        phoneNumber: '01712345678',
        amountBdt: 40,
      }),
    /INVALID_RECHARGE_AMOUNT|MIN_RECHARGE_NOT_MET/
  );

  // Disabled operator rejected
  const currentSettings = await db.getDoc('app_settings', 'global');
  await db.setDoc('app_settings', 'global', {
    ...currentSettings,
    enabledRechargeOperators: ['Grameenphone', 'Robi'],
  });
  await assert.rejects(
    () =>
      requestMobileRecharge(db, 'u_rch', {
        operator: 'Teletalk',
        phoneNumber: '01512345678',
        amountBdt: 50,
      }),
    /UNSUPPORTED_OPERATOR/
  );

  // Valid BDT 50 (10,000 pts) succeeds and holds pending points
  const r1 = await requestMobileRecharge(db, 'u_rch', {
    operator: 'Grameenphone',
    phoneNumber: '01712345678',
    amountBdt: 50,
    idempotencyKey: 'rch_k1',
  });
  assert.equal(r1.status, 'pending');
  assert.equal(r1.pointsRequired_x100000, 1_000_000_000);

  // Duplicate active recharge blocked
  await assert.rejects(
    () =>
      requestMobileRecharge(db, 'u_rch', {
        operator: 'Grameenphone',
        phoneNumber: '01712345678',
        amountBdt: 50,
        idempotencyKey: 'rch_k2',
      }),
    /DUPLICATE_RECHARGE_REQUEST/
  );

  let w = await db.getDoc('wallets', 'u_rch');
  assert.equal(w?.availablePoints_x100000, 1_500_000_000);
  assert.equal(w?.pendingPoints_x100000, 1_000_000_000);

  // Admin moves pending -> processing -> completed
  const proc = await processAdminRechargeStatus(db, 'admin_1', String(r1.requestId), {
    status: 'processing',
    note: 'Queued for top-up',
  });
  assert.equal(proc.status, 'processing');

  const comp = await processAdminRechargeStatus(db, 'admin_1', String(r1.requestId), {
    status: 'completed',
    reference: 'GP-99881',
  });
  assert.equal(comp.status, 'completed');

  w = await db.getDoc('wallets', 'u_rch');
  assert.equal(w?.pendingPoints_x100000, 0);
  assert.equal(w?.redeemedPoints_x100000, 1_000_000_000);

  // Second request rejected -> refunds 10,000 pts ONCE without changing qualifyingEarnedPoints
  const r2 = await requestMobileRecharge(db, 'u_rch', {
    operator: 'Robi',
    phoneNumber: '01812345678',
    amountBdt: 50,
  });
  await processAdminRechargeStatus(db, 'admin_1', String(r2.requestId), {
    status: 'rejected',
    note: 'Invalid subscriber',
  });

  await assert.rejects(
    () =>
      processAdminRechargeStatus(db, 'admin_1', String(r2.requestId), {
        status: 'rejected',
      }),
    /ALREADY_PROCESSED/
  );

  w = await db.getDoc('wallets', 'u_rch');
  assert.equal(w?.availablePoints_x100000, 1_500_000_000);
  assert.equal(w?.pendingPoints_x100000, 0);
  assert.equal(w?.qualifyingEarnedPoints_x100000, 2_500_000_000);
});

test('4. Cash Withdrawal: disabled-by-default methods, >= 100,000 pts rule, duplicate guard, hold & single refund on rejection', async () => {
  const db = new InMemoryFirestoreStore();
  // Seed user with 250,000 pts (25,000,000,000 units)
  await seedUserWithWallet(db, 'u_wdr', 25_000_000_000);

  // Disabled by default until Admin enables & configures bKash/Nagad
  await assert.rejects(
    () =>
      requestCashWithdrawal(db, 'u_wdr', {
        methodId: 'bkash',
        accountNumber: '01712345678',
        pointsToRedeem: 100000,
      }),
    /WITHDRAWAL_METHOD_UNAVAILABLE/
  );

  // Admin enables bKash with 10 BDT fee and leaves Nagad disabled
  const currentSettings = await db.getDoc('app_settings', 'global');
  await db.setDoc('app_settings', 'global', {
    ...currentSettings,
    withdrawalEnabled: true,
    withdrawalMethods: [
      { id: 'bkash', label: 'bKash', enabled: true, feeBdt: 10, accountPlaceholder: '01XXXXXXXXX' },
      { id: 'nagad', label: 'Nagad', enabled: false, feeBdt: 0, accountPlaceholder: '01XXXXXXXXX' },
    ],
  });

  // Below 100,000 pts rejected
  await assert.rejects(
    () =>
      requestCashWithdrawal(db, 'u_wdr', {
        methodId: 'bkash',
        accountNumber: '01712345678',
        pointsToRedeem: 99999,
      }),
    /MIN_WITHDRAWAL_NOT_MET/
  );

  // Valid 100,000 pts (BDT 500 gross - BDT 10 fee = BDT 490 net)
  const w1 = await requestCashWithdrawal(db, 'u_wdr', {
    methodId: 'bkash',
    accountNumber: '01712345678',
    pointsToRedeem: 100000,
    idempotencyKey: 'wdr_k1',
  });
  assert.equal(w1.status, 'pending');
  assert.equal(w1.grossBdt, 500);
  assert.equal(w1.feeBdt, 10);
  assert.equal(w1.netBdt, 490);
  assert.equal(w1.pointsRequired_x100000, 10_000_000_000);

  // Duplicate active withdrawal blocked
  await assert.rejects(
    () =>
      requestCashWithdrawal(db, 'u_wdr', {
        methodId: 'bkash',
        accountNumber: '01712345678',
        pointsToRedeem: 100000,
        idempotencyKey: 'wdr_k2',
      }),
    /DUPLICATE_WITHDRAWAL_REQUEST/
  );

  let wallet = await db.getDoc('wallets', 'u_wdr');
  assert.equal(wallet?.availablePoints_x100000, 15_000_000_000);
  assert.equal(wallet?.pendingPoints_x100000, 10_000_000_000);

  // Admin marks processing -> completed
  await processAdminWithdrawalStatus(db, 'admin_1', String(w1.withdrawalId), {
    status: 'processing',
  });
  const done = await processAdminWithdrawalStatus(db, 'admin_1', String(w1.withdrawalId), {
    status: 'completed',
    reference: 'BKASH-TX-8812',
  });
  assert.equal(done.status, 'completed');

  wallet = await db.getDoc('wallets', 'u_wdr');
  assert.equal(wallet?.pendingPoints_x100000, 0);
  assert.equal(wallet?.redeemedPoints_x100000, 10_000_000_000);

  // Second request rejected -> refunds 100,000 pts ONCE and never alters qualifyingEarnedPoints
  const w2 = await requestCashWithdrawal(db, 'u_wdr', {
    methodId: 'bkash',
    accountNumber: '01912345678',
    pointsToRedeem: 100000,
  });
  await processAdminWithdrawalStatus(db, 'admin_1', String(w2.withdrawalId), {
    status: 'rejected',
    note: 'Account name mismatch',
  });

  await assert.rejects(
    () =>
      processAdminWithdrawalStatus(db, 'admin_1', String(w2.withdrawalId), {
        status: 'rejected',
      }),
    /ALREADY_PROCESSED/
  );

  wallet = await db.getDoc('wallets', 'u_wdr');
  assert.equal(wallet?.availablePoints_x100000, 15_000_000_000);
  assert.equal(wallet?.pendingPoints_x100000, 0);
  assert.equal(wallet?.qualifyingEarnedPoints_x100000, 25_000_000_000);
});

test('5. Static audit: zero Games or Gift Cards code, zero public/_redirects, zero dangerouslySetInnerHTML', () => {
  const rootDir = path.resolve(process.cwd());
  assert.equal(fs.existsSync(path.join(rootDir, 'public/_redirects')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'src/components/GamesView.tsx')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'src/components/busStand')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'workers/src/services/gamesEngine.ts')), false);

  const wranglerToml = fs.readFileSync(path.join(rootDir, 'wrangler.toml'), 'utf8');
  assert.equal(wranglerToml.includes('not_found_handling = "single-page-application"'), true);

  function walkTsFiles(dir: string, acc: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkTsFiles(full, acc);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        acc.push(full);
      }
    }
    return acc;
  }

  for (const file of walkTsFiles(path.join(rootDir, 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      content.includes('dangerouslySetInnerHTML'),
      false,
      `Forbidden dangerouslySetInnerHTML in ${file}`
    );
    assert.equal(
      /\/api\/games|giftCards|gift_card|GamesView|busStand/i.test(content),
      false,
      `Removed Games or Gift Card reference found in ${file}`
    );
  }
});
