/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type CosmeticFilter, FiltersEngine, type NetworkFilter, parseFilters } from "@ghostery/adblocker";

import { CompiledFilters } from "../models/compiled-filters.ts";
import { FilterNames } from "../models/filter-names.ts";
import type { FilterTexts } from "../models/filter-texts.ts";
import { Resources } from "../resources.ts";
import { BlockedHosts } from "./blocked-hosts.ts";
import { CosmeticRules } from "./cosmetic-rules.ts";
import { FilterConditions } from "./filter-conditions.ts";
import { ScriptletLibrary } from "./scriptlet-library.ts";
import { StandInRules } from "./stand-in-rules.ts";

export class FilterCompiler {
  // Each list is read apart, so its rules never run on into the next one's and each is judged by the trust of its own list.
  // A supplement comes after the others, whose rules it only adds to: what they leave out, such as a list that is missing, comes from it.
  public static compile(texts: FilterTexts): Uint8Array {
    const engine: FiltersEngine = new FiltersEngine({ config: { enableCompression: false, loadExtendedSelectors: false } });
    engine.updateResources(texts.scriptlets, Resources.scriptletSource.sha256);
    const rules: CosmeticRules = new CosmeticRules(new ScriptletLibrary(engine.resources.scriptlets));
    let newNetworkFilters: NetworkFilter[] = [];
    let newCosmeticFilters: CosmeticFilter[] = [];
    for (const { text, isTrusted, isSupplement } of texts.lists.toSorted((a, b) => Number(a.isSupplement) - Number(b.isSupplement))) {
      const { networkFilters, cosmeticFilters } = parseFilters(FilterConditions.apply(text), engine.config);
      const blocked: BlockedHosts | null = isSupplement ? new BlockedHosts(newNetworkFilters) : null;
      newNetworkFilters = newNetworkFilters.concat(StandInRules.apply(networkFilters).filter(t => !blocked?.covers(t)));
      newCosmeticFilters = newCosmeticFilters.concat(cosmeticFilters.filter(t => rules.takes(t, isTrusted)));
    }
    engine.update({ newNetworkFilters, newCosmeticFilters });
    return new CompiledFilters(FilterCompiler.collectNames(newCosmeticFilters), engine.serialize()).toBytes();
  }

  private static collectNames(rules: readonly CosmeticFilter[]): FilterNames {
    const classes: Set<string> = new Set<string>();
    const ids: Set<string> = new Set<string>();
    for (const rule of rules)
      if (rule.isGenericHide() && !rule.isUnhide())
        for (const [, kind, name] of rule.getSelector().matchAll(Resources.selectorNamePattern))
          (kind === Resources.classMark ? classes : ids).add(String(name));
    return new FilterNames([...classes], [...ids]);
  }
}
