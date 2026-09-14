import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// 自动检测 JBR / JDK 路径
const potentialJbrPaths = [
  process.env.JAVA_HOME,
  "D:\\Program Files\\Android\\Android Studio\\jbr",
  "C:\\Program Files\\Android\\Android Studio\\jbr",
  "D:\\Android\\Android Studio\\jbr",
  "C:\\Android\\Android Studio\\jbr",
];

let selectedJavaHome = "";
for (const p of potentialJbrPaths) {
  if (p && existsSync(resolve(p, "bin", process.platform === "win32" ? "javac.exe" : "javac"))) {
    selectedJavaHome = p;
    break;
  }
}

const env = { ...process.env };
if (selectedJavaHome) {
  env.JAVA_HOME = selectedJavaHome;
  console.log(`[build-apk] 使用 JAVA_HOME: ${selectedJavaHome}`);
} else {
  console.warn("[build-apk] 未检测到 Android Studio JBR，使用当前系统环境中的 Java");
}

console.log("[build-apk] 正在打包 Android APK (assembleDebug)...");
const isWin = process.platform === "win32";
const gradlewCmd = resolve("android", isWin ? "gradlew.bat" : "gradlew");

const result = spawnSync(gradlewCmd, ["-p", "android", "assembleDebug"], {
  stdio: "inherit",
  env,
  shell: true,
});

if (result.status === 0) {
  const apkPath = resolve("android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
  console.log(`\n========================================`);
  console.log(` Android APK 构建成功！`);
  console.log(` 输出路径: ${apkPath}`);
  console.log(`========================================\n`);
  process.exit(0);
} else {
  console.error(`\n[build-apk] Gradle 构建失败，退出码: ${result.status}`);
  process.exit(result.status || 1);
}
