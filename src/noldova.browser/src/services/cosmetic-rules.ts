/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CosmeticFilter } from "@ghostery/adblocker";

import type { Scriptlet } from "../models/scriptlet.ts";
import type { ScriptletCall } from "../models/scriptlet-call.ts";
import { Resources } from "../resources.ts";
import type { ScriptletLibrary } from "./scriptlet-library.ts";

// Decides which of a list's rules about a page are taken, once the engine has read each one whole. An exception only takes a rule away.
export class CosmeticRules {
  private readonly library: ScriptletLibrary;

  public constructor(library: ScriptletLibrary) {
    this.library = library;
  }

  public takes(rule: CosmeticFilter, isTrusted: boolean): boolean {
    if (rule.isUnhide())
      return true;
    return rule.isScriptInject() ? CosmeticRules.mayCall(this.library.read(rule), isTrusted) : CosmeticRules.onlyHides(rule);
  }

  private static mayCall(call: ScriptletCall | null, isTrusted: boolean): boolean {
    return call !== null && (isTrusted || !CosmeticRules.needsTrust(call.scriptlet));
  }

  // The archive doesn't mark every scriptlet that needs trust, but the ones it misses say so in their names.
  private static needsTrust(scriptlet: Scriptlet): boolean {
    return scriptlet.requiresTrust === true || [scriptlet.name, ...scriptlet.aliases].some(t => t.startsWith(Resources.trustedScriptletPrefix));
  }

  // The engine joins a selector and a style into a style sheet as they are, so neither may hold what would end its own part of it.
  private static onlyHides(rule: CosmeticFilter): boolean {
    return CosmeticRules.isWhole(rule.getSelector()) && (!rule.hasCustomStyle() || CosmeticRules.isHidingStyle(rule.getStyle()));
  }

  // A brace would end the selector, and an open bracket or quote would take in every rule after it; one within a quoted text does neither.
  private static isWhole(selector: string): boolean {
    const bare: string = selector.replace(Resources.selectorTextPattern, "");
    if (Resources.controlPattern.test(selector) || Resources.unsafeSelectorPattern.test(bare))
      return false;
    const open: string[] = [];
    for (const mark of bare.match(Resources.selectorMarkPattern) ?? [])
      if (mark === "(")
        open.push(")");
      else if (mark === "[")
        open.push("]");
      else if (open.pop() !== mark)
        return false;
    return open.length === 0;
  }

  private static isHidingStyle(style: string): boolean {
    const declarations: readonly string[] = style.split(";").map(t => t.trim()).filter(t => t !== "");
    return declarations.length > 0 && declarations.every(t => Resources.hidingDeclarationPattern.test(t));
  }
}
