import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  root: resolve(__dirname),
  plugins: [
    react(),
    // node:sqlite 是 Node 22.5+ 内置模块，Vite 5 的内置清单未收录；
    // 标记为 external 让 vitest/Node 原生加载（浏览器包不含 server 代码，不受影响）
    {
      name: "externalize-node-sqlite",
      enforce: "pre",
      resolveId(source) {
        if (source === "node:sqlite") return { id: source, external: true };
        return null;
      },
    },
  ],
  server: {
    fs: {
      strict: false,
    },
    proxy: {
      "/api": "http://localhost:8787",
      // 开发时也能直接访问 /admin 入口
      "^/admin$": "http://localhost:8787",
    },
  },
  build: {
    rollupOptions: {
      // 双入口：/ 给用户端，/admin 给运营后台（后台代码不进用户包）
      input: {
        main: "index.html",
        admin: "admin.html",
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    // server/ 目录的测试用例会引用 node:sqlite 等内置模块，需外部化给 Node 原生处理
    deps: { external: [/^node:/] },
  },
});
