import { OpenAIProvider } from "../src/providers/openai";
import type {
  GeneratedNote,
} from "../src/domain/generator";
import type { CaseTemplate } from "../src/domain/case";
import type {
  AccountProfile,
  ContentGoal,
} from "../src/domain/types";
import type {
  ToolCall,
  ToolResultMap,
} from "../src/providers/types";
import type { GenerationProvider } from "../src/providers/types";

export interface ModelConfig {
  /** 部署方配置的 OpenAI 兼容接口地址 */
  baseUrl: string;
  /** 部署方配置的服务端接口密钥 */
  apiKey: string;
  /** 官方允许用户使用的模型列表 */
  models: string[];
}

/**
 * 服务端模型配置：只信任部署方环境变量，不信任客户端。
 * OPENAI_BASE_URL + OPENAI_API_KEY + OPENAI_MODELS（逗号分隔，第一个为默认模型）
 * 未配置时返回 null（生成接口应报错，不再回退本地生成器）。
 */
export function getModels(): ModelConfig | null {
  const baseUrl = process.env.OPENAI_BASE_URL?.trim();
  const models = (process.env.OPENAI_MODELS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!baseUrl || models.length === 0) return null;
  return {
    baseUrl,
    apiKey: process.env.OPENAI_API_KEY ?? "",
    models,
  };
}

export function getProvider(model: string): GenerationProvider {
  const cfg = getModels();
  if (!cfg) {
    throw new Error("服务端未配置模型，请联系管理员");
  }
  return new OpenAIProvider({
    provider: "openai",
    baseUrl: cfg.baseUrl,
    model,
    apiKey: cfg.apiKey,
  });
}

/**
 * 解析本次生成使用的模型：
 * - 未指定或指定默认模型 → 默认模型
 * - 免费用户指定其它模型 → 拒绝（多模型选择是付费能力）
 * - Pro/Team 指定可用模型 → 使用
 */
export function resolveModel(
  plan: string,
  requested: unknown,
  cfg: ModelConfig,
): string {
  const defaultModel = cfg.models[0];
  if (
    typeof requested !== "string" ||
    requested === "" ||
    requested === defaultModel
  ) {
    return defaultModel;
  }
  if (!cfg.models.includes(requested)) {
    throw new Error(`未知模型：${requested}`);
  }
  if (plan === "free") {
    throw new Error("多模型选择是付费能力，请升级套餐");
  }
  return requested;
}

// ---- 官方模型池：智能分配 + 故障转移 ----

import {
  markPoolEndpointOk,
  markPoolEndpointFailed,
  pickPoolEndpoints,
  listModelApis,
} from "./modelPool";

/** 池中所有启用接口的模型并集（/api/me 与模型校验用）；池为空回退环境变量配置。 */
export function getPoolModels(): string[] {
  const fromPool = [
    ...new Set(listModelApis().filter((a) => a.enabled).flatMap((a) => a.models)),
  ];
  if (fromPool.length > 0) return fromPool;
  return getModels()?.models ?? [];
}

/**
 * 官方模型统一执行入口：按池顺序逐接口尝试，失败自动切换下一个。
 * - requestedModel 走 resolveModel 校验（默认模型 / 付费多模型）
 * - 接口的模型列表为空视为全模型；全部失败抛最后一个错误
 */
export async function withPoolFailover<T>(
  plan: string,
  requested: unknown,
  fn: (provider: GenerationProvider) => Promise<T>,
): Promise<T> {
  const poolModels = getPoolModels();
  if (poolModels.length === 0) {
    throw new Error("官方模型暂未配置，请联系管理员或使用自定义模型");
  }
  const model = resolveModel(plan, requested, {
    baseUrl: "",
    apiKey: "",
    models: poolModels,
  });

  const queue = pickPoolEndpoints();
  if (queue.length === 0) {
    throw new Error("官方模型接口全部不可用，请稍后重试");
  }

  const supported = queue.filter(
    (ep) => ep.models.length === 0 || ep.models.includes(model),
  );
  const order = supported.length > 0 ? supported : queue;

  let lastError: unknown;
  for (const ep of order) {
    try {
      const result = await fn(
        new OpenAIProvider({
          provider: "openai",
          baseUrl: ep.baseUrl,
          model,
          apiKey: ep.apiKey,
        }),
      );
      markPoolEndpointOk(ep.id);
      return result;
    } catch (err) {
      lastError = err;
      markPoolEndpointFailed(ep.id);
      // failover：继续下一个接口
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("官方模型接口全部不可用，请稍后重试");
}

/** 官方模型池 Provider：对外是普通 GenerationProvider，内部逐接口故障转移。 */
export class PoolProvider implements GenerationProvider {
  readonly id = "official-pool";
  readonly label = "官方模型";
  public lastCredits: number = 0;
  public lastUsage?: unknown;

  constructor(
    private plan: string,
    private requested: unknown,
  ) {}

  private async withFailover<R>(fn: (p: GenerationProvider) => Promise<R>): Promise<R> {
    return withPoolFailover(this.plan, this.requested, async (p) => {
      const res = await fn(p);
      if (p instanceof OpenAIProvider) {
        this.lastCredits = p.lastCredits;
        this.lastUsage = p.lastUsage;
      }
      return res;
    });
  }

  generateTopics(
    profile: AccountProfile,
    goal: ContentGoal,
    count: number,
  ): Promise<string[]> {
    return this.withFailover((p) => p.generateTopics(profile, goal, count));
  }

  generateNote(
    profile: AccountProfile,
    goal: ContentGoal,
    topicTitle: string,
    caseTemplate?: CaseTemplate,
  ): Promise<GeneratedNote> {
    return this.withFailover((p) =>
      p.generateNote(profile, goal, topicTitle, caseTemplate),
    );
  }

  runTool<C extends ToolCall>(call: C): Promise<ToolResultMap[C["tool"]]> {
    return this.withFailover((p) =>
      (p as OpenAIProvider).runTool(call) as Promise<ToolResultMap[C["tool"]]>,
    );
  }

  /** OpenAIProvider 的私有 chat 透传（服务端案例拆解使用）。 */
  chat(messages: Array<{ role: string; content: string }>): Promise<string> {
    return this.withFailover((p) =>
      (p as unknown as { chat: (m: unknown) => Promise<string> }).chat(messages),
    );
  }
}
