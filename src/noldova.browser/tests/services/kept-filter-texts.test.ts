/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { KeptFilterTexts } from "../../src/services/kept-filter-texts.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

const URL: string = "https://lists.example/ads.txt";

function keptIn(folder: TemporaryFolder): KeptFilterTexts {
  return new KeptFilterTexts(() => Promise.resolve(folder.path));
}

describe("KeptFilterTexts", () => {
  it("gives a text back for its own address alone, also after a restart, and null where nothing is kept", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const before: string | null = await keptIn(folder).readAsync(URL);

    await keptIn(folder).writeAsync(URL, "! Anúncios\n");

    expect([before, await keptIn(folder).readAsync(URL), await keptIn(folder).readAsync(`${URL}?other`)]).toEqual([null, "! Anúncios\n", null]);
  });

  it("puts a later text in the earlier one's place, and leaves nothing else behind", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const kept: KeptFilterTexts = keptIn(folder);

    await kept.writeAsync(URL, "! First\n");
    await kept.writeAsync(URL, "! Second\n");

    expect([await kept.readAsync(URL), await readdir(path.join(folder.path, "filters"))]).toEqual(["! Second\n", [expect.stringMatching(/^list-[\da-f]{64}\.txt$/u)]]);
  });

  it("fails on a text that is there and can't be read, rather than taking it for missing", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const kept: KeptFilterTexts = keptIn(folder);
    await kept.writeAsync(URL, "! First\n");
    const [name]: readonly string[] = await readdir(path.join(folder.path, "filters"));
    const file: string = path.join(folder.path, "filters", String(name));
    await rm(file);
    await mkdir(file);

    await expect(kept.readAsync(URL)).rejects.toThrow(/EISDIR|EPERM|EACCES/u);
  });
});
