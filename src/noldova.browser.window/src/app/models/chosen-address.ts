/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PageLead } from "./page-lead.ts";

// An address on this computer or its network that is to open, chosen by the person, or by a page when there is what led to it.
export class ChosenAddress {
  public readonly address: string;
  public readonly origin: string;
  public readonly lead: PageLead | null;
  // Whether Noldova Desktop started its load.
  public isAnswered: boolean = false;

  public constructor(url: string, lead: PageLead | null) {
    const { href, origin } = new URL(url);
    this.address = href;
    this.origin = origin;
    this.lead = lead;
  }

  public get isLed(): boolean {
    return this.lead !== null;
  }

  public static of(url: string, opensLocal: boolean, lead: PageLead | null): ChosenAddress | null {
    return opensLocal || lead !== null ? new ChosenAddress(url, lead) : null;
  }
}
