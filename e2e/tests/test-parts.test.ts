/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdirSync } from "node:fs";

import "@noldova/context.core";

import { describe, expect, it } from "vitest";

import { TestParts } from "../fixtures/test-parts.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { TestTimes } from "../fixtures/test-times.ts";

interface IListedTest {
  readonly projectName: string;
}

interface IListedSpec {
  readonly id: string;
  readonly title: string;
  readonly tests: readonly IListedTest[];
}

class TestListings {
  public static readonly NOT_SELECTED: string = "Playwright's test list for the part doesn't select exactly its dealt tests:";

  public static readonly LISTING: string = JSON.stringify({
    config: { rootDir: "/repo/e2e/specs" },
    suites: [
      {
        title: "agent-bar.spec.ts",
        file: "agent-bar.spec.ts",
        specs: [TestListings.spec("the bar shows")]
      },
      {
        title: "blocked-origins.spec.ts",
        file: "blocked-origins.spec.ts",
        specs: [],
        suites: [
          {
            title: "blocked origins",
            specs: [TestListings.spec("Loopback"), TestListings.spec("Loopback, another port"), TestListings.spec("Private range")],
            suites: [{ title: "History entry no longer allowed", specs: [TestListings.spec("back by the page's history.back()")] }]
          }
        ]
      },
      {
        title: "focus.spec.ts",
        file: "focus.spec.ts",
        specs: [TestListings.spec("keeps the focus", "foreground focus")]
      }
    ]
  });

  public static spec(title: string, project: string = "others"): IListedSpec {
    return { id: `${project}: ${title}`, title, tests: [{ projectName: project }] };
  }

  public static part(shard: string): TestParts {
    const found = TestParts.fromArguments(["--headed", shard]);
    if (found === null)
      throw new Error(`${shard} named no part.`);
    return found;
  }

  public static selection(problems: readonly string[]): string {
    return [TestListings.NOT_SELECTED, ...problems].join("\n");
  }
}

