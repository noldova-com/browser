/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BlockedOriginRows {
  public static readonly SPEC: string = "blocked-origins.spec.ts";

  private static readonly SECTION: string = "### Blocked origins";
  private static readonly HEADER: string = "| Case |";
  private static readonly SPEC_NAME: RegExp = /`([a-z][a-z-]*\.spec\.ts)`/g;
  private static readonly TITLE: RegExp = /\btest(?:\.describe)?\(\s*"((?:[^"\\]|\\.)*)"/g;
  private static readonly ESCAPE: RegExp = /\\(.)/g;

  // The case names of the security model's blocked-origin table, in its order.
  public static read(securityModel: string): readonly string[] {
    const start = securityModel.indexOf(BlockedOriginRows.SECTION);
    if (start < 0)
      return [];
    const end = securityModel.indexOf("\n#", start + BlockedOriginRows.SECTION.length);
    const section = securityModel.slice(start, end < 0 ? undefined : end);
    return section.split("\n")
      .filter(t => t.startsWith("| ") && !t.startsWith(BlockedOriginRows.HEADER))
      .map(t => t.slice(2, t.indexOf(" |", 2)));
  }

  // The titles a spec's source gives its tests and groups as double-quoted literals, unescaped, which is how a row's test in another spec
  // carries its row's case name; a title built from data, as a loop's, is not among them.
  public static titles(source: string): readonly string[] {
    return [...source.matchAll(BlockedOriginRows.TITLE)].map(t => (t[1] ?? "").replace(BlockedOriginRows.ESCAPE, "$1"));
  }

  // What breaks the rule that each row has a test titled with its case name: in blocked-origins.spec.ts, or in another spec that TESTING.md
  // names on the same line as the row's quoted name, whose source titles a test or group with it; and that each blocked-origins.spec.ts test
  // names a row. titlesOf gives a spec's titles, or null when no such spec exists.
  public static problems(rows: readonly string[], tested: readonly string[], testing: string, titlesOf: (spec: string) => readonly string[] | null): readonly string[] {
    const problems: string[] = [];
    for (const row of rows.filter(t => !tested.includes(t))) {
      const specs = BlockedOriginRows.specsNaming(testing, row);
      if (specs.length === 0)
        problems.push(`"${row}" has no test in ${BlockedOriginRows.SPEC}, and TESTING.md names no other spec for it.`);
      if (specs.some(t => titlesOf(t)?.includes(row) === true))
        continue;
      for (const spec of specs)
        problems.push(titlesOf(spec) === null
          ? `"${row}" is in ${spec}, as TESTING.md says, but no such spec exists.`
          : `"${row}" is in ${spec}, as TESTING.md says, but no test or group there is titled with it.`);
    }
    for (const title of tested.filter(t => !rows.includes(t)))
      problems.push(`${BlockedOriginRows.SPEC}'s test "${title}" names no row of the table.`);
    return problems;
  }

  private static specsNaming(testing: string, row: string): readonly string[] {
    const quoted = `"${row}"`;
    return [...new Set(testing.split("\n").filter(t => t.includes(quoted)).flatMap(t => [...t.matchAll(BlockedOriginRows.SPEC_NAME)].map(m => m[1] ?? "")))]
      .filter(t => t !== BlockedOriginRows.SPEC);
  }
}
