/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Exception } from "@noldova/context.exceptions";

import { Resources } from "../resources.ts";

export class FilterDownloadException extends Exception {
  public constructor(url: string, reason: string) {
    super(Resources.formatFilterDownloadFailed(url, reason));
  }
}
