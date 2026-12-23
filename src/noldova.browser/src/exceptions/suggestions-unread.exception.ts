/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Exception } from "@noldova/context.exceptions";

import { Resources } from "../resources.ts";

// Never names the address, which holds what the person typed.
export class SuggestionsUnreadException extends Exception {
  public readonly status: number | null;

  public constructor(status: number | null) {
    super(Resources.suggestionsUnread);
    this.status = status;
  }
}
