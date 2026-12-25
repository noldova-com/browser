/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { ToolFailureCode, type WebViewFailureException } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import { CallFailureException } from "./call-failure.exception.ts";

export class CallRefusedException extends CallFailureException {
  public override readonly reason: ToolFailureCode = ToolFailureCode.Unavailable;
  public override readonly moduleCode: string | null = Resources.internalCode;
  // Whether Noldova Desktop said why it refused the call, so the message is its reason.
  public readonly isExplained: boolean;

  public constructor(cause: WebViewFailureException) {
    super(cause.failure.message ?? Resources.callRefused, new ExceptionOptions(cause));

    this.isExplained = !Object.isNull(cause.failure.message);
  }
}
