/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MalformedReplyException } from "../../src/exceptions/malformed-reply.exception.ts";
import { ActionProgress } from "../../src/models/action-progress.ts";
import { CallOptions } from "../../src/models/call-options.ts";
import { OriginPage } from "../../src/models/origin-page.ts";
import { ShownPage } from "../../src/models/shown-page.ts";
import { HistoryPageReader } from "../../src/services/history-page.reader.ts";
import type { JsonObject } from "../../src/types/json-value.ts";
import { ToolBench } from "../fixtures/tool-bench.fixture.ts";

// A history the engine answers, by what is wrong with it.
class MalformedCase {
  public readonly flaw: string;
  public readonly history: JsonObject;

  public constructor(flaw: string, history: JsonObject) {
    this.flaw = flaw;
    this.history = history;
  }
}

// The titles a history's entries at one address have, and the title that names the page shown there.
class TitleCase {
  public readonly condition: string;
  public readonly titles: readonly string[];
  public readonly title: string;

  public constructor(condition: string, titles: readonly string[], title: string) {
    this.condition = condition;
    this.titles = titles;
    this.title = title;
  }
}

describe("HistoryPageReader", () => {
  let bench: ToolBench;

  beforeEach(() => {
    bench = new ToolBench();
  });

  afterEach(() => {
    bench[Symbol.dispose]();
  });

  async function readAsync(history: JsonObject): Promise<OriginPage> {
    bench.surface.answer("Page.getNavigationHistory", history);
    return HistoryPageReader.readAsync(bench.kit.calls, bench.kit.navigations, ToolBench.VIEW, new CallOptions(new AbortController().signal, Date.now() + 60_000, 100_000, true, new ActionProgress(() => undefined)));
  }

  it("reads the current entry's address, title and origin", async () => {
    const history: JsonObject = { currentIndex: 1, entries: [{ url: "https://docs.example/", title: "Docs" }, { url: "https://docs.example/guide#setup", title: "Guide" }] };

    expect(await readAsync(history)).toStrictEqual(new OriginPage("https://docs.example", new ShownPage("https://docs.example/guide#setup", "Guide")));
  });

  it("reads a blank page's and an unreadable address's origin as the module's opaque origin", async () => {
    const origins: readonly string[] = [(await readAsync({ currentIndex: 0, entries: [{ url: "about:blank", title: "" }] })).origin,
      (await readAsync({ currentIndex: 0, entries: [{ url: "no address", title: "" }] })).origin];

    expect(origins).toEqual(["browser:opaque", "browser:opaque"]);
  });

  const GUIDE: string = "https://docs.example/guide";
  // The history while a Back from the guide to the start is pending: its current entry is already the start's.
  const BACK: JsonObject = { currentIndex: 0, entries: [{ url: "https://docs.example/", title: "Docs" }, { url: GUIDE, title: "Guide" }] };

  function startTo(url: string): void {
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameStartedNavigating", { frameId: "main", url, loaderId: "L2", navigationType: "differentDocument" });
  }

  it("reads the page the main frame still shows while a Back is pending", async () => {
    bench.kit.navigations.watch(ToolBench.VIEW, "main", GUIDE);
    startTo("https://docs.example/");

    expect(await readAsync(BACK)).toStrictEqual(new OriginPage("https://docs.example", new ShownPage(GUIDE, "Guide")));
  });

  it("reads the page still shown when the Back ends without a document, or the one it goes to when that comes, before the engine's answer", async () => {
    bench.kit.navigations.watch(ToolBench.VIEW, "main", GUIDE);
    startTo("https://docs.example/");
    const stopping: Promise<OriginPage> = readAsync(BACK);
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameStoppedLoading", { frameId: "main" });
    const stopped: OriginPage = await stopping;
    startTo("https://docs.example/");
    const landing: Promise<OriginPage> = readAsync(BACK);
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameNavigated", { frame: { id: "main", loaderId: "L2", url: "https://docs.example/" } });

    expect([stopped.page, (await landing).page]).toStrictEqual([new ShownPage(GUIDE, "Guide"), new ShownPage("https://docs.example/", "Docs")]);
  });

  it("keeps the current entry's title when a pending navigation goes to another address, though another entry has the same address", async () => {
    bench.kit.navigations.watch(ToolBench.VIEW, "main", GUIDE);
    startTo("https://docs.example/next");

    expect((await readAsync({ currentIndex: 1, entries: [{ url: GUIDE, title: "Old guide" }, { url: GUIDE, title: "Guide" }] })).page).toStrictEqual(new ShownPage(GUIDE, "Guide"));
  });

  it.each([
    new TitleCase("the entries at its address have one title", ["Guide", "Guide"], "Guide"),
    new TitleCase("the entries at its address have different titles", ["Old guide", "Guide"], "")
  ])("gives the title of a page whose pending Back goes to the same address only when $condition", async (row: TitleCase) => {
    bench.kit.navigations.watch(ToolBench.VIEW, "main", GUIDE);
    startTo(GUIDE);

    expect((await readAsync({ currentIndex: 0, entries: row.titles.map(t => ({ url: GUIDE, title: t })) })).page).toStrictEqual(new ShownPage(GUIDE, row.title));
  });

  it("gives the page still shown without a title when no entry has its address, and the current entry's page once nothing is pending", async () => {
    bench.kit.navigations.watch(ToolBench.VIEW, "main", "https://docs.example/gone");
    startTo("https://docs.example/");
    const pending: OriginPage = await readAsync(BACK);
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameStoppedLoading", { frameId: "main" });

    expect([pending.page, (await readAsync(BACK)).page]).toStrictEqual([new ShownPage("https://docs.example/gone", ""), new ShownPage("https://docs.example/", "Docs")]);
  });

  it.each([
    new MalformedCase("no current index", { entries: [{ url: "https://docs.example/", title: "Docs" }] }),
    new MalformedCase("entries that aren't a list", { currentIndex: 0, entries: {} }),
    new MalformedCase("an index past the entries", { currentIndex: 1, entries: [{ url: "https://docs.example/", title: "Docs" }] }),
    new MalformedCase("an entry that isn't an object", { currentIndex: 0, entries: ["https://docs.example/"] }),
    new MalformedCase("an entry with no URL", { currentIndex: 0, entries: [{ title: "Docs" }] }),
    new MalformedCase("an entry with no title", { currentIndex: 0, entries: [{ url: "https://docs.example/" }] })
  ])("fails as a malformed reply with $flaw", async (row: MalformedCase) => {
    await expect(readAsync(row.history)).rejects.toThrow(MalformedReplyException);
  });
});
