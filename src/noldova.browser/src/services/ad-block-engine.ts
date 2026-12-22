/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type CosmeticFilter, FiltersEngine, Request } from "@ghostery/adblocker";
import { WebViewInjection, type WebViewResourceType } from "@noldova/desktop.protocol";

import { CompiledFilters } from "../models/compiled-filters.ts";
import type { FilterNames } from "../models/filter-names.ts";
import type { ScriptletCall } from "../models/scriptlet-call.ts";
import { Resources } from "../resources.ts";
import { ScriptletLibrary } from "./scriptlet-library.ts";

export class AdBlockEngine {
  private readonly engine: FiltersEngine;
  private readonly library: ScriptletLibrary;
  private readonly names: FilterNames;

  private constructor(engine: FiltersEngine, names: FilterNames) {
    this.engine = engine;
    this.names = names;
    this.library = new ScriptletLibrary(engine.resources.scriptlets);
  }

  public static read(bytes: Uint8Array): AdBlockEngine {
    const { names, engine }: CompiledFilters = CompiledFilters.read(bytes);
    return new AdBlockEngine(FiltersEngine.deserialize(engine), names);
  }

  public get hasScriptlets(): boolean {
    return this.engine.resources.scriptlets.length > 0;
  }

  public blocks(url: string, resourceType: WebViewResourceType, sourceUrl: string): boolean {
    return this.engine.match(Request.fromRawDetails({ url, sourceUrl, type: Resources.engineResourceTypes[resourceType] })).match;
  }

  // The engine only says which rules go for the page: the script is written here, since the engine's own puts a rule's text into code.
  // The rules that hide by a class or an id go in from the start, for every name the lists know, since nothing here reads the page.
  public injectionFor(url: string, hasScriptlets: boolean): WebViewInjection | null {
    const { hostname, domain } = Request.fromRawDetails({ url, type: "mainFrame" });
    const { matches, allowGenericHides } = this.engine.matchCosmeticFilters({ url, hostname, domain, classes: [...this.names.classes], ids: [...this.names.ids] });
    const rules: readonly CosmeticFilter[] = matches.flatMap(t => Object.isUndefined(t.filter) || !Object.isUndefined(t.exception) ? [] : [t.filter]);
    const hiding: CosmeticFilter[] = rules.filter(t => !t.isScriptInject());
    const { styles } = this.engine.injectCosmeticFilters(hiding, { url, injectScriptlets: false, injectExtended: false, allowGenericHides });
    const calls: readonly ScriptletCall[] = (hasScriptlets ? rules : []).map(t => this.library.read(t)).filter(t => !Object.isNull(t));
    const script: string = calls.map(t => this.library.write(t)).join("\n");
    const isEmpty: boolean = styles === "" && script === "";
    return isEmpty ? null : new WebViewInjection(AdBlockEngine.fitting(styles), AdBlockEngine.fitting(script));
  }

  private static fitting(text: string): string | null {
    return text === "" || text.length > Resources.maximumInjectionLength ? null : text;
  }
}
