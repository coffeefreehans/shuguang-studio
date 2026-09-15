export type LlmProvider = "official" | "openai";

export interface LlmConfig {
  /** 模型来源：official = 套餐官方模型；openai = 自定义 OpenAI 兼容接口 */
  provider: LlmProvider;
  /** OpenAI 兼容接口地址 */
  baseUrl: string;
  /** OpenAI 兼容模型名称 */
  model: string;
  /** 用户自己的接口密钥，本地模型可以为空 */
  apiKey: string;
}

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  provider: "official",
  baseUrl: "",
  model: "",
  apiKey: "",
};
