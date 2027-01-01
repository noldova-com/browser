/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClientClosure, RequestContext } from "@noldova/desktop.runtime";

import { PageClaim } from "./page-claim.ts";
import { PageHolder } from "./page-holder.ts";

export class PageHolders {
  private readonly holders: Map<string, PageHolder> = new Map<string, PageHolder>();
  // The pages whose tab is about to move, or stayed after all: their window keeps them until another one claims them.
  private readonly leaving: Set<string> = new Set<string>();

  public claim(instance: string, request: RequestContext): PageClaim {
    if (this.isHeldElsewhere(instance, request))
      return new PageClaim(false, false);
    const isHere: boolean = this.isHeldBy(instance, request);
    if (!isHere)
      this.leaving.delete(instance);
    this.holders.set(instance, new PageHolder(request));
    return new PageClaim(true, isHere);
  }

  public leave(instance: string): void {
    this.leaving.add(instance);
  }

  public isHeldBy(instance: string, request: RequestContext): boolean {
    return this.holders.get(instance)?.isOf(request) === true;
  }

  public isHeldElsewhere(instance: string, request: RequestContext): boolean {
    const holder: PageHolder | undefined = this.holders.get(instance);
    return holder !== undefined && !holder.isOf(request) && !this.leaving.has(instance);
  }

  public letGo(instance: string): void {
    this.holders.delete(instance);
    this.leaving.delete(instance);
  }

  public close(closure: ClientClosure): readonly string[] {
    const released: string[] = [];
    for (const [instance, holder] of this.holders)
      if (holder.isClosedBy(closure)) {
        this.letGo(instance);
        released.push(instance);
      }
    return released;
  }
}
