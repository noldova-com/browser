/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { JsonReader } from "@noldova/context.json";

import { TestAppLayout } from "./fixtures/test-app-layout.ts";
import { TestParts } from "./fixtures/test-parts.ts";
import { TestProjects } from "./fixtures/test-projects.ts";
import { TestRunArguments } from "./fixtures/test-run-arguments.ts";

// Runs the end-to-end test with Playwright, passing its arguments on. It lists the tests, given `--shard=<part>/<parts>` takes this part's as
// TestParts deals them, and runs them from test lists kept beside the reports, once Playwright lists exactly those tests from them: first
// the tests that need no foreground focus, two at a time, then, also after a failure, the ones that need it, one at a time, with a report
// of their own. Arguments that ask Playwright for something else than a plain run go to one run of it, with one worker.
class EndToEndRun {
  private static readonly PLAYWRIGHT: string = fileURLToPath(new URL("../node_modules/playwright/cli.js", import.meta.url));
  private static readonly CONFIG: string = fileURLToPath(new URL("playwright.config.ts", import.meta.url));
  private static readonly FOCUS_FOLDER: string = path.join(TestAppLayout.REPORT_FOLDER, "foreground-focus");
  // Where Playwright keeps the ids of the tests that failed in a run with this report folder.
  private static readonly LAST_RUN: string = path.join("results", ".last-run.json");
  // Names another place for that file, which would be one for both groups.
  private static readonly LAST_RUN_VARIABLE: string = "PLAYWRIGHT_LAST_RUN_OUTPUT_FILE";
  private static readonly LISTING_BYTES: number = 64 * 1024 * 1024;

  public static async runAsync(args: readonly string[]): Promise<number> {
    const run = new TestRunArguments(args);
    if (process.env[EndToEndRun.LAST_RUN_VARIABLE] !== undefined)
      throw new Error(`The end-to-end run takes no ${EndToEndRun.LAST_RUN_VARIABLE}: each of its two groups keeps its own failures.`);
    if (run.isPassedOn) {
      if (!run.runsNothing)
        await EndToEndRun.forgetFailuresAsync(EndToEndRun.FOCUS_FOLDER);
      return EndToEndRun.test(run.forAlone);
    }
    const failed = run.isLastFailed ? await EndToEndRun.readFailuresAsync() : null;
    if (failed !== null)
      TestParts.expectKnown(EndToEndRun.list([]), failed);
    const listing = EndToEndRun.list(run.forListing);
    const lines = run.parts === null ? TestParts.listed(listing, failed) : run.parts.deal(listing);
    if (failed !== null && failed.size > 0 && lines.length === 0)
      throw new Error("None of the tests that failed in the last run are among those the arguments name.");
    const name = run.parts === null ? "all" : `part-${run.parts.part}-of-${run.parts.parts}`;
    const [together = [], alone = []] = TestParts.grouped(lines, [TestProjects.TOGETHER, TestProjects.ALONE]);
    console.log(`${name} runs ${lines.length} tests.`);
    const togetherEnd = await EndToEndRun.runListAsync(name, together, run.forListing, run.forTogether, TestAppLayout.REPORT_FOLDER);
    const aloneEnd = await EndToEndRun.runListAsync(`${name}-foreground-focus`, alone, run.forListing, run.forAlone, EndToEndRun.FOCUS_FOLDER);
    return togetherEnd === 0 ? aloneEnd : togetherEnd;
  }

  // A group without a test forgets its failures of an earlier run, which the next --last-failed would take for this run's.
  private static async runListAsync(name: string, lines: readonly string[], listArgs: readonly string[], args: readonly string[], report: string): Promise<number> {
    if (lines.length === 0) {
      await EndToEndRun.forgetFailuresAsync(report);
      return 0;
    }
    const list = path.join(TestAppLayout.REPORT_FOLDER, `${name}.txt`);
    await mkdir(TestAppLayout.REPORT_FOLDER, { recursive: true });
    await writeFile(list, `${lines.join("\n")}\n`);
    TestParts.expectSelected(lines, TestParts.listed(EndToEndRun.list(["--test-list", list, ...listArgs])));
    return EndToEndRun.test(["--test-list", list, ...args], report);
  }

  private static async readFailuresAsync(): Promise<ReadonlySet<string>> {
    const kept = await Promise.all([TestAppLayout.REPORT_FOLDER, EndToEndRun.FOCUS_FOLDER].map(t => readFile(path.join(t, EndToEndRun.LAST_RUN), "utf8").catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT")
        return null;
      throw error;
    })));
    const runs = kept.filter(t => t !== null);
    if (runs.length === 0)
      throw new Error("No earlier run left its failures, so --last-failed has nothing to go by.");
    return new Set(runs.flatMap(t => JsonReader.parse(t).readStringArray("failedTests")));
  }

  private static forgetFailuresAsync(report: string): Promise<void> {
    return rm(path.join(report, EndToEndRun.LAST_RUN), { force: true });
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
