/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { WebViewResourceType } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { FilterTexts } from "../../src/models/filter-texts.ts";
import type { StoredFilters } from "../../src/models/stored-filters.ts";
import { FilterCompiler } from "../../src/services/filter-compiler.ts";
import { FilterStore } from "../../src/services/filter-store.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

function compile(host: string): Uint8Array {
  return FilterCompiler.compile(new FilterTexts([`||${host}^`], FilterServer.scriptlets));
}

function blocks(stored: StoredFilters | null, host: string): boolean | undefined {
  return stored?.engine.blocks(`https://${host}/a.js`, WebViewResourceType.Script, "https://news.example/");
}

describe("FilterStore", () => {
  it("has nothing before the first write, then reads back the last one, whose file alone stays", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const store: FilterStore = new FilterStore(() => Promise.resolve(folder.path));

    const before: StoredFilters | null = await store.readAsync();
    await store.writeAsync(compile("one.example"), 900);
    const written: StoredFilters = await store.writeAsync(compile("two.example"), 1000);
    const read: StoredFilters | null = await store.readAsync();

    expect([before, written.updatedAt, blocks(written, "two.example"), read?.updatedAt, blocks(read, "two.example"), blocks(read, "one.example")])
      .toEqual([null, 1000, true, 1000, true, false]);
    expect(await readdir(path.join(folder.path, "filters"))).toEqual(["filters-1000.bin"]);
  });

  it("goes back to an older file when the newest can't be read", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const store: FilterStore = new FilterStore(() => Promise.resolve(folder.path));
    await store.writeAsync(compile("one.example"), 900);
    await writeFile(path.join(folder.path, "filters", "filters-1000.bin"), "cut off");

    const read: StoredFilters | null = await store.readAsync();

    expect([read?.updatedAt, blocks(read, "one.example")]).toEqual([900, true]);
  });

  it("writes nothing it couldn't read back", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const store: FilterStore = new FilterStore(() => Promise.resolve(folder.path));
    await store.writeAsync(compile("one.example"), 900);

    await expect(store.writeAsync(new Uint8Array(8), 1000)).rejects.toThrow(Error);
    expect(await readdir(path.join(folder.path, "filters"))).toEqual(["filters-900.bin"]);
  });
});