describe("TestParts", () => {
  it("reads the part and the number of parts from --shard among the arguments", () => {
    const found = TestListings.part("--shard=3/4");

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

  it("lists each test as its project, its file and its titles, in the listing's order", () => {
    expect(TestParts.listed(TestListings.LISTING)).toEqual([
      "[others] › agent-bar.spec.ts › the bar shows",
      "[others] › blocked-origins.spec.ts › blocked origins › Loopback",
      "[others] › blocked-origins.spec.ts › blocked origins › Loopback, another port",
      "[others] › blocked-origins.spec.ts › blocked origins › Private range",
      "[others] › blocked-origins.spec.ts › blocked origins › History entry no longer allowed › back by the page's history.back()",
      "[foreground focus] › focus.spec.ts › keeps the focus"
    ]);
  });

  it("lists only the tests whose ids it's given, in groups of tests too", () => {
    const ids = new Set(["others: Private range", "others: back by the page's history.back()", "foreground focus: keeps the focus", "others: gone"]);

    expect(TestParts.listed(TestListings.LISTING, ids)).toEqual([
      "[others] › blocked-origins.spec.ts › blocked origins › Private range",
      "[others] › blocked-origins.spec.ts › blocked origins › History entry no longer allowed › back by the page's history.back()",
      "[foreground focus] › focus.spec.ts › keeps the focus"
    ]);
    expect(TestParts.listed(TestListings.LISTING, new Set())).toEqual([]);
  });

  it("refuses failures of which one isn't among the listed tests, as one of a repetition, also beside one that is", () => {
    const first = "others: Private range";
    const message = (missing: number, all: number): string => `${missing} of the last run's ${all} failures can't be run again by themselves`;

    expect(() => TestParts.expectKnown(TestListings.LISTING, new Set([first, "others: Loopback, repeated"]))).toThrow(message(1, 2));
    expect(() => TestParts.expectKnown(TestListings.LISTING, new Set(["others: Loopback, repeated"]))).toThrow(message(1, 1));
    expect(() => {
      TestParts.expectKnown(TestListings.LISTING, new Set([first]));
      TestParts.expectKnown(TestListings.LISTING, new Set());
    }).not.toThrow();
  });

  it("deals each listed test to the part with the least time so far, where one that runs alone counts twice", () => {
    expect([1, 2, 3, 4].map(t => TestListings.part(`--shard=${t}/4`).deal(TestListings.LISTING))).toEqual([
      ["[foreground focus] › focus.spec.ts › keeps the focus"],
      ["[others] › agent-bar.spec.ts › the bar shows", "[others] › blocked-origins.spec.ts › blocked origins › Private range"],
      ["[others] › blocked-origins.spec.ts › blocked origins › Loopback", "[others] › blocked-origins.spec.ts › blocked origins › History entry no longer allowed › back by the page's history.back()"],
      ["[others] › blocked-origins.spec.ts › blocked origins › Loopback, another port"]
    ]);
    expect(TestListings.part("--shard=1/2").deal(TestListings.LISTING)).toEqual([
      "[others] › blocked-origins.spec.ts › blocked origins › Loopback, another port",
      "[others] › blocked-origins.spec.ts › blocked origins › History entry no longer allowed › back by the page's history.back()",
      "[foreground focus] › focus.spec.ts › keeps the focus"
    ]);
  });

  it("deals the tests of the slowest files first, and gives a part that has them fewer others", () => {
    const listing = JSON.stringify({
      suites: [
        { title: "page.spec.ts", file: "page.spec.ts", specs: ["a", "b", "c", "d"].map(t => TestListings.spec(t)) },
        { title: "kept-tabs.spec.ts", file: "kept-tabs.spec.ts", specs: [TestListings.spec("slow")] }
      ]
    });

    expect([1, 2].map(t => TestListings.part(`--shard=${t}/2`).deal(listing))).toEqual([
      ["[others] › page.spec.ts › d", "[others] › kept-tabs.spec.ts › slow"],
      ["[others] › page.spec.ts › a", "[others] › page.spec.ts › b", "[others] › page.spec.ts › c"]
    ]);
  });

  it("knows the time of spec files that exist alone", () => {
    const specs = new Set(readdirSync(new URL("../specs", import.meta.url)));

    expect([...TestTimes.BY_FILE.keys()].filter(t => !specs.has(t))).toEqual([]);
    expect(["kept-tabs.spec.ts", "page.spec.ts"].map(t => TestTimes.of(t))).toEqual([11, 5]);
  });

  it("deals every test over Noldova Browser to the last part, and fewer others there", () => {
    const listing = JSON.stringify({
      suites: [
        { title: "windows.spec.ts", file: "windows.spec.ts", specs: TestProjects.OVER_BROWSER_APP.map(t => TestListings.spec(`${t} test`, t)) },
        { title: "page.spec.ts", file: "page.spec.ts", specs: ["a", "b", "c", "d", "e"].map(t => TestListings.spec(t)) }
      ]
    });

    expect([1, 2, 3].map(t => TestListings.part(`--shard=${t}/3`).deal(listing))).toEqual([
      ["[others] › page.spec.ts › a", "[others] › page.spec.ts › c", "[others] › page.spec.ts › e"],
      ["[others] › page.spec.ts › b", "[others] › page.spec.ts › d"],
      ["[browser app] › windows.spec.ts › browser app test", "[browser app in front] › windows.spec.ts › browser app in front test"]
    ]);
  });

  it("counts the build of Noldova Browser as time of the last part, which gets fewer others for it", () => {
    const others = Array.from({ length: 14 }, (_, index) => TestListings.spec(`page ${index}`));
    const pages = { title: "page.spec.ts", file: "page.spec.ts", specs: others };
    const app = { title: "windows.spec.ts", file: "windows.spec.ts", specs: [TestListings.spec("window", TestProjects.BROWSER_APP)] };
    const counts = (suites: readonly object[]): readonly number[] =>
      [1, 2].map(t => TestParts.ofProjects(TestListings.part(`--shard=${t}/2`).deal(JSON.stringify({ suites })), [TestProjects.OTHERS]).length);

    expect([counts([pages]), counts([pages, app])]).toEqual([[7, 7], [12, 2]]);
  });

  it("reads the spec file a line names, and refuses a line that names none", () => {
    expect(TestParts.fileOf("[others] › page.spec.ts › group › one")).toBe("page.spec.ts");
    expect(() => TestParts.fileOf("[others] page.spec.ts")).toThrow("The test list's line \"[others] page.spec.ts\" names no file.");
  });

  it("keeps the lines of the named projects, in their order", () => {
    const lines = ["[foreground focus] › focus.spec.ts › one", "[others] › page.spec.ts › two", "[browser app] › windows.spec.ts › three",
      "[browser app in front] › windows.spec.ts › four"];

    expect(TestParts.ofProjects(lines, TestProjects.TOGETHER)).toEqual(lines.slice(1, 3));
    expect(TestParts.ofProjects(lines, TestProjects.ALONE)).toEqual([...lines.slice(0, 1), ...lines.slice(3)]);
  });

  it("puts each test in the group that holds its project", () => {
    const lines = ["[foreground focus] › focus.spec.ts › one", "[others] › page.spec.ts › two", "[browser app] › windows.spec.ts › three",
      "[browser app in front] › windows.spec.ts › four"];

    expect(TestParts.grouped(lines, [TestProjects.TOGETHER, TestProjects.ALONE])).toEqual([lines.slice(1, 3), [...lines.slice(0, 1), ...lines.slice(3)]]);
  });

  it("refuses groups that leave a test's project out, or hold it twice", () => {
    const lines = ["[others] › page.spec.ts › two", "[browser app in front] › windows.spec.ts › four"];
    const refusal = "The groups of projects don't hold each of the run's tests once:\n";

    expect(() => TestParts.grouped(lines, [TestProjects.TOGETHER, [TestProjects.FOREGROUND_FOCUS]]))
      .toThrow(`${refusal}dealt but not grouped: [browser app in front] › windows.spec.ts › four`);
    expect(() => TestParts.grouped(lines, [TestProjects.TOGETHER, [...TestProjects.ALONE, TestProjects.OTHERS]]))
      .toThrow(`${refusal}grouped more than once: [others] › page.spec.ts › two`);
  });

  it("gives each test to one part alone, and every test to some part", () => {
    const dealt = [1, 2, 3].flatMap(t => TestListings.part(`--shard=${t}/3`).deal(TestListings.LISTING));

    expect([dealt.length, new Set(dealt).size, TestListings.part("--shard=1/1").deal(TestListings.LISTING).toSorted()]).toEqual([6, 6, dealt.toSorted()]);
  });

  it("deals nothing to a part beyond the number of tests", () => {
    expect(TestListings.part("--shard=7/7").deal(TestListings.LISTING)).toEqual([]);
  });

  it("refuses a title a test list can't hold, one with the list's separator or with spaces at an end", () => {
    for (const title of ["one › two", " padded"]) {
      const listing = JSON.stringify({ suites: [{ title: "page.spec.ts", file: "page.spec.ts", specs: [TestListings.spec(title)] }] });

      expect(() => TestListings.part("--shard=1/1").deal(listing))
        .toThrow(`The test title "${title}" in page.spec.ts can't go in a test list, which splits titles at "›" and trims them.`);
    }
  });

  it("accepts a part whose test list selects exactly its dealt tests, in any order", () => {
    const dealt = TestListings.part("--shard=1/2").deal(TestListings.LISTING);

    expect(() => TestParts.expectSelected(dealt, dealt.toReversed())).not.toThrow();
  });

  it("refuses a part whose test also selects a group's tests whose titles start with its own", () => {
    const listing = JSON.stringify({
      suites: [{ title: "rows.spec.ts", file: "rows.spec.ts", specs: [TestListings.spec("Loopback")], suites: [{ title: "Loopback", specs: [TestListings.spec("by a link")] }] }]
    });
    const dealt = TestListings.part("--shard=1/2").deal(listing);
    const selected = TestParts.listed(listing);

    expect(() => TestParts.expectSelected(dealt, selected)).toThrow(TestListings.selection(["selected but not dealt: [others] › rows.spec.ts › Loopback › by a link"]));
  });

  it("refuses a part whose dealt test the list selects nothing for, or selects more than once", () => {
    const dealt = ["[others] › page.spec.ts › one", "[others] › page.spec.ts › two"];

    expect(() => TestParts.expectSelected(dealt, ["[others] › page.spec.ts › one"])).toThrow(TestListings.selection(["dealt but not selected: [others] › page.spec.ts › two"]));
    expect(() => TestParts.expectSelected(dealt, [...dealt, "[others] › page.spec.ts › one"]))
      .toThrow(TestListings.selection(["selected more than once: [others] › page.spec.ts › one"]));
  });
});
