/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { FilterConditions } from "../../src/services/filter-conditions.ts";

function kept(...lines: readonly string[]): readonly string[] {
  return FilterConditions.apply(lines.join("\n")).split("\n").filter(t => t !== "" && !t.trim().startsWith("!#"));
}

describe("FilterConditions", () => {
  it("leaves a list without conditions as it is, whatever ends its lines", () => {
    expect(FilterConditions.apply("! Title\r\n##.a\n||b.example^\\\n  $script")).toBe("! Title\n##.a\n||b.example^\\\n  $script");
  });

  it.each([
    ["env_chromium", true], ["ext_ublock", true], ["cap_user_stylesheet", true], ["true", true], ["!env_mobile", true], ["env_chromium && !env_firefox", true], ["!env_mobile && (env_firefox || !ext_ubol)", true],
    ["env_mobile", false], ["env_firefox", false], ["env_safari", false], ["env_edge", false], ["ext_ubol", false], ["cap_html_filtering", false], ["cap_unknown", false], ["false", false], ["!env_chromium", false]
  ])("answers the condition %j with %j, as a desktop Chromium does", (condition, isMet) => {
    expect(kept(`!#if ${condition}`, "##.a", "!#else", "##.b", "!#endif", "##.c")).toEqual([isMet ? "##.a" : "##.b", "##.c"]);
  });

  it("keeps a condition within another only where both are met, also with spaces around it", () => {
    expect(kept("!#if env_mobile", "##.a", "!#if env_chromium", "##.b", "!#else", "##.c", "!#endif", "!#else", " !#if env_chromium ", "##.d", "!#if env_safari", "##.e", "!#endif", "!#endif", "!#endif", "##.f"))
      .toEqual(["##.d", "##.f"]);
  });

  it("goes on after an end or an else with no beginning, and leaves out the rest after a beginning with no end", () => {
    expect(kept("!#else", "##.a", "!#endif", "##.b", "!#if env_safari", "##.c")).toEqual(["##.a", "##.b"]);
  });
});
