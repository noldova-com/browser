/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { TabNotPersonsException } from "../../src/exceptions/tab-not-persons.exception.ts";

describe("TabNotPersonsException", () => {
  it("keeps its message", () => {
    const exception: TabNotPersonsException = new TabNotPersonsException();

    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("TabNotPersonsException");
    expect(exception.message).toBe("Only a page open in the person's own workspace can be shared.");
  });
});
