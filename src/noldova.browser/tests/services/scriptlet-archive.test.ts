/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { FilterDownloadException } from "../../src/exceptions/filter-download.exception.ts";
import type { ScriptletIndex } from "../../src/models/scriptlet-index.ts";
import { Resources } from "../../src/resources.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

const { signal }: AbortController = new AbortController();

describe("ScriptletArchive", () => {
  it("cuts each scriptlet out of the archive, keeps the archive and doesn't download it again", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    const first: string = await server.scriptletArchive(folder.path, "/scriptlets.zip").readAsync(signal);
    const second: string = await server.scriptletArchive(folder.path, "/scriptlets.zip").readAsync(signal);

    expect(JSON.parse(first)).toEqual({ redirects: [], scriptlets: [
      { name: "mark.js", aliases: ["m.js"], dependencies: [], requiresTrust: true, executionWorld: "ISOLATED", body: "function (name) { globalThis[name] = true; }" }
    ] });
    expect([second === first, server.requests, await readdir(path.join(folder.path, "filters"))]).toEqual([true, ["/scriptlets.zip"], ["scriptlets.zip"]]);
  });

  it("downloads the archive again when the kept one isn't the file this version takes", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const file: string = path.join(folder.path, "filters", "scriptlets.zip");
    await server.scriptletArchive(folder.path, "/scriptlets.zip").readAsync(signal);
    await writeFile(file, "changed");

    await server.scriptletArchive(folder.path, "/scriptlets.zip").readAsync(signal);

    expect([server.requests.length, (await readFile(file)).equals(FilterServer.archive)]).toEqual([2, true]);
  });

  it("goes on to the next address when one doesn't have the file, and follows its redirect", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    await expect(server.scriptletArchive(folder.path, "/list.txt", "/old.zip").readAsync(signal)).resolves.toContain("mark.js");
    expect(server.requests).toEqual(["/list.txt", "/old.zip", "/scriptlets.zip"]);
  });

  it("refuses any other file and tells the last address's failure, keeping nothing", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    server.archiveStatus = 404;
    await expect(server.scriptletArchive(folder.path, "/list.txt", "/scriptlets.zip").readAsync(signal)).rejects.toThrow("404");
    server.archiveStatus = 200;
    server.archive = Buffer.from("changed");
    await expect(server.scriptletArchive(folder.path, "/scriptlets.zip").readAsync(signal)).rejects.toThrow(FilterDownloadException);
    expect(await readdir(folder.path)).toEqual([]);
  });

  it("asks no further address once it is stopped", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();

    await expect(server.scriptletArchive(folder.path, "/scriptlets.zip", "/old.zip").readAsync(AbortSignal.abort(new RangeError("stopped")))).rejects.toThrow(RangeError);
    expect(server.requests).toEqual([]);
  });

  it("has every scriptlet that needs trust under a name the trusted rules' pattern takes", () => {
    const trusted: readonly string[] = Resources.scriptletSource.readIndex().scriptlets.filter(t => t.requiresTrust === true).flatMap(t => [t.name, ...t.aliases]);

    expect(trusted.length).toBeGreaterThan(0);
    expect(trusted.filter(t => `news.example##+js(${t.slice(0, -3)}, a)`.replace(Resources.trustedRulePattern, "") !== "")).toEqual([]);
  });

  it("has an index whose names are each given once, whose dependencies it holds and whose places are in its files", () => {
    const { files, scriptlets }: ScriptletIndex = Resources.scriptletSource.readIndex();
    const names: readonly string[] = scriptlets.flatMap(t => [t.name, ...t.aliases]);

    expect(names).toContain("json-prune.js");
    expect([names.filter((t, i) => names.indexOf(t) !== i), scriptlets.flatMap(t => t.dependencies).filter(t => !names.includes(t)),
      scriptlets.filter(t => t.start >= t.end || t.file >= files.length)]).toEqual([[], [], []]);
  });
});
