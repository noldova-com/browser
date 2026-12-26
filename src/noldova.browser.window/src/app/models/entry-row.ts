/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CompletionChoice, type CompletionMatch, type IconName } from "@noldova/ui.components.angular";

import { Resources } from "../../resources.ts";
import { EntryRowKind } from "../enums/entry-row-kind.ts";
import { LabelMatches } from "../services/label-matches.ts";
import type { SiteCompletion } from "./site-completion.ts";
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

  // What the person entered, as an address to open, or the site they took from its completion, at the address they know.
  public static address(text: string, address: string = text): EntryRow {
    return new EntryRow(EntryRowKind.Address, address, new CompletionChoice(text, Resources.addressNote, Resources.pageImageGlyph));
  }

  // The site whose name goes on from what the person typed, which opens at the address they know.
  public static completion(typed: string, completion: SiteCompletion): EntryRow {
    const { text, address }: SiteCompletion = completion;
    return new EntryRow(EntryRowKind.Address, address, new CompletionChoice(text, Resources.addressNote, Resources.pageImageGlyph, null, false,
      LabelMatches.find(typed, text, text.length)));
  }

  public static search(words: string, engine: string, opensTab: boolean): EntryRow {
    return new EntryRow(EntryRowKind.Search, words, new CompletionChoice(Resources.formatSearch(words, opensTab), engine, Resources.findFieldGlyph));
  }

  // The search row above the phrases shows the engine and the new tab, so a phrase's row says them only to a screen reader.
  public static phrase(phrase: string, engine: string, opensTab: boolean): EntryRow {
    return new EntryRow(EntryRowKind.Search, phrase, new CompletionChoice(phrase, null, Resources.findFieldGlyph, null, false, null, null,
      Resources.formatPhraseNote(engine, opensTab)));
  }

  // An open tab comes forward, and a bookmark or a page of the history opens as its typed address would.
  public static site(site: SuggestedSite): EntryRow {
    const label: string = Resources.formatSite(site.url, site.title);
    const matches: readonly CompletionMatch[] = LabelMatches.find(site.typed, label, Resources.hasTitle(site.url, site.title) ? site.url.host.length : label.length);
    const show = (note: string, icon: IconName): CompletionChoice => new CompletionChoice(label, note, icon, null, false, matches);
    if (!Object.isNull(site.instance))
      return new EntryRow(EntryRowKind.Tab, site.instance, show(Resources.openTabNote, Resources.pageImageGlyph));
    return new EntryRow(EntryRowKind.Address, site.url.href, site.isBookmark ? show(Resources.bookmarkNote, Resources.bookmarkGlyph) : show(Resources.historyNote, Resources.historyGlyph));
  }

  // The same row with the site's icon in front, or with its symbol for a site without one.
  public withImage(image: string | null): EntryRow {
    const { label, note, icon, matches }: CompletionChoice = this.choice;
    return Object.isNull(image) ? this : new EntryRow(this.kind, this.value, new CompletionChoice(label, note, icon, null, false, matches, null, null, image));
  }
}
