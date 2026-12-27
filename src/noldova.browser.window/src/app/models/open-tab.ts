/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A tab open in this window, whether it shows its page now or not, as the address field's list offers it.
export class OpenTab {
  public readonly instance: string;
  public readonly url: string;
  public readonly title: string;
  // The page's icon as a data URL, or null while it has none.
  public readonly image: string | null;

  public constructor(instance: string, url: string, title: string, image: string | null) {
    this.instance = instance;
    this.url = url;
    this.title = title;
    this.image = image;
  }
}
