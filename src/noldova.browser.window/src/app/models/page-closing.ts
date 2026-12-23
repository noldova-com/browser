/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PageClosing {
  public readonly profileKey: string;
  public readonly instance: string;

  public constructor(profileKey: string, instance: string) {
    this.profileKey = profileKey;
    this.instance = instance;
  }
}
