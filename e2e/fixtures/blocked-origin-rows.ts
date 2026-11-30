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

  // What breaks the rule that each row has one test, titled with its case name: in blocked-origins.spec.ts, or in another spec that
  // TESTING.md names on the same line as the row's quoted name, a spec that must exist; and that each blocked-origins.spec.ts test names a row.
  public static problems(rows: readonly string[], tested: readonly string[], testing: string, isSpec: (name: string) => boolean): readonly string[] {
    const problems: string[] = [];
    for (const row of rows) {
      if (tested.includes(row))
        continue;
      const specs = BlockedOriginRows.specsNaming(testing, row);
      if (specs.length === 0)
        problems.push(`"${row}" has no test in ${BlockedOriginRows.SPEC}, and TESTING.md names no other spec for it.`);
      for (const spec of specs.filter(t => !isSpec(t)))
        problems.push(`"${row}" is in ${spec}, as TESTING.md says, but no such spec exists.`);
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
