/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { ListedPagesMalformedException } from "../../../src/app/exceptions/listed-pages-malformed.exception.ts";
import { RuntimeAnswerMalformedException } from "../../../src/app/exceptions/runtime-answer-malformed.exception.ts";

describe("ListedPagesMalformedException", () => {
  it("names itself and says the runtime part's tabs that keep to the workspace's sites aren't in the expected form, at the path it is given", () => {
    const error: ListedPagesMalformedException = new ListedPagesMalformedException("$.held.0");

    expect(error).toBeInstanceOf(RuntimeAnswerMalformedException);
    expect([error.name, error.message, error.path, error.cause])
      .toEqual(["ListedPagesMalformedException", "The runtime part's tabs that keep to the workspace's sites aren't in the expected form.", "$.held.0", undefined]);
  });

  it("keeps the failure it is given as its cause", () => {
    const cause: Error = new Error("$.held.0: Expected a string.");

    expect(new ListedPagesMalformedException("$.held.0", new ExceptionOptions(cause)).cause).toBe(cause);
  });
});
