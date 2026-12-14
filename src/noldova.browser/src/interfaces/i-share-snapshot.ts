/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITargetShare } from "./i-target-share.ts";

export interface IShareSnapshot {
  readonly epoch: string;
  readonly revision: number;
  readonly shares: readonly ITargetShare[];
}
