/**
 * 前后端接口契约测试：前端 client.ts 调用的每个路径，
 * 必须在 server/index.ts 路由表中存在对应路由。
 * 防止「前端新增调用但服务端漏路由」导致的「接口不存在」(404) 回归。
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const clientSrc = readFileSync(path.join(root, "src/api/client.ts"), "utf8");
const serverSrc = readFileSync(path.join(root, "server/index.ts"), "utf8");

/** 前端 request() 调用：路径 + 显式/默认 HTTP 方法。 */
const clientCalls = [
  ...[...clientSrc.matchAll(/request\(\s*["'`]([^"'`]+)["'`]\s*,\s*\{([^}]*)\}/g)].map((m) => ({
    path: m[1] as string,
    method: /method:\s*"GET"/.test(m[2]) ? "GET" : "POST",
  })),
  ...[...clientSrc.matchAll(/request\(\s*["'`]([^"'`]+)["'`]\s*\)/g)].map((m) => ({
    path: m[1] as string,
    method: "POST",
  })),
];

/** 服务端路由：精确路径 → 允许的方法集合。 */
type Route = { exact: string; methods: Set<string> };
const serverRoutes: Route[] = [
  ...[...serverSrc.matchAll(/method === "([A-Z]+)" && pathname === "([^"]+)"/g)].map(
    (m) => ({ exact: m[2].replace(/^\/api/, ""), methods: new Set([m[1]]) }),
  ),
];

/** 服务端正则路由（teams/billing/tools/admin-users 子路径）；剥掉正则字面量的定界斜杠。 */
const serverRegexRoutes = [
  ...serverSrc.matchAll(/pathname\.match\((\/[^/].*?\/)\)/g)].map(
    (m) => ({ re: new RegExp(m[1].slice(1, -1)) }),
  );

function serverHasRoute(clientPath: string, clientMethod: string): boolean {
  // 去查询串；动态段 ${...} 归一为 *，与路由正则的捕获组对齐
  const clean = clientPath.split("?")[0].replace(/\$\{[^}]+\}/g, "*");
  const concrete = `/api${clean}`;
  // 动态段样本：数字 id / 小写 slug / 大写单号，任一被路由正则接受即可
  const samples = ["1", "abc", "ABC-123"];

  for (const route of serverRoutes) {
    if (route.methods.has(clientMethod) && route.exact === clean) return true;
  }
  return serverRegexRoutes.some((route) =>
    samples.some((s) => route.re.test(concrete.split("*").join(s))),
  );
}

/** 前端存在接口调用（解析有效性自检） */
const clientPaths = clientCalls.map((c) => c.path);

describe("前后端接口契约", () => {
  it("前端存在接口调用（解析有效性自检）", () => {
    expect(clientPaths.length).toBeGreaterThanOrEqual(30);
  });

  it("每个前端调用（路径+HTTP方法）在服务端都有对应路由", () => {
    const missing = clientCalls
      .filter((c) => !serverHasRoute(c.path, c.method))
      .map((c) => `${c.method} ${c.path}`);
    expect(missing, `以下前端调用缺少服务端路由: ${missing.join(", ")}`).toEqual([]);
  });

  it("数据自动同步必须是 GET /xhs/my-notes（历史 404 回归：默认 POST 打不中）", () => {
    const call = clientCalls.find((c) => c.path === "/xhs/my-notes");
    expect(call?.method).toBe("GET");
    expect(serverRoutes.some((r) => r.exact === "/xhs/my-notes" && r.methods.has("GET"))).toBe(true);
  });

  it("自动发布链路：高清图资产与自动发布接口存在", () => {
    expect(clientCalls.some((c) => c.path.includes("/assets") && c.method === "POST")).toBe(true);
    expect(clientCalls.some((c) => c.path === "/xhs/auto-publish" && c.method === "POST")).toBe(true);
    expect(serverRoutes.some((r) => r.exact === "/xhs/auto-publish" && r.methods.has("POST"))).toBe(true);
    expect(
      serverRegexRoutes.some((r) => r.re.test("/api/notes/abc-123/assets")),
      "缺少 POST /api/notes/:noteId/assets 路由",
    ).toBe(true);
  });

  it("评论分析必须是 GET /xhs/comments（同上）", () => {
    const call = clientCalls.find((c) => c.path.startsWith("/xhs/comments"));
    expect(call?.method).toBe("GET");
  });

  it("团队子路由（成员/笔记）必须存在", () => {
    const joined = serverRegexRoutes.map((r) => r.re.source).join("\n");
    expect(joined).toContain("members");
    expect(joined).toContain("notes");
  });
  it("关键只读接口齐全：me / user/sync / render / hot-posts / tools", () => {
    for (const [p, m] of [
      ["/me", "GET"],
      ["/user/sync", "GET"],
      ["/render", "POST"],
      ["/hot-posts", "GET"],
      ["/tools/*", "POST"],
      ["/health", "GET"],
    ] as const) {
      expect(serverHasRoute(p, m), `缺少路由 ${m} ${p}`).toBe(true);
    }
  });
});
