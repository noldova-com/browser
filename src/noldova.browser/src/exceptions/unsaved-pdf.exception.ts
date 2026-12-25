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

// The page is a PDF that may hold changes the person hasn't saved, so Noldova Desktop kept the view from the agent, with a reason for it.
export class UnsavedPdfException extends CallFailureException {
  public override readonly reason: ToolFailureCode = ToolFailureCode.Refused;
  public override readonly moduleCode: string | null = Resources.unsavedPdfCode;

  public constructor(cause: WebViewFailureException) {
    super(cause.message, new ExceptionOptions(cause));
  }
}
