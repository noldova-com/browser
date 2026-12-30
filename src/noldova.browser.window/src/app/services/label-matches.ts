/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CompletionMatch } from "@noldova/ui.components.angular";

import { Resources } from "../../resources.ts";

// The letters of a row's label that fit what the person typed, which the list shows bold.
export class LabelMatches {
  // Once in the label's address and once in its title, each where a word starts if one does. The address is the whole label without a title.
  public static find(typed: string, label: string, addressLength: number): readonly CompletionMatch[] {
    const titleStart: number = addressLength + Resources.siteSeparator.length;
    return [LabelMatches.findIn(typed, label.slice(0, addressLength), 0), LabelMatches.findIn(typed, label.slice(titleStart), titleStart)].filter(t => !Object.isNull(t));
  }

  // In a name on its own.
  public static first(typed: string, name: string): CompletionMatch | null {
    return LabelMatches.findIn(typed, name, 0);
  }

  // A single letter in the middle of a word tells nothing, and many words have it.
  private static findIn(typed: string, text: string, offset: number): CompletionMatch | null {
    const letters: string = RegExp.escape(typed);
    const found: RegExpExecArray | null = new RegExp(`${Resources.wordStart}${letters}`, "iu").exec(text) ?? (typed.length > 1 ? new RegExp(letters, "iu").exec(text) : null);
    return Object.isNull(found) ? null : new CompletionMatch(offset + found.index, found[0].length);
  }
}
