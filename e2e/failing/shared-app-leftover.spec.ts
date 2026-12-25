/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { expect } from "playwright/test";

import { sharedAppTest } from "../fixtures/shared-app-test.ts";

// Passes, but leaves behind what sends a request as the app's main process ends, whichever way it ends.
sharedAppTest("first, which leaves a request behind", async ({ app, sharedApp }) => {
  await app.application.evaluate((_electron, [node, address]: readonly string[]) => {
    process.on("exit", () => {
      process.getBuiltinModule("node:child_process").spawnSync(node ?? "", ["-e", `fetch("${address ?? ""}/left").catch(() => undefined)`]);
    });
  }, [process.execPath, sharedApp.proxy.address]);
});

sharedAppTest("second", async ({ app }) => {
  await expect(app.window.locator("nol-window")).toBeVisible();
});

sharedAppTest("third", async ({ app }) => {
  await expect(app.window.locator("nol-window")).toBeVisible();
});
