/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { HistoryNotOpenedException } from "../../src/exceptions/history-not-opened.exception.ts";

describe("HistoryNotOpenedException", () => {
  it("says why the history isn't there, and keeps the cause", () => {
    const cause: Error = new Error("newer");
    const exception: HistoryNotOpenedException = new HistoryNotOpenedException(String(cause), new ExceptionOptions(cause));

    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect([exception.name, exception.cause]).toEqual(["HistoryNotOpenedException", cause]);
    expect(exception.message).toBe("The browsing history can't be opened, so nothing is saved in it until it can be, which the app's next start tries at the latest, or it is cleared: Error: newer");
  });
});
