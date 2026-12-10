/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SessionPage {
  public readonly viewId: string;
  public readonly instance: string;
  public readonly profileKey: string;
  public readonly agentName: string;
  // Whether the page is one of the person's own tabs, shared with the session.
  public readonly isShared: boolean;

  public constructor(viewId: string, instance: string, profileKey: string, agentName: string, isShared: boolean = false) {
    this.viewId = viewId;
    this.instance = instance;
    this.profileKey = profileKey;
    this.agentName = agentName;
    this.isShared = isShared;
  }
}
