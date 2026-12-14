/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FilterSource {
  public readonly title: string;
  public readonly url: string;
  public readonly isTrusted: boolean;

  public constructor(title: string, url: string, isTrusted: boolean = false) {
    this.title = title;
    this.url = url;
    this.isTrusted = isTrusted;
  }
}
