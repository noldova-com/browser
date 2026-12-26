/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { BrowsingDataRequest } from "@noldova/browser.protocol";
import type { IRuntimePartContext } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import { PartClearing } from "./part-clearing.ts";

// The clearing of each part of each profile, which waits for no other.
export class BrowsingDataClearing {
  private readonly context: IRuntimePartContext;
  private readonly parts: Map<string, PartClearing> = new Map<string, PartClearing>();

  public constructor(context: IRuntimePartContext) {
    this.context = context;
  }

  public of({ profileKey, part }: BrowsingDataRequest): PartClearing {
    const key: string = Resources.formatClearingKey(part, profileKey);
    const clearing: PartClearing = this.parts.get(key) ?? new PartClearing(this.context, profileKey, part);
    this.parts.set(key, clearing);
    return clearing;
  }
}
