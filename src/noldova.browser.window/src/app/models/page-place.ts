/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PagePlace {
  public readonly profileKey: string;
  public readonly url: string;

  public readonly image: string | null;

  public constructor(profileKey: string, url: string, image: string | null = null) {
    this.image = image;
    this.profileKey = profileKey;
    this.url = url;
  }
}
