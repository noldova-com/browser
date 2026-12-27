/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { defineConfig } from "playwright/test";

import { HangLimits } from "./fixtures/hang-limits.ts";
import { TestAppLayout } from "./fixtures/test-app-layout.ts";
import { TestProjects } from "./fixtures/test-projects.ts";

const BROWSER_APP = new RegExp(TestProjects.BROWSER_APP_TAG);
// The tests that need the operating system's foreground focus, which no platform isolates per process, so they run last, one at a time,
// as the README's Checks section lists them: run-tests.ts runs their projects after the others have ended, also when a test there failed.
const FOREGROUND_FOCUS = new RegExp(TestProjects.FOREGROUND_FOCUS_TAG);
const BOTH = new RegExp(`(?=.*${TestProjects.BROWSER_APP_TAG})(?=.*${TestProjects.FOREGROUND_FOCUS_TAG})`);
const REPORT_FOLDER = process.env[TestAppLayout.REPORT_VARIABLE] ?? TestAppLayout.REPORT_FOLDER;

export default defineConfig({
  testDir: path.join(import.meta.dirname, "specs"),
  testMatch: "*.spec.ts",
  timeout: HangLimits.CI_TEST_COVERS_A_COLD_APP_START_AND_QUIT_MS,
  expect: { timeout: HangLimits.CI_TEST_COVERS_A_COLD_APP_START_AND_QUIT_MS },
  // run-tests.ts gives the tests that need no foreground focus more workers.
  workers: 1,
  retries: 0,
  fullyParallel: false,
  forbidOnly: true,
  // A failed test keeps the trace of its steps and Playwright calls, so a hang names where it waited; a passed test's trace is dropped.
  use: { trace: "retain-on-failure" },
  outputDir: path.join(REPORT_FOLDER, "results"),
  reporter: [["list", { printFailuresInline: true }], ["json", { outputFile: path.join(REPORT_FOLDER, "report.json") }],
    [path.join(import.meta.dirname, "fixtures", "machine-reporter.ts")]],
  projects: [
    // One worker, since each worker that runs such a test builds the app, in the same folder; first, so the other worker runs others meanwhile.
    { name: TestProjects.BROWSER_APP, grep: BROWSER_APP, grepInvert: FOREGROUND_FOCUS, workers: 1 },
    { name: TestProjects.OTHERS, grepInvert: [BROWSER_APP, FOREGROUND_FOCUS] },
    { name: TestProjects.FOREGROUND_FOCUS, grep: FOREGROUND_FOCUS, grepInvert: BROWSER_APP },
    { name: TestProjects.BROWSER_APP_IN_FRONT, grep: BOTH, workers: 1 }
  ]
});
