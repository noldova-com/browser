/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FiltersEngine, Request } from "@ghostery/adblocker";
import { WebViewInjection, type WebViewResourceType } from "@noldova/desktop.protocol";

import { Resources } from "../resources.ts";

export class AdBlockEngine {
  private readonly engine: FiltersEngine;
  private readonly classes: readonly string[];
  private readonly ids: readonly string[];

  private constructor(engine: FiltersEngine) {
    this.engine = engine;
    const classes: Set<string> = new Set<string>();
    const ids: Set<string> = new Set<string>();
    for (const filter of engine.getFilters().cosmeticFilters)
      if (!filter.hasHostnameConstraint() && !filter.isScriptInject())
        for (const [, kind, name] of filter.getSelector().matchAll(Resources.selectorNamePattern))
          (kind === Resources.classMark ? classes : ids).add(String(name));
    this.classes = [...classes];
    this.ids = [...ids];
  }

  public static read(bytes: Uint8Array): AdBlockEngine {
    return new AdBlockEngine(FiltersEngine.deserialize(bytes));
  }

  public blocks(url: string, resourceType: WebViewResourceType, sourceUrl: string): boolean {
    return this.engine.match(Request.fromRawDetails({ url, sourceUrl, type: Resources.engineResourceTypes[resourceType] })).match;
  }

  // The rules that hide by a class or an id go in from the start, for every name the lists know, since nothing here reads the page.
  public injectionFor(url: string, hasScriptlets: boolean): WebViewInjection | null {
    const { hostname, domain } = Request.fromRawDetails({ url, type: "mainFrame" });
    const { styles, scripts } = this.engine.getCosmeticsFilters({ url, hostname, domain, classes: [...this.classes], ids: [...this.ids] });
    const script: string = (hasScriptlets ? scripts : []).map(Resources.formatScriptlet).join("\n");
    const isEmpty: boolean = styles === "" && script === "";
    return isEmpty ? null : new WebViewInjection(AdBlockEngine.fitting(styles), AdBlockEngine.fitting(script));
  }

  private static fitting(text: string): string | null {
    return text === "" || text.length > Resources.maximumInjectionLength ? null : text;
  }
}
