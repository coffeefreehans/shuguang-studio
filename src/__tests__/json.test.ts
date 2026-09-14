import { describe, expect, it } from "vitest";
import { asStringArray, extractJson } from "../providers/json";

describe("extractJson", () => {
  it("parses raw JSON", () => {
    expect(extractJson('{"topics": ["a", "b"]}')).toEqual({
      topics: ["a", "b"],
    });
  });

  it("strips markdown code fence", () => {
    const raw = '```json\n{"topics": ["a"]}\n```';
    expect(extractJson(raw)).toEqual({ topics: ["a"] });
  });

  it("tolerates surrounding prose", () => {
    const raw = '好的，结果如下：{"bodyText": "hello"} 以上。';
    expect(extractJson(raw)).toEqual({ bodyText: "hello" });
  });

  it("returns null for non-JSON", () => {
    expect(extractJson("no json here")).toBeNull();
  });
});

describe("asStringArray", () => {
  it("keeps only strings", () => {
    expect(asStringArray(["a", 1, "b", null])).toEqual(["a", "b"]);
  });

  it("returns empty for non-array", () => {
    expect(asStringArray("x")).toEqual([]);
  });
});
