/**
 * Cloudflare D1 Relational Data Store for Rewardly (earnova).
 * Replaces Cloud Firestore REST + Service Account signing completely.
 * Uses D1 prepared statements with bound parameters only and atomic db.batch() transactions.
 */

export interface WorkersEnv {
  DB?: D1Database;
  ENVIRONMENT?: string;
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS?: string;
  TURNSTILE_SECRET_KEY?: string;
  YOUTUBE_DATA_API_KEY?: string;
  AD_PROVIDER_HMAC_SECRET?: string;
  ADMOB_SSV_ENABLED?: string;
  ADMIN_EMAIL?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
}

export interface AtomicWrite {
  collection: string;
  docId: string;
  data: Record<string, unknown>;
  mustNotExist?: boolean;
}

export interface WalletChangeBatchParams {
  uid: string;
  transaction: {
    transactionId: string;
    type: string;
    points_x100000: number;
    status: string;
    source: string;
    referenceId: string;
    idempotencyKey: string;
    description: string;
    descriptionBn: string;
    metadata: Record<string, unknown>;
    localDate: string;
    createdAt: string;
  };
  walletDeltas: {
    availableDelta_x100000: number;
    pendingDelta_x100000: number;
    redeemedDelta_x100000: number;
    lifetimeDelta_x100000: number;
    qualifyingDelta_x100000: number;
    todayDelta_x100000: number;
    adCountIncrement: number;
    dhakaToday: string;
    updatedAt: string;
  };
  extraWrites?: AtomicWrite[];
}

export interface DataStore {
  getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null>;
  setDoc(collection: string, docId: string, data: Record<string, unknown>): Promise<void>;
  deleteDoc(collection: string, docId: string): Promise<void>;
  queryByUser(
    collectionId: string,
    fieldPath: string,
    uid: string,
    limitCount?: number
  ): Promise<Array<Record<string, unknown>>>;
  queryByField(
    collectionId: string,
    fieldPath: string,
    value: string | boolean | number,
    limitCount?: number
  ): Promise<Array<Record<string, unknown>>>;
  queryActive(collectionId: string, limitCount?: number): Promise<Array<Record<string, unknown>>>;
  listCollection(collectionId: string, limitCount?: number): Promise<Array<Record<string, unknown>>>;
  queryPaginatedDesc(
    collectionId: string,
    orderField: string,
    limitCount: number,
    cursorValue?: string
  ): Promise<Array<Record<string, unknown>>>;
  commitAtomic(writes: AtomicWrite[]): Promise<void>;
  applyWalletChangeBatch(params: WalletChangeBatchParams): Promise<Record<string, unknown>>;
}

export class ConfigMissingError extends Error {
  constructor(
    public readonly missing: string[],
    public readonly httpStatus = 503
  ) {
    super(`config_missing: ${missing.join(', ')}`);
    this.name = 'ConfigMissingError';
  }
}

function parseJsonObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseJsonArray<T = unknown>(raw: unknown): T[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('UNIQUE constraint failed') ||
    msg.includes('PRIMARY KEY constraint failed') ||
    msg.includes('SQLITE_CONSTRAINT_PRIMARYKEY') ||
    msg.includes('SQLITE_CONSTRAINT_UNIQUE') ||
    msg.includes('ALREADY_EXISTS')
  );
}

function isCheckConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('CHECK constraint failed') || msg.includes('SQLITE_CONSTRAINT_CHECK');
}

function mapUserRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    uid: String(row.uid || ''),
    displayName: String(row.display_name || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    country: String(row.country || 'Bangladesh'),
    language: String(row.language || 'en'),
    referralCode: String(row.referral_code || ''),
    referredBy: String(row.referred_by || ''),
    referredByUid: String(row.referred_by_uid || ''),
    status: String(row.status || 'active'),
    role: String(row.role || 'user'),
    emailVerified: Number(row.email_verified || 0) === 1,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapWalletRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    uid: String(row.uid || ''),
    availablePoints_x100000: Number(row.available_points ?? 0),
    pendingPoints_x100000: Number(row.pending_points ?? 0),
    redeemedPoints_x100000: Number(row.redeemed_points ?? 0),
    lifetimeEarnedPoints_x100000: Number(row.lifetime_earned_points ?? 0),
    qualifyingEarnedPoints_x100000: Number(row.qualifying_earned_points ?? 0),
    todayEarnedPoints_x100000: Number(row.today_earned_points ?? 0),
    lastEarnedDate: String(row.last_earned_date || ''),
    rewardedVideosToday: Number(row.rewarded_videos_today ?? 0),
    rewardedVideoDate: String(row.rewarded_video_date || ''),
    precisionVersion: Number(row.precision_version ?? 2),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapTransactionRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    transactionId: String(row.transaction_id || ''),
    userId: String(row.uid || ''),
    type: String(row.type || ''),
    points_x100000: Number(row.points ?? 0),
    status: String(row.status || 'completed'),
    source: String(row.source || ''),
    referenceId: String(row.reference_id || ''),
    idempotencyKey: String(row.idempotency_key || ''),
    description: String(row.description || ''),
    descriptionBn: String(row.description_bn || ''),
    metadata: parseJsonObject(row.metadata_json),
    dhakaDate: String(row.local_date || ''),
    createdAt: String(row.created_at || ''),
  };
}

function mapQuizCategoryRow(row: Record<string, unknown>): Record<string, unknown> {
  const extra = parseJsonObject(row.extra_json);
  return {
    ...extra,
    id: String(row.id || ''),
    name: String(row.name || ''),
    nameBn: String(row.name_bn || ''),
    icon: String(row.icon || ''),
    description: String(row.description || ''),
    active: Number(row.active ?? 1) === 1,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapPublicQuizChallengeRow(row: Record<string, unknown>): Record<string, unknown> {
  const extra = parseJsonObject(row.extra_json);
  // Explicitly NEVER include answer_key / correctIndex in public quiz challenge objects
  const { answer_key: _a, correctIndex: _c, ...safeExtra } = extra;
  return {
    ...safeExtra,
    id: String(row.id || ''),
    categoryId: String(row.category_id || ''),
    difficulty: String(row.difficulty || 'easy'),
    prompt: String(row.prompt || ''),
    promptBn: String(row.prompt_bn || ''),
    options: parseJsonArray<string>(row.options_json),
    optionsBn: parseJsonArray<string>(row.options_bn_json),
    points_x100000: Number(row.points ?? 0),
    timeLimitSec: Number(row.time_limit_sec ?? 30),
    active: Number(row.active ?? 1) === 1,
    customPointsOverride: Number(row.custom_points_override ?? 0) === 1,
  };
}

function mapSecretQuizQuestionRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    questionId: String(row.id || ''),
    correctIndex: Number(row.answer_key ?? 0),
    points_x100000: Number(row.points ?? 0),
    customPointsOverride: Number(row.custom_points_override ?? 0) === 1,
  };
}

function mapQuizAttemptRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    attemptId: String(row.attempt_id || ''),
    userId: String(row.uid || ''),
    questionId: String(row.question_id || ''),
    categoryId: String(row.category_id || ''),
    questionPrompt: String(row.question_prompt || ''),
    selectedIndex: Number(row.selected_index ?? 0),
    isCorrect: Number(row.is_correct ?? 0) === 1,
    pointsAwarded_x100000: Number(row.points_awarded ?? 0),
    durationMs: Number(row.duration_ms ?? 0),
    dhakaDate: String(row.local_date || ''),
    createdAt: String(row.created_at || ''),
  };
}

function mapCheckinRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    checkinId: String(row.checkin_id || ''),
    userId: String(row.uid || ''),
    dhakaDate: String(row.local_date || ''),
    streakCount: Number(row.streak_count ?? 1),
    rewardPoints_x100000: Number(row.reward_points ?? 0),
    bonusType: String(row.bonus_type || 'daily'),
    createdAt: String(row.created_at || ''),
  };
}

function mapAdRecordRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    recordId: String(row.record_id || ''),
    userId: String(row.uid || ''),
    provider: String(row.provider || 'ssv_network'),
    providerTransactionId: String(row.provider_transaction_id || ''),
    placementId: String(row.placement_id || ''),
    rewardPoints_x100000: Number(row.reward_points ?? 0),
    dhakaDate: String(row.local_date || ''),
    status: String(row.status || 'verified'),
    createdAt: String(row.created_at || ''),
  };
}

function mapReferralRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    referralId: String(row.referral_id || ''),
    referrerUid: String(row.referrer_uid || ''),
    referredUid: String(row.referred_uid || ''),
    referredName: String(row.referred_name || ''),
    referralCode: String(row.referral_code || ''),
    referralCodeUsed: String(row.referral_code_used || ''),
    status: String(row.status || 'pending'),
    qualifyingPoints_x100000: Number(row.qualifying_points ?? 0),
    qualificationThreshold_x100000: Number(row.qualification_threshold ?? 0),
    rewardPoints_x100000: Number(row.reward_points ?? 0),
    ...(row.qualified_at ? { qualifiedAt: String(row.qualified_at) } : {}),
    ...(row.rewarded_at ? { rewardedAt: String(row.rewarded_at) } : {}),
    createdAt: String(row.created_at || ''),
  };
}

function mapSocialSubmissionRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    submissionId: String(row.submission_id || ''),
    userId: String(row.uid || ''),
    platform: String(row.platform || ''),
    originalUrl: String(row.original_url || ''),
    videoId: String(row.video_id || ''),
    title: String(row.title || ''),
    creatorName: String(row.creator_name || ''),
    verificationMode: String(row.verification_mode || 'preview_only'),
    status: String(row.status || 'preview_only'),
    verifiedViews: Number(row.verified_views ?? 0),
    creditedViews: Number(row.credited_views ?? 0),
    remainderViews: Number(row.remainder_views ?? 0),
    rewardedMilestones: Number(row.rewarded_milestones ?? 0),
    pointsEarned_x100000: Number(row.points_earned ?? 0),
    ...(row.provider_reference ? { providerReference: String(row.provider_reference) } : {}),
    ...(row.last_synced_at ? { lastSyncedAt: String(row.last_synced_at) } : {}),
    createdAt: String(row.created_at || ''),
  };
}

function mapSocialSnapshotRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    snapshotId: String(row.snapshot_id || ''),
    submissionId: String(row.submission_id || ''),
    videoId: String(row.video_id || ''),
    platform: String(row.platform || ''),
    userId: String(row.uid || ''),
    previouslyProcessedViews: Number(row.previously_processed_views ?? 0),
    newlyVerifiedViews: Number(row.newly_verified_views ?? 0),
    rewardedMilestones: Number(row.rewarded_milestones ?? 0),
    remainingViews: Number(row.remaining_views ?? 0),
    pointsAwarded_x100000: Number(row.points_awarded ?? 0),
    verifiedAt: String(row.verified_at || ''),
    providerReference: String(row.provider_reference || ''),
  };
}

function mapSocialRewardRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    rewardId: String(row.reward_id || ''),
    submissionId: String(row.submission_id || ''),
    videoId: String(row.video_id || ''),
    platform: String(row.platform || ''),
    userId: String(row.uid || ''),
    previouslyProcessedViews: Number(row.previously_processed_views ?? 0),
    newlyVerifiedViews: Number(row.newly_verified_views ?? 0),
    rewardedMilestones: Number(row.rewarded_milestones ?? 0),
    remainingViews: Number(row.remaining_views ?? 0),
    pointsAwarded_x100000: Number(row.points_awarded ?? 0),
    verifiedAt: String(row.verified_at || ''),
    providerReference: String(row.provider_reference || ''),
  };
}

function mapTvChannelRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    slug: String(row.slug || ''),
    logoUrl: String(row.logo_url || ''),
    country: String(row.country || 'Bangladesh'),
    language: String(row.language || 'Bengali'),
    category: String(row.category || 'Other'),
    streamType: String(row.stream_type || 'external_only'),
    officialWebsite: String(row.official_website || ''),
    authorizedEmbedUrl: String(row.authorized_embed_url || ''),
    rightsReference: String(row.rights_reference || ''),
    permissionStatus: String(row.permission_status || 'pending_verification'),
    allowedTerritories: parseJsonArray<string>(row.allowed_territories_json),
    supportedDevices: parseJsonArray<string>(row.supported_devices_json),
    isActive: Number(row.is_active ?? 0) === 1,
    isFeatured: Number(row.is_featured ?? 0) === 1,
    sortOrder: Number(row.sort_order ?? 10),
    ...(row.last_verified_at ? { lastVerifiedAt: String(row.last_verified_at) } : {}),
    lastCheckStatus: String(row.last_check_status || ''),
    description: String(row.description || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapTvCategoryRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    nameBn: String(row.name_bn || ''),
    slug: String(row.slug || ''),
    sortOrder: Number(row.sort_order ?? 0),
    isActive: Number(row.is_active ?? 1) === 1,
  };
}

function mapTvAdRow(row: Record<string, unknown>): Record<string, unknown> {
  let configuration: Record<string, unknown> | null = null;
  if (typeof row.configuration_json === 'string' && row.configuration_json.trim() && row.configuration_json !== 'null') {
    configuration = parseJsonObject(row.configuration_json);
    if (Object.keys(configuration).length === 0) configuration = null;
  }
  return {
    placementId: String(row.placement_id || ''),
    label: String(row.label || ''),
    provider: String(row.provider || 'unconfigured'),
    configuration,
    width: Number(row.width ?? 300),
    height: Number(row.height ?? 250),
    isEnabled: Number(row.is_enabled ?? 0) === 1,
    displayPriority: Number(row.display_priority ?? 1),
    tvSafeNonIntrusive: Number(row.tv_safe_non_intrusive ?? 1) === 1,
    updatedAt: String(row.updated_at || ''),
  };
}

function mapTvPlaybackEventRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    eventId: String(row.event_id || ''),
    channelId: String(row.channel_id || ''),
    deviceType: String(row.device_type || 'desktop'),
    eventType: String(row.event_type || 'view'),
    ...(row.placement_id ? { placementId: String(row.placement_id) } : {}),
    ...(row.error_reason ? { errorReason: String(row.error_reason) } : {}),
    ...(row.uid ? { userId: String(row.uid) } : {}),
    sessionId: String(row.session_id || ''),
    timestamp: String(row.created_at || ''),
  };
}

function mapTvSessionRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    sessionId: String(row.session_id || ''),
    userId: String(row.uid || ''),
    channelId: String(row.channel_id || ''),
    channelName: String(row.channel_name || ''),
    deviceType: String(row.device_type || 'desktop'),
    status: String(row.status || 'active'),
    dhakaDate: String(row.local_date || ''),
    startedAt: String(row.started_at || ''),
    startedAtMs: Number(row.started_at_ms ?? 0),
    lastSliceAtMs: Number(row.last_slice_at_ms ?? 0),
    lastSequence: Number(row.last_sequence ?? 0),
    eligibleSeconds: Number(row.eligible_seconds ?? 0),
    pointsEarned_x100000: Number(row.points_earned ?? 0),
    processedKeys: parseJsonArray<string>(row.processed_keys_json),
    ...(row.ended_at ? { endedAt: String(row.ended_at) } : {}),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapTvRewardLedgerRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ledgerId: String(row.ledger_id || ''),
    userId: String(row.uid || ''),
    sessionId: String(row.session_id || ''),
    channelId: String(row.channel_id || ''),
    channelName: String(row.channel_name || ''),
    blocksAwarded: Number(row.blocks_awarded ?? 0),
    eligibleSecondsAdded: Number(row.eligible_seconds_added ?? 0),
    pointsAwarded_x100000: Number(row.points_awarded ?? 0),
    dhakaDate: String(row.local_date || ''),
    createdAt: String(row.created_at || ''),
  };
}

function mapTvUserProgressRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    uid: String(row.uid || ''),
    dhakaDate: String(row.local_date || ''),
    activeSecondsToday: Number(row.active_seconds_today ?? 0),
    blocksAwardedToday: Number(row.blocks_awarded_today ?? 0),
    pointsAwardedToday_x100000: Number(row.points_awarded_today ?? 0),
    remainderSeconds: Number(row.remainder_seconds ?? 0),
    totalEligibleSeconds: Number(row.total_eligible_seconds ?? 0),
    totalPointsEarned_x100000: Number(row.total_points_earned ?? 0),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapRechargeRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    requestId: String(row.request_id || ''),
    userId: String(row.uid || ''),
    operator: String(row.operator || ''),
    phoneNumber: String(row.phone_number || ''),
    amountBdt: Number(row.amount_bdt ?? 0),
    pointsRequired_x100000: Number(row.points_required ?? 0),
    status: String(row.status || 'pending'),
    ...(row.client_idempotency_key ? { clientIdempotencyKey: String(row.client_idempotency_key) } : {}),
    ...(row.provider_reference ? { providerReference: String(row.provider_reference) } : {}),
    ...(row.admin_note !== null && row.admin_note !== undefined ? { adminNote: String(row.admin_note) } : {}),
    ...(row.processed_by ? { processedBy: String(row.processed_by) } : {}),
    ...(row.processed_at ? { processedAt: String(row.processed_at) } : {}),
    ...(row.completed_at ? { completedAt: String(row.completed_at) } : {}),
    ...(row.rejected_at ? { rejectedAt: String(row.rejected_at) } : {}),
    createdAt: String(row.created_at || ''),
  };
}

function mapWithdrawalRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    withdrawalId: String(row.withdrawal_id || ''),
    userId: String(row.uid || ''),
    methodId: String(row.method_id || ''),
    methodLabel: String(row.method_label || ''),
    accountNumber: String(row.account_number || ''),
    pointsRequired_x100000: Number(row.points_required ?? 0),
    grossBdt: Number(row.gross_bdt ?? 0),
    feeBdt: Number(row.fee_bdt ?? 0),
    netBdt: Number(row.net_bdt ?? 0),
    status: String(row.status || 'pending'),
    ...(row.client_idempotency_key ? { clientIdempotencyKey: String(row.client_idempotency_key) } : {}),
    ...(row.provider_reference ? { providerReference: String(row.provider_reference) } : {}),
    ...(row.admin_note !== null && row.admin_note !== undefined ? { adminNote: String(row.admin_note) } : {}),
    ...(row.processed_by ? { processedBy: String(row.processed_by) } : {}),
    ...(row.processed_at ? { processedAt: String(row.processed_at) } : {}),
    ...(row.completed_at ? { completedAt: String(row.completed_at) } : {}),
    ...(row.rejected_at ? { rejectedAt: String(row.rejected_at) } : {}),
    createdAt: String(row.created_at || ''),
  };
}

function mapVideoCampaignRow(row: Record<string, unknown>): Record<string, unknown> {
  const extra = parseJsonObject(row.extra_json);
  return {
    ...extra,
    id: String(row.id || ''),
    title: String(row.title || ''),
    titleBn: String(row.title_bn || ''),
    platform: String(row.platform || 'youtube'),
    url: String(row.url || ''),
    durationSec: Number(row.duration_sec ?? 30),
    points_x100000: Number(row.points ?? 500000),
    active: Number(row.active ?? 1) === 1,
    createdAt: String(row.created_at || ''),
  };
}

function mapAuditLogRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    logId: String(row.log_id || ''),
    adminUid: String(row.admin_uid || ''),
    adminEmail: String(row.admin_email || ''),
    action: String(row.action || ''),
    targetPath: String(row.target_path || ''),
    summary: String(row.summary || ''),
    createdAt: String(row.created_at || ''),
  };
}

function mapFraudAlertRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    alertId: String(row.alert_id || ''),
    userId: String(row.uid || ''),
    alertType: String(row.alert_type || ''),
    severity: String(row.severity || 'medium'),
    details: String(row.details || ''),
    status: String(row.status || 'open'),
    ...(row.resolved_at ? { resolvedAt: String(row.resolved_at) } : {}),
    createdAt: String(row.created_at || ''),
  };
}

function mapNotificationRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    notificationId: String(row.notification_id || ''),
    userId: String(row.uid || ''),
    title: String(row.title || ''),
    titleBn: String(row.title_bn || ''),
    body: String(row.body || ''),
    bodyBn: String(row.body_bn || ''),
    read: Number(row.read ?? 0) === 1,
    type: String(row.type || 'system'),
    createdAt: String(row.created_at || ''),
  };
}

export class D1DatabaseStore implements DataStore {
  constructor(private readonly db: D1Database) {}

  private buildUpsertStatement(w: AtomicWrite): D1PreparedStatement {
    const col = w.collection;
    const id = w.docId;
    const d = w.data;
    const nowIso = new Date().toISOString();

    switch (col) {
      case 'users': {
        return this.db
          .prepare(
            `INSERT INTO users (
              uid, display_name, email, phone, country, language, referral_code,
              referred_by, referred_by_uid, status, role, email_verified, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
            ON CONFLICT(uid) DO UPDATE SET
              display_name = excluded.display_name,
              email = excluded.email,
              phone = excluded.phone,
              country = excluded.country,
              language = excluded.language,
              referral_code = excluded.referral_code,
              referred_by = excluded.referred_by,
              referred_by_uid = excluded.referred_by_uid,
              status = excluded.status,
              role = excluded.role,
              email_verified = excluded.email_verified,
              updated_at = excluded.updated_at`
          )
          .bind(
            String(d.uid || id),
            String(d.displayName || ''),
            String(d.email || ''),
            String(d.phone || ''),
            String(d.country || 'Bangladesh'),
            String(d.language || 'en'),
            String(d.referralCode || ''),
            String(d.referredBy || ''),
            String(d.referredByUid || ''),
            String(d.status || 'active'),
            String(d.role || 'user'),
            d.emailVerified ? 1 : 0,
            String(d.createdAt || nowIso),
            String(d.updatedAt || nowIso)
          );
      }

      case 'wallets': {
        return this.db
          .prepare(
            `INSERT INTO wallets (
              uid, available_points, pending_points, redeemed_points,
              lifetime_earned_points, qualifying_earned_points, today_earned_points,
              last_earned_date, rewarded_videos_today, rewarded_video_date, precision_version, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
            ON CONFLICT(uid) DO UPDATE SET
              available_points = excluded.available_points,
              pending_points = excluded.pending_points,
              redeemed_points = excluded.redeemed_points,
              lifetime_earned_points = excluded.lifetime_earned_points,
              qualifying_earned_points = excluded.qualifying_earned_points,
              today_earned_points = excluded.today_earned_points,
              last_earned_date = excluded.last_earned_date,
              rewarded_videos_today = excluded.rewarded_videos_today,
              rewarded_video_date = excluded.rewarded_video_date,
              precision_version = excluded.precision_version,
              updated_at = excluded.updated_at`
          )
          .bind(
            String(d.uid || id),
            Math.trunc(Number(d.availablePoints_x100000 ?? 0)),
            Math.trunc(Number(d.pendingPoints_x100000 ?? 0)),
            Math.trunc(Number(d.redeemedPoints_x100000 ?? 0)),
            Math.trunc(Number(d.lifetimeEarnedPoints_x100000 ?? 0)),
            Math.trunc(Number(d.qualifyingEarnedPoints_x100000 ?? 0)),
            Math.trunc(Number(d.todayEarnedPoints_x100000 ?? 0)),
            String(d.lastEarnedDate || ''),
            Math.trunc(Number(d.rewardedVideosToday ?? 0)),
            String(d.rewardedVideoDate || ''),
            Math.trunc(Number(d.precisionVersion ?? 2)),
            String(d.updatedAt || nowIso)
          );
      }

      case 'wallet_transactions': {
        return this.db
          .prepare(
            `INSERT INTO wallet_transactions (
              transaction_id, uid, type, points, status, source, reference_id,
              idempotency_key, description, description_bn, metadata_json, local_date, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
          )
          .bind(
            String(d.transactionId || id),
            String(d.userId || ''),
            String(d.type || ''),
            Math.trunc(Number(d.points_x100000 ?? 0)),
            String(d.status || 'completed'),
            String(d.source || ''),
            String(d.referenceId || ''),
            String(d.idempotencyKey || id),
            String(d.description || ''),
            String(d.descriptionBn || d.description || ''),
            JSON.stringify(d.metadata || {}),
            String((d.metadata as Record<string, unknown> | undefined)?.dhakaDate || d.dhakaDate || ''),
            String(d.createdAt || nowIso)
          );
      }

      case 'quiz_categories': {
        const { id: _id, name, nameBn, icon, description, active, sortOrder, ...extra } = d;
        return this.db
          .prepare(
            `INSERT INTO quiz_categories (id, name, name_bn, icon, description, active, sort_order, extra_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               name_bn = excluded.name_bn,
               icon = excluded.icon,
               description = excluded.description,
               active = excluded.active,
               sort_order = excluded.sort_order,
               extra_json = excluded.extra_json`
          )
          .bind(
            id,
            String(name || ''),
            String(nameBn || ''),
            String(icon || ''),
            String(description || ''),
            active === false ? 0 : 1,
            Math.trunc(Number(sortOrder ?? 0)),
            JSON.stringify(extra)
          );
      }

      case 'quiz_challenges': {
        const {
          id: _id,
          categoryId,
          difficulty,
          prompt,
          promptBn,
          options,
          optionsBn,
          points_x100000,
          timeLimitSec,
          active,
          customPointsOverride,
          correctIndex: _ignored,
          answerKey: _ignoredKey,
          ...extra
        } = d;
        return this.db
          .prepare(
            `INSERT INTO quiz_questions (
              id, category_id, difficulty, prompt, prompt_bn, options_json, options_bn_json,
              points, time_limit_sec, active, custom_points_override, answer_key, extra_json
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0, ?12)
            ON CONFLICT(id) DO UPDATE SET
              category_id = excluded.category_id,
              difficulty = excluded.difficulty,
              prompt = excluded.prompt,
              prompt_bn = excluded.prompt_bn,
              options_json = excluded.options_json,
              options_bn_json = excluded.options_bn_json,
              points = excluded.points,
              time_limit_sec = excluded.time_limit_sec,
              active = excluded.active,
              custom_points_override = excluded.custom_points_override,
              extra_json = excluded.extra_json`
          )
          .bind(
            id,
            String(categoryId || ''),
            String(difficulty || 'easy'),
            String(prompt || ''),
            String(promptBn || ''),
            JSON.stringify(Array.isArray(options) ? options : []),
            JSON.stringify(Array.isArray(optionsBn) ? optionsBn : Array.isArray(options) ? options : []),
            Math.trunc(Number(points_x100000 ?? 25000)),
            Math.trunc(Number(timeLimitSec ?? 30)),
            active === false ? 0 : 1,
            customPointsOverride === true ? 1 : 0,
            JSON.stringify(extra)
          );
      }

      case 'quiz_questions': {
        const qId = String(d.questionId || id);
        const answerKey = Math.trunc(Number(d.correctIndex ?? d.answerKey ?? 0));
        const pts = Math.trunc(Number(d.points_x100000 ?? 25000));
        const customOverride = d.customPointsOverride === true ? 1 : 0;
        return this.db
          .prepare(
            `INSERT INTO quiz_questions (id, points, custom_points_override, answer_key)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET
               points = excluded.points,
               custom_points_override = CASE WHEN excluded.custom_points_override = 1 THEN 1 ELSE quiz_questions.custom_points_override END,
               answer_key = excluded.answer_key`
          )
          .bind(qId, pts, customOverride, answerKey);
      }

      case 'quiz_attempts': {
        return this.db
          .prepare(
            `INSERT INTO quiz_attempts (
              attempt_id, uid, question_id, category_id, question_prompt,
              selected_index, is_correct, points_awarded, duration_ms, local_date, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
          )
          .bind(
            String(d.attemptId || id),
            String(d.userId || ''),
            String(d.questionId || ''),
            String(d.categoryId || ''),
            String(d.questionPrompt || ''),
            Math.trunc(Number(d.selectedIndex ?? 0)),
            d.isCorrect ? 1 : 0,
            Math.trunc(Number(d.pointsAwarded_x100000 ?? 0)),
            Math.trunc(Number(d.durationMs ?? 0)),
            String(d.dhakaDate || String(d.createdAt || nowIso).slice(0, 10)),
            String(d.createdAt || nowIso)
          );
      }

      case 'daily_checkins': {
        const sql = w.mustNotExist
          ? `INSERT INTO daily_checkins (
               checkin_id, uid, local_date, streak_count, reward_points, bonus_type, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
          : `INSERT INTO daily_checkins (
               checkin_id, uid, local_date, streak_count, reward_points, bonus_type, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(uid, local_date) DO UPDATE SET
               streak_count = excluded.streak_count,
               reward_points = excluded.reward_points,
               bonus_type = excluded.bonus_type`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.checkinId || id),
            String(d.userId || ''),
            String(d.dhakaDate || d.localDate || ''),
            Math.trunc(Number(d.streakCount ?? 1)),
            Math.trunc(Number(d.rewardPoints_x100000 ?? 0)),
            String(d.bonusType || 'daily'),
            String(d.createdAt || nowIso)
          );
      }

      case 'ad_reward_records': {
        return this.db
          .prepare(
            `INSERT INTO ad_reward_records (
              record_id, uid, provider, provider_transaction_id, placement_id,
              reward_points, local_date, status, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
          )
          .bind(
            String(d.recordId || id),
            String(d.userId || ''),
            String(d.provider || 'ssv_network'),
            String(d.providerTransactionId || ''),
            String(d.placementId || ''),
            Math.trunc(Number(d.rewardPoints_x100000 ?? 0)),
            String(d.dhakaDate || ''),
            String(d.status || 'verified'),
            String(d.createdAt || nowIso)
          );
      }

      case 'referrals': {
        const sql = w.mustNotExist
          ? `INSERT INTO referrals (
               referral_id, referrer_uid, referred_uid, referred_name, referral_code,
               referral_code_used, status, qualifying_points, qualification_threshold,
               reward_points, qualified_at, rewarded_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
          : `INSERT INTO referrals (
               referral_id, referrer_uid, referred_uid, referred_name, referral_code,
               referral_code_used, status, qualifying_points, qualification_threshold,
               reward_points, qualified_at, rewarded_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
             ON CONFLICT(referred_uid) DO UPDATE SET
               status = excluded.status,
               qualifying_points = excluded.qualifying_points,
               qualification_threshold = excluded.qualification_threshold,
               reward_points = excluded.reward_points,
               qualified_at = excluded.qualified_at,
               rewarded_at = excluded.rewarded_at`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.referralId || id),
            String(d.referrerUid || ''),
            String(d.referredUid || id),
            String(d.referredName || ''),
            String(d.referralCode || ''),
            String(d.referralCodeUsed || d.referralCode || ''),
            String(d.status || 'pending'),
            Math.trunc(Number(d.qualifyingPoints_x100000 ?? 0)),
            Math.trunc(Number(d.qualificationThreshold_x100000 ?? 0)),
            Math.trunc(Number(d.rewardPoints_x100000 ?? 0)),
            d.qualifiedAt ? String(d.qualifiedAt) : null,
            d.rewardedAt ? String(d.rewardedAt) : null,
            String(d.createdAt || nowIso)
          );
      }

      case 'social_video_submissions': {
        const sql = w.mustNotExist
          ? `INSERT INTO social_video_submissions (
               submission_id, uid, platform, original_url, video_id, title, creator_name,
               verification_mode, status, verified_views, credited_views, remainder_views,
               rewarded_milestones, points_earned, provider_reference, last_synced_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)`
          : `INSERT INTO social_video_submissions (
               submission_id, uid, platform, original_url, video_id, title, creator_name,
               verification_mode, status, verified_views, credited_views, remainder_views,
               rewarded_milestones, points_earned, provider_reference, last_synced_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
             ON CONFLICT(submission_id) DO UPDATE SET
               title = excluded.title,
               creator_name = excluded.creator_name,
               verification_mode = excluded.verification_mode,
               status = excluded.status,
               verified_views = excluded.verified_views,
               credited_views = excluded.credited_views,
               remainder_views = excluded.remainder_views,
               rewarded_milestones = excluded.rewarded_milestones,
               points_earned = excluded.points_earned,
               provider_reference = excluded.provider_reference,
               last_synced_at = excluded.last_synced_at`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.submissionId || id),
            String(d.userId || ''),
            String(d.platform || ''),
            String(d.originalUrl || ''),
            String(d.videoId || ''),
            String(d.title || ''),
            String(d.creatorName || ''),
            String(d.verificationMode || 'preview_only'),
            String(d.status || 'preview_only'),
            Math.trunc(Number(d.verifiedViews ?? 0)),
            Math.trunc(Number(d.creditedViews ?? 0)),
            Math.trunc(Number(d.remainderViews ?? 0)),
            Math.trunc(Number(d.rewardedMilestones ?? 0)),
            Math.trunc(Number(d.pointsEarned_x100000 ?? 0)),
            d.providerReference ? String(d.providerReference) : null,
            d.lastSyncedAt ? String(d.lastSyncedAt) : null,
            String(d.createdAt || nowIso)
          );
      }

      case 'social_view_snapshots': {
        return this.db
          .prepare(
            `INSERT INTO social_view_snapshots (
              snapshot_id, submission_id, video_id, platform, uid,
              previously_processed_views, newly_verified_views, rewarded_milestones,
              remaining_views, points_awarded, verified_at, provider_reference
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
          )
          .bind(
            String(d.snapshotId || id),
            String(d.submissionId || ''),
            String(d.videoId || ''),
            String(d.platform || ''),
            String(d.userId || ''),
            Math.trunc(Number(d.previouslyProcessedViews ?? 0)),
            Math.trunc(Number(d.newlyVerifiedViews ?? 0)),
            Math.trunc(Number(d.rewardedMilestones ?? 0)),
            Math.trunc(Number(d.remainingViews ?? 0)),
            Math.trunc(Number(d.pointsAwarded_x100000 ?? 0)),
            String(d.verifiedAt || nowIso),
            String(d.providerReference || '')
          );
      }

      case 'social_reward_records': {
        return this.db
          .prepare(
            `INSERT INTO social_reward_records (
              reward_id, submission_id, video_id, platform, uid,
              previously_processed_views, newly_verified_views, rewarded_milestones,
              remaining_views, points_awarded, verified_at, provider_reference
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
          )
          .bind(
            String(d.rewardId || id),
            String(d.submissionId || ''),
            String(d.videoId || ''),
            String(d.platform || ''),
            String(d.userId || ''),
            Math.trunc(Number(d.previouslyProcessedViews ?? 0)),
            Math.trunc(Number(d.newlyVerifiedViews ?? 0)),
            Math.trunc(Number(d.rewardedMilestones ?? 0)),
            Math.trunc(Number(d.remainingViews ?? 0)),
            Math.trunc(Number(d.pointsAwarded_x100000 ?? 0)),
            String(d.verifiedAt || nowIso),
            String(d.providerReference || '')
          );
      }

      case 'tvChannels':
      case 'tv_channels': {
        return this.db
          .prepare(
            `INSERT INTO tv_channels (
              id, name, slug, logo_url, country, language, category, stream_type,
              official_website, authorized_embed_url, rights_reference, status, permission_status,
              allowed_territories_json, supported_devices_json, is_active, is_featured, sort_order,
              last_verified_at, last_check_status, description, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)
            ON CONFLICT(id) DO UPDATE SET
              name = excluded.name,
              slug = excluded.slug,
              logo_url = excluded.logo_url,
              country = excluded.country,
              language = excluded.language,
              category = excluded.category,
              stream_type = excluded.stream_type,
              official_website = excluded.official_website,
              authorized_embed_url = excluded.authorized_embed_url,
              rights_reference = excluded.rights_reference,
              status = excluded.status,
              permission_status = excluded.permission_status,
              allowed_territories_json = excluded.allowed_territories_json,
              supported_devices_json = excluded.supported_devices_json,
              is_active = excluded.is_active,
              is_featured = excluded.is_featured,
              sort_order = excluded.sort_order,
              last_verified_at = excluded.last_verified_at,
              last_check_status = excluded.last_check_status,
              description = excluded.description,
              updated_at = excluded.updated_at`
          )
          .bind(
            String(d.id || id),
            String(d.name || ''),
            String(d.slug || ''),
            String(d.logoUrl || ''),
            String(d.country || 'Bangladesh'),
            String(d.language || 'Bengali'),
            String(d.category || 'Other'),
            String(d.streamType || 'external_only'),
            String(d.officialWebsite || ''),
            String(d.authorizedEmbedUrl || ''),
            String(d.rightsReference || ''),
            String(d.permissionStatus || 'pending_verification'),
            String(d.permissionStatus || 'pending_verification'),
            JSON.stringify(Array.isArray(d.allowedTerritories) ? d.allowedTerritories : ['GLOBAL']),
            JSON.stringify(Array.isArray(d.supportedDevices) ? d.supportedDevices : ['desktop', 'mobile', 'tv']),
            d.isActive === true ? 1 : 0,
            d.isFeatured === true ? 1 : 0,
            Math.trunc(Number(d.sortOrder ?? 10)),
            d.lastVerifiedAt ? String(d.lastVerifiedAt) : null,
            String(d.lastCheckStatus || ''),
            String(d.description || ''),
            String(d.createdAt || nowIso),
            String(d.updatedAt || nowIso)
          );
      }

      case 'tvCategories':
      case 'tv_categories': {
        return this.db
          .prepare(
            `INSERT INTO tv_categories (id, name, name_bn, slug, sort_order, is_active)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               name_bn = excluded.name_bn,
               slug = excluded.slug,
               sort_order = excluded.sort_order,
               is_active = excluded.is_active`
          )
          .bind(
            String(d.id || id),
            String(d.name || ''),
            String(d.nameBn || ''),
            String(d.slug || ''),
            Math.trunc(Number(d.sortOrder ?? 0)),
            d.isActive === false ? 0 : 1
          );
      }

      case 'tvAdvertisements':
      case 'tv_advertisements': {
        return this.db
          .prepare(
            `INSERT INTO tv_advertisements (
              placement_id, label, provider, configuration_json, width, height,
              is_enabled, display_priority, tv_safe_non_intrusive, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            ON CONFLICT(placement_id) DO UPDATE SET
              label = excluded.label,
              provider = excluded.provider,
              configuration_json = excluded.configuration_json,
              width = excluded.width,
              height = excluded.height,
              is_enabled = excluded.is_enabled,
              display_priority = excluded.display_priority,
              tv_safe_non_intrusive = excluded.tv_safe_non_intrusive,
              updated_at = excluded.updated_at`
          )
          .bind(
            String(d.placementId || id),
            String(d.label || ''),
            String(d.provider || 'unconfigured'),
            d.configuration ? JSON.stringify(d.configuration) : null,
            Math.trunc(Number(d.width ?? 300)),
            Math.trunc(Number(d.height ?? 250)),
            d.isEnabled === true ? 1 : 0,
            Math.trunc(Number(d.displayPriority ?? 1)),
            d.tvSafeNonIntrusive === false ? 0 : 1,
            String(d.updatedAt || nowIso)
          );
      }

      case 'tvPlaybackEvents':
      case 'tv_playback_events': {
        return this.db
          .prepare(
            `INSERT INTO tv_playback_events (
              event_id, channel_id, device_type, event_type, placement_id,
              error_reason, uid, session_id, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
          )
          .bind(
            String(d.eventId || id),
            String(d.channelId || ''),
            String(d.deviceType || 'desktop'),
            String(d.eventType || 'view'),
            d.placementId ? String(d.placementId) : null,
            d.errorReason ? String(d.errorReason) : null,
            d.userId ? String(d.userId) : null,
            String(d.sessionId || ''),
            String(d.timestamp || nowIso)
          );
      }

      case 'tvSettings':
      case 'tv_settings': {
        return this.db
          .prepare(
            `INSERT INTO tv_settings (key, settings_json, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET
               settings_json = excluded.settings_json,
               updated_at = excluded.updated_at`
          )
          .bind(id, JSON.stringify(d), String(d.updatedAt || nowIso));
      }

      case 'tvViewingSessions':
      case 'tv_viewing_sessions': {
        const sql = w.mustNotExist
          ? `INSERT INTO tv_viewing_sessions (
               session_id, uid, channel_id, channel_name, device_type, status, local_date,
               started_at, started_at_ms, last_slice_at_ms, last_sequence, eligible_seconds,
               points_earned, processed_keys_json, ended_at, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)`
          : `INSERT INTO tv_viewing_sessions (
               session_id, uid, channel_id, channel_name, device_type, status, local_date,
               started_at, started_at_ms, last_slice_at_ms, last_sequence, eligible_seconds,
               points_earned, processed_keys_json, ended_at, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
             ON CONFLICT(session_id) DO UPDATE SET
               status = excluded.status,
               last_slice_at_ms = excluded.last_slice_at_ms,
               last_sequence = excluded.last_sequence,
               eligible_seconds = excluded.eligible_seconds,
               points_earned = excluded.points_earned,
               processed_keys_json = excluded.processed_keys_json,
               ended_at = excluded.ended_at,
               updated_at = excluded.updated_at`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.sessionId || id),
            String(d.userId || ''),
            String(d.channelId || ''),
            String(d.channelName || ''),
            String(d.deviceType || 'desktop'),
            String(d.status || 'active'),
            String(d.dhakaDate || ''),
            String(d.startedAt || nowIso),
            Math.trunc(Number(d.startedAtMs ?? Date.now())),
            Math.trunc(Number(d.lastSliceAtMs ?? Date.now())),
            Math.trunc(Number(d.lastSequence ?? 0)),
            Math.trunc(Number(d.eligibleSeconds ?? 0)),
            Math.trunc(Number(d.pointsEarned_x100000 ?? 0)),
            JSON.stringify(Array.isArray(d.processedKeys) ? d.processedKeys : []),
            d.endedAt ? String(d.endedAt) : null,
            String(d.startedAt || nowIso),
            String(d.updatedAt || nowIso)
          );
      }

      case 'tvRewardLedger':
      case 'tv_reward_ledger': {
        return this.db
          .prepare(
            `INSERT INTO tv_reward_ledger (
              ledger_id, uid, session_id, channel_id, channel_name, blocks_awarded,
              eligible_seconds_added, points_awarded, local_date, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
          )
          .bind(
            String(d.ledgerId || id),
            String(d.userId || ''),
            String(d.sessionId || ''),
            String(d.channelId || ''),
            String(d.channelName || ''),
            Math.trunc(Number(d.blocksAwarded ?? 0)),
            Math.trunc(Number(d.eligibleSecondsAdded ?? 0)),
            Math.trunc(Number(d.pointsAwarded_x100000 ?? 0)),
            String(d.dhakaDate || ''),
            String(d.createdAt || nowIso)
          );
      }

      case 'tvUserProgress':
      case 'tv_user_progress': {
        return this.db
          .prepare(
            `INSERT INTO tv_user_progress (
              uid, local_date, active_seconds_today, blocks_awarded_today, points_awarded_today,
              remainder_seconds, total_eligible_seconds, total_points_earned, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
            ON CONFLICT(uid) DO UPDATE SET
              local_date = excluded.local_date,
              active_seconds_today = excluded.active_seconds_today,
              blocks_awarded_today = excluded.blocks_awarded_today,
              points_awarded_today = excluded.points_awarded_today,
              remainder_seconds = excluded.remainder_seconds,
              total_eligible_seconds = excluded.total_eligible_seconds,
              total_points_earned = excluded.total_points_earned,
              updated_at = excluded.updated_at`
          )
          .bind(
            String(d.uid || id),
            String(d.dhakaDate || ''),
            Math.trunc(Number(d.activeSecondsToday ?? 0)),
            Math.trunc(Number(d.blocksAwardedToday ?? 0)),
            Math.trunc(Number(d.pointsAwardedToday_x100000 ?? 0)),
            Math.trunc(Number(d.remainderSeconds ?? 0)),
            Math.trunc(Number(d.totalEligibleSeconds ?? 0)),
            Math.trunc(Number(d.totalPointsEarned_x100000 ?? 0)),
            String(d.updatedAt || nowIso)
          );
      }

      case 'recharge_requests': {
        const sql = w.mustNotExist
          ? `INSERT INTO recharge_requests (
               request_id, uid, operator, phone_number, amount_bdt, points_required, status,
               client_idempotency_key, provider_reference, admin_note, processed_by,
               processed_at, completed_at, rejected_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`
          : `INSERT INTO recharge_requests (
               request_id, uid, operator, phone_number, amount_bdt, points_required, status,
               client_idempotency_key, provider_reference, admin_note, processed_by,
               processed_at, completed_at, rejected_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
             ON CONFLICT(request_id) DO UPDATE SET
               status = excluded.status,
               provider_reference = excluded.provider_reference,
               admin_note = excluded.admin_note,
               processed_by = excluded.processed_by,
               processed_at = excluded.processed_at,
               completed_at = excluded.completed_at,
               rejected_at = excluded.rejected_at`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.requestId || id),
            String(d.userId || ''),
            String(d.operator || ''),
            String(d.phoneNumber || ''),
            Math.trunc(Number(d.amountBdt ?? 0)),
            Math.trunc(Number(d.pointsRequired_x100000 ?? 0)),
            String(d.status || 'pending'),
            d.clientIdempotencyKey ? String(d.clientIdempotencyKey) : null,
            d.providerReference ? String(d.providerReference) : null,
            d.adminNote !== undefined ? String(d.adminNote) : null,
            d.processedBy ? String(d.processedBy) : null,
            d.processedAt ? String(d.processedAt) : null,
            d.completedAt ? String(d.completedAt) : null,
            d.rejectedAt ? String(d.rejectedAt) : null,
            String(d.createdAt || nowIso)
          );
      }

      case 'withdrawal_requests': {
        const sql = w.mustNotExist
          ? `INSERT INTO withdrawal_requests (
               withdrawal_id, uid, method_id, method_label, account_number, points_required,
               gross_bdt, fee_bdt, net_bdt, status, client_idempotency_key, provider_reference,
               admin_note, processed_by, processed_at, completed_at, rejected_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)`
          : `INSERT INTO withdrawal_requests (
               withdrawal_id, uid, method_id, method_label, account_number, points_required,
               gross_bdt, fee_bdt, net_bdt, status, client_idempotency_key, provider_reference,
               admin_note, processed_by, processed_at, completed_at, rejected_at, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
             ON CONFLICT(withdrawal_id) DO UPDATE SET
               status = excluded.status,
               provider_reference = excluded.provider_reference,
               admin_note = excluded.admin_note,
               processed_by = excluded.processed_by,
               processed_at = excluded.processed_at,
               completed_at = excluded.completed_at,
               rejected_at = excluded.rejected_at`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.withdrawalId || id),
            String(d.userId || ''),
            String(d.methodId || ''),
            String(d.methodLabel || ''),
            String(d.accountNumber || ''),
            Math.trunc(Number(d.pointsRequired_x100000 ?? 0)),
            Number(d.grossBdt ?? 0),
            Number(d.feeBdt ?? 0),
            Number(d.netBdt ?? 0),
            String(d.status || 'pending'),
            d.clientIdempotencyKey ? String(d.clientIdempotencyKey) : null,
            d.providerReference ? String(d.providerReference) : null,
            d.adminNote !== undefined ? String(d.adminNote) : null,
            d.processedBy ? String(d.processedBy) : null,
            d.processedAt ? String(d.processedAt) : null,
            d.completedAt ? String(d.completedAt) : null,
            d.rejectedAt ? String(d.rejectedAt) : null,
            String(d.createdAt || nowIso)
          );
      }

      case 'reward_campaigns': {
        return this.db
          .prepare(
            `INSERT INTO reward_campaigns (campaign_id, name, type, status, config_json, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(campaign_id) DO UPDATE SET
               name = excluded.name,
               type = excluded.type,
               status = excluded.status,
               config_json = excluded.config_json,
               updated_at = excluded.updated_at`
          )
          .bind(
            id,
            String(d.name || ''),
            String(d.type || ''),
            String(d.status || 'active'),
            JSON.stringify(d),
            String(d.createdAt || nowIso),
            String(d.updatedAt || nowIso)
          );
      }

      case 'video_campaigns': {
        const { id: _id, title, titleBn, platform, url, durationSec, points_x100000, active, createdAt, ...extra } = d;
        return this.db
          .prepare(
            `INSERT INTO video_campaigns (id, title, title_bn, platform, url, duration_sec, points, active, extra_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               title_bn = excluded.title_bn,
               platform = excluded.platform,
               url = excluded.url,
               duration_sec = excluded.duration_sec,
               points = excluded.points,
               active = excluded.active,
               extra_json = excluded.extra_json`
          )
          .bind(
            id,
            String(title || ''),
            String(titleBn || ''),
            String(platform || 'youtube'),
            String(url || ''),
            Math.trunc(Number(durationSec ?? 30)),
            Math.trunc(Number(points_x100000 ?? 500000)),
            active === false ? 0 : 1,
            JSON.stringify(extra),
            String(createdAt || nowIso)
          );
      }

      case 'leaderboards': {
        return this.db
          .prepare(
            `INSERT INTO leaderboards (period, entries_json, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(period) DO UPDATE SET
               entries_json = excluded.entries_json,
               updated_at = excluded.updated_at`
          )
          .bind(
            id,
            JSON.stringify(Array.isArray(d.entries) ? d.entries : []),
            String(d.updatedAt || nowIso)
          );
      }

      case 'admin_audit_logs': {
        return this.db
          .prepare(
            `INSERT INTO admin_audit_logs (log_id, admin_uid, admin_email, action, target_path, summary, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
          )
          .bind(
            String(d.logId || id),
            String(d.adminUid || ''),
            String(d.adminEmail || 'single_owner_admin'),
            String(d.action || ''),
            String(d.targetPath || ''),
            String(d.summary || ''),
            String(d.createdAt || nowIso)
          );
      }

      case 'fraud_alerts': {
        const sql = w.mustNotExist
          ? `INSERT INTO fraud_alerts (alert_id, uid, alert_type, severity, details, status, resolved_at, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
          : `INSERT INTO fraud_alerts (alert_id, uid, alert_type, severity, details, status, resolved_at, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(alert_id) DO UPDATE SET
               status = excluded.status,
               resolved_at = excluded.resolved_at`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.alertId || id),
            String(d.userId || ''),
            String(d.alertType || ''),
            String(d.severity || 'medium'),
            String(d.details || ''),
            String(d.status || 'open'),
            d.resolvedAt ? String(d.resolvedAt) : null,
            String(d.createdAt || nowIso)
          );
      }

      case 'notifications': {
        const sql = w.mustNotExist
          ? `INSERT INTO notifications (notification_id, uid, title, title_bn, body, body_bn, read, type, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
          : `INSERT INTO notifications (notification_id, uid, title, title_bn, body, body_bn, read, type, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(notification_id) DO UPDATE SET
               read = excluded.read`;
        return this.db
          .prepare(sql)
          .bind(
            String(d.notificationId || id),
            String(d.userId || ''),
            String(d.title || ''),
            String(d.titleBn || ''),
            String(d.body || ''),
            String(d.bodyBn || ''),
            d.read === true ? 1 : 0,
            String(d.type || 'system'),
            String(d.createdAt || nowIso)
          );
      }

      case 'app_settings': {
        return this.db
          .prepare(
            `INSERT INTO app_settings (key, settings_json, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET
               settings_json = excluded.settings_json,
               updated_at = excluded.updated_at`
          )
          .bind(id, JSON.stringify(d), String(d.updatedAt || nowIso));
      }

      default:
        throw new Error(`UNSUPPORTED_D1_COLLECTION: ${col}`);
    }
  }

  async getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null> {
    let row: Record<string, unknown> | null = null;
    switch (collection) {
      case 'users':
        row = await this.db.prepare('SELECT * FROM users WHERE uid = ?1 LIMIT 1').bind(docId).first();
        return row ? mapUserRow(row) : null;

      case 'wallets':
        row = await this.db.prepare('SELECT * FROM wallets WHERE uid = ?1 LIMIT 1').bind(docId).first();
        return row ? mapWalletRow(row) : null;

      case 'wallet_transactions':
        row = await this.db
          .prepare('SELECT * FROM wallet_transactions WHERE transaction_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapTransactionRow(row) : null;

      case 'quiz_categories':
        row = await this.db.prepare('SELECT * FROM quiz_categories WHERE id = ?1 LIMIT 1').bind(docId).first();
        return row ? mapQuizCategoryRow(row) : null;

      case 'quiz_challenges':
        // Explicitly project public columns only — NEVER select answer_key
        row = await this.db
          .prepare(
            `SELECT id, category_id, difficulty, prompt, prompt_bn, options_json, options_bn_json,
                    points, time_limit_sec, active, custom_points_override, extra_json
             FROM quiz_questions WHERE id = ?1 LIMIT 1`
          )
          .bind(docId)
          .first();
        return row ? mapPublicQuizChallengeRow(row) : null;

      case 'quiz_questions':
        row = await this.db
          .prepare('SELECT id, points, custom_points_override, answer_key FROM quiz_questions WHERE id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapSecretQuizQuestionRow(row) : null;

      case 'quiz_attempts': {
        row = await this.db
          .prepare('SELECT * FROM quiz_attempts WHERE attempt_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapQuizAttemptRow(row) : null;
      }

      case 'daily_checkins': {
        row = await this.db
          .prepare('SELECT * FROM daily_checkins WHERE checkin_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapCheckinRow(row) : null;
      }

      case 'ad_reward_records':
        row = await this.db
          .prepare('SELECT * FROM ad_reward_records WHERE record_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapAdRecordRow(row) : null;

      case 'referrals':
        row = await this.db
          .prepare('SELECT * FROM referrals WHERE referred_uid = ?1 OR referral_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapReferralRow(row) : null;

      case 'social_video_submissions':
        row = await this.db
          .prepare('SELECT * FROM social_video_submissions WHERE submission_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapSocialSubmissionRow(row) : null;

      case 'tvChannels':
      case 'tv_channels':
        row = await this.db.prepare('SELECT * FROM tv_channels WHERE id = ?1 LIMIT 1').bind(docId).first();
        return row ? mapTvChannelRow(row) : null;

      case 'tvCategories':
      case 'tv_categories':
        row = await this.db.prepare('SELECT * FROM tv_categories WHERE id = ?1 LIMIT 1').bind(docId).first();
        return row ? mapTvCategoryRow(row) : null;

      case 'tvAdvertisements':
      case 'tv_advertisements':
        row = await this.db
          .prepare('SELECT * FROM tv_advertisements WHERE placement_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapTvAdRow(row) : null;

      case 'tvSettings':
      case 'tv_settings':
        row = await this.db.prepare('SELECT * FROM tv_settings WHERE key = ?1 LIMIT 1').bind(docId).first();
        return row ? parseJsonObject(row.settings_json) : null;

      case 'tvViewingSessions':
      case 'tv_viewing_sessions':
        row = await this.db
          .prepare('SELECT * FROM tv_viewing_sessions WHERE session_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapTvSessionRow(row) : null;

      case 'tvUserProgress':
      case 'tv_user_progress':
        row = await this.db
          .prepare('SELECT * FROM tv_user_progress WHERE uid = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapTvUserProgressRow(row) : null;

      case 'recharge_requests':
        row = await this.db
          .prepare('SELECT * FROM recharge_requests WHERE request_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapRechargeRow(row) : null;

      case 'withdrawal_requests':
        row = await this.db
          .prepare('SELECT * FROM withdrawal_requests WHERE withdrawal_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapWithdrawalRow(row) : null;

      case 'video_campaigns':
        row = await this.db
          .prepare('SELECT * FROM video_campaigns WHERE id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapVideoCampaignRow(row) : null;

      case 'leaderboards':
        row = await this.db
          .prepare('SELECT * FROM leaderboards WHERE period = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row
          ? {
              period: String(row.period || docId),
              entries: parseJsonArray(row.entries_json),
              updatedAt: String(row.updated_at || ''),
            }
          : null;

      case 'fraud_alerts':
        row = await this.db
          .prepare('SELECT * FROM fraud_alerts WHERE alert_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapFraudAlertRow(row) : null;

      case 'notifications':
        row = await this.db
          .prepare('SELECT * FROM notifications WHERE notification_id = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? mapNotificationRow(row) : null;

      case 'app_settings':
        row = await this.db
          .prepare('SELECT * FROM app_settings WHERE key = ?1 LIMIT 1')
          .bind(docId)
          .first();
        return row ? parseJsonObject(row.settings_json) : null;

      default:
        throw new Error(`UNSUPPORTED_D1_COLLECTION: ${collection}`);
    }
  }

  async setDoc(collection: string, docId: string, data: Record<string, unknown>): Promise<void> {
    await this.buildUpsertStatement({ collection, docId, data }).run();
  }

  async deleteDoc(collection: string, docId: string): Promise<void> {
    switch (collection) {
      case 'quiz_challenges':
      case 'quiz_questions':
        await this.db.prepare('DELETE FROM quiz_questions WHERE id = ?1').bind(docId).run();
        return;
      case 'tvChannels':
      case 'tv_channels':
        await this.db.prepare('DELETE FROM tv_channels WHERE id = ?1').bind(docId).run();
        return;
      case 'quiz_categories':
        await this.db.prepare('DELETE FROM quiz_categories WHERE id = ?1').bind(docId).run();
        return;
      case 'video_campaigns':
        await this.db.prepare('DELETE FROM video_campaigns WHERE id = ?1').bind(docId).run();
        return;
      default:
        throw new Error(`UNSUPPORTED_D1_DELETE: ${collection}`);
    }
  }

  async queryByUser(
    collectionId: string,
    fieldPath: string,
    uid: string,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    const safeLimit = Math.max(1, Math.min(500, Math.trunc(limitCount)));
    switch (collectionId) {
      case 'wallet_transactions': {
        const res = await this.db
          .prepare('SELECT * FROM wallet_transactions WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapTransactionRow);
      }
      case 'quiz_attempts': {
        const res = await this.db
          .prepare('SELECT * FROM quiz_attempts WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapQuizAttemptRow);
      }
      case 'daily_checkins': {
        const res = await this.db
          .prepare('SELECT * FROM daily_checkins WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapCheckinRow);
      }
      case 'ad_reward_records': {
        const res = await this.db
          .prepare('SELECT * FROM ad_reward_records WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapAdRecordRow);
      }
      case 'referrals': {
        const sql =
          fieldPath === 'referrerUid'
            ? 'SELECT * FROM referrals WHERE referrer_uid = ?1 ORDER BY created_at DESC LIMIT ?2'
            : 'SELECT * FROM referrals WHERE referred_uid = ?1 ORDER BY created_at DESC LIMIT ?2';
        const res = await this.db.prepare(sql).bind(uid, safeLimit).all();
        return (res.results || []).map(mapReferralRow);
      }
      case 'social_video_submissions': {
        const res = await this.db
          .prepare('SELECT * FROM social_video_submissions WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapSocialSubmissionRow);
      }
      case 'social_view_snapshots': {
        const res = await this.db
          .prepare('SELECT * FROM social_view_snapshots WHERE uid = ?1 ORDER BY verified_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapSocialSnapshotRow);
      }
      case 'social_reward_records': {
        const res = await this.db
          .prepare('SELECT * FROM social_reward_records WHERE uid = ?1 ORDER BY verified_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapSocialRewardRow);
      }
      case 'recharge_requests': {
        const res = await this.db
          .prepare('SELECT * FROM recharge_requests WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapRechargeRow);
      }
      case 'withdrawal_requests': {
        const res = await this.db
          .prepare('SELECT * FROM withdrawal_requests WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapWithdrawalRow);
      }
      case 'notifications': {
        const res = await this.db
          .prepare('SELECT * FROM notifications WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapNotificationRow);
      }
      case 'tvViewingSessions':
      case 'tv_viewing_sessions': {
        const res = await this.db
          .prepare('SELECT * FROM tv_viewing_sessions WHERE uid = ?1 ORDER BY started_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapTvSessionRow);
      }
      case 'tvRewardLedger':
      case 'tv_reward_ledger': {
        const res = await this.db
          .prepare('SELECT * FROM tv_reward_ledger WHERE uid = ?1 ORDER BY created_at DESC LIMIT ?2')
          .bind(uid, safeLimit)
          .all();
        return (res.results || []).map(mapTvRewardLedgerRow);
      }
      default:
        throw new Error(`UNSUPPORTED_D1_QUERY_BY_USER: ${collectionId}`);
    }
  }

  async queryByField(
    collectionId: string,
    fieldPath: string,
    value: string | boolean | number,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    const safeLimit = Math.max(1, Math.min(500, Math.trunc(limitCount)));
    if (collectionId === 'users' && fieldPath === 'referralCode') {
      const res = await this.db
        .prepare('SELECT * FROM users WHERE referral_code = ?1 LIMIT ?2')
        .bind(String(value), safeLimit)
        .all();
      return (res.results || []).map(mapUserRow);
    }
    if (collectionId === 'quiz_categories' && fieldPath === 'active') {
      const res = await this.db
        .prepare('SELECT * FROM quiz_categories WHERE active = ?1 ORDER BY sort_order ASC LIMIT ?2')
        .bind(value ? 1 : 0, safeLimit)
        .all();
      return (res.results || []).map(mapQuizCategoryRow);
    }
    if (collectionId === 'quiz_challenges' && fieldPath === 'active') {
      const res = await this.db
        .prepare(
          `SELECT id, category_id, difficulty, prompt, prompt_bn, options_json, options_bn_json,
                  points, time_limit_sec, active, custom_points_override, extra_json
           FROM quiz_questions WHERE active = ?1 LIMIT ?2`
        )
        .bind(value ? 1 : 0, safeLimit)
        .all();
      return (res.results || []).map(mapPublicQuizChallengeRow);
    }
    if (collectionId === 'video_campaigns' && fieldPath === 'active') {
      const res = await this.db
        .prepare('SELECT * FROM video_campaigns WHERE active = ?1 LIMIT ?2')
        .bind(value ? 1 : 0, safeLimit)
        .all();
      return (res.results || []).map(mapVideoCampaignRow);
    }
    throw new Error(`UNSUPPORTED_D1_QUERY_BY_FIELD: ${collectionId}.${fieldPath}`);
  }

  async queryActive(collectionId: string, limitCount = 30): Promise<Array<Record<string, unknown>>> {
    return this.queryByField(collectionId, 'active', true, limitCount);
  }

  async listCollection(collectionId: string, limitCount = 100): Promise<Array<Record<string, unknown>>> {
    const safeLimit = Math.max(1, Math.min(500, Math.trunc(limitCount)));
    switch (collectionId) {
      case 'users': {
        const res = await this.db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT ?1').bind(safeLimit).all();
        return (res.results || []).map(mapUserRow);
      }
      case 'wallets': {
        const res = await this.db
          .prepare('SELECT * FROM wallets ORDER BY updated_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapWalletRow);
      }
      case 'admin_audit_logs': {
        const res = await this.db
          .prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapAuditLogRow);
      }
      case 'wallet_transactions': {
        const res = await this.db
          .prepare('SELECT * FROM wallet_transactions ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapTransactionRow);
      }
      case 'quiz_attempts': {
        const res = await this.db
          .prepare('SELECT * FROM quiz_attempts ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapQuizAttemptRow);
      }
      case 'ad_reward_records': {
        const res = await this.db
          .prepare('SELECT * FROM ad_reward_records ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapAdRecordRow);
      }
      case 'referrals': {
        const res = await this.db
          .prepare('SELECT * FROM referrals ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapReferralRow);
      }
      case 'social_video_submissions': {
        const res = await this.db
          .prepare('SELECT * FROM social_video_submissions ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapSocialSubmissionRow);
      }
      case 'social_view_snapshots': {
        const res = await this.db
          .prepare('SELECT * FROM social_view_snapshots ORDER BY verified_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapSocialSnapshotRow);
      }
      case 'recharge_requests': {
        const res = await this.db
          .prepare('SELECT * FROM recharge_requests ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapRechargeRow);
      }
      case 'withdrawal_requests': {
        const res = await this.db
          .prepare('SELECT * FROM withdrawal_requests ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapWithdrawalRow);
      }
      case 'reward_campaigns': {
        const res = await this.db
          .prepare('SELECT * FROM reward_campaigns ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map((row) => ({
          ...parseJsonObject(row.config_json),
          campaignId: String(row.campaign_id || ''),
          name: String(row.name || ''),
          type: String(row.type || ''),
          status: String(row.status || 'active'),
        }));
      }
      case 'fraud_alerts': {
        const res = await this.db
          .prepare('SELECT * FROM fraud_alerts ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapFraudAlertRow);
      }
      case 'tvChannels':
      case 'tv_channels': {
        const res = await this.db
          .prepare('SELECT * FROM tv_channels ORDER BY sort_order ASC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapTvChannelRow);
      }
      case 'tvCategories':
      case 'tv_categories': {
        const res = await this.db
          .prepare('SELECT * FROM tv_categories ORDER BY sort_order ASC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapTvCategoryRow);
      }
      case 'tvAdvertisements':
      case 'tv_advertisements': {
        const res = await this.db
          .prepare('SELECT * FROM tv_advertisements ORDER BY display_priority ASC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapTvAdRow);
      }
      case 'tvRewardLedger':
      case 'tv_reward_ledger': {
        const res = await this.db
          .prepare('SELECT * FROM tv_reward_ledger ORDER BY created_at DESC LIMIT ?1')
          .bind(safeLimit)
          .all();
        return (res.results || []).map(mapTvRewardLedgerRow);
      }
      default:
        throw new Error(`UNSUPPORTED_D1_LIST: ${collectionId}`);
    }
  }

  async queryPaginatedDesc(
    collectionId: string,
    _orderField: string,
    limitCount: number,
    cursorValue?: string
  ): Promise<Array<Record<string, unknown>>> {
    const safeLimit = Math.max(1, Math.min(500, Math.trunc(limitCount)));
    switch (collectionId) {
      case 'social_video_submissions': {
        const res = cursorValue
          ? await this.db
              .prepare(
                'SELECT * FROM social_video_submissions WHERE created_at < ?1 ORDER BY created_at DESC LIMIT ?2'
              )
              .bind(cursorValue, safeLimit)
              .all()
          : await this.db
              .prepare('SELECT * FROM social_video_submissions ORDER BY created_at DESC LIMIT ?1')
              .bind(safeLimit)
              .all();
        return (res.results || []).map(mapSocialSubmissionRow);
      }
      case 'admin_audit_logs': {
        const res = cursorValue
          ? await this.db
              .prepare('SELECT * FROM admin_audit_logs WHERE created_at < ?1 ORDER BY created_at DESC LIMIT ?2')
              .bind(cursorValue, safeLimit)
              .all()
          : await this.db
              .prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?1')
              .bind(safeLimit)
              .all();
        return (res.results || []).map(mapAuditLogRow);
      }
      case 'notifications': {
        const res = cursorValue
          ? await this.db
              .prepare('SELECT * FROM notifications WHERE created_at < ?1 ORDER BY created_at DESC LIMIT ?2')
              .bind(cursorValue, safeLimit)
              .all()
          : await this.db
              .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?1')
              .bind(safeLimit)
              .all();
        return (res.results || []).map(mapNotificationRow);
      }
      case 'tvPlaybackEvents':
      case 'tv_playback_events': {
        const res = cursorValue
          ? await this.db
              .prepare('SELECT * FROM tv_playback_events WHERE created_at < ?1 ORDER BY created_at DESC LIMIT ?2')
              .bind(cursorValue, safeLimit)
              .all()
          : await this.db
              .prepare('SELECT * FROM tv_playback_events ORDER BY created_at DESC LIMIT ?1')
              .bind(safeLimit)
              .all();
        return (res.results || []).map(mapTvPlaybackEventRow);
      }
      case 'tvViewingSessions':
      case 'tv_viewing_sessions': {
        const res = cursorValue
          ? await this.db
              .prepare('SELECT * FROM tv_viewing_sessions WHERE started_at < ?1 ORDER BY started_at DESC LIMIT ?2')
              .bind(cursorValue, safeLimit)
              .all()
          : await this.db
              .prepare('SELECT * FROM tv_viewing_sessions ORDER BY started_at DESC LIMIT ?1')
              .bind(safeLimit)
              .all();
        return (res.results || []).map(mapTvSessionRow);
      }
      case 'tvRewardLedger':
      case 'tv_reward_ledger': {
        const res = cursorValue
          ? await this.db
              .prepare('SELECT * FROM tv_reward_ledger WHERE created_at < ?1 ORDER BY created_at DESC LIMIT ?2')
              .bind(cursorValue, safeLimit)
              .all()
          : await this.db
              .prepare('SELECT * FROM tv_reward_ledger ORDER BY created_at DESC LIMIT ?1')
              .bind(safeLimit)
              .all();
        return (res.results || []).map(mapTvRewardLedgerRow);
      }
      default:
        throw new Error(`UNSUPPORTED_D1_PAGINATED: ${collectionId}`);
    }
  }

  async commitAtomic(writes: AtomicWrite[]): Promise<void> {
    if (writes.length === 0) return;
    const statements = writes.map((w) => this.buildUpsertStatement(w));
    try {
      await this.db.batch(statements);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new Error('ALREADY_EXISTS');
      }
      if (isCheckConstraintError(err)) {
        throw new Error('INSUFFICIENT_POINTS');
      }
      throw err;
    }
  }

  /**
   * Executes every wallet change inside ONE db.batch():
   * 1. Extra feature writes (checkins, quiz attempts, redemptions, etc.)
   * 2. Ensure wallet row exists (INSERT OR IGNORE)
   * 3. Insert wallet_transactions ledger row (UNIQUE idempotency_key)
   * 4. Conditional UPDATE on wallets enforcing >= 0 balances (rolls back entire batch if negative)
   */
  async applyWalletChangeBatch(params: WalletChangeBatchParams): Promise<Record<string, unknown>> {
    const { uid, transaction, walletDeltas, extraWrites = [] } = params;
    const statements: D1PreparedStatement[] = [];

    for (const w of extraWrites) {
      statements.push(this.buildUpsertStatement(w));
    }

    // Ensure wallet row exists atomically inside the same batch
    statements.push(
      this.db
        .prepare(
          `INSERT OR IGNORE INTO wallets (
            uid, available_points, pending_points, redeemed_points,
            lifetime_earned_points, qualifying_earned_points, today_earned_points,
            last_earned_date, rewarded_videos_today, rewarded_video_date, precision_version, updated_at
          ) VALUES (?1, 0, 0, 0, 0, 0, 0, ?2, 0, ?2, 2, ?3)`
        )
        .bind(uid, walletDeltas.dhakaToday, walletDeltas.updatedAt)
    );

    // Insert immutable ledger entry
    statements.push(
      this.db
        .prepare(
          `INSERT INTO wallet_transactions (
            transaction_id, uid, type, points, status, source, reference_id,
            idempotency_key, description, description_bn, metadata_json, local_date, created_at
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
        )
        .bind(
          transaction.transactionId,
          uid,
          transaction.type,
          Math.trunc(transaction.points_x100000),
          transaction.status,
          transaction.source,
          transaction.referenceId,
          transaction.idempotencyKey,
          transaction.description,
          transaction.descriptionBn,
          JSON.stringify(transaction.metadata || {}),
          transaction.localDate,
          transaction.createdAt
        )
    );

    // Conditional UPDATE guarded by CASE + CHECK (>= 0) so SQLite rolls back the entire batch if negative
    const walletUpdateIndex = statements.length;
    statements.push(
      this.db
        .prepare(
          `UPDATE wallets
           SET
             available_points = CASE WHEN (available_points + ?1) >= 0 THEN (available_points + ?1) ELSE -1 END,
             pending_points = CASE WHEN (pending_points + ?2) >= 0 THEN (pending_points + ?2) ELSE -1 END,
             redeemed_points = CASE WHEN (redeemed_points + ?3) >= 0 THEN (redeemed_points + ?3) ELSE -1 END,
             lifetime_earned_points = lifetime_earned_points + ?4,
             qualifying_earned_points = qualifying_earned_points + ?5,
             today_earned_points = CASE WHEN last_earned_date = ?6 THEN today_earned_points + ?7 ELSE ?7 END,
             last_earned_date = ?6,
             rewarded_videos_today = CASE WHEN rewarded_video_date = ?6 THEN rewarded_videos_today + ?8 ELSE ?8 END,
             rewarded_video_date = ?6,
             precision_version = 2,
             updated_at = ?9
           WHERE uid = ?10`
        )
        .bind(
          Math.trunc(walletDeltas.availableDelta_x100000),
          Math.trunc(walletDeltas.pendingDelta_x100000),
          Math.trunc(walletDeltas.redeemedDelta_x100000),
          Math.trunc(walletDeltas.lifetimeDelta_x100000),
          Math.trunc(walletDeltas.qualifyingDelta_x100000),
          walletDeltas.dhakaToday,
          Math.trunc(walletDeltas.todayDelta_x100000),
          Math.trunc(walletDeltas.adCountIncrement),
          walletDeltas.updatedAt,
          uid
        )
    );

    let results: D1Result[];
    try {
      results = await this.db.batch(statements);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new Error('ALREADY_EXISTS');
      }
      if (isCheckConstraintError(err)) {
        throw new Error('INSUFFICIENT_POINTS');
      }
      throw err;
    }

    const updateRes = results[walletUpdateIndex];
    const changed = Number(updateRes?.meta?.changes ?? 0);
    if (changed !== 1) {
      throw new Error('INSUFFICIENT_POINTS');
    }

    const updatedWallet = await this.getDoc('wallets', uid);
    if (!updatedWallet) {
      throw new Error('WALLET_NOT_FOUND_AFTER_BATCH');
    }
    return updatedWallet;
  }

  /**
   * Direct D1 query helpers for user/public reads & notification updates.
   */
  async markNotificationRead(uid: string, notificationId: string): Promise<boolean> {
    const res = await this.db
      .prepare('UPDATE notifications SET read = 1 WHERE notification_id = ?1 AND uid = ?2')
      .bind(notificationId, uid)
      .run();
    return Number(res.meta?.changes ?? 0) > 0;
  }

  async updateUserProfile(
    uid: string,
    updates: {
      displayName?: string;
      phone?: string;
      country?: string;
      language?: 'en' | 'bn';
    }
  ): Promise<Record<string, unknown> | null> {
    const existing = await this.getDoc('users', uid);
    if (!existing) return null;
    const nowIso = new Date().toISOString();
    const next = {
      ...existing,
      displayName: updates.displayName !== undefined ? String(updates.displayName).trim().slice(0, 80) : existing.displayName,
      phone: updates.phone !== undefined ? String(updates.phone).trim().slice(0, 32) : existing.phone,
      country: updates.country !== undefined ? String(updates.country).trim().slice(0, 64) : existing.country,
      language: updates.language === 'bn' ? 'bn' : updates.language === 'en' ? 'en' : existing.language,
      updatedAt: nowIso,
    };
    await this.setDoc('users', uid, next);
    return next;
  }
}
