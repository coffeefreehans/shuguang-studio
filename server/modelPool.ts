/**
 * 官方模型 API 池：后台可配置多个 OpenAI 兼容接口，
 * 自动健康检测 + 智能分配 + 故障转移（某个接口断了自动切到下一个）。
 */
import { getDb } from "./db";

export interface ModelApiRow {
  id: number;
  name: string;
  baseUrl: string;
  apiKey: string;
  models: string[];
  enabled: boolean;
  status: "ok" | "fail" | "unknown";
  failCount: number;
  lastChecked: number;
}

export interface ModelApiInput {
  name: string;
  baseUrl: string;
  apiKey: string;
  models: string[];
  enabled?: boolean;
}

/** fail 的接口冷却 5 分钟，期间健康候选优先；池空时才允许复活重试。 */
const FAIL_COOLDOWN_MS = 5 * 60 * 1000;

function rowToModelApi(r: Record<string, unknown>): ModelApiRow {
  return {
    id: Number(r.id),
    name: String(r.name ?? ""),
    baseUrl: String(r.base_url ?? "").replace(/\/+$/, ""),
    apiKey: String(r.api_key ?? ""),
    models: JSON.parse(String(r.models_json ?? "[]")),
    enabled: Number(r.enabled) === 1,
    status: (r.status === "ok" || r.status === "fail" ? r.status : "unknown") as ModelApiRow["status"],
    failCount: Number(r.fail_count ?? 0),
    lastChecked: Number(r.last_checked ?? 0),
  };
}

export function listModelApis(): ModelApiRow[] {
  return (getDb()
    .prepare("SELECT * FROM model_apis ORDER BY id ASC")
    .all() as Array<Record<string, unknown>>).map(rowToModelApi);
}

export function createModelApi(input: ModelApiInput): ModelApiRow {
  const now = Date.now();
  const res = getDb()
    .prepare(
      `INSERT INTO model_apis (name, base_url, api_key, models_json, enabled, status, fail_count, last_checked, created_at)
       VALUES (?, ?, ?, ?, ?, 'unknown', 0, 0, ?)`,
    )
    .run(
      input.name.slice(0, 60),
      input.baseUrl.trim().replace(/\/+$/, ""),
      input.apiKey.trim(),
      JSON.stringify(input.models),
      input.enabled === false ? 0 : 1,
      now,
    );
  const row = getDb()
    .prepare("SELECT * FROM model_apis WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
  return rowToModelApi(row);
}

export function updateModelApi(
  id: number,
  patch: Partial<ModelApiInput> & { status?: ModelApiRow["status"]; failCount?: number; lastChecked?: number },
): ModelApiRow | null {
  const existing = getDb()
    .prepare("SELECT * FROM model_apis WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) return null;
  const cur = rowToModelApi(existing);
  const next = {
    name: patch.name?.slice(0, 60) ?? cur.name,
    baseUrl: patch.baseUrl !== undefined ? patch.baseUrl.trim().replace(/\/+$/, "") : cur.baseUrl,
    apiKey: patch.apiKey !== undefined ? patch.apiKey.trim() : cur.apiKey,
    modelsJson: JSON.stringify(patch.models ?? cur.models),
    enabled: patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : cur.enabled ? 1 : 0,
    status: patch.status ?? cur.status,
    failCount: patch.failCount ?? cur.failCount,
    lastChecked: patch.lastChecked ?? cur.lastChecked,
  };
  getDb()
    .prepare(
      `UPDATE model_apis SET name=?, base_url=?, api_key=?, models_json=?, enabled=?, status=?, fail_count=?, last_checked=? WHERE id=?`,
    )
    .run(next.name, next.baseUrl, next.apiKey, next.modelsJson, next.enabled, next.status, next.failCount, next.lastChecked, id);
  return getModelApi(id);
}

export function getModelApi(id: number): ModelApiRow | null {
  const row = getDb()
    .prepare("SELECT * FROM model_apis WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return row ? rowToModelApi(row) : null;
}

export function deleteModelApi(id: number): boolean {
  const res = getDb().prepare("DELETE FROM model_apis WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

/**
 * 健康检测：请求 OpenAI 兼容标准端点 GET /models。
 * 2xx → ok；其余 → fail。返回更新后的行。
 */
export async function checkModelApi(id: number): Promise<ModelApiRow | null> {
  const api = getModelApi(id);
  if (!api) return null;
  const ok = await pingModelApi(api.baseUrl, api.apiKey);
  return updateModelApi(id, {
    status: ok ? "ok" : "fail",
    failCount: ok ? 0 : api.failCount + 1,
    lastChecked: Date.now(),
  });
}

export async function checkAllModelApis(): Promise<number> {
  for (const api of listModelApis()) {
    await checkModelApi(api.id);
  }
  return listModelApis().length;
}

export async function pingModelApi(baseUrl: string, apiKey: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/models`, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      signal: AbortSignal.timeout(10_000),
    });
    return res.status < 500 && res.status !== 401 && res.status !== 403;
  } catch {
    return false;
  }
}

export interface PoolEndpoint {
  id: number;
  name: string;
  baseUrl: string;
  apiKey: string;
  models: string[];
}

/** 挑选顺序：enabled 且（ok/unknown，或 fail 已过冷却）→ fail 冷却中的排最后兜底。 */
export function pickPoolEndpoints(): PoolEndpoint[] {
  const now = Date.now();
  const enabled = listModelApis().filter((a) => a.enabled && a.baseUrl);
  const healthy = enabled.filter(
    (a) => a.status !== "fail" || now - a.lastChecked > FAIL_COOLDOWN_MS,
  );
  const cooled = enabled.filter(
    (a) => a.status === "fail" && now - a.lastChecked <= FAIL_COOLDOWN_MS,
  );
  const toEndpoint = (a: ModelApiRow): PoolEndpoint => ({
    id: a.id,
    name: a.name,
    baseUrl: a.baseUrl,
    apiKey: a.apiKey,
    models: a.models,
  });
  return [...healthy, ...cooled].map(toEndpoint);
}

/** 标记一次失败（fail_count 累加 + 进入冷却）。 */
export function markPoolEndpointFailed(id: number): void {
  const api = getModelApi(id);
  if (!api) return;
  updateModelApi(id, {
    status: "fail",
    failCount: api.failCount + 1,
    lastChecked: Date.now(),
  });
}

/** 标记一次成功。 */
export function markPoolEndpointOk(id: number): void {
  updateModelApi(id, { status: "ok", failCount: 0, lastChecked: Date.now() });
}
