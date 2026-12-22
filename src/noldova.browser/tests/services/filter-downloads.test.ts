/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { FilterDownloaded } from "../../src/models/filter-downloaded.ts";
import { FilterSource } from "../../src/models/filter-source.ts";
import { FilterText } from "../../src/models/filter-text.ts";
import { Resources } from "../../src/resources.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

const { signal }: AbortController = new AbortController();

describe("FilterDownloads", () => {
  afterEach(() => void vi.restoreAllMocks());

  it("reads the lists and the scriptlets", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    const { texts, failures }: FilterDownloaded = await server.downloads(folder.path).readAsync(signal, signal);

    expect([texts.lists, texts.scriptlets, failures]).toEqual([[new FilterText(server.list, true)], expect.stringContaining("mark.js"), []]);
    expect(server.requests.toSorted()).toEqual(["/list.txt", "/scriptlets.zip"]);
  });

  it("refuses an answer that isn't a success, one that isn't a filter list and one larger than the limit", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    server.status = 503;
    await expect(server.downloads(folder.path).readAsync(signal, signal)).rejects.toThrow("/list.txt wasn't downloaded: the server answered 503");
    server.status = 200;
    server.list = "<!doctype html><p>Sign in to this network</p>";
    await expect(server.downloads(folder.path).readAsync(signal, signal)).rejects.toThrow("it isn't a filter list");
    await server.scriptletArchive(folder.path, "/scriptlets.zip").readAsync(signal);
    server.list = "! Title: Test\n".padEnd(64, "a");
    vi.spyOn(Resources, "maximumFilterBytes", "get").mockReturnValue(32);
    await expect(server.downloads(folder.path).readAsync(signal, signal)).rejects.toThrow("it is larger than the limit");
  });

  it("gives each list's text whole with what its source says of it, which is neither trusted nor a supplement unless it says so", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    const { texts }: FilterDownloaded = await server.downloads(folder.path, "/list.txt", false, true).readAsync(signal, signal);
    const source: FilterSource = new FilterSource("Test", "https://lists.example/");

    expect([texts.lists, source.isTrusted, source.isSupplement]).toEqual([[new FilterText(server.list, false, true)], false, false]);
  });

  it("follows no redirect to a list, and stops with its signal", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    await expect(server.downloads(folder.path, "/moved.txt").readAsync(signal, signal)).rejects.toThrow("/moved.txt wasn't downloaded: the server answered 302");
    await expect(server.downloads(folder.path).readAsync(AbortSignal.abort(new RangeError("stopped")), signal)).rejects.toThrow(RangeError);
  });

  // Up to Node 24.23, fetch ended the whole process here: unpacking a list this large falls behind, and the server closes meanwhile.
  it("reads each large list whole when its server closes the connection while the list is still being unpacked", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    server.list = `! Title: Test\n${Array.from({ length: 60_000 }, () => `||${randomUUID()}.example^\n`).join("")}`;

    const read: readonly FilterDownloaded[] = await Promise.all(Array.from({ length: 6 }, () => server.downloads(folder.path, "/closed.txt").readAsync(signal, AbortSignal.abort())));

    expect(read.map(t => t.texts.lists[0]?.text === server.list)).toEqual(Array.from({ length: 6 }, () => true));
  });

  it("unpacks a list sent compressed, and refuses one whose server closes the connection in the middle of it", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    const { texts }: FilterDownloaded = await server.downloads(folder.path, "/packed.txt").readAsync(signal, signal);

    expect(texts.lists).toEqual([new FilterText(server.list, true)]);
    await expect(server.downloads(folder.path, "/half.txt").readAsync(signal, signal)).rejects.toThrow("/half.txt wasn't downloaded: Error: unexpected end of file");
    await expect(server.downloads(folder.path, "/cut.txt").readAsync(signal, signal)).rejects.toThrow("/cut.txt wasn't downloaded: Error: aborted");
  });

  it("keeps a list's last good text when its host fails or gives something else, updates the others, and names the failure", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    server.lists.set("/other.txt", "! First\n");
    const good: string = server.list;
    const readAsync = (): Promise<FilterDownloaded> => server.twoDownloads(folder.path).readAsync(signal, signal);
    await server.twoDownloads(folder.path).keepAsync(await readAsync());

    server.lists.set("/other.txt", "! Second\n");
    server.status = 503;
    const refused: FilterDownloaded = await readAsync();
    server.status = 200;
    server.list = "<!doctype html><p>Sign in to this network</p>";
    server.lists.set("/other.txt", "! Third\n");
    const replaced: FilterDownloaded = await readAsync();

    expect([refused.texts.lists, refused.failures]).toEqual([[new FilterText(good, true), new FilterText("! Second\n")], [expect.stringMatching(/list\.txt wasn't downloaded: the server answered 503/u)]]);
    expect([replaced.texts.lists, replaced.failures]).toEqual([[new FilterText(good, true), new FilterText("! Third\n")], [expect.stringMatching(/list\.txt wasn't downloaded: it isn't a filter list/u)]]);
  });

  it("leaves out a list that has no text yet, and gives nothing when every list fails, whatever is kept", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    server.status = 503;
    server.lists.set("/other.txt", "! First\n");

    const { texts, failures }: FilterDownloaded = await server.twoDownloads(folder.path).readAsync(signal, signal);
    server.lists.clear();

    expect([texts.lists, failures.length]).toEqual([[new FilterText("! First\n")], 1]);
    await expect(server.twoDownloads(folder.path).readAsync(signal, signal)).rejects.toThrow(/\/list\.txt wasn't downloaded: the server answered 503.*\/other\.txt wasn't downloaded: /u);
  });

  it("keeps a text only when it is told to, so one no engine was built from never comes back", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    server.lists.set("/other.txt", "! First\n");
    const good: string = server.list;
    const readAsync = (): Promise<FilterDownloaded> => server.twoDownloads(folder.path).readAsync(signal, signal);
    await server.twoDownloads(folder.path).keepAsync(await readAsync());

    server.list = "! Title: Broken\n";
    const broken: FilterDownloaded = await readAsync();
    server.status = 503;

    expect([broken.texts.lists[0]?.text, (await readAsync()).texts.lists[0]?.text]).toEqual(["! Title: Broken\n", good]);
  });

  it("fails when a list's host is down and its kept text can't be read, instead of going on without the list", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    server.lists.set("/other.txt", "! First\n");
    await server.twoDownloads(folder.path).keepAsync(await server.twoDownloads(folder.path).readAsync(signal, signal));
    const kept: string = path.join(folder.path, Resources.filterFolder);
    for (const name of (await readdir(kept)).filter(t => t.startsWith("list-"))) {
      await rm(path.join(kept, name));
      await mkdir(path.join(kept, name));
    }
    server.status = 503;

    await expect(server.twoDownloads(folder.path).readAsync(signal, signal)).rejects.toThrow(/EISDIR|EPERM|EACCES/u);
  });

  it("gives the lists alone and names the failure when the scriptlets' archive can't be downloaded", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    server.archiveStatus = 503;

    const { texts, failures, scriptletFailure }: FilterDownloaded = await server.downloads(folder.path).readAsync(signal, signal);

    expect([texts.lists, JSON.parse(texts.scriptlets), failures]).toEqual([[new FilterText(server.list, true)], { redirects: [], scriptlets: [] }, []]);
    expect(scriptletFailure).toMatch(/scriptlets\.zip wasn't downloaded: the server answered 503/u);
  });

  it("asks for no scriptlets when they aren't wanted, and uses the ones it kept", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    const without: FilterDownloaded = await server.downloads(folder.path).readAsync(signal, AbortSignal.abort());
    const asked: readonly string[] = [...server.requests];
    await server.downloads(folder.path).readAsync(signal, signal);
    const kept: FilterDownloaded = await server.downloads(folder.path).readAsync(signal, AbortSignal.abort());

    expect([JSON.parse(without.texts.scriptlets), without.scriptletFailure, asked]).toEqual([{ redirects: [], scriptlets: [] }, null, ["/list.txt"]]);
    expect([kept.texts.scriptlets, kept.scriptletFailure]).toEqual([expect.stringContaining("mark.js"), null]);
  });
});
