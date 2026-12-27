/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PageMove } from "../fixtures/page-move.ts";

describe("PageMove", () => {
  it("ends with the script's answer", async () => {
    await expect(PageMove.untilRunAsync(Promise.resolve("started"))).resolves.toBeUndefined();
  });

  it("ends when the page is gone before the script's answer", async () => {
    const lost = new Error("electronApplication.evaluate: Error: Render frame was disposed before the request completed");

    await expect(PageMove.untilRunAsync(Promise.reject(lost))).resolves.toBeUndefined();
  });

  it("fails with every other error", async () => {
    await expect(PageMove.untilRunAsync(Promise.reject(new Error("The app has 0 views, not one.")))).rejects.toThrow("The app has 0 views, not one.");
  });
});
