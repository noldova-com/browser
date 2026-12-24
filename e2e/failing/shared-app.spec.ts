/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { sharedAppTest } from "../fixtures/shared-app-test.ts";

sharedAppTest("first", async ({ app }) => {
  await expect(app.window.locator("nol-window")).toBeVisible();
});

sharedAppTest("second, which fails", async ({ app }) => {
  await expect(app.window.locator("nol-window")).toBeVisible();
  throw new Error("This test fails on purpose.");
});

sharedAppTest("third", async ({ app }) => {
  await expect(app.window.locator("nol-window")).toBeVisible();
});

sharedAppTest("fourth", async ({ app }) => {
  await expect(app.window.locator("nol-window")).toBeVisible();
});
