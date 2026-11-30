/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

// One part of the end-to-end run, as the shared workflow's `--shard=<part>/<parts>` names it. Playwright's own sharding hands each part a
// run of whole spec files in their order, so a part that draws the slow files, such as the blocked-origin table, takes far longer than the
// rest; this deals the listed tests to the parts in turn instead, so each part takes every parts-th test of each file.
export class TestParts {
  private static readonly SHARD_OPTION: RegExp = /^--shard=(\d+)\/(\d+)$/;
  private static readonly SEPARATOR: string = " › ";
  private static readonly SEPARATOR_MARK: string = "›";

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

  // This part's lines of a test list, for Playwright's --test-list, from the JSON report `playwright test --list --reporter json` prints:
  // each test as its project, its file from the run's root and its titles, every parts-th test in the listing's order, from this part's.
  public deal(listing: string): readonly string[] {
    const tests = JsonReader.parse(listing).readObjectArray("suites").flatMap(t => TestParts.suiteTests(t, t.readString("file"), []));
    return tests.filter((_, index) => index % this.parts === this.part - 1);
  }

  private static suiteTests(suite: JsonReader, file: string, titles: readonly string[]): readonly string[] {
    const own = suite.readObjectArray("specs")
      .flatMap(spec => spec.readObjectArray("tests").map(test => TestParts.line(test.readString("projectName"), file, [...titles, spec.readString("title")])));
    const nested = suite.hasField("suites") ? suite.readObjectArray("suites").flatMap(t => TestParts.suiteTests(t, file, [...titles, t.readString("title")])) : [];
    return [...own, ...nested];
  }

  private static line(project: string, file: string, titles: readonly string[]): string {
    const unlisted = titles.find(t => t.includes(TestParts.SEPARATOR_MARK) || t.trim() !== t);
    if (unlisted !== undefined)
      throw new Error(`The test title "${unlisted}" in ${file} can't go in a test list, which splits titles at "${TestParts.SEPARATOR_MARK}" and trims them.`);
    return [`[${project}]`, file, ...titles].join(TestParts.SEPARATOR);
  }
}
