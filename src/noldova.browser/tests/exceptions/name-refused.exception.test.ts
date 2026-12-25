/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolFailure, ToolFailureCode } from "@noldova/desktop.runtime";
import { describe, expect, it } from "vitest";

import { CallFailureException } from "../../src/exceptions/call-failure.exception.ts";
import { NameRefusedException } from "../../src/exceptions/name-refused.exception.ts";
import { Resources } from "../../src/resources.ts";

describe("NameRefusedException", () => {
  it("keeps its message", () => {
    const exception: NameRefusedException = new NameRefusedException();

    expect(exception).toBeInstanceOf(CallFailureException);
    expect([exception.name, exception.message]).toEqual(["NameRefusedException", Resources.nameRefused]);
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Refused, Resources.nameRefused, null));
  });
});
