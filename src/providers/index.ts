import type { LlmConfig } from "../domain/llm";
import { OpenAIProvider } from "./openai";
import type { GenerationProvider } from "./types";

/**
 * 根据用户配置选择自定义生成 provider。
 * OpenAI 兼容配置不完整时直接报错，避免误用本地生成器。
 */
export function getProvider(config: LlmConfig): GenerationProvider {
  if (config.provider === "openai") {
    if (!config.baseUrl.trim()) {
      throw new Error("请先在账号设置中填写自定义模型接口地址");
    }
    if (!config.model.trim()) {
      throw new Error("请先在账号设置中填写自定义模型名称");
    }
    return new OpenAIProvider(config);
  }
  throw new Error("请先在「账号设置 → 模型设置」配置自定义 AI 接口，或使用官方模型");
}
