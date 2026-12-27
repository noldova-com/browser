/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { TestProjects } from "./test-projects.ts";
import { TestTimes } from "./test-times.ts";

// One part of the end-to-end run, as the shared workflow's `--shard=<part>/<parts>` names it. Playwright's own sharding hands each part a
// run of whole spec files in their order, so a part that draws the slow files, such as the blocked-origin table, takes far longer than the
// rest; this deals each listed test, the slowest first, to the part whose tests take the least time so far, as TestTimes has it. The tests
// over Noldova Browser all go to the last part, so no other part builds that app, and that part gets fewer others.
export class TestParts {
  private static readonly SHARD_OPTION: RegExp = /^--shard=(\d+)\/(\d+)$/;
  private static readonly SEPARATOR: string = " › ";
  private static readonly SEPARATOR_MARK: string = "›";
  private static readonly LINE_BREAK: string = "\n";
  private static readonly NOT_GROUPED: string = "The groups of projects don't hold each of the run's tests once:";
  private static readonly NOT_SELECTED: string = "Playwright's test list for the part doesn't select exactly its dealt tests:";

  public readonly part: number;
  public readonly parts: number;

  private constructor(part: number, parts: number) {
    this.part = part;
    this.parts = parts;
  }

  // The part the arguments' `--shard=<part>/<parts>` names, or null when none does.
  public static fromArguments(args: readonly string[]): TestParts | null {
    const found = args.map(t => TestParts.SHARD_OPTION.exec(t)).find(t => t !== null);
    if (found === undefined)
      return null;
    const part = Number(found[1]);
    const parts = Number(found[2]);
    if (parts < 1 || part < 1 || part > parts)
      throw new Error(`--shard=${part}/${parts} names no part: a part is from 1 to the number of parts, which is 1 or more.`);
    return new TestParts(part, parts);
  }

  // The arguments without `--shard=<part>/<parts>`, which the part's test list replaces.
  public static withoutShard(args: readonly string[]): readonly string[] {
    return args.filter(t => !TestParts.SHARD_OPTION.test(t));
  }

  // Each test of the JSON report `playwright test --list --reporter json` prints, as a line of a test list for Playwright's --test-list:
  // its project, its file from the run's root and its titles, in the listing's order. Given the ids of some tests, only theirs.
  public static listed(listing: string, ids: ReadonlySet<string> | null = null): readonly string[] {
    return JsonReader.parse(listing).readObjectArray("suites").flatMap(t => TestParts.suiteTests(t, t.readString("file"), [], ids));
  }

  // Throws unless the tests Playwright selects from a part's test list are the part's dealt tests, each once. Playwright matches a line to
  // every test whose titles start with the line's, so a test sharing its title with a group would also select the group's tests, and a
  // line it reads differently from how it was written selects nothing.
  public static expectSelected(dealt: readonly string[], selected: readonly string[]): void {
    TestParts.expectSame(TestParts.NOT_SELECTED, "selected", dealt, selected);
  }

  // Throws unless the listing of every test has each of the ids. One that failed only in a repetition has an id of its own there, so a run
  // of the others would pass and leave that failure out.
  public static expectKnown(listing: string, ids: ReadonlySet<string>): void {
    const missing = ids.size - TestParts.listed(listing, ids).length;
    if (missing > 0)
      throw new Error(`${missing} of the last run's ${ids.size} failures can't be run again by themselves: they came in a repetition, or their tests are gone. Name the tests to run instead of --last-failed.`);
  }

  // The lines of each group of projects' tests, in their order. Throws unless every line is in one group alone, so a project that no group
  // names, or two do, fails the run rather than leaves its tests out or runs them twice.
  public static grouped(lines: readonly string[], groups: readonly (readonly string[])[]): readonly (readonly string[])[] {
    const grouped = groups.map(t => TestParts.ofProjects(lines, t));
    TestParts.expectSame(TestParts.NOT_GROUPED, "grouped", lines, grouped.flat());
    return grouped;
  }

  private static expectSame(message: string, verb: string, dealt: readonly string[], selected: readonly string[]): void {
    const wanted = new Set(dealt);
    const chosen = new Set(selected);
    const problems = [
      ...[...chosen].filter(t => selected.indexOf(t) !== selected.lastIndexOf(t)).map(t => `${verb} more than once: ${t}`),
      ...[...chosen].filter(t => !wanted.has(t)).map(t => `${verb} but not dealt: ${t}`),
      ...dealt.filter(t => !chosen.has(t)).map(t => `dealt but not ${verb}: ${t}`)
    ];
    if (problems.length > 0)
      throw new Error([message, ...problems].join(TestParts.LINE_BREAK));
  }

  // The lines of the given projects' tests, in their order.
  public static ofProjects(lines: readonly string[], projects: readonly string[]): readonly string[] {
    return lines.filter(t => projects.some(project => t.startsWith(`[${project}]${TestParts.SEPARATOR}`)));
  }

  // The spec file a line of a test list names. Throws when it names none, since every test would then count with the usual time.
  public static fileOf(line: string): string {
    const file = line.split(TestParts.SEPARATOR)[1];
    if (file === undefined)
      throw new Error(`The test list's line "${line}" names no file.`);
    return file;
  }

  // This part's lines of a test list, in the listing's order.
  public deal(listing: string): readonly string[] {
    const listed = TestParts.listed(listing);
    const overBrowserApp = TestParts.ofProjects(listed, TestProjects.OVER_BROWSER_APP);
    const build = overBrowserApp.length === 0 ? 0 : TestTimes.BROWSER_APP_BUILD;
    const times = Array.from({ length: this.parts }, (_, index) => index === this.parts - 1 ? overBrowserApp.reduce((sum, line) => sum + TestParts.timeOf(line), build) : 0);
    const dealt = new Set(this.part === this.parts ? overBrowserApp : []);
    const last = new Set(overBrowserApp);
    for (const line of listed.filter(t => !last.has(t)).toSorted((first, second) => TestParts.timeOf(second) - TestParts.timeOf(first))) {
      const part = times.indexOf(Math.min(...times));
      times[part] = (times[part] ?? 0) + TestParts.timeOf(line);
      if (part === this.part - 1)
        dealt.add(line);
    }
    return listed.filter(t => dealt.has(t));
  }

  // The time the test adds to its part. One that runs alone counts twice, since of the others two run at a time.
  private static timeOf(line: string): number {
    const time = TestTimes.of(TestParts.fileOf(line));
    return TestParts.ofProjects([line], TestProjects.ALONE).length === 0 ? time : 2 * time;
  }

  private static suiteTests(suite: JsonReader, file: string, titles: readonly string[], ids: ReadonlySet<string> | null): readonly string[] {
    const own = suite.readObjectArray("specs").filter(t => ids === null || ids.has(t.readString("id")))
      .flatMap(spec => spec.readObjectArray("tests").map(test => TestParts.line(test.readString("projectName"), file, [...titles, spec.readString("title")])));
    const nested = suite.hasField("suites") ? suite.readObjectArray("suites").flatMap(t => TestParts.suiteTests(t, file, [...titles, t.readString("title")], ids)) : [];
    return [...own, ...nested];
  }

  private static line(project: string, file: string, titles: readonly string[]): string {
    const unlisted = titles.find(t => t.includes(TestParts.SEPARATOR_MARK) || t.trim() !== t);
    if (unlisted !== undefined)
      throw new Error(`The test title "${unlisted}" in ${file} can't go in a test list, which splits titles at "${TestParts.SEPARATOR_MARK}" and trims them.`);
    return [`[${project}]`, file, ...titles].join(TestParts.SEPARATOR);
  }
}
