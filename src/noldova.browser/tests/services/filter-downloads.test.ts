/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { FilterDownloadException } from "../../src/exceptions/filter-download.exception.ts";
import { FilterSource } from "../../src/models/filter-source.ts";
import { FilterText } from "../../src/models/filter-text.ts";
import type { FilterTexts } from "../../src/models/filter-texts.ts";
import { Resources } from "../../src/resources.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

const { signal }: AbortController = new AbortController();

describe("FilterDownloads", () => {
  afterEach(() => void vi.restoreAllMocks());

  it("reads the lists and the scriptlets", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    const texts: FilterTexts = await server.downloads(folder.path).readAsync(signal);

    expect([texts.lists, texts.scriptlets]).toEqual([[new FilterText(server.list, true)], expect.stringContaining("mark.js")]);
    expect(server.requests.toSorted()).toEqual(["/list.txt", "/scriptlets.zip"]);
  });

  it("refuses an answer that isn't a success, one that isn't a filter list and one larger than the limit", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    server.status = 503;
    await expect(server.downloads(folder.path).readAsync(signal)).rejects.toThrow(FilterDownloadException);
    server.status = 200;
    server.list = "<!doctype html><p>Sign in to this network</p>";
    await expect(server.downloads(folder.path).readAsync(signal)).rejects.toThrow("it isn't a filter list");
    await server.scriptletArchive(folder.path, "/scriptlets.zip").readAsync(signal);
    server.list = "! Title: Test\n".padEnd(64, "a");
    vi.spyOn(Resources, "maximumFilterBytes", "get").mockReturnValue(32);
    await expect(server.downloads(folder.path).readAsync(signal)).rejects.toThrow("it is larger than the limit");
  });

  it("gives each list's text whole with the trust of its source, which has none unless it says so", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    const other: FilterTexts = await server.downloads(folder.path, "/list.txt", false).readAsync(signal);

    expect([other.lists, new FilterSource("Test", "https://lists.example/").isTrusted]).toEqual([[new FilterText(server.list, false)], false]);
  });

  it("follows no redirect to a list, and stops with its signal", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    await expect(server.downloads(folder.path, "/moved.txt").readAsync(signal)).rejects.toThrow(TypeError);
    await expect(server.downloads(folder.path).readAsync(AbortSignal.abort(new RangeError("stopped")))).rejects.toThrow(RangeError);
  });
});
