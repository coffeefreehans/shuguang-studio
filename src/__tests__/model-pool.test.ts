/**
 * 官方模型 API 池测试：挑选顺序（健康优先、fail 冷却兜底）、故障标记、CRUD。
 * 用临时数据库隔离，不碰真实数据。
 */
import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "rednote-pool-"));
process.env.REDNOTE_DB_PATH = path.join(dir, "pool.db");

const {
  createModelApi,
  deleteModelApi,
  getModelApi,
  listModelApis,
  markPoolEndpointFailed,
  pickPoolEndpoints,
  updateModelApi,
} = await import("../../server/modelPool");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Windows 句柄延迟：残留交由系统临时目录清理
  }
});

describe("官方模型 API 池", () => {
  it("创建后可读回，模型列表解析正确", () => {
    const api = createModelApi({
      name: "DeepSeek",
      baseUrl: "https://api.deepseek.com/v1/",
      apiKey: "sk-test",
      models: ["deepseek-chat", "deepseek-reasoner"],
    });
    expect(api.baseUrl).toBe("https://api.deepseek.com/v1"); // 尾斜杠被归一
    expect(api.models).toEqual(["deepseek-chat", "deepseek-reasoner"]);
    expect(api.status).toBe("unknown");
    expect(api.enabled).toBe(true);
    deleteModelApi(api.id); // 用例隔离：清掉，避免影响后续顺序断言
  });

  it("挑选顺序：健康/未知优先，fail 冷却中的排最后兜底", async () => {
    const okApi = createModelApi({ name: "ok", baseUrl: "https://a/v1", apiKey: "", models: ["m"] });
    const failApi = createModelApi({ name: "fail", baseUrl: "https://b/v1", apiKey: "", models: ["m"] });
    createModelApi({ name: "disabled", baseUrl: "https://c/v1", apiKey: "", models: ["m"], enabled: false });

    updateModelApi(failApi.id, { status: "fail", lastChecked: Date.now() });
    let order = pickPoolEndpoints().map((e) => e.name);
    expect(order).toEqual(["ok", "fail"]); // 冷却中排后

    // 冷却过期（模拟 6 分钟前检测）：fail 重新进入候选
    updateModelApi(failApi.id, { status: "fail", lastChecked: Date.now() - 6 * 60 * 1000 });
    order = pickPoolEndpoints().map((e) => e.name);
    expect(order).toEqual(["ok", "fail"]);

    // 健康接口只有一个：fail 标记后不再前插
    markPoolEndpointFailed(okApi.id);
    updateModelApi(okApi.id, { status: "fail", lastChecked: Date.now() });
    order = pickPoolEndpoints().map((e) => e.name);
    expect(order).toContain("fail");
    expect(order).toContain("ok");

    // 清理本用例创建的接口
    [okApi.id, failApi.id].forEach((id) => deleteModelApi(id));
  });

  it("删除后不再出现在列表与挑选结果", () => {
    const api = createModelApi({ name: "todelete", baseUrl: "https://d/v1", apiKey: "", models: ["m"] });
    expect(deleteModelApi(api.id)).toBe(true);
    expect(getModelApi(api.id)).toBeNull();
    expect(listModelApis().some((a) => a.id === api.id)).toBe(false);
    expect(pickPoolEndpoints().some((e) => e.id === api.id)).toBe(false);
  });
});
