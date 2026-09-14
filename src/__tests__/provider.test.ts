import { describe, expect, it } from "vitest";
import type { ModelConfig } from "../../server/provider";
import { resolveModel } from "../../server/provider";
import type { LlmConfig } from "../domain/llm";
import { getProvider } from "../providers";

const localConfig: LlmConfig = {
  provider: "local",
  baseUrl: "",
  model: "",
  apiKey: "",
};

const officialConfig: ModelConfig = {
  baseUrl: "https://example.com/v1",
  apiKey: "test-key",
  models: ["default-model", "pro-model"],
};

describe("自定义模型 provider", () => {
  it("允许免费使用本地生成器", () => {
    expect(getProvider(localConfig).id).toBe("local");
  });

  it("OpenAI 兼容接口缺少地址时给出明确错误", () => {
    expect(() =>
      getProvider({
        provider: "openai",
        baseUrl: "",
        model: "custom-model",
        apiKey: "",
      }),
    ).toThrow("自定义模型接口地址");
  });

  it("OpenAI 兼容接口缺少模型名时给出明确错误", () => {
    expect(() =>
      getProvider({
        provider: "openai",
        baseUrl: "http://localhost:11434/v1",
        model: "",
        apiKey: "",
      }),
    ).toThrow("自定义模型名称");
  });

  it("完整配置使用 OpenAI 兼容 provider", () => {
    expect(
      getProvider({
        provider: "openai",
        baseUrl: "http://localhost:11434/v1",
        model: "qwen2.5",
        apiKey: "",
      }).id,
    ).toBe("openai");
  });
});

describe("官方模型权限", () => {
  it("免费用户使用后台默认模型", () => {
    expect(resolveModel("free", undefined, officialConfig)).toBe(
      "default-model",
    );
  });

  it("免费用户不能选择其它官方模型", () => {
    expect(() => resolveModel("free", "pro-model", officialConfig)).toThrow(
      "多模型选择是付费能力",
    );
  });

  it("付费用户可以选择后台开放的模型", () => {
    expect(resolveModel("pro", "pro-model", officialConfig)).toBe(
      "pro-model",
    );
  });

  it("拒绝后台未开放的模型", () => {
    expect(() => resolveModel("pro", "unknown-model", officialConfig)).toThrow(
      "未知模型",
    );
  });
});
