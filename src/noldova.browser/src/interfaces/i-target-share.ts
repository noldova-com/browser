/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ITargetShare {
  readonly instance: string;
  readonly shareId: string;
  readonly host: string | null;
}
