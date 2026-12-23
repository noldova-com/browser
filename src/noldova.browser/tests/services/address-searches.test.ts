/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ServerResponse } from "node:http";

import { describe, expect, it, vi } from "vitest";

import { AddressSearches } from "../../src/services/address-searches.ts";
import { SuggestionDownload } from "../../src/services/suggestion-download.ts";
import { BrowserContext, writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { SearchServer } from "../fixtures/search-server.fixture.ts";

function contextOf(isOn: boolean = true): BrowserContext {
  const context: BrowserContext = new BrowserContext();
  context.settingValues.set("browser.searchSuggestions", isOn);
  return context;
}

function searchesOf(context: BrowserContext, server: SearchServer): AddressSearches {
  return new AddressSearches(context.settings, server.sites, () => ["http://shop.localhost:3000"], context.log);
}

describe("AddressSearches", () => {
  it("asks the chosen engine for the typed text alone, with no cookies, referrer or name of the app", async () => {
    await using server: SearchServer = await SearchServer.startAsync();
    const context: BrowserContext = contextOf();
    context.settingValues.set("browser.searchEngine", "Bing");
    using searches: AddressSearches = searchesOf(context, server);

    expect(await searches.suggestAsync(" rust & c ")).toEqual(["rust lang"]);
    expect(server.requests).toEqual(["/Bing?q=rust%20%26%20c"]);
    expect(server.headers).toEqual({ accept: "application/json", "user-agent": "node", host: server.address.slice("http://".length), connection: expect.any(String) });
  });

  it("asks nothing while the setting is off, nor for text that may not go", async () => {
    await using server: SearchServer = await SearchServer.startAsync();
    using off: AddressSearches = searchesOf(contextOf(false), server);
    using on: AddressSearches = searchesOf(contextOf(), server);

    expect([await off.suggestAsync("rust"), await on.suggestAsync("user@example.com"), await on.suggestAsync("shop")]).toEqual([[], [], []]);
    expect(server.requests).toEqual([]);
  });

  it("starts with the suggestions off", () => {
    expect(new BrowserContext().settingValues.get("browser.searchSuggestions")).toBe(false);
  });

  it("ends a request once a newer text comes, the engine or the switch changes, or the part stops", async () => {
    await using server: SearchServer = await SearchServer.startAsync();
    const context: BrowserContext = contextOf();
    const searches: AddressSearches = searchesOf(context, server);
    const ends: readonly (() => void)[] = [
      () => void searches.suggestAsync("a"),
      () => context.changeSetting("browser.searchEngine", "Bing"),
      () => context.changeSetting("browser.searchSuggestions", true),
      () => searches[Symbol.dispose]()
    ];

    for (const end of ends) {
      const asked: Promise<void> = new Promise<void>(resolve => {
        server.answerWith = () => resolve();
      });
      const running: Promise<readonly string[]> = searches.suggestAsync("rust");
      await asked;
      end();
      expect(await running).toEqual([]);
    }
    expect(writtenTo(context.log)).toEqual([]);
  });

  it("gives no phrases for a redirect, an answer that is too large, broken off or no JSON, and logs neither the text nor the address", async () => {
    await using server: SearchServer = await SearchServer.startAsync();
    const context: BrowserContext = contextOf();
    using searches: AddressSearches = searchesOf(context, server);
    const answers: readonly ((response: ServerResponse) => void)[] = [
      t => t.writeHead(302, { location: "/elsewhere" }).end(),
      t => t.end("x".repeat(65_537)),
      t => t.destroy(),
      t => t.end("<html>")
    ];

    for (const answerWith of answers) {
      server.answerWith = answerWith;
      expect(await searches.suggestAsync("secret words")).toEqual([]);
    }
    expect(server.requests).toEqual(answers.map(() => "/DuckDuckGo?q=secret%20words"));
    expect(writtenTo(context.log)).toEqual(["DuckDuckGo's suggestions couldn't be read: the server answered 302.", ...["", "", ""].map(() => "DuckDuckGo's suggestions couldn't be read.")]);
  });

  it("asks an https address over TLS alone", async () => {
    await using server: SearchServer = await SearchServer.startAsync();
    const { signal }: AbortController = new AbortController();

    await expect(SuggestionDownload.readAsync(new URL(server.address.replace("http:", "https:")), signal)).rejects.toMatchObject({ code: expect.stringMatching(/SSL|EPROTO|ECONNRESET/u) });
    expect(server.requests).toEqual([]);
  });

  it.each([429, 503])("leaves an engine that answers %d alone for five minutes, and asks another meanwhile", async (status: number) => {
    await using server: SearchServer = await SearchServer.startAsync();
    const context: BrowserContext = contextOf();
    using searches: AddressSearches = searchesOf(context, server);
    const now: number = Date.now();
    using clock = vi.spyOn(Date, "now").mockReturnValue(now);
    server.answerWith = t => t.writeHead(status).end();
    await searches.suggestAsync("rust");
    server.answerWith = t => t.end(JSON.stringify(["rust", ["rust lang"]]));

    expect(await searches.suggestAsync("rust")).toEqual([]);
    context.settingValues.set("browser.searchEngine", "Bing");
    expect(await searches.suggestAsync("rust")).toEqual(["rust lang"]);
    context.settingValues.set("browser.searchEngine", "DuckDuckGo");
    clock.mockReturnValue(now + 300_000);
    expect(await searches.suggestAsync("rust")).toEqual(["rust lang"]);
  });

  it("knows the engines' own addresses, and searches with the first when Settings names none it has", async () => {
    await using server: SearchServer = await SearchServer.startAsync();
    const context: BrowserContext = contextOf();
    context.settingValues.set("browser.searchEngine", "Other");
    using searches: AddressSearches = searchesOf(context, server);

    expect([searches.site.engine, searches.isEngine("https://search.test/x"), searches.isEngine("https://example.com/")]).toEqual(["DuckDuckGo", true, false]);
  });
});
