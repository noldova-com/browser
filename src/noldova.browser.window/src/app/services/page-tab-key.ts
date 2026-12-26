/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

// The page whose tab a row of Noldova Desktop's tab menu is for.
export class PageTabKey {
  public static instanceOf(commandArguments: JsonValue): string | null {
    const key: JsonValue | undefined = PageAnswers.isObject(commandArguments) ? commandArguments[Resources.tabArgument] : undefined;
    return Object.isString(key) && key.startsWith(Resources.pageTabKeyStart) ? key.slice(Resources.pageTabKeyStart.length) : null;
  }
}
