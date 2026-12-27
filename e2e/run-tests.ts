/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TestAppLayout } from "./fixtures/test-app-layout.ts";
import { TestParts } from "./fixtures/test-parts.ts";
import { TestProjects } from "./fixtures/test-projects.ts";

// Runs the end-to-end test with Playwright, passing its arguments on. It lists the tests, given `--shard=<part>/<parts>` takes this part's as
// TestParts deals them, and runs them from test lists kept beside the reports, once Playwright lists exactly those tests from them: first
// the tests that need no foreground focus, two at a time, then, also after a failure, the ones that need it, one at a time, with a report
// of their own. Arguments that name a project or ask Playwright for something else than a plain run go to one run of it as they are.
class EndToEndRun {
  private static readonly PLAYWRIGHT: string = fileURLToPath(new URL("../node_modules/playwright/cli.js", import.meta.url));
  private static readonly CONFIG: string = fileURLToPath(new URL("playwright.config.ts", import.meta.url));
  private static readonly PASSED_ON: RegExp = /^--(?:project|list|ui|debug|test-list|repeat-each|help)(?:=|$)/;
  private static readonly WORKERS: string = "2";
  private static readonly FOCUS_FOLDER: string = path.join(TestAppLayout.REPORT_FOLDER, "foreground-focus");
  private static readonly LISTING_BYTES: number = 64 * 1024 * 1024;

  public static async runAsync(args: readonly string[]): Promise<number> {
    const parts = TestParts.fromArguments(args);
    const rest = TestParts.withoutShard(args);
    if (parts === null && rest.some(t => EndToEndRun.PASSED_ON.test(t)))
      return EndToEndRun.test(rest);
    const listing = EndToEndRun.list(rest);
    const lines = parts === null ? TestParts.listed(listing) : parts.deal(listing);
    const name = parts === null ? "all" : `part-${parts.part}-of-${parts.parts}`;
    console.log(`${name} runs ${lines.length} tests.`);
    const together = await EndToEndRun.runListAsync(name, TestParts.ofProjects(lines, [TestProjects.BROWSER_APP, TestProjects.OTHERS]), ["--workers", EndToEndRun.WORKERS, ...rest]);
    const alone = await EndToEndRun.runListAsync(`${name}-foreground-focus`, TestParts.ofProjects(lines, [TestProjects.FOREGROUND_FOCUS]), [...rest, "--workers", "1"], EndToEndRun.FOCUS_FOLDER);
    return together === 0 ? alone : together;
  }

  private static async runListAsync(name: string, lines: readonly string[], args: readonly string[], report: string = TestAppLayout.REPORT_FOLDER): Promise<number> {
    if (lines.length === 0)
      return 0;
    const list = path.join(TestAppLayout.REPORT_FOLDER, `${name}.txt`);
    await mkdir(TestAppLayout.REPORT_FOLDER, { recursive: true });
    await writeFile(list, `${lines.join("\n")}\n`);
    TestParts.expectSelected(lines, TestParts.listed(EndToEndRun.list(["--test-list", list, ...args])));
    return EndToEndRun.test(["--test-list", list, ...args], report);
  }

  private static list(args: readonly string[]): string {
    const listing = spawnSync(process.execPath, [EndToEndRun.PLAYWRIGHT, "test", "--config", EndToEndRun.CONFIG, "--list", "--reporter", "json", ...args],
      { encoding: "utf8", maxBuffer: EndToEndRun.LISTING_BYTES });
    if (listing.status !== 0)
      throw new Error(`Playwright didn't list the tests: ${listing.stderr}${listing.stdout}`);
    return listing.stdout;
  }

  private static test(args: readonly string[], report: string = TestAppLayout.REPORT_FOLDER): number {
    return spawnSync(process.execPath, [EndToEndRun.PLAYWRIGHT, "test", "--config", EndToEndRun.CONFIG, ...args],
      { stdio: "inherit", env: { ...process.env, [TestAppLayout.REPORT_VARIABLE]: report } }).status ?? 1;
  }
}

process.exitCode = await EndToEndRun.runAsync(process.argv.slice(2));
