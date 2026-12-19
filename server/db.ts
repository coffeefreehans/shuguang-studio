import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type {
  AccountProfile,
  Note,
  PerformanceRecord,
  PublishPackage,
} from "../src/domain/types";
import type {
  InspirationSampleNote,
  InspirationSourceKind,
  InspirationTopic,
} from "../src/domain/inspiration";

// node:sqlite 为 Node 22.5+ 新内置模块，Vite 5 内置清单未收录；
// 经 createRequire 在运行时加载，保证 tsx / vitest / node 三种环境一致可用
type SqliteDatabase = import("node:sqlite").DatabaseSync;
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
  DatabaseSync: new (
    location: string,
    options?: import("node:sqlite").DatabaseSyncOptions,
  ) => SqliteDatabase;
};

const DB_PATH =
  process.env.REDNOTE_DB_PATH || path.join(process.cwd(), "data", "rednote.db");

export interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  salt: string;
  plan: string;
  generate_count: number;
  quota_override?: number | null;
  created_at: number;
}

export interface SessionRow {
  token: string;
  user_id: number;
  expires_at: number;
}

export interface SubscriptionRow {
  id: number;
  user_id: number;
  plan: string;
  status: string;
  started_at: number;
  expires_at: number;
}

export interface OrderRow {
  id: string;
  user_id: number;
  plan: string;
  amount: number;
  currency: string;
  status: string;
  channel?: string;
  trade_no?: string | null;
  expire_at?: number | null;
  created_at: number;
  paid_at: number | null;
}

/** 数据库中的小红书热门笔记记录。 */
export interface HotPostRow {
  /** 小红书笔记 ID。 */
  noteId: string;
  /** 本站监测分类。 */
  category: string;
  /** 笔记标题。 */
  title: string;
  /** 作者 ID。 */
  authorId: string;
  /** 作者昵称。 */
  authorName: string;
  /** 作者头像地址。 */
  authorAvatar: string;
  /** 笔记封面地址。 */
  coverUrl: string;
  /** 笔记内容类型。 */
  noteType: string;
  /** 点赞总数。 */
  likeCount: number;
  /** 收藏总数。 */
  favoriteCount: number;
  /** 评论总数。 */
  commentCount: number;
  /** 分享总数。 */
  shareCount: number;
  /** 访问详情页所需的临时令牌。 */
  xsecToken: string;
  /** 小红书原文地址。 */
  sourceUrl: string;
  /** 本站计算的综合热度分。 */
  heatScore: number;
  /** 首次采集时间。 */
  firstSeenAt: number;
  /** 最近采集时间。 */
  lastSeenAt: number;
}

/** 热门笔记某一时刻的互动数据快照。 */
export interface HotPostSnapshotRow {
  /** 快照主键。 */
  id: number;
  /** 小红书笔记 ID。 */
  noteId: string;
  /** 本站监测分类。 */
  category: string;
  /** 快照时的点赞数。 */
  likeCount: number;
  /** 快照时的收藏数。 */
  favoriteCount: number;
  /** 快照时的评论数。 */
  commentCount: number;
  /** 快照时的分享数。 */
  shareCount: number;
  /** 快照时的综合热度分。 */
  heatScore: number;
  /** 快照采集时间。 */
  capturedAt: number;
}

/** 一次自动采集任务记录。 */
export interface CollectionRunRow {
  /** 任务主键。 */
  id: number;
  /** 任务状态。 */
  status: string;
  /** 采集到的笔记数量。 */
  itemCount: number;
  /** 任务错误信息。 */
  errorMessage: string;
  /** 任务开始时间。 */
  startedAt: number;
  /** 任务结束时间。 */
  finishedAt: number | null;
}

let db: SqliteDatabase | null = null;

