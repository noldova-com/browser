/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ExceptionOptions } from "@noldova/context.exceptions";

import { Resources } from "../resources.ts";
import { BrowserRuntimeException } from "./browser-runtime.exception.ts";

export class HistoryNotOpenedException extends BrowserRuntimeException {
  public constructor(reason: string, options?: ExceptionOptions) {
    super(Resources.formatHistoryNotOpened(reason), options);
  }
}
