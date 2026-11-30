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

// Runs the end-to-end test with Playwright, passing its arguments on; given `--shard=<part>/<parts>`, it lists the tests, deals them to the
// parts in turn as TestParts does, and runs this part's from a test list kept beside the report, once Playwright lists exactly those
// tests from it.
class EndToEndRun {
  private static readonly PLAYWRIGHT: string = fileURLToPath(new URL("../node_modules/playwright/cli.js", import.meta.url));
  private static readonly CONFIG: string = fileURLToPath(new URL("playwright.config.ts", import.meta.url));
  private static readonly LISTING_BYTES: number = 64 * 1024 * 1024;

  public static async runAsync(args: readonly string[]): Promise<number> {
    const parts = TestParts.fromArguments(args);
    if (parts === null)
      return EndToEndRun.test(args);
    const rest = TestParts.withoutShard(args);
    const list = path.join(TestAppLayout.REPORT_FOLDER, `part-${parts.part}-of-${parts.parts}.txt`);
    const lines = parts.deal(EndToEndRun.list(rest));
    await mkdir(TestAppLayout.REPORT_FOLDER, { recursive: true });
    await writeFile(list, `${lines.join("\n")}\n`);
    TestParts.expectSelected(lines, TestParts.listed(EndToEndRun.list(["--test-list", list, ...rest])));
    console.log(`Part ${parts.part} of ${parts.parts} runs ${lines.length} tests, one in ${parts.parts} of the listing, as ${list} lists them.`);
    return EndToEndRun.test(["--test-list", list, ...rest]);
  }

  private static list(args: readonly string[]): string {
    const listing = spawnSync(process.execPath, [EndToEndRun.PLAYWRIGHT, "test", "--config", EndToEndRun.CONFIG, "--list", "--reporter", "json", ...args],
      { encoding: "utf8", maxBuffer: EndToEndRun.LISTING_BYTES });
    if (listing.status !== 0)
      throw new Error(`Playwright didn't list the tests: ${listing.stderr}`);
    return listing.stdout;
  }

  private static test(args: readonly string[]): number {
    return spawnSync(process.execPath, [EndToEndRun.PLAYWRIGHT, "test", "--config", EndToEndRun.CONFIG, ...args], { stdio: "inherit" }).status ?? 1;
  }
}

process.exitCode = await EndToEndRun.runAsync(process.argv.slice(2));
