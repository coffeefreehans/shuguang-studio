import type { LlmConfig } from "../domain/llm";
import type { CaseTemplate } from "../domain/case";
import type {
  AccountProfile,
  Note,
  PerformanceRecord,
  Plan,
  PublishPackage,
} from "../domain/types";

export interface AuthState {
  token: string;
  email: string;
}

export interface PersistedShape {
  plan: Plan;
  profiles: AccountProfile[];
  activeProfileId: string;
  /** 兼容旧版单账号数据 */
  profile?: AccountProfile;
  notes: Note[];
  packages: Record<string, PublishPackage>;
  records: PerformanceRecord[];
  generateCount: number;
  llmConfig: LlmConfig;
  auth: AuthState | null;
  /** 用户自建案例（内置案例在 domain/case.ts 的 BUILTIN_CASES） */
  cases: CaseTemplate[];
  /** 竞品监控词 */
  monitors: string[];
  /** 监控命中历史：关键词 -> [{t, hits}] */
  monitorHistory: Record<string, Array<{ t: number; hits: number }>>;
  /** 服务端可用模型（来自 /api/me） */
  models: string[];
  defaultModel: string;
  canChooseModel: boolean;
  /** 管理员覆盖的月度积分额度（null/undefined 表示按套餐默认） */
  quotaOverride?: number | null;
}

const KEY = "rednote-studio-state-v1";

export function loadState(): Partial<PersistedShape> | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedShape>;
  } catch {
    return null;
  }
}

export function saveState(state: PersistedShape): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 存储失败（如隐私模式）时静默降级，不打断用户操作。
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
