/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

// Which typed text may go to a search engine for its suggestions. The window asks by it, and the runtime part checks it again before a request leaves.
export class SuggestibleText {
  public static read(text: string, localOrigins: readonly string[]): string | null {
    const typed: string = text.trim();
    if (typed.length < Resources.minimumSuggestedLength || typed.length > Resources.maximumSuggestedLength)
      return null;
    if (!Resources.suggestedTextPattern.test(typed) || !Resources.letterPattern.test(typed))
      return null;
    if (typed.split(Resources.wordSeparator).some(t => SuggestibleText.isKeyLike(t)) || SuggestibleText.beginsAddress(typed.toLowerCase(), localOrigins))
      return null;
    return typed;
  }

  // A long word of both letters and digits, as keys and many passwords are.
  private static isKeyLike(word: string): boolean {
    const signs: string = word.replace(Resources.wordSignsPattern, "");
    return signs.length >= Resources.minimumKeyLength && Resources.letterPattern.test(signs) && Resources.digitPattern.test(signs);
  }

  private static beginsAddress(typed: string, localOrigins: readonly string[]): boolean {
    const hosts: readonly string[] = localOrigins.map(t => new URL(t).hostname);
    return [...Resources.addressBeginnings, ...hosts].some(t => t.startsWith(typed));
  }
}
