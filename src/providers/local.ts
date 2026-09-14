import {
  generateNote,
  generateTopics,
  type GeneratedNote,
} from "../domain/generator";
import type { CaseTemplate } from "../domain/case";
import type { AccountProfile, ContentGoal } from "../domain/types";
import {
  generateBuddyReport,
  normalizeBuddyReport,
} from "../domain/xhs/buddy";
import {
  generatePositioningPlan,
  normalizePositioningPlan,
} from "../domain/xhs/positioning";
import {
  generateHotspotIdeas,
  normalizeHotspotIdeas,
} from "../domain/xhs/hotspot";
import {
  generateKeywordPlan,
  normalizeKeywordPlan,
} from "../domain/xhs/keywords";
import { generateTitleBatch, normalizeTitleBatch } from "../domain/xhs/titles";
import { generateWriterResult, normalizeWriterResult } from "../domain/xhs/writer";
import { generateCoverPlan, normalizeCoverPlan } from "../domain/xhs/cover";
import { generateLayoutPlan, normalizeLayoutPlan } from "../domain/xhs/layout";
import { generateImagePlan, normalizeImagePlan } from "../domain/xhs/imaging";
import { generateAuditReport, normalizeAuditReport } from "../domain/xhs/audit";
import {
  generateNoteDiagnosis,
  normalizeNoteDiagnosis,
} from "../domain/xhs/analytics";
import type { ToolCall, ToolResultMap } from "./types";
import type { GenerationProvider } from "./types";

/** 默认 provider：确定性本地生成，无需网络、无需 Key。 */
export class LocalProvider implements GenerationProvider {
  readonly id = "local";
  readonly label = "本地生成器（免 Key）";

  async generateTopics(
    profile: AccountProfile,
    goal: ContentGoal,
    count: number,
  ): Promise<string[]> {
    return generateTopics(profile, goal, count);
  }

  async generateNote(
    profile: AccountProfile,
    goal: ContentGoal,
    topicTitle: string,
    caseTemplate?: CaseTemplate,
  ): Promise<GeneratedNote> {
    return generateNote(profile, goal, topicTitle, caseTemplate);
  }

  async runTool<C extends ToolCall>(call: C): Promise<ToolResultMap[C["tool"]]> {
    return runToolLocal(call) as ToolResultMap[C["tool"]];
  }
}

/** 本地引擎分发：同步纯函数包一层 Promise。 */
export function runToolLocal(call: ToolCall): unknown {
  switch (call.tool) {
    case "buddy":
      return generateBuddyReport(call.input);
    case "positioning":
      return generatePositioningPlan(call.input);
    case "hotspot":
      return generateHotspotIdeas(call.input);
    case "keywords":
      return generateKeywordPlan(call.input);
    case "titles":
      return generateTitleBatch(call.input);
    case "writer":
      return generateWriterResult(call.input);
    case "cover":
      return generateCoverPlan(call.input);
    case "layout":
      return generateLayoutPlan(call.input);
    case "imaging":
      return generateImagePlan(call.input);
    case "audit":
      return generateAuditReport(call.input);
    case "analytics":
      return generateNoteDiagnosis(call.input);
  }
}

/** LLM 返回归一化分发：缺失字段回退本地引擎结果。 */
export function normalizeToolResult(call: ToolCall, raw: unknown): unknown {
  switch (call.tool) {
    case "buddy":
      return normalizeBuddyReport(raw, call.input);
    case "positioning":
      return normalizePositioningPlan(raw, call.input);
    case "hotspot":
      return normalizeHotspotIdeas(raw, call.input);
    case "keywords":
      return normalizeKeywordPlan(raw, call.input);
    case "titles":
      return normalizeTitleBatch(raw, call.input);
    case "writer":
      return normalizeWriterResult(raw, call.input);
    case "cover":
      return normalizeCoverPlan(raw, call.input);
    case "layout":
      return normalizeLayoutPlan(raw, call.input);
    case "imaging":
      return normalizeImagePlan(raw, call.input);
    case "audit":
      return normalizeAuditReport(raw, call.input);
    case "analytics":
      return normalizeNoteDiagnosis(raw, call.input);
  }
}
