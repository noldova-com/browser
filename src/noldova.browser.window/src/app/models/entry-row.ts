/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CompletionChoice } from "@noldova/ui.components.angular";

import { Resources } from "../../resources.ts";
import { EntryRowKind } from "../enums/entry-row-kind.ts";
import type { SuggestedSite } from "./suggested-site.ts";

// A row under the address field: what it opens or searches for, or the tab it brings forward, and how the list shows it.
export class EntryRow {
  public readonly kind: EntryRowKind;
  public readonly value: string;
  public readonly choice: CompletionChoice;

  private constructor(kind: EntryRowKind, value: string, choice: CompletionChoice) {
    this.kind = kind;
    this.value = value;
    this.choice = choice;
  }

  public static address(text: string): EntryRow {
    return new EntryRow(EntryRowKind.Address, text, new CompletionChoice(text, Resources.addressNote, Resources.pageImageGlyph));
  }

  public static search(words: string, engine: string, opensTab: boolean): EntryRow {
    return new EntryRow(EntryRowKind.Search, words, new CompletionChoice(Resources.formatSearch(words, opensTab), engine, Resources.findFieldGlyph));
  }

  // The search row above the phrases shows the engine and the new tab, so a phrase's row says them only to a screen reader.
  public static phrase(phrase: string, engine: string, opensTab: boolean): EntryRow {
    return new EntryRow(EntryRowKind.Search, phrase, new CompletionChoice(phrase, null, Resources.findFieldGlyph, null, false, null, null,
      Resources.formatPhraseNote(engine, opensTab)));
  }

  public static tab(site: SuggestedSite): EntryRow {
    return new EntryRow(EntryRowKind.Tab, site.instance, new CompletionChoice(Resources.formatSite(site.url, site.title), Resources.openTabNote, Resources.pageImageGlyph));
  }
}
