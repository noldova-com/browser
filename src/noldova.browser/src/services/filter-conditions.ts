/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { evaluatePreprocessor } from "@ghostery/adblocker";

import { Resources } from "../resources.ts";

// Keeps the lines of one list that are for this app: a list puts those that aren't for every browser between `!#if`, `!#else` and `!#endif`.
export class FilterConditions {
  private readonly branches: boolean[] = [];

  private constructor() {
  }

  public static apply(text: string): string {
    const conditions: FilterConditions = new FilterConditions();
    return text.split(Resources.linePattern).filter(t => conditions.takes(t.trim())).join("\n");
  }

  private takes(line: string): boolean {
    if (line.startsWith(Resources.conditionStart))
      this.branches.push(evaluatePreprocessor(line.slice(Resources.conditionStart.length).replaceAll(" ", ""), Resources.filterEnvironment));
    else if (line === Resources.conditionElse && this.branches.length > 0)
      this.branches.push(!this.branches.pop());
    else if (line === Resources.conditionEnd)
      this.branches.pop();
    return this.branches.every(t => t);
  }
}
