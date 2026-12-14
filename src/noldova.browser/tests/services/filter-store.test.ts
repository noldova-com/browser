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
import { afterEach, describe, expect, it, vi } from "vitest";

import { FilterText } from "../../src/models/filter-text.ts";
import { FilterTexts } from "../../src/models/filter-texts.ts";
import { ScriptletSource } from "../../src/models/scriptlet-source.ts";
import type { StoredFilters } from "../../src/models/stored-filters.ts";
import { Resources } from "../../src/resources.ts";
import { FilterCompiler } from "../../src/services/filter-compiler.ts";
import { FilterStore } from "../../src/services/filter-store.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

function compile(host: string): Uint8Array {
  return FilterCompiler.compile(new FilterTexts([new FilterText(`||${host}^`)], FilterServer.scriptlets));
}

function blocks(stored: StoredFilters | null, host: string): boolean | undefined {
  return stored?.engine.blocks(`https://${host}/a.js`, WebViewResourceType.Script, "https://news.example/");
}

describe("FilterStore", () => {
  afterEach(() => void vi.restoreAllMocks());

  it("has nothing before the first write, then reads back the last one, whose file alone stays", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const store: FilterStore = new FilterStore(() => Promise.resolve(folder.path));

    const before: StoredFilters | null = await store.readAsync();
    await store.writeAsync(compile("one.example"), 900);
    const written: StoredFilters = await store.writeAsync(compile("two.example"), 1000);
    const read: StoredFilters | null = await store.readAsync();

    expect([before, written.updatedAt, blocks(written, "two.example"), read?.updatedAt, blocks(read, "two.example"), blocks(read, "one.example")])
      .toEqual([null, 1000, true, 1000, true, false]);
    expect(await readdir(path.join(folder.path, "filters"))).toEqual([expect.stringMatching(/^filters-1000-[\da-f]{64}\.bin$/u)]);
  });

  it("goes back to an older file when the newest can't be read", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const store: FilterStore = new FilterStore(() => Promise.resolve(folder.path));
    await store.writeAsync(compile("one.example"), 900);
    const [name = ""]: readonly string[] = await readdir(path.join(folder.path, "filters"));
    await writeFile(path.join(folder.path, "filters", name.replace("900", "1000")), "cut off");

    const read: StoredFilters | null = await store.readAsync();

    expect([read?.updatedAt, blocks(read, "one.example")]).toEqual([900, true]);
  });

  it("never goes back to an engine built from other scriptlets, another index or other rules, and clears it away with the next write", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const { urls, sha256, readIndex }: ScriptletSource = Resources.scriptletSource;
    const storeOf = (source?: ScriptletSource): FilterStore => new FilterStore(() => Promise.resolve(folder.path), source);
    const read = async (source?: ScriptletSource): Promise<number | undefined> => (await storeOf(source).readAsync())?.updatedAt;
    await storeOf().writeAsync(compile("one.example"), 900);
    await writeFile(path.join(folder.path, "filters", "filters-1000.bin"), compile("unnamed.example"));

    expect([await read(), await read(new ScriptletSource(urls, "0".repeat(64), readIndex)), await read(new ScriptletSource(urls, sha256, () => FilterServer.index))])
      .toEqual([900, undefined, undefined]);
    vi.spyOn(Resources, "filterPolicyVersion", "get").mockReturnValue(0);
    expect(await read()).toBeUndefined();
    vi.restoreAllMocks();
    await storeOf(new ScriptletSource(urls, "0".repeat(64), readIndex)).writeAsync(compile("two.example"), 1100);
    expect([await readdir(path.join(folder.path, "filters")), await read()]).toEqual([[expect.stringMatching(/^filters-1100-/u)], undefined]);
  });

  it("writes nothing it couldn't read back", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const store: FilterStore = new FilterStore(() => Promise.resolve(folder.path));
    await store.writeAsync(compile("one.example"), 900);

    await expect(store.writeAsync(new Uint8Array(8), 1000)).rejects.toThrow(Error);
    expect(await readdir(path.join(folder.path, "filters"))).toEqual([expect.stringMatching(/^filters-900-/u)]);
  });

  it("remembers that an update missed a list, until one that has them all", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const store: FilterStore = new FilterStore(() => Promise.resolve(folder.path));

    await store.writeAsync(compile("one.example"), 900, false);
    const partial: StoredFilters | null = await store.readAsync();
    await store.writeAsync(compile("one.example"), 1000);
    const whole: StoredFilters | null = await store.readAsync();

    expect([partial?.updatedAt, partial?.isWhole, whole?.updatedAt, whole?.isWhole]).toEqual([900, false, 1000, true]);
    expect(await readdir(path.join(folder.path, "filters"))).toHaveLength(1);
  });
});
