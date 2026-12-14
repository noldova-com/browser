/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Scriptlet } from "../../src/models/scriptlet.ts";

// A scriptlet with the text a test gives it, as the engine's file keeps the archive's.
export class WrittenScriptlet implements Scriptlet {
  public readonly name: string;
  public readonly aliases: readonly string[];
  public readonly body: string;
  public readonly dependencies: readonly string[];
  public readonly requiresTrust: boolean;

  public constructor(name: string, aliases: readonly string[] = [], body: string = "", dependencies: readonly string[] = [], requiresTrust: boolean = false) {
    this.name = name;
    this.aliases = aliases;
    this.body = body;
    this.dependencies = dependencies;
    this.requiresTrust = requiresTrust;
  }
}
