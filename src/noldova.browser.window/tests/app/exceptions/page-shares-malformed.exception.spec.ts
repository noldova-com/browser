/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { PageSharesMalformedException } from "../../../src/app/exceptions/page-shares-malformed.exception.ts";
import { RuntimeAnswerMalformedException } from "../../../src/app/exceptions/runtime-answer-malformed.exception.ts";

describe("PageSharesMalformedException", () => {
  it("names itself and says the runtime part's shared tabs aren't in the expected form, at the path it is given", () => {
    const error: PageSharesMalformedException = new PageSharesMalformedException("$.shares.0.session");

    expect(error).toBeInstanceOf(RuntimeAnswerMalformedException);
    expect([error.name, error.message, error.path, error.cause])
      .toEqual(["PageSharesMalformedException", "The runtime part's shared tabs aren't in the expected form.", "$.shares.0.session", undefined]);
  });

  it("keeps the failure it is given as its cause", () => {
    const cause: Error = new Error("$.shares.0.session: Expected a string.");

    expect(new PageSharesMalformedException("$.shares.0.session", new ExceptionOptions(cause)).cause).toBe(cause);
  });
});
