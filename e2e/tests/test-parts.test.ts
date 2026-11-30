/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";

import { TestParts } from "../fixtures/test-parts.ts";

const spec = (title: string, project: string = "others"): object => ({ title, tests: [{ projectName: project }] });

const LISTING = JSON.stringify({
  config: { rootDir: "/repo/e2e/specs" },
  suites: [
    {
      title: "agent-bar.spec.ts",
      file: "agent-bar.spec.ts",
      specs: [spec("the bar shows")]
    },
    {
      title: "blocked-origins.spec.ts",
      file: "blocked-origins.spec.ts",
      specs: [],
      suites: [
        {
          title: "blocked origins",
          specs: [spec("Loopback"), spec("Loopback, another port"), spec("Private range")],
          suites: [{ title: "History entry no longer allowed", specs: [spec("back by the page's history.back()")] }]
        }
      ]
    },
    {
      title: "focus.spec.ts",
      file: "focus.spec.ts",
      specs: [spec("keeps the focus", "foreground focus")]
    }
  ]
});

function part(shard: string): TestParts {
  const found = TestParts.fromArguments(["--headed", shard]);
  if (found === null)
    throw new Error(`${shard} named no part.`);
  return found;
}

describe("TestParts", () => {
  it("reads the part and the number of parts from --shard among the arguments", () => {
    const found = part("--shard=3/4");

    expect([found.part, found.parts]).toEqual([3, 4]);
  });

  it("reads no part from arguments without --shard, or with --shard in another form", () => {
    expect([TestParts.fromArguments([]), TestParts.fromArguments(["blocked-origins.spec.ts"]), TestParts.fromArguments(["--shard", "1/4"])]).toEqual([null, null, null]);
  });

  it("refuses a part outside 1 to the number of parts, and no parts", () => {
    for (const shard of ["--shard=0/4", "--shard=5/4", "--shard=1/0"])
      expect(() => TestParts.fromArguments([shard])).toThrow(`${shard} names no part: a part is from 1 to the number of parts, which is 1 or more.`);
  });

  it("drops --shard from the arguments and keeps the rest in their order", () => {
    expect(TestParts.withoutShard(["--headed", "--shard=2/4", "page.spec.ts"])).toEqual(["--headed", "page.spec.ts"]);
  });

  it("deals the listed tests to the parts in turn, each as its project, its file and its titles, so a file's tests spread over every part", () => {
    expect([1, 2, 3, 4].map(t => part(`--shard=${t}/4`).deal(LISTING))).toEqual([
      ["[others] › agent-bar.spec.ts › the bar shows", "[others] › blocked-origins.spec.ts › blocked origins › History entry no longer allowed › back by the page's history.back()"],
      ["[others] › blocked-origins.spec.ts › blocked origins › Loopback", "[foreground focus] › focus.spec.ts › keeps the focus"],
      ["[others] › blocked-origins.spec.ts › blocked origins › Loopback, another port"],
      ["[others] › blocked-origins.spec.ts › blocked origins › Private range"]
    ]);
    expect(part("--shard=1/2").deal(LISTING)).toEqual([
      "[others] › agent-bar.spec.ts › the bar shows",
      "[others] › blocked-origins.spec.ts › blocked origins › Loopback, another port",
      "[others] › blocked-origins.spec.ts › blocked origins › History entry no longer allowed › back by the page's history.back()"
    ]);
  });

  it("gives each test to one part alone, and every test to some part", () => {
    const dealt = [1, 2, 3].flatMap(t => part(`--shard=${t}/3`).deal(LISTING));

    expect([dealt.length, new Set(dealt).size, part("--shard=1/1").deal(LISTING).toSorted()]).toEqual([6, 6, dealt.toSorted()]);
  });

  it("deals nothing to a part beyond the number of tests", () => {
    expect(part("--shard=7/7").deal(LISTING)).toEqual([]);
  });

  it("refuses a title a test list can't hold, one with the list's separator or with spaces at an end", () => {
    for (const title of ["one › two", " padded"]) {
      const listing = JSON.stringify({ suites: [{ title: "page.spec.ts", file: "page.spec.ts", specs: [spec(title)] }] });

      expect(() => part("--shard=1/1").deal(listing))
        .toThrow(`The test title "${title}" in page.spec.ts can't go in a test list, which splits titles at "›" and trims them.`);
    }
  });
});
