/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type NetworkFilter, parseFilters } from "@ghostery/adblocker";

import { Resources } from "../resources.ts";

// The hosts some lists' rules block on every site and for every kind of request, so a long list of hosts can leave out those already blocked.
export class BlockedHosts {
  private static readonly plainMasks: readonly number[] = parseFilters(Resources.plainHostRule).networkFilters.map(t => t.mask);
  private readonly hosts: ReadonlySet<string>;

  public constructor(rules: readonly NetworkFilter[]) {
    const takenBack: ReadonlySet<number> = new Set<number>(rules.filter(t => t.isBadFilter()).map(t => t.getIdWithoutBadFilter()));
    this.hosts = new Set<string>(rules.filter(t => BlockedHosts.isPlain(t) && !takenBack.has(t.getId())).map(t => t.getHostname()));
  }

  public covers(rule: NetworkFilter): boolean {
    return BlockedHosts.isPlain(rule) && this.blocks(rule.getHostname());
  }

  // The engine looks for a rule's host only where it first stands in a name, so a name that holds it twice isn't blocked by it.
  private blocks(name: string): boolean {
    for (let start: number = 0; start >= 0; start = BlockedHosts.nextLabel(name, start)) {
      const host: string = name.slice(start);
      if (this.hosts.has(host) && name.indexOf(host) === start)
        return true;
    }
    return false;
  }

  private static nextLabel(name: string, start: number): number {
    const dot: number = name.indexOf(".", start);
    return dot < 0 ? dot : dot + 1;
  }

  // A rule with any condition, such as `$third-party`, doesn't block its host everywhere.
  private static isPlain(rule: NetworkFilter): boolean {
    return BlockedHosts.plainMasks.includes(rule.mask) && !rule.hasFilter() && Object.isUndefined(rule.domains) && Object.isUndefined(rule.denyallow);
  }
}