export function getDb(): SqliteDatabase {
  if (!db) {
    const dir = path.dirname(DB_PATH);
    mkdirSync(dir, { recursive: true });
    db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        plan TEXT NOT NULL DEFAULT 'free',
        generate_count INTEGER NOT NULL DEFAULT 0,
        quota_override INTEGER DEFAULT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        plan TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        started_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        plan TEXT NOT NULL,
        amount INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'CNY',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at INTEGER NOT NULL,
        paid_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS teams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        owner_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS team_members (
        team_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        created_at INTEGER NOT NULL,
        PRIMARY KEY (team_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS team_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id INTEGER NOT NULL,
        author_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        track TEXT NOT NULL DEFAULT '',
        goal TEXT NOT NULL DEFAULT '',
        cover_text TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS hotPosts (
        noteId TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        authorId TEXT NOT NULL DEFAULT '',
        authorName TEXT NOT NULL DEFAULT '',
        authorAvatar TEXT NOT NULL DEFAULT '',
        coverUrl TEXT NOT NULL DEFAULT '',
        noteType TEXT NOT NULL DEFAULT 'normal',
        likeCount INTEGER NOT NULL DEFAULT 0,
        favoriteCount INTEGER NOT NULL DEFAULT 0,
        commentCount INTEGER NOT NULL DEFAULT 0,
        shareCount INTEGER NOT NULL DEFAULT 0,
        xsecToken TEXT NOT NULL DEFAULT '',
        sourceUrl TEXT NOT NULL,
        heatScore REAL NOT NULL DEFAULT 0,
        firstSeenAt INTEGER NOT NULL,
        lastSeenAt INTEGER NOT NULL,
        PRIMARY KEY (noteId, category)
      );
      CREATE TABLE IF NOT EXISTS hotPostSnapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        noteId TEXT NOT NULL,
        category TEXT NOT NULL,
        likeCount INTEGER NOT NULL DEFAULT 0,
        favoriteCount INTEGER NOT NULL DEFAULT 0,
        commentCount INTEGER NOT NULL DEFAULT 0,
        shareCount INTEGER NOT NULL DEFAULT 0,
        heatScore REAL NOT NULL DEFAULT 0,
        capturedAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idxHotPostsCategoryScore
        ON hotPosts (category, heatScore DESC);
      CREATE INDEX IF NOT EXISTS idxHotPostSnapshotsLookup
        ON hotPostSnapshots (noteId, category, capturedAt DESC);
      CREATE TABLE IF NOT EXISTS collectionRuns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        status TEXT NOT NULL,
        itemCount INTEGER NOT NULL DEFAULT 0,
        errorMessage TEXT NOT NULL DEFAULT '',
        startedAt INTEGER NOT NULL,
        finishedAt INTEGER
      );
      CREATE TABLE IF NOT EXISTS password_resets (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS verification_codes (
        email TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'reset',
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS user_profiles (
        id TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        account_name TEXT NOT NULL,
        account_position TEXT NOT NULL DEFAULT '',
        target_audience TEXT NOT NULL DEFAULT '',
        content_track TEXT NOT NULL DEFAULT '美妆个护',
        product_name TEXT NOT NULL DEFAULT '',
        product_selling_points TEXT NOT NULL DEFAULT '',
        writing_style TEXT NOT NULL DEFAULT '素人分享',
        conversion_goal TEXT NOT NULL DEFAULT '种草',
        memory_json TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, id)
      );
      CREATE TABLE IF NOT EXISTS user_notes (
        id TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        track TEXT NOT NULL DEFAULT '',
        goal TEXT NOT NULL DEFAULT '',
        topic_title TEXT NOT NULL DEFAULT '',
        selected_title TEXT NOT NULL DEFAULT '',
        body_text TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        labels_json TEXT NOT NULL DEFAULT '[]',
        cover_text TEXT NOT NULL DEFAULT '',
        comment_guide TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'draft',
        case_id TEXT NOT NULL DEFAULT '',
        account_id TEXT NOT NULL DEFAULT '',
        cover_thumb TEXT NOT NULL DEFAULT '',
        layout_thumbs_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, id)
      );
      CREATE TABLE IF NOT EXISTS user_packages (
        note_id TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        mode TEXT NOT NULL DEFAULT '',
        scheduled_at TEXT,
        published_at INTEGER,
        publish_link TEXT NOT NULL DEFAULT '',
        checklist_json TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, note_id)
      );
      CREATE TABLE IF NOT EXISTS user_records (
        id TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        note_id TEXT NOT NULL,
        view_count INTEGER NOT NULL DEFAULT 0,
        like_count INTEGER NOT NULL DEFAULT 0,
        favorite_count INTEGER NOT NULL DEFAULT 0,
        comment_count INTEGER NOT NULL DEFAULT 0,
        share_count INTEGER NOT NULL DEFAULT 0,
        follower_growth INTEGER NOT NULL DEFAULT 0,
        note_text TEXT NOT NULL DEFAULT '',
        recorded_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, id)
      );
    `);
    // 兼容旧数据库结构平滑升级
    try { db.exec("ALTER TABLE orders ADD COLUMN channel TEXT NOT NULL DEFAULT 'mock';"); } catch {}
    try { db.exec("ALTER TABLE orders ADD COLUMN trade_no TEXT;"); } catch {}
    try { db.exec("ALTER TABLE orders ADD COLUMN expire_at INTEGER;"); } catch {}
    try { db.exec("ALTER TABLE user_notes ADD COLUMN cover_thumb TEXT NOT NULL DEFAULT '';"); } catch {}
    try { db.exec("ALTER TABLE user_notes ADD COLUMN layout_thumbs_json TEXT NOT NULL DEFAULT '[]';"); } catch {}
    try { db.exec("ALTER TABLE user_packages ADD COLUMN mode TEXT NOT NULL DEFAULT '';"); } catch {}
    try { db.exec("ALTER TABLE users ADD COLUMN quota_override INTEGER DEFAULT NULL;"); } catch {}
    try { db.exec("ALTER TABLE verification_codes ADD COLUMN type TEXT NOT NULL DEFAULT 'reset';"); } catch {}
    db.exec(`
      CREATE TABLE IF NOT EXISTS model_apis (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        base_url TEXT NOT NULL,
        api_key TEXT NOT NULL DEFAULT '',
        models_json TEXT NOT NULL DEFAULT '[]',
        enabled INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'unknown',
        fail_count INTEGER NOT NULL DEFAULT 0,
        last_checked INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS creator_inspirations (
        user_id INTEGER NOT NULL,
        id TEXT NOT NULL,
        category TEXT NOT NULL,
        official_tag TEXT NOT NULL,
        buff TEXT NOT NULL DEFAULT '',
        heat_index INTEGER NOT NULL DEFAULT 80,
        title_candidates_json TEXT NOT NULL DEFAULT '[]',
        angle TEXT NOT NULL DEFAULT '',
        why_hot TEXT NOT NULL DEFAULT '',
        recommended_tags_json TEXT NOT NULL DEFAULT '[]',
        goal TEXT NOT NULL DEFAULT '经验分享',
        source_kind TEXT NOT NULL DEFAULT 'topic',
        join_num INTEGER NOT NULL DEFAULT 0,
        view_num INTEGER NOT NULL DEFAULT 0,
        source_url TEXT NOT NULL DEFAULT '',
        start_time INTEGER NOT NULL DEFAULT 0,
        end_time INTEGER NOT NULL DEFAULT 0,
        sample_notes_json TEXT NOT NULL DEFAULT '[]',
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, id)
      );
      CREATE INDEX IF NOT EXISTS idxCreatorInspirationsUserOrder
        ON creator_inspirations (user_id, sort_order ASC, heat_index DESC);
    `);
  }
  return db;
}

export function createUser(
  email: string,
  hash: string,
  salt: string,
): UserRow {
  const now = Date.now();
  const res = getDb()
    .prepare(
      "INSERT INTO users (email, password_hash, salt, plan, generate_count, created_at) VALUES (?, ?, ?, 'free', 0, ?)",
    )
    .run(email, hash, salt, now);
  const row = getDb()
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(res.lastInsertRowid) as unknown as UserRow;
  return row;
}

export function findUserByEmail(email: string): UserRow | undefined {
  return getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email) as unknown as UserRow | undefined;
}

export function findUserById(id: number): UserRow | undefined {
  return getDb()
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(id) as unknown as UserRow | undefined;
}

export function updateUserPassword(
  id: number,
  hash: string,
  salt: string,
): void {
  getDb()
    .prepare("UPDATE users SET password_hash = ?, salt = ? WHERE id = ?")
    .run(hash, salt, id);
}

export function createPasswordReset(
  token: string,
  userId: number,
  expiresAt: number,
): void {
  getDb()
    .prepare(
      "INSERT OR REPLACE INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)",
    )
    .run(token, userId, expiresAt);
}

export function findPasswordReset(
  token: string,
): { token: string; user_id: number; expires_at: number } | undefined {
  return getDb()
    .prepare("SELECT * FROM password_resets WHERE token = ?")
    .get(token) as unknown as
    | { token: string; user_id: number; expires_at: number }
    | undefined;
}

export function deletePasswordReset(token: string): void {
  getDb().prepare("DELETE FROM password_resets WHERE token = ?").run(token);
}

export type VerificationCodeType = "reset" | "register";

export interface VerificationCodeRow {
  email: string;
  code: string;
  type: VerificationCodeType;
  expires_at: number;
  created_at: number;
}

export function saveVerificationCode(
  email: string,
  code: string,
  expiresAt: number,
  type: VerificationCodeType = "reset",
): void {
  getDb()
    .prepare(
      "INSERT OR REPLACE INTO verification_codes (email, code, type, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(email.toLowerCase(), code, type, expiresAt, Date.now());
}

export function findVerificationCode(
  email: string,
): VerificationCodeRow | undefined {
  return getDb()
    .prepare("SELECT * FROM verification_codes WHERE email = ?")
    .get(email.toLowerCase()) as unknown as VerificationCodeRow | undefined;
}

export function deleteVerificationCode(email: string): void {
  getDb()
    .prepare("DELETE FROM verification_codes WHERE email = ?")
    .run(email.toLowerCase());
}

export function setUserPlan(id: number, plan: string): void {
  getDb().prepare("UPDATE users SET plan = ? WHERE id = ?").run(plan, id);
}

export function incrementGenerateCount(id: number, amount: number = 1): void {
  getDb()
    .prepare("UPDATE users SET generate_count = ROUND(generate_count + ?, 1) WHERE id = ?")
    .run(amount, id);
}

export function createSession(token: string, userId: number, expiresAt: number): void {
  getDb()
    .prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    .run(token, userId, expiresAt);
}

export function findSession(token: string): SessionRow | undefined {
  return getDb()
    .prepare("SELECT * FROM sessions WHERE token = ?")
    .get(token) as unknown as SessionRow | undefined;
}

export function deleteSession(token: string): void {
  getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

// ---- 订阅 ----

export function createSubscription(
  userId: number,
  plan: string,
  expiresAt: number,
): SubscriptionRow {
  const now = Date.now();
  const res = getDb()
    .prepare(
      "INSERT INTO subscriptions (user_id, plan, status, started_at, expires_at) VALUES (?, ?, 'active', ?, ?)",
    )
    .run(userId, plan, now, expiresAt);
  return getDb()
    .prepare("SELECT * FROM subscriptions WHERE id = ?")
    .get(res.lastInsertRowid) as unknown as SubscriptionRow;
}

export function latestActiveSubscription(
  userId: number,
): SubscriptionRow | undefined {
  return getDb()
    .prepare(
      "SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active' ORDER BY expires_at DESC LIMIT 1",
    )
    .get(userId) as unknown as SubscriptionRow | undefined;
}

export function expireSubscription(id: number): void {
  getDb()
    .prepare("UPDATE subscriptions SET status = 'expired' WHERE id = ?")
    .run(id);
}

/** 续费顺延：直接把到期时间推后（保留剩余天数，不重开订阅）。 */
export function extendSubscription(id: number, newExpiresAt: number): void {
  getDb()
    .prepare("UPDATE subscriptions SET expires_at = ? WHERE id = ?")
    .run(newExpiresAt, id);
}

export function setGenerateCount(id: number, count: number): void {
  getDb()
    .prepare("UPDATE users SET generate_count = ? WHERE id = ?")
    .run(count, id);
}

export function setUserQuotaOverride(id: number, quota: number | null): void {
  getDb()
    .prepare("UPDATE users SET quota_override = ? WHERE id = ?")
    .run(quota, id);
}

// ---- 订单 ----

export function createOrder(
  id: string,
  userId: number,
  plan: string,
  amount: number,
  currency: string,
): OrderRow {
  return createOrderWithDetails(id, userId, plan, amount, currency, "mock");
}

export function createOrderWithDetails(
  id: string,
  userId: number,
  plan: string,
  amount: number,
  currency = "CNY",
  channel = "mock",
  expireAt: number = Date.now() + 30 * 60 * 1000,
): OrderRow {
  const now = Date.now();
  getDb()
    .prepare(
      "INSERT INTO orders (id, user_id, plan, amount, currency, status, channel, expire_at, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
    )
    .run(id, userId, plan, amount, currency, channel, expireAt, now);
  return getDb()
    .prepare("SELECT * FROM orders WHERE id = ?")
    .get(id) as unknown as OrderRow;
}

export function findOrder(id: string): OrderRow | undefined {
  return getDb()
    .prepare("SELECT * FROM orders WHERE id = ?")
    .get(id) as unknown as OrderRow | undefined;
}

export function markOrderPaid(id: string): void {
  markOrderPaidWithTradeNo(id);
}

export function markOrderPaidWithTradeNo(id: string, tradeNo?: string): void {
  getDb()
    .prepare(
      "UPDATE orders SET status = 'paid', paid_at = ?, trade_no = COALESCE(?, trade_no) WHERE id = ?",
    )
    .run(Date.now(), tradeNo ?? null, id);
}

export function cancelExpiredOrders(): number {
  const now = Date.now();
  const res = getDb()
    .prepare(
      "UPDATE orders SET status = 'expired' WHERE status = 'pending' AND expire_at IS NOT NULL AND expire_at < ?",
    )
    .run(now);
  return Number(res.changes ?? 0);
}

export function paidOrders(): OrderRow[] {
  return getDb()
    .prepare("SELECT * FROM orders WHERE status = 'paid' ORDER BY paid_at DESC")
    .all() as unknown as OrderRow[];
}

// ---- 用户数据云端持久化与多端同步 ----

export function getUserCloudData(userId: number): {
  profiles: AccountProfile[];
  notes: Note[];
  packages: Record<string, PublishPackage>;
  records: PerformanceRecord[];
} {
  const profileRows = getDb()
    .prepare(
      "SELECT * FROM user_profiles WHERE user_id = ? ORDER BY updated_at ASC",
    )
    .all(userId) as Array<Record<string, unknown>>;
  const profiles: AccountProfile[] = profileRows.map((r) => ({
    id: String(r.id),
    accountName: String(r.account_name ?? ""),
    accountPosition: String(r.account_position ?? ""),
    targetAudience: String(r.target_audience ?? ""),
    contentTrack: String(r.content_track ?? "美妆个护"),
    productName: String(r.product_name ?? ""),
    productSellingPoints: String(r.product_selling_points ?? ""),
    writingStyle: String(r.writing_style ?? "素人分享") as any,
    conversionGoal: String(r.conversion_goal ?? "种草"),
    memory:
      typeof r.memory_json === "string"
        ? JSON.parse(r.memory_json || "[]")
        : [],
  }));

  const noteRows = getDb()
    .prepare(
      "SELECT * FROM user_notes WHERE user_id = ? ORDER BY updated_at DESC",
    )
    .all(userId) as Array<Record<string, unknown>>;
  const notes: Note[] = noteRows.map((r) => ({
    id: String(r.id),
    track: String(r.track ?? ""),
    goal: String(r.goal ?? "") as any,
    topicTitle: String(r.topic_title ?? ""),
    selectedTitle: String(r.selected_title ?? ""),
    bodyText: String(r.body_text ?? ""),
    tags: typeof r.tags_json === "string" ? JSON.parse(r.tags_json || "[]") : [],
    labels:
      typeof r.labels_json === "string" ? JSON.parse(r.labels_json || "[]") : [],
    coverThumb: String(r.cover_thumb ?? "") || undefined,
    layoutThumbs:
      typeof r.layout_thumbs_json === "string"
        ? JSON.parse(r.layout_thumbs_json || "[]")
        : [],
    coverText: String(r.cover_text ?? ""),
    commentGuide: String(r.comment_guide ?? ""),
    status: String(r.status ?? "draft") as any,
    caseId: String(r.case_id ?? ""),
    accountId: String(r.account_id ?? ""),
    createdAt: Number(r.created_at || Date.now()),
    updatedAt: Number(r.updated_at || Date.now()),
  }));

  const packageRows = getDb()
    .prepare("SELECT * FROM user_packages WHERE user_id = ?")
    .all(userId) as Array<Record<string, unknown>>;
  const packages: Record<string, PublishPackage> = {};
  for (const r of packageRows) {
    const mode = String(r.mode ?? "");
    packages[String(r.note_id)] = {
      noteId: String(r.note_id),
      status: r.status === "published" ? "published" : "pending",
      mode: mode === "images" || mode === "text" ? mode : undefined,
      scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
      publishedAt: r.published_at ? Number(r.published_at) : null,
      publishLink: String(r.publish_link ?? ""),
      checklist:
        typeof r.checklist_json === "string"
          ? JSON.parse(r.checklist_json || "[]")
          : [],
    };
  }

  const recordRows = getDb()
    .prepare(
      "SELECT * FROM user_records WHERE user_id = ? ORDER BY recorded_at DESC",
    )
    .all(userId) as Array<Record<string, unknown>>;
  const records: PerformanceRecord[] = recordRows.map((r) => ({
    id: String(r.id),
    noteId: String(r.note_id ?? ""),
    viewCount: Number(r.view_count || 0),
    likeCount: Number(r.like_count || 0),
    favoriteCount: Number(r.favorite_count || 0),
    commentCount: Number(r.comment_count || 0),
    shareCount: Number(r.share_count || 0),
    followerGrowth: Number(r.follower_growth || 0),
    note: String(r.note_text ?? ""),
    recordedAt: Number(r.recorded_at || Date.now()),
  }));

  return { profiles, notes, packages, records };
}

export function saveUserCloudData(
  userId: number,
  data: {
    profiles?: AccountProfile[];
    notes?: Note[];
    packages?: Record<string, PublishPackage>;
    records?: PerformanceRecord[];
  },
): void {
  const database = getDb();
  if (data.profiles && Array.isArray(data.profiles)) {
    const stmt = database.prepare(`
      INSERT INTO user_profiles (
        id, user_id, account_name, account_position, target_audience, content_track,
        product_name, product_selling_points, writing_style, conversion_goal, memory_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, id) DO UPDATE SET
        account_name = excluded.account_name,
        account_position = excluded.account_position,
        target_audience = excluded.target_audience,
        content_track = excluded.content_track,
        product_name = excluded.product_name,
        product_selling_points = excluded.product_selling_points,
        writing_style = excluded.writing_style,
        conversion_goal = excluded.conversion_goal,
        memory_json = excluded.memory_json,
        updated_at = excluded.updated_at
    `);
    for (const p of data.profiles) {
      stmt.run(
        p.id,
        userId,
        p.accountName || "默认账号",
        p.accountPosition || "",
        p.targetAudience || "",
        p.contentTrack || "美妆个护",
        p.productName || "",
        p.productSellingPoints || "",
        p.writingStyle || "素人分享",
        p.conversionGoal || "种草",
        JSON.stringify(p.memory || []),
        Date.now(),
      );
    }
  }

  if (data.notes && Array.isArray(data.notes)) {
    const stmt = database.prepare(`
      INSERT INTO user_notes (
        id, user_id, track, goal, topic_title, selected_title, body_text,
        tags_json, labels_json, cover_text, comment_guide, status, case_id, account_id,
        cover_thumb, layout_thumbs_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, id) DO UPDATE SET
        track = excluded.track,
        goal = excluded.goal,
        topic_title = excluded.topic_title,
        selected_title = excluded.selected_title,
        body_text = excluded.body_text,
        tags_json = excluded.tags_json,
        labels_json = excluded.labels_json,
        cover_text = excluded.cover_text,
        comment_guide = excluded.comment_guide,
        status = excluded.status,
        case_id = excluded.case_id,
        account_id = excluded.account_id,
        cover_thumb = excluded.cover_thumb,
        layout_thumbs_json = excluded.layout_thumbs_json,
        updated_at = excluded.updated_at
    `);
    for (const n of data.notes) {
      stmt.run(
        n.id,
        userId,
        n.track || "",
        n.goal || "",
        n.topicTitle || "",
        n.selectedTitle || "",
        n.bodyText || "",
        JSON.stringify(n.tags || []),
        JSON.stringify(n.labels || []),
        n.coverText || "",
        n.commentGuide || "",
        n.status || "draft",
        n.caseId || "",
        n.accountId || "",
        n.coverThumb || "",
        JSON.stringify(n.layoutThumbs || []),
        n.createdAt || Date.now(),
        n.updatedAt || Date.now(),
      );
    }
  }

  if (data.packages && typeof data.packages === "object") {
    const stmt = database.prepare(`
      INSERT INTO user_packages (
        note_id, user_id, status, mode, scheduled_at, published_at, publish_link, checklist_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, note_id) DO UPDATE SET
        status = excluded.status,
        mode = excluded.mode,
        scheduled_at = excluded.scheduled_at,
        published_at = excluded.published_at,
        publish_link = excluded.publish_link,
        checklist_json = excluded.checklist_json,
        updated_at = excluded.updated_at
    `);
    for (const pkg of Object.values(data.packages)) {
      if (!pkg || !pkg.noteId) continue;
      stmt.run(
        pkg.noteId,
        userId,
        pkg.status || "pending",
        pkg.mode === "images" || pkg.mode === "text" ? pkg.mode : "",
        pkg.scheduledAt || null,
        pkg.publishedAt || null,
        pkg.publishLink || "",
        JSON.stringify(pkg.checklist || []),
        Date.now(),
      );
    }
  }

  if (data.records && Array.isArray(data.records)) {
    const stmt = database.prepare(`
      INSERT INTO user_records (
        id, user_id, note_id, view_count, like_count, favorite_count,
        comment_count, share_count, follower_growth, note_text, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, id) DO UPDATE SET
        note_id = excluded.note_id,
        view_count = excluded.view_count,
        like_count = excluded.like_count,
        favorite_count = excluded.favorite_count,
        comment_count = excluded.comment_count,
        share_count = excluded.share_count,
        follower_growth = excluded.follower_growth,
        note_text = excluded.note_text,
        recorded_at = excluded.recorded_at
    `);
    for (const rec of data.records) {
      stmt.run(
        rec.id,
        userId,
        rec.noteId || "",
        rec.viewCount || 0,
        rec.likeCount || 0,
        rec.favoriteCount || 0,
        rec.commentCount || 0,
        rec.shareCount || 0,
        rec.followerGrowth || 0,
        rec.note || "",
        rec.recordedAt || Date.now(),
      );
    }
  }
}

// ---- 管理 ----

export function listUsers(): UserRow[] {
  return getDb()
    .prepare("SELECT * FROM users ORDER BY created_at DESC")
    .all() as unknown as UserRow[];
}

export function countUsers(): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS c FROM users")
    .get() as unknown as { c: number };
  return row.c;
}

export function countPaidUsers(): number {
  const row = getDb()
    .prepare("SELECT COUNT(DISTINCT user_id) AS c FROM orders WHERE status = 'paid'")
    .get() as unknown as { c: number };
  return row.c;
}

export function totalRevenue(): number {
  const row = getDb()
    .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM orders WHERE status = 'paid'")
    .get() as unknown as { s: number };
  return row.s;
}

export function totalRevenueByCurrency(): { cny: number; usd: number } {
  const rows = getDb()
    .prepare(
      "SELECT UPPER(currency) AS cur, COALESCE(SUM(amount), 0) AS s FROM orders WHERE status = 'paid' GROUP BY UPPER(currency)",
    )
    .all() as unknown as Array<{ cur: string; s: number }>;
  let cny = 0;
  let usd = 0;
  for (const r of rows) {
    if (r.cur === "USD") usd += Number(r.s || 0);
    else cny += Number(r.s || 0);
  }
  return { cny, usd };
}

export function countOrders(): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS c FROM orders")
    .get() as unknown as { c: number };
  return row.c;
}

// ---- 团队 ----

export interface TeamRow {
  id: number;
  name: string;
  owner_id: number;
  created_at: number;
}

export interface TeamMemberRow {
  team_id: number;
  user_id: number;
  role: string;
  created_at: number;
  email: string;
}

export function createTeam(name: string, ownerId: number): TeamRow {
  const now = Date.now();
  const res = getDb()
    .prepare("INSERT INTO teams (name, owner_id, created_at) VALUES (?, ?, ?)")
    .run(name, ownerId, now);
  addMember(Number(res.lastInsertRowid), ownerId, "owner");
  return getDb()
    .prepare("SELECT * FROM teams WHERE id = ?")
    .get(res.lastInsertRowid) as unknown as TeamRow;
}

export function findTeam(id: number): TeamRow | undefined {
  return getDb()
    .prepare("SELECT * FROM teams WHERE id = ?")
    .get(id) as unknown as TeamRow | undefined;
}

export function addMember(teamId: number, userId: number, role: string): void {
  getDb()
    .prepare(
      "INSERT OR REPLACE INTO team_members (team_id, user_id, role, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(teamId, userId, role, Date.now());
}

export function findMember(
  teamId: number,
  userId: number,
): TeamMemberRow | undefined {
  return getDb()
    .prepare(
      "SELECT tm.*, u.email AS email FROM team_members tm JOIN users u ON u.id = tm.user_id WHERE tm.team_id = ? AND tm.user_id = ?",
    )
    .get(teamId, userId) as unknown as TeamMemberRow | undefined;
}

export function listMembers(teamId: number): TeamMemberRow[] {
  return getDb()
    .prepare(
      "SELECT tm.*, u.email AS email FROM team_members tm JOIN users u ON u.id = tm.user_id WHERE tm.team_id = ? ORDER BY tm.created_at ASC",
    )
    .all(teamId) as unknown as TeamMemberRow[];
}

export function listTeamsByUser(userId: number): TeamRow[] {
  return getDb()
    .prepare(
      "SELECT t.* FROM teams t JOIN team_members tm ON tm.team_id = t.id WHERE tm.user_id = ? ORDER BY t.created_at DESC",
    )
    .all(userId) as unknown as TeamRow[];
}

export function isTeamAdmin(teamId: number, userId: number): boolean {
  const m = findMember(teamId, userId);
  return !!m && (m.role === "owner" || m.role === "admin");
}

// ---- 团队共享内容 ----

export interface TeamNoteRow {
  id: number;
  team_id: number;
  author_id: number;
  title: string;
  body: string;
  tags: string;
  track: string;
  goal: string;
  cover_text: string;
  created_at: number;
  author_email: string;
}

export function createTeamNote(
  teamId: number,
  authorId: number,
  data: {
    title: string;
    body: string;
    tags: string[];
    track: string;
    goal: string;
    coverText: string;
  },
): TeamNoteRow {
  const now = Date.now();
  const res = getDb()
    .prepare(
      "INSERT INTO team_notes (team_id, author_id, title, body, tags, track, goal, cover_text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      teamId,
      authorId,
      data.title,
      data.body,
      JSON.stringify(data.tags),
      data.track,
      data.goal,
      data.coverText,
      now,
    );
  return getDb()
    .prepare(
      "SELECT n.*, u.email AS author_email FROM team_notes n JOIN users u ON u.id = n.author_id WHERE n.id = ?",
    )
    .get(res.lastInsertRowid) as unknown as TeamNoteRow;
}

export function listTeamNotes(teamId: number): TeamNoteRow[] {
  return getDb()
    .prepare(
      "SELECT n.*, u.email AS author_email FROM team_notes n JOIN users u ON u.id = n.author_id WHERE n.team_id = ? ORDER BY n.created_at DESC",
    )
    .all(teamId) as unknown as TeamNoteRow[];
}

// ---- 小红书热门榜采集 ----

/** 新建一次采集任务。 */
export function createCollectionRun(): CollectionRunRow {
  const result = getDb()
    .prepare(
      "INSERT INTO collectionRuns (status, itemCount, errorMessage, startedAt) VALUES ('running', 0, '', ?)",
    )
    .run(Date.now());
  return getDb()
    .prepare("SELECT * FROM collectionRuns WHERE id = ?")
    .get(result.lastInsertRowid) as unknown as CollectionRunRow;
}

/** 完成或标记失败一次采集任务。 */
export function finishCollectionRun(
  id: number,
  status: "success" | "failed",
  itemCount: number,
  errorMessage = "",
): void {
  getDb()
    .prepare(
      "UPDATE collectionRuns SET status = ?, itemCount = ?, errorMessage = ?, finishedAt = ? WHERE id = ?",
    )
    .run(status, itemCount, errorMessage, Date.now(), id);
}

/** 保存笔记当前值，并记录用于日榜和周榜计算的快照。 */
export function upsertHotPost(post: Omit<HotPostRow, "firstSeenAt" | "lastSeenAt">): void {
  const now = Date.now();
  const database = getDb();
  database
    .prepare(`
      INSERT INTO hotPosts (
        noteId, category, title, authorId, authorName, authorAvatar, coverUrl,
        noteType, likeCount, favoriteCount, commentCount, shareCount, xsecToken,
        sourceUrl, heatScore, firstSeenAt, lastSeenAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(noteId, category) DO UPDATE SET
        title = excluded.title,
        authorId = excluded.authorId,
        authorName = excluded.authorName,
        authorAvatar = excluded.authorAvatar,
        coverUrl = excluded.coverUrl,
        noteType = excluded.noteType,
        likeCount = excluded.likeCount,
        favoriteCount = excluded.favoriteCount,
        commentCount = excluded.commentCount,
        shareCount = excluded.shareCount,
        xsecToken = excluded.xsecToken,
        sourceUrl = excluded.sourceUrl,
        heatScore = excluded.heatScore,
        lastSeenAt = excluded.lastSeenAt
    `)
    .run(
      post.noteId,
      post.category,
      post.title,
      post.authorId,
      post.authorName,
      post.authorAvatar,
      post.coverUrl,
      post.noteType,
      post.likeCount,
      post.favoriteCount,
      post.commentCount,
      post.shareCount,
      post.xsecToken,
      post.sourceUrl,
      post.heatScore,
      now,
      now,
    );
  database
    .prepare(`
      INSERT INTO hotPostSnapshots (
        noteId, category, likeCount, favoriteCount, commentCount,
        shareCount, heatScore, capturedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      post.noteId,
      post.category,
      post.likeCount,
      post.favoriteCount,
      post.commentCount,
      post.shareCount,
      post.heatScore,
      now,
    );
}

/** 按分类读取当前榜单候选数据。 */
export function listHotPosts(category?: string): HotPostRow[] {
  if (category) {
    return getDb()
      .prepare("SELECT * FROM hotPosts WHERE category = ? ORDER BY heatScore DESC")
      .all(category) as unknown as HotPostRow[];
  }
  return getDb()
    .prepare("SELECT * FROM hotPosts ORDER BY heatScore DESC")
    .all() as unknown as HotPostRow[];
}

/** 删除已经掉出某分类当前监测样本的旧笔记。 */
export function deleteHotPostsNotIn(category: string, noteIds: string[]): void {
  if (noteIds.length === 0) return;
  const placeholders = noteIds.map(() => "?").join(", ");
  getDb()
    .prepare(
      `DELETE FROM hotPosts WHERE category = ? AND noteId NOT IN (${placeholders})`,
    )
    .run(category, ...noteIds);
}

/** 读取截止指定时间的最近快照，用于计算互动增量。 */
export function listHotPostBaselines(
  cutoff: number,
  category?: string,
): HotPostSnapshotRow[] {
  const categoryFilter = category ? "AND snapshots.category = ?" : "";
  const params = category ? [cutoff, category] : [cutoff];
  return getDb()
    .prepare(`
      SELECT snapshots.*
      FROM hotPostSnapshots snapshots
      WHERE snapshots.id = (
        SELECT candidate.id
        FROM hotPostSnapshots candidate
        WHERE candidate.noteId = snapshots.noteId
          AND candidate.category = snapshots.category
          AND candidate.capturedAt <= ?
        ORDER BY candidate.capturedAt DESC
        LIMIT 1
      )
      ${categoryFilter}
    `)
    .all(...params) as unknown as HotPostSnapshotRow[];
}

/** 返回最近一次采集任务，供页面显示数据状态。 */
export function latestCollectionRun(): CollectionRunRow | undefined {
  return getDb()
    .prepare("SELECT * FROM collectionRuns ORDER BY startedAt DESC LIMIT 1")
    .get() as unknown as CollectionRunRow | undefined;
}

/** 返回最近一次成功采集任务。 */
export function latestSuccessfulCollectionRun(): CollectionRunRow | undefined {
  return getDb()
    .prepare(
      "SELECT * FROM collectionRuns WHERE status = 'success' ORDER BY finishedAt DESC LIMIT 1",
    )
    .get() as unknown as CollectionRunRow | undefined;
}

/** 清理超过保留周期的互动快照。 */
export function pruneHotPostSnapshots(before: number): void {
  getDb()
    .prepare("DELETE FROM hotPostSnapshots WHERE capturedAt < ?")
    .run(before);
}

/** 替换指定用户的创作者中心官方灵感与活动缓存。 */
export function replaceCreatorInspirations(
  userId: number,
  items: InspirationTopic[],
): number {
  const now = Date.now();
  const database = getDb();
  database.exec("BEGIN");
  try {
    database.prepare("DELETE FROM creator_inspirations WHERE user_id = ?").run(userId);
    const insert = database.prepare(`
      INSERT INTO creator_inspirations (
        user_id, id, category, official_tag, buff, heat_index,
        title_candidates_json, angle, why_hot, recommended_tags_json,
        goal, source_kind, join_num, view_num, source_url,
        start_time, end_time, sample_notes_json, sort_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    items.forEach((item, index) => {
      insert.run(
        userId,
        item.id,
        item.category,
        item.officialTag,
        item.buff,
        item.heatIndex,
        JSON.stringify(item.titleCandidates),
        item.angle,
        item.whyHot,
        JSON.stringify(item.recommendedTags),
        item.goal,
        item.sourceKind ?? "topic",
        item.joinNum ?? 0,
        item.viewNum ?? 0,
        item.sourceUrl ?? "",
        item.startTime ?? 0,
        item.endTime ?? 0,
        JSON.stringify(item.sampleNotes ?? []),
        index,
        now,
      );
    });
    database.exec("COMMIT");
    return now;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

/** 读取指定用户的创作者中心官方灵感与活动缓存。 */
export function listCreatorInspirations(userId: number): {
  items: InspirationTopic[];
  updatedAt: number | null;
} {
  const rows = getDb()
    .prepare(
      "SELECT * FROM creator_inspirations WHERE user_id = ? ORDER BY sort_order ASC, heat_index DESC",
    )
    .all(userId) as Array<Record<string, unknown>>;
  if (rows.length === 0) {
    return { items: [], updatedAt: null };
  }
  let maxUpdatedAt = 0;
  const items: InspirationTopic[] = rows.map((row) => {
    const updatedAt = Number(row.updated_at || 0);
    if (updatedAt > maxUpdatedAt) maxUpdatedAt = updatedAt;
    const parseArray = <T>(raw: unknown): T[] => {
      try {
        const parsed = JSON.parse(String(raw ?? "[]"));
        return Array.isArray(parsed) ? (parsed as T[]) : [];
      } catch {
        return [];
      }
    };
    return {
      id: String(row.id ?? ""),
      category: String(row.category ?? "官方话题"),
      officialTag: String(row.official_tag ?? ""),
      buff: String(row.buff ?? ""),
      heatIndex: Number(row.heat_index ?? 80),
      titleCandidates: parseArray<string>(row.title_candidates_json),
      angle: String(row.angle ?? ""),
      whyHot: String(row.why_hot ?? ""),
      recommendedTags: parseArray<string>(row.recommended_tags_json),
      goal: String(row.goal ?? "经验分享") as InspirationTopic["goal"],
      sourceKind: String(row.source_kind ?? "topic") as InspirationSourceKind,
      joinNum: Number(row.join_num ?? 0) || undefined,
      viewNum: Number(row.view_num ?? 0) || undefined,
      sourceUrl: String(row.source_url ?? "") || undefined,
      startTime: Number(row.start_time ?? 0) || undefined,
      endTime: Number(row.end_time ?? 0) || undefined,
      sampleNotes: parseArray<InspirationSampleNote>(row.sample_notes_json),
    };
  });
  return { items, updatedAt: maxUpdatedAt || null };
}
