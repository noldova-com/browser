/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TargetChoice {
  public readonly targetId: string;
  public readonly targetLabel: string;

  public constructor(targetId: string, targetLabel: string) {
    this.targetId = targetId;
    this.targetLabel = targetLabel;
  }
}
