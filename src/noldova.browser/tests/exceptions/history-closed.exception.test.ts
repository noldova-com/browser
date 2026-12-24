/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { HistoryClosedException } from "../../src/exceptions/history-closed.exception.ts";

describe("HistoryClosedException", () => {
  it("keeps its message", () => {
    const exception: HistoryClosedException = new HistoryClosedException();

    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("HistoryClosedException");
    expect(exception.message).toBe("The browsing history is closed.");
  });
});
