/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NetworkFilter } from "@ghostery/adblocker";

import { Resources } from "../resources.ts";

// Reads a list's rules that put a stand-in in a blocked script's place. The module has no stand-ins, so the script itself loads on the sites the rule names.
export class StandInRules {
  public static apply(rules: readonly NetworkFilter[]): NetworkFilter[] {
    return rules.flatMap(t => t.isRedirect() ? StandInRules.allows(t) ? [StandInRules.allowing(t)] : [] : [t]);
  }

  // A rule for every site, or for every script of one, would let more through than the script that is waited for.
  private static allows(rule: NetworkFilter): boolean {
    const namesSite: boolean = !Object.isUndefined(rule.domains?.hostnames) || !Object.isUndefined(rule.domains?.entities);
    return namesSite && (rule.hasHostname() || rule.hasFilter()) && rule.fromScript() && !rule.isException() && rule.getRedirectResource() !== Resources.noStandIn;
  }

  private static allowing(rule: NetworkFilter): NetworkFilter {
    const { filter, hostname, domains, denyallow, isCaseSensitive }: NetworkFilter = rule;
    const mask: number = rule.mask & ~Resources.standInRuleBits | Resources.exceptionRuleBit;
    return new NetworkFilter({ filter, hostname, domains, denyallow, isCaseSensitive, mask, optionValue: undefined, rawLine: undefined, regex: undefined });
  }
}
