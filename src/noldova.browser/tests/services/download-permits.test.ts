/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { WebViewDownloadPermit, WebViewFailure, WebViewFailureKind } from "@noldova/desktop.protocol";
import { WebViewFailureException } from "@noldova/desktop.runtime";
import { beforeEach, describe, expect, it } from "vitest";

import { DownloadPermits } from "../../src/services/download-permits.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("DownloadPermits", () => {
  const { Allow, Refuse, Wait } = WebViewDownloadPermit;
  let surface: ScriptedViews;
  let permits: DownloadPermits;

  function given(): readonly unknown[] {
    return surface.webViews.callsOf("setDownloadsAsync");
  }

  beforeEach(() => {
    surface = new ScriptedViews(["tab-1", "tab-2"]);
    permits = new DownloadPermits(surface.webViews);
  });

  it("lets a tab no agent acted in download, and says so once", async () => {
    await permits.applyAsync("tab-1", true);
    await permits.applyAsync("tab-1", true);

    expect(given()).toEqual([["tab-1", Allow]]);
  });

  it("makes the page an agent leaves wait, once, and only in that tab", async () => {
    await permits.applyAsync("tab-1", false);
    await permits.applyAsync("tab-1", false);
    await permits.applyAsync("tab-2", true);
    await permits.applyAsync("tab-1", true);
    await permits.applyAsync("tab-1", true);

    expect(given()).toEqual([["tab-1", Refuse], ["tab-2", Allow], ["tab-1", Wait]]);
  });

  it("gives a view that is reported again its permit again, still waiting where an agent left", async () => {
    await permits.applyAsync("tab-1", false);
    await permits.applyAsync("tab-1", true);
    await permits.applyAsync("tab-2", true);

    permits.meet("tab-1");
    permits.meet("tab-2");
    await permits.applyAsync("tab-1", true);
    await permits.applyAsync("tab-2", true);

    expect(given().slice(3)).toEqual([["tab-1", Wait], ["tab-2", Allow]]);
  });

  it("fails when Noldova Desktop does, and tells it the next time", async () => {
    const failure: WebViewFailureException = new WebViewFailureException(new WebViewFailure(WebViewFailureKind.Unavailable));
    surface.webViews.answer("setDownloadsAsync", () => Promise.reject(failure));
    await expect(permits.applyAsync("tab-1", false)).rejects.toBe(failure);

    surface.webViews.answer("setDownloadsAsync", () => Promise.resolve());
    await permits.applyAsync("tab-1", false);

    expect(given()).toEqual([["tab-1", Refuse], ["tab-1", Refuse]]);
  });

  it("forgets a closed view", async () => {
    await permits.applyAsync("tab-1", false);

    permits.forget("tab-1");
    await permits.applyAsync("tab-1", true);

    expect(given()).toEqual([["tab-1", Refuse], ["tab-1", Allow]]);
  });
});
