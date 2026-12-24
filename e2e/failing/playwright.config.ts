/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { defineConfig } from "playwright/test";

import { TestAppLayout } from "../fixtures/test-app-layout.ts";
import config from "../playwright.config.ts";

// Runs shared-app.spec.ts beside this file, one of whose tests fails on purpose, for ../specs/shared-app.spec.ts to read its report.
export default defineConfig({
  ...config,
  testDir: import.meta.dirname,
  outputDir: path.join(TestAppLayout.REPORT_FOLDER, "failing"),
  reporter: "json",
  projects: [{ name: "failing" }]
});
