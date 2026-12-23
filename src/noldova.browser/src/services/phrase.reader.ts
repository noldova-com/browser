/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";

// Reads the phrases out of a search engine's answer: a list whose second item is the phrases, or Bing's groups of them.
export class PhraseReader {
  public static read(answer: string, typed: string): readonly string[] {
    const value: JsonValue = JSON.parse(answer);
    const phrases: readonly string[] = PhraseReader.phrasesOf(value).filter(t => Object.isString(t))
      .map(t => t.replace(Resources.hiddenSignsPattern, "").trim())
      .filter(t => t !== "" && t.length <= Resources.maximumPhraseLength && t.toLowerCase() !== typed.toLowerCase());
    return [...new Set(phrases)].slice(0, Resources.maximumPhrases);
  }

  private static phrasesOf(value: JsonValue): readonly JsonValue[] {
    if (Array.isArray(value))
      return PhraseReader.listOf(value[1]);
    return PhraseReader.listOf(PhraseReader.fieldOf(PhraseReader.fieldOf(value, Resources.bingAnswerField), Resources.bingResultsField))
      .flatMap(t => PhraseReader.listOf(PhraseReader.fieldOf(t, Resources.bingSuggestsField)))
      .map(t => PhraseReader.fieldOf(t, Resources.bingTextField) ?? null);
  }

  private static listOf(value: JsonValue | undefined): readonly JsonValue[] {
    return Array.isArray(value) ? value : [];
  }

  private static fieldOf(value: JsonValue | undefined, name: string): JsonValue | undefined {
    return Object.isNull(value) || typeof value !== "object" || Array.isArray(value) ? undefined : (value as JsonObject)[name];
  }
}
