/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the person removed that Noldova Desktop may still keep for a tab's return: a site by its host, a page by its address, or everything with neither.
export class KeptRemoval {
  // A later removal has a higher one.
  public readonly id: number;
  public readonly host: string | null;
  public readonly url: string | null;

  public constructor(id: number, host: string | null, url: string | null) {
    this.id = id;
    this.host = host;
    this.url = url;
  }

  public get isOfAll(): boolean {
    return Object.isNull(this.host) && Object.isNull(this.url);
  }
}
