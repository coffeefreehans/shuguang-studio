import type { GeneratedNote } from "../domain/generator";
import type { CaseTemplate } from "../domain/case";
import type { AccountProfile, ContentGoal } from "../domain/types";
import type { ToolCall, ToolResultMap, ToolId } from "../domain/xhs/registry";

export interface GenerationProvider {
  readonly id: string;
  readonly label: string;
  generateTopics(
    profile: AccountProfile,
    goal: ContentGoal,
    count: number,
  ): Promise<string[]>;
  generateNote(
    profile: AccountProfile,
    goal: ContentGoal,
    topicTitle: string,
    caseTemplate?: CaseTemplate,
  ): Promise<GeneratedNote>;
  /**
   * 执行 xhs-* 工具族任务。
   * 本地通道调用确定性引擎；LLM 通道经 normalize 兜底，保证输出结构一致。
   */
  runTool<C extends ToolCall>(call: C): Promise<ToolResultMap[C["tool"]]>;
}

/** 工具 id 的运行时守卫（服务端与客户端共用），单一来源在注册表。 */
export { isToolId } from "../domain/xhs/registry";

export type { ToolCall, ToolResultMap, ToolId };
