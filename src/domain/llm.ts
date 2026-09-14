export type LlmProvider = "local" | "openai";

export interface LlmConfig {
  /** 自定义模型的调用方式 */
  provider: LlmProvider;
  /** OpenAI 兼容接口地址 */
  baseUrl: string;
  /** OpenAI 兼容模型名称 */
  model: string;
  /** 用户自己的接口密钥，本地模型可以为空 */
  apiKey: string;
}

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  provider: "local",
  baseUrl: "",
  model: "",
  apiKey: "",
};
