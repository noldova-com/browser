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

  public image: string | null;
  // The title the tab last showed, kept for the person's own tabs only.
  public title: string;

  public constructor(profileKey: string, url: string, image: string | null = null, title: string = "") {
    this.image = image;
    this.profileKey = profileKey;
    this.title = title;
    this.url = url;
  }
}
