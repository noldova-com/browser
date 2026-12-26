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

// The person paused the page in the developer tools, so it takes no input. Noldova Desktop's reason says whether the input may have reached it.
export class PagePausedException extends CallFailureException {
  public override readonly reason: ToolFailureCode = ToolFailureCode.Unavailable;
  public override readonly moduleCode: string | null = Resources.pagePausedCode;

  public constructor(cause: WebViewFailureException) {
    super(cause.message, new ExceptionOptions(cause));
  }
}
