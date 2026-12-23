/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TabShare } from "./tab-share.ts";

// The navigation an agent's navigate is about to start under a share, by its address, which the engine gives with or without the fragment.
export class ExpectedLoad {
  private readonly address: string;
  public readonly share: TabShare;

  public constructor(url: string, share: TabShare) {
    this.address = ExpectedLoad.withoutFragment(url);
    this.share = share;
  }

  public matches(url: string): boolean {
    return ExpectedLoad.withoutFragment(url) === this.address;
  }

  private static withoutFragment(url: string): string {
    return url.split("#", 1).join("");
  }
}
