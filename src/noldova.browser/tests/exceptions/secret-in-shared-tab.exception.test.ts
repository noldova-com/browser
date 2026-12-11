/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolFailure, ToolFailureCode } from "@noldova/desktop.runtime";
import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { CallFailureException } from "../../src/exceptions/call-failure.exception.ts";
import { SecretInSharedTabException } from "../../src/exceptions/secret-in-shared-tab.exception.ts";

describe("SecretInSharedTabException", () => {
  it("keeps its facts and its message", () => {
    const exception: SecretInSharedTabException = new SecretInSharedTabException();

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("SecretInSharedTabException");
    expect(exception.message).toBe(
      "A tab the person shared never takes text into a password, one-time code or card field, so nothing was typed; ask the person to fill it in.");
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Refused,
      "A tab the person shared never takes text into a password, one-time code or card field, so nothing was typed; ask the person to fill it in.",
      "browser.secretInSharedTab"));
  });
});
