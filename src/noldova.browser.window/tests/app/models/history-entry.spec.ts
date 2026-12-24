/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryVisit } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { HistoryEntry } from "../../../src/app/models/history-entry.ts";

const ICON: string = "data:image/png;base64,AA==";

function entryOf(url: string, title: string, image: string = ICON): HistoryEntry {
  return HistoryEntry.of(new HistoryVisit(7, url, title, 5), new Map<string, string>([["docs.example.com:8443", image]]));
}

describe("HistoryEntry", () => {
  it("shows the page's title, its host and the icon of that host", () => {
    const entry: HistoryEntry = entryOf("https://docs.example.com:8443/a?b=1", "Garden");

    expect([entry.id, entry.url, entry.title, entry.host, entry.image, entry.visitedAt]).toEqual([7, "https://docs.example.com:8443/a?b=1", "Garden", "docs.example.com:8443", ICON, 5]);
  });

  it("shows the address in place of a blank title, and no icon that isn't an image in itself or that is missing", () => {
    expect([entryOf("https://docs.example.com:8443/a", " ").title, entryOf("not an address", "").title, entryOf("not an address", "").host]).toEqual(["docs.example.com:8443/a", "", ""]);
    expect([entryOf("https://docs.example.com:8443/", "A", "https://evil.example/pixel.png").image, entryOf("https://other.example/", "A").image]).toEqual([null, null]);
  });
});
