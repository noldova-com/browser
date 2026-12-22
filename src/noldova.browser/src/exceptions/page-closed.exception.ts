/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { ToolFailureCode } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import { CallFailureException } from "./call-failure.exception.ts";

// The page closed while the call ran or waited for its turn. Its code differs from that of a page that wasn't open when the call began, on
// which an app may open the page and call again: here the person may just have closed it.
export class PageClosedException extends CallFailureException {
  public override readonly reason: ToolFailureCode = ToolFailureCode.Unavailable;
  public override readonly moduleCode: string | null = Resources.pageClosedCode;

  public constructor(cause?: unknown) {
    super(Resources.pageClosed, new ExceptionOptions(cause));
  }
}
