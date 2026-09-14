/**
 * 去 AI 味改写：清洗 AI 惯用套话与结构腔，让正文更像真人笔记。
 * 确定性替换 + 段落口语化提示，LLM 通道另有提示词加强。
 */

/** AI 高频套话 → 更口语的替代表达 */
const CLICHE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/总而言之[，,]?/g, "一句话总结："],
  [/综上所述[，,]?/g, "说回重点："],
  [/值得一提的是[，,]?/g, "对了，"],
  [/众所周知[，,]?/g, ""],
  [/首先[，,]?/g, "先说"],
  [/其次[，,]?/g, "然后"],
  [/最后[，,]?/g, "最后"],
  [/此外[，,]?/g, "另外"],
  [/因此[，,]?/g, "所以"],
  [/然而[，,]?/g, "但是"],
  [/非常重要[，,！!]?/g, "真的很重要"],
  [/极致[的地]/g, "很"],
  [/不仅仅是/g, "不只是"],
  [/一次难得的/g, "一次"],
  [/无与伦比/g, "特别"],
  [/赋能/g, "帮"],
  [/为您/g, "为你"],
  [/亲测有效[！!。]/g, "亲测有用。"],
  [/赶紧收藏起来吧[！!～~]*/g, "建议先收藏。"],
];

/** 去掉 AI 常见的空泛收尾句 */
const EMPTY_CLOSINGS: RegExp[] = [
  /让我们一起[^\n。！!]*[。！!]?/g,
  /希望这篇(笔记|文章|分享)对你有所(帮助|启发)[。！!]?/g,
  /你(学会|get)了吗[？?]/g,
  /快去试试吧[！!～~]?/g,
];

export function rewriteDeAI(text: string): string {
  let out = text;
  for (const [pattern, replacement] of CLICHE_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  for (const pattern of EMPTY_CLOSINGS) {
    out = out.replace(pattern, "");
  }
  // 连续「先说…然后…最后」之外的多余分隔清理
  out = out.replace(/[，,]{2,}/g, "，").replace(/\n{3,}/g, "\n\n").trim();
  return out;
}

/** 判断正文 AI 味浓度（命中套话数），用于 UI 提示。 */
export function aiFlavorCount(text: string): number {
  let count = 0;
  for (const [pattern] of CLICHE_REPLACEMENTS) {
    const m = text.match(new RegExp(pattern.source, "g"));
    if (m) count += m.length;
  }
  for (const pattern of EMPTY_CLOSINGS) {
    const m = text.match(new RegExp(pattern.source, "g"));
    if (m) count += m.length;
  }
  return count;
}
