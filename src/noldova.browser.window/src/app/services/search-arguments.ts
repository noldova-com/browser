/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.ts";
import { SearchArgumentsInvalidException } from "../exceptions/search-arguments-invalid.exception.ts";
import { SearchTooLongException } from "../exceptions/search-too-long.exception.ts";
import { PageAnswers } from "./page-answers.ts";

export class SearchArguments {
  public static isValid(commandArguments: JsonValue): boolean {
    const words: string | null = SearchArguments.tryRead(commandArguments);
    return !Object.isNull(words) && words.length <= Resources.maximumSearchLength;
  }

  public static read(commandArguments: JsonValue): string {
    const words: string | null = SearchArguments.tryRead(commandArguments);
    if (Object.isNull(words))
      throw new SearchArgumentsInvalidException();
    if (words.length > Resources.maximumSearchLength)
      throw new SearchTooLongException();
    return words;
  }

  private static tryRead(commandArguments: JsonValue): string | null {
    if (!PageAnswers.isObject(commandArguments))
      return null;
    const { text } = commandArguments;
    if (!Object.isString(text))
      return null;
    const words: string = text.trim().replaceAll(Resources.whitespacePattern, " ");
    return words === "" ? null : words;
  }
}
