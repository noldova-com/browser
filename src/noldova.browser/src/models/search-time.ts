/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The time a closed-root search runs until, which starts at its first split; before that it has no end.
export class SearchTime {
  public until: number = Number.POSITIVE_INFINITY;
}
