/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TargetRecipient {
  public readonly shareId: string;
  public readonly targetId: string;
  public readonly agentName: string;

  public constructor(shareId: string, targetId: string, agentName: string) {
    this.shareId = shareId;
    this.targetId = targetId;
    this.agentName = agentName;
  }
}
