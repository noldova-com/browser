/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { BrowsingDataClearing } from "../../src/services/browsing-data-clearing.ts";
import type { PartClearing } from "../../src/services/part-clearing.ts";
import { BrowserContext } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("BrowsingDataClearing", () => {
  it("keeps one clearing for each part of each profile, whatever the time", () => {
    const clearing: BrowsingDataClearing = new BrowsingDataClearing(new BrowserContext(new ScriptedViews([])));
    const history: PartClearing = clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.History));
    const others: readonly PartClearing[] = [clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.SiteData)), clearing.of(new BrowsingDataRequest("workspace-1", BrowsingDataPart.SiteData))];

    expect(clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.History, 1))).toBe(history);
    expect(new Set([history, ...others]).size).toBe(3);
  });
});
