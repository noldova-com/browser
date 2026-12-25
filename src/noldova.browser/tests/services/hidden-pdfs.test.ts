/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewAction, WebViewEventKind, WebViewFailure, WebViewFailureKind } from "@noldova/desktop.protocol";
import { WebViewFailureException } from "@noldova/desktop.runtime";
import { beforeEach, describe, expect, it } from "vitest";

import { HiddenPdfs } from "../../src/services/hidden-pdfs.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("HiddenPdfs", () => {
  const lines: string[] = [];
  let surface: ScriptedViews;
  let pdfs: HiddenPdfs;

  function show(viewId: string, isPdfHidden: boolean): void {
    surface.emitViewEvent(viewId, WebViewEventKind.State, { address: "https://docs.example/plan.pdf", title: "", isLoading: false, canGoBack: false, canGoForward: false,
      ...(isPdfHidden ? { isPdfHidden } : {}) });
  }

  beforeEach(() => {
    lines.length = 0;
    surface = new ScriptedViews(["view-1", "view-2"]);
    surface.instances.set("view-1", "page-1");
    surface.instances.set("view-2", "page-2");
    pdfs = new HiddenPdfs(surface.webViews, { write: t => lines.push(t) });
    surface.webViews.onViewEvent(t => pdfs.follow(t));
  });

  it("loads the page's PDF again when it shows nothing, and no other page", async () => {
    show("view-1", true);
    show("view-2", true);

    await pdfs.showAsync("page-1");

    expect(surface.webViews.callsOf("actAsync")).toEqual([["view-1", WebViewAction.Reload]]);
  });

  it("leaves a page alone that never had a hidden PDF, shows another page since, crashed or closed", async () => {
    await pdfs.showAsync("page-1");
    show("view-1", true);
    show("view-1", false);
    await pdfs.showAsync("page-1");
    show("view-1", true);
    surface.emitViewEvent("view-1", WebViewEventKind.Crashed);
    await pdfs.showAsync("page-1");
    show("view-1", true);
    surface.emitViewEvent("view-1", WebViewEventKind.Closed);
    await pdfs.showAsync("page-1");

    expect(surface.webViews.callsOf("actAsync")).toEqual([]);
  });

  it("keeps knowing of the PDF through an event that says nothing of the page's document", async () => {
    show("view-1", true);
    surface.emitViewEvent("view-1", WebViewEventKind.Zoom, { factor: 1.5 });

    await pdfs.showAsync("page-1");

    expect(surface.webViews.callsOf("actAsync")).toHaveLength(1);
  });

  it("logs a PDF it couldn't load again, unless the view closed meanwhile", async () => {
    show("view-1", true);
    show("view-2", true);
    surface.webViews.answer("actAsync", viewId => Promise.reject(viewId === "view-1" ? new Error("The window is gone.")
      : new WebViewFailureException(new WebViewFailure(WebViewFailureKind.ViewClosed))));

    await pdfs.showAsync("page-1");
    await pdfs.showAsync("page-2");

    expect(lines).toEqual(["The PDF of page page-1 wasn't loaded again after the person got the page back: Error: The window is gone."]);
  });
});
