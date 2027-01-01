/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A press of the person's on a link of another app, which opens only once they say so, until they answer or the link goes.
export class AppLinkQuestion {
  public readonly id: string;
  public readonly origin: string;
  public readonly app: string;

  public constructor(id: string, origin: string, app: string) {
    this.id = id;
    this.origin = origin;
    this.app = app;
  }
}
