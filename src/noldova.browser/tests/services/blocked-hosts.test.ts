/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { parseFilters } from "@ghostery/adblocker";
import { describe, expect, it } from "vitest";

import { BlockedHosts } from "../../src/services/blocked-hosts.ts";

// Which of the hosts' plain rules the lists' rules make needless.
function coveredBy(rules: readonly string[], ...hosts: readonly string[]): readonly boolean[] {
  const blocked: BlockedHosts = new BlockedHosts(parseFilters(rules.join("\n")).networkFilters);
  return parseFilters(hosts.map(t => `||${t}^`).join("\n")).networkFilters.map(t => blocked.covers(t));
}

describe("BlockedHosts", () => {
  it("covers a host a plain rule names and its subdomains, and no other", () => {
    expect(coveredBy(["||ads.example^"], "ads.example", "a.b.ads.example", "notads.example", "example", "ads.example.org")).toEqual([true, true, false, false, false]);
  });

  it("covers nothing by a rule with a condition, an exception or a rule a list takes back", () => {
    const rules: readonly string[] = [
      "||a.example^$third-party", "||b.example^$script", "||c.example^$domain=news.example", "||d.example/path", "@@||e.example^", "||f.example^", "||f.example^$badfilter",
      "||g.example^$denyallow=x.example,domain=news.example", "||h.example"
    ];

    expect(coveredBy(rules, ..."abcdefgh".split("").map(t => `${t}.example`))).toEqual(Array.from({ length: 8 }, () => false));
  });

  it("doesn't cover a name that holds the rule's host twice, which the engine's rule doesn't block", () => {
    expect(coveredBy(["||cdn.example^"], "a.cdn.example.b.cdn.example", "cdn.examplea.cdn.example")).toEqual([false, false]);
  });

  it("covers only a plain rule", () => {
    const blocked: BlockedHosts = new BlockedHosts(parseFilters("||ads.example^").networkFilters);

    expect(parseFilters("||ads.example^$important\n@@||ads.example^\n||ads.example/a").networkFilters.map(t => blocked.covers(t))).toEqual([false, false, false]);
  });
});
