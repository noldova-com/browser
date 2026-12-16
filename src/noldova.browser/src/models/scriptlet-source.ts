/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ScriptletIndex } from "./scriptlet-index.ts";

export class ScriptletSource {
  public readonly urls: readonly string[];
  public readonly sha256: string;
  public readonly readIndex: () => ScriptletIndex;

  public constructor(urls: readonly string[], sha256: string, readIndex: () => ScriptletIndex) {
    this.urls = urls;
    this.sha256 = sha256;
    this.readIndex = readIndex;
  }
}
