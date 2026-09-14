import { describe, expect, it } from "vitest";
import { buildPublishChecklist, mergePublishChecklist } from "../domain/types";

describe("buildPublishChecklist", () => {
  it("图文模式围绕图片上传，不含文字模式专属项", () => {
    const ids = buildPublishChecklist("images").map((c) => c.id);
    expect(ids).toContain("images-ready");
    expect(ids).toContain("images-uploaded");
    expect(ids).toContain("desc");
    expect(ids).not.toContain("benefit");
    expect(ids).not.toContain("cover");
  });

  it("文字模式保留原有检查项并要求全文粘贴", () => {
    const ids = buildPublishChecklist("text").map((c) => c.id);
    ["title", "cover", "sensitive", "tags", "benefit", "body"].forEach((id) =>
      expect(ids).toContain(id),
    );
    expect(ids).not.toContain("images-uploaded");
  });

  it("两种形态的清单初始均为未勾选", () => {
    for (const mode of ["images", "text"] as const) {
      for (const item of buildPublishChecklist(mode)) {
        expect(item.done).toBe(false);
        expect(item.label.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("mergePublishChecklist（切换发布形态）", () => {
  it("新形态生成对应条目，同名项保留勾选状态", () => {
    const prev = buildPublishChecklist("images").map((c, i) => ({
      ...c,
      done: i < 2, // 标题、高清图已勾选
    }));
    const merged = mergePublishChecklist("text", prev);

    expect(merged.map((c) => c.id)).toEqual(
      buildPublishChecklist("text").map((c) => c.id),
    );
    expect(merged.find((c) => c.id === "title")?.done).toBe(true);
    expect(merged.find((c) => c.id === "sensitive")?.done).toBe(false);
    // 图文专属项不残留
    expect(merged.find((c) => c.id === "images-uploaded")).toBeUndefined();
  });

  it("往返切换后清单恢复完整且勾选不串项", () => {
    const text = buildPublishChecklist("text").map((c) => ({
      ...c,
      done: c.id === "body", // 只有文字模式专属项勾选
    }));
    const backToImages = mergePublishChecklist("images", text);
    expect(backToImages.find((c) => c.id === "body")).toBeUndefined();
    expect(backToImages.every((c) => !c.done)).toBe(true);
  });
});
