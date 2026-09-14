import * as esbuild from "esbuild";

await esbuild.build({
  entryPoints: ["server/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: "dist-server/server.js",
  // 浏览器引擎保留为运行时依赖，避免将其原生资源错误打进单文件。
  external: ["node:*", "playwright-core"],
  sourcemap: false,
  minify: false,
  logLevel: "info",
});

console.log("server bundled to dist-server/server.js");
