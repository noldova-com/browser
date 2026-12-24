/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HistoryVisit } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";

// A row of the History page. A page chooses its own title, so the row always names the host too.
export class HistoryEntry {
  public readonly id: number;
  public readonly url: string;
  public readonly title: string;
  public readonly host: string;
  public readonly image: string | null;
  public readonly visitedAt: number;

  private constructor(visit: HistoryVisit, title: string, host: string, image: string | null) {
    this.id = visit.id;
    this.url = visit.url;
    this.title = title;
    this.host = host;
    this.image = image;
    this.visitedAt = visit.visitedAt;
  }

  public static of(visit: HistoryVisit, images: ReadonlyMap<string, string>): HistoryEntry {
    const url: URL | null = URL.parse(visit.url);
    const host: string = url?.host ?? "";
    const image: string = images.get(host) ?? "";
    return new HistoryEntry(visit, String.isNullOrWhitespace(visit.title) && !Object.isNull(url) ? Resources.formatSite(url, "") : visit.title, host,
      Resources.pageImagePattern.test(image) ? image : null);
  }
}
