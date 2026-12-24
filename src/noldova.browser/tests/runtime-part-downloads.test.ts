/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewEventKind } from "@noldova/desktop.protocol";
import { WorkItem } from "@noldova/desktop.runtime";
import { describe, expect, it, vi } from "vitest";

import { RuntimePart } from "../src/runtime-part.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const OWN: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";

// The person's own tab in view-1.
function ownTab(): ScriptedViews {
  const surface: ScriptedViews = new ScriptedViews(["view-1"]);
  surface.instances.set("view-1", OWN);
  surface.profileKeys.set("view-1", "links");
  surface.acknowledge(...ScriptedViews.emptyReplies);
  surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url: "https://docs.example.com/", securityOrigin: "https://docs.example.com" } } });
  surface.serveWorlds();
  return surface;
}

describe("RuntimePart's downloads", () => {
  it("lets the person's own tab download, and says so again when its view is reported again", async () => {
    const surface: ScriptedViews = ownTab();
    const given = (): readonly unknown[] => surface.webViews.callsOf("setDownloadsAsync");
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(new BrowserContext(surface));
    await vi.waitFor(() => expect(given()).toEqual([["view-1", "Allow"]]));

    surface.emitViewEvent("view-1", WebViewEventKind.Opened, { pane: ScriptedViews.pane.toJson(), profileKey: "links" });
    await vi.waitFor(() => expect(given()).toEqual([["view-1", "Allow"], ["view-1", "Allow"]]));

    await part.deactivateAsync();
  });

  it("reports the downloads that run as work, also after their tab closed, until they or the part end", async () => {
    const surface: ScriptedViews = ownTab();
    const context: BrowserContext = new BrowserContext(surface);
    const open: WorkItem[] = [];
    context.answer("beginWork", description => {
      const item: WorkItem = new WorkItem(description, t => open.splice(open.indexOf(t), 1));
      open.push(item);
      return item;
    });
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);
    const counts: number[] = [];
    const tell = (running: number): void => {
      surface.emitViewEvent("view-1", WebViewEventKind.DownloadsRunning, { running });
      counts.push(open.length);
    };

    tell(2);
    surface.emitViewEvent("view-1", WebViewEventKind.Closed);
    counts.push(open.length);
    tell(1);
    await part.deactivateAsync();

    expect([...counts, open.length]).toEqual([2, 2, 1, 0]);
  });
});
