/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { ShareRequestInvalidException } from "../../src/exceptions/share-request-invalid.exception.ts";
import { WindowRequestMalformedException } from "../../src/exceptions/window-request-malformed.exception.ts";

describe("ShareRequestInvalidException", () => {
  it("keeps its message", () => {
    const exception: ShareRequestInvalidException = new ShareRequestInvalidException();

    expect(exception).toBeInstanceOf(WindowRequestMalformedException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("ShareRequestInvalidException");
    expect(exception.message).toBe("The share needs the session's id, 1 to 256 characters, and the agent's name, at most 80 characters.");
  });
});
