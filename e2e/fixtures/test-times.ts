/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// About how long one test of a spec file takes, in seconds, as measured in CI on Linux x64 on 2026-12-27. Only the ratios count, which are
// much the same on every system. A file whose tests take two seconds more or less than most has an entry; a stale one makes the parts less
// even and nothing else.
export class TestTimes {
  public static readonly BROWSER_APP_BUILD: number = 40;
  public static readonly MOST: number = 5;
  public static readonly BY_FILE: ReadonlyMap<string, number> = new Map([
    ["ad-blocker.spec.ts", 7],
    ["agent-tools.spec.ts", 8],
    ["hanging-start.spec.ts", 2],
    ["kept-tabs.spec.ts", 11],
    ["keys.spec.ts", 3],
    ["local-addresses.spec.ts", 18],
    ["new-windows.spec.ts", 12],
    ["relay-refusals.spec.ts", 0.4],
    ["saved-files.spec.ts", 7],
    ["shared-app.spec.ts", 7],
    ["site-data.spec.ts", 7],
    ["start-tabs.spec.ts", 10],
    ["test-app.spec.ts", 7]
  ]);

  public static of(file: string): number {
    return TestTimes.BY_FILE.get(file) ?? TestTimes.MOST;
  }
}
