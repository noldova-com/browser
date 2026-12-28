/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChosenAddress } from "./chosen-address.ts";

// A load the tab started, until its page shows. Who chose its address is known when it is on this computer or its network.
export class StartedLoad {
  public readonly address: string | undefined;
  public readonly choice: ChosenAddress | null;

  public constructor(url: string, choice: ChosenAddress | null) {
    this.address = URL.parse(url)?.href;
    this.choice = choice;
  }
}
