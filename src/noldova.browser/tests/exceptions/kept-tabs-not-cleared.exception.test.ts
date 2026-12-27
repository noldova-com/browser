/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { KeptTabsNotClearedException } from "../../src/exceptions/kept-tabs-not-cleared.exception.ts";

describe("KeptTabsNotClearedException", () => {
  it("keeps its message", () => {
    const exception: KeptTabsNotClearedException = new KeptTabsNotClearedException();

    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("KeptTabsNotClearedException");
    expect(exception.message).toBe("What is kept of the open tabs for the next start couldn't be cleared yet.");
  });
});
