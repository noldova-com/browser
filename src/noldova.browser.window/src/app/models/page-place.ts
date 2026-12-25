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
  // Whether the tab comes back with an address it had before, rather than goes to one somebody asks for now.
  public readonly isRestored: boolean;

  public image: string | null;
  // The title the tab last showed, kept for the person's own tabs only.
  public title: string;

  public constructor(profileKey: string, url: string, image: string | null = null, title: string = "", isRestored: boolean = false) {
    this.image = image;
    this.isRestored = isRestored;
    this.profileKey = profileKey;
    this.title = title;
    this.url = url;
  }
}
