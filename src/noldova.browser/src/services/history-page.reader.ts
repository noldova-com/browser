/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MalformedReplyException } from "../exceptions/malformed-reply.exception.ts";
import type { CallOptions } from "../models/call-options.ts";
import { OriginPage } from "../models/origin-page.ts";
import type { PendingLoad } from "../models/pending-load.ts";
import { ShownPage } from "../models/shown-page.ts";
import { Resources } from "../resources.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";
import { JsonShapes } from "./json-shapes.ts";
import { PageOrigin } from "./page-origin.ts";
import type { PendingNavigations } from "./pending-navigations.ts";
import type { ViewCalls } from "./view-calls.ts";

// Reads the page a view shows: its address as the main frame last showed it, and its title from the view's history. The engine answers that itself, so it answers while the main frame waits
// for the next document's answer, when every call the page itself answers waits for that document, as long as the host relays the
// engine's answer at once, which Noldova Desktop's relay does only with the fix for noldova-com/desktop#523. The history's current entry
// alone doesn't tell the page: while the view goes back or forward, it is already the one the view goes to.
export class HistoryPageReader {
  public static async readAsync(calls: ViewCalls, navigations: PendingNavigations, viewId: string, options: CallOptions): Promise<OriginPage> {
    const history: JsonObject = await calls.sendAsync(viewId, Resources.getNavigationHistoryMethod, {}, options);
    const index: JsonValue | undefined = history[Resources.currentIndexField];
    const entries: JsonValue | undefined = history[Resources.entriesField];
    if (!Object.isNumber(index) || !JsonShapes.isArray(entries))
      throw new MalformedReplyException();
    const current: ShownPage = HistoryPageReader.pageOf(entries[index]);
    // Read after the answer, so a document that came, or a Back that ended without one, while the engine answered counts.
    const address: string | null = navigations.shownAddressOf(viewId);
    const page: ShownPage = Object.isNull(address) ? current : HistoryPageReader.pageAt(address, current, entries, navigations.pendingOf(viewId));
    return new OriginPage(PageOrigin.ofAddress(page.url), page);
  }

  // The page at the address the main frame shows. The current entry is that page's, unless the pending navigation goes to that entry's
  // address; then the title is the one all the entries at the shown address have, or empty when they differ or there is none.
  private static pageAt(address: string, current: ShownPage, entries: readonly JsonValue[], pending: PendingLoad | null): ShownPage {
    if (current.url === address && pending?.url !== address)
      return current;
    const titles: ReadonlySet<string> = new Set<string>(entries.map(t => HistoryPageReader.pageOf(t)).filter(t => t.url === address).map(t => t.title));
    if (titles.size === 0 && Object.isNull(pending))
      return current;
    const [title = ""] = titles;
    return new ShownPage(address, titles.size === 1 ? title : "");
  }

  private static pageOf(entry: JsonValue | undefined): ShownPage {
    if (!JsonShapes.isObject(entry))
      throw new MalformedReplyException();
    const url: JsonValue | undefined = entry[Resources.urlField];
    const title: JsonValue | undefined = entry[Resources.titleField];
    if (!Object.isString(url) || !Object.isString(title))
      throw new MalformedReplyException();
    return new ShownPage(url, title);
  }
}
