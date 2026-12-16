/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CosmeticFilter } from "@ghostery/adblocker";

import type { Scriptlet } from "../models/scriptlet.ts";
import { ScriptletCall } from "../models/scriptlet-call.ts";
import { Resources } from "../resources.ts";

export class ScriptletLibrary {
  private readonly scriptlets: ReadonlyMap<string, Scriptlet>;

  public constructor(scriptlets: readonly Scriptlet[]) {
    this.scriptlets = new Map<string, Scriptlet>(scriptlets.flatMap(t => [t.name, ...t.aliases].map((name): [string, Scriptlet] => [name, t])));
  }

  // A rule may leave out the ending of a scriptlet's name; the functions the scriptlets share have another, so no rule can call one.
  public read(rule: CosmeticFilter): ScriptletCall | null {
    const call: ReturnType<CosmeticFilter["parseScript"]> = rule.isScriptInject() ? rule.parseScript() : undefined;
    if (Object.isUndefined(call))
      return null;
    const name: string = call.name.endsWith(Resources.scriptletEnding) ? call.name : `${call.name}${Resources.scriptletEnding}`;
    const scriptlet: Scriptlet | undefined = this.scriptlets.get(name);
    return Object.isUndefined(scriptlet) ? null : new ScriptletCall(scriptlet, call.args);
  }

  // The code is the scriptlets' own; what the rule says goes in only as JSON, so none of it is ever read as code.
  public write(call: ScriptletCall): string {
    const bodies: Map<string, string> = new Map<string, string>();
    this.collect(call.scriptlet.dependencies, bodies);
    return Resources.formatScriptlet([...bodies.values()], call.scriptlet.body, JSON.stringify(call.values));
  }

  private collect(names: readonly string[], bodies: Map<string, string>): void {
    for (const name of names) {
      const shared: Scriptlet | undefined = this.scriptlets.get(name);
      if (Object.isUndefined(shared) || bodies.has(name))
        continue;
      bodies.set(name, shared.body);
      this.collect(shared.dependencies, bodies);
    }
  }
}
