/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NetworkFilter, Request } from "@ghostery/adblocker";

import { Resources } from "../resources.ts";

// Reads a list's rules that put a stand-in in a blocked script's place. The module has no stand-ins, so the script itself loads on the sites the rule names.
export class StandInRules {
  private static readonly unrelated: readonly Request[] = Resources.unrelatedScriptUrls.flatMap(url => Resources.unrelatedPageUrls.map(sourceUrl => Request.fromRawDetails({ url, sourceUrl, type: "script" })));

  public static apply(rules: readonly NetworkFilter[]): NetworkFilter[] {
    return rules.flatMap(t => t.isRedirect() ? StandInRules.allows(t) ? [StandInRules.allowing(t)] : [] : [t]);
  }

  // A rule for every site, or for every script of one, would let more through than the script that is waited for.
  private static allows(rule: NetworkFilter): boolean {
    const namesSite: boolean = !Object.isUndefined(rule.domains?.hostnames) || !Object.isUndefined(rule.domains?.entities);
    const namesAddress: boolean = rule.hasFilter() || rule.getHostname().includes(".");
    return namesSite && namesAddress && rule.fromScript() && !rule.isException() && rule.getRedirectResource() !== Resources.noStandIn && !StandInRules.isForEveryScript(rule);
  }

  // A pattern such as `/^https?:/` names no script either, so the rule is tried, without its sites, on addresses it can't mean.
  private static isForEveryScript({ filter, hostname, mask, isCaseSensitive }: NetworkFilter): boolean {
    const anywhere: NetworkFilter = new NetworkFilter({ filter, hostname, mask, isCaseSensitive, domains: undefined, denyallow: undefined, optionValue: undefined, rawLine: undefined, regex: undefined });
    return StandInRules.unrelated.some(t => anywhere.match(t));
  }

  // The exception carries its rule's own id, so a list that takes back one rule leaves every other one, and the lists' own exceptions, as they are.
  private static allowing(rule: NetworkFilter): NetworkFilter {
    const { filter, hostname, domains, denyallow, isCaseSensitive }: NetworkFilter = rule;
    const mask: number = rule.mask & ~Resources.standInRuleBits | Resources.exceptionRuleBit;
    return new NetworkFilter({ filter, hostname, domains, denyallow, isCaseSensitive, mask, optionValue: String(rule.getIdWithoutBadFilter()), rawLine: undefined, regex: undefined });
  }
}
