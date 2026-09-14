/**
 * 画像记忆：把复盘沉淀的规律写回账号档案，生成时作为输入注入。
 * 这是「越用越懂你」的闭环：复盘 → 记忆 → 下一次生成更贴合账号。
 */

/** 合并新记忆：去重、去口语前缀、限条数（保留最新的在前）。 */
export function mergeMemory(existing: string[] | undefined, incoming: string[], limit = 10): string[] {
  const normalize = (s: string) => s.replace(/^（?沉淀规律[:：]）?/, "").trim();
  const seen = new Set((existing ?? []).map(normalize));
  const merged = [...(existing ?? [])];
  for (const raw of incoming) {
    const item = normalize(raw);
    if (!item || seen.has(item)) continue;
    seen.add(item);
    merged.unshift(item); // 新记忆放最前
  }
  return merged.slice(0, limit);
}

/** 把记忆压缩成提示词片段（空记忆返回空串）。 */
export function memoryPrompt(memory: string[] | undefined): string {
  if (!memory || memory.length === 0) return "";
  return `账号长期记忆（历史复盘验证的有效经验，务必遵循）：\n${memory.map((m, i) => `${i + 1}. ${m}`).join("\n")}`;
}
