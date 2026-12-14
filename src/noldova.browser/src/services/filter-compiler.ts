/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FiltersEngine } from "@ghostery/adblocker";

import type { FilterTexts } from "../models/filter-texts.ts";
import { Resources } from "../resources.ts";

export class FilterCompiler {
  // A list's own styles may not load anything, so a rule with an address in them is left out.
  public static compile(texts: FilterTexts): Uint8Array {
    const lines: readonly string[] = texts.lists.flatMap(t => t.split(Resources.linePattern)).filter(t => !Resources.loadingStylePattern.test(t));
    const engine: FiltersEngine = FiltersEngine.parse(lines.join("\n"), { enableCompression: false, loadExtendedSelectors: false });
    engine.updateResources(texts.scriptlets, Resources.scriptletSource.sha256);
    return engine.serialize();
  }
}
