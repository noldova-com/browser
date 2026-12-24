/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { DatabaseDamagedException, type Migration } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HistoryDatabase } from "../../src/services/history-database.ts";
import { CodedError } from "../fixtures/coded-error.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

describe("HistoryDatabase", () => {
  afterEach(() => void vi.restoreAllMocks());

  it("opens a file of its own, keeps what it holds, and leaves no copy of it after a change of its tables", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const next: Migration = { id: "add-notes", statements: ["CREATE TABLE notes (text TEXT NOT NULL) STRICT"] };
    const first: HistoryDatabase = await HistoryDatabase.openAsync(folder.path);
    first.run("INSERT INTO cleared_hosts (host) VALUES ('example.com')");
    first.close();
    await mkdir(path.join(folder.path, "history.sqlite-unreadable-2026"));

    const second: HistoryDatabase = await HistoryDatabase.openAsync(folder.path, [...HistoryDatabase.migrations, next]);
    const hosts: readonly unknown[] = second.readAll("SELECT host FROM cleared_hosts");
    second.close();

    expect([second.backup === null, hosts, await readdir(folder.path)]).toEqual([false, [{ host: "example.com" }], ["history.sqlite"]]);
  });

  it("closes the file again when it can't start", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const close = vi.spyOn(HistoryDatabase.prototype, "close");
    vi.spyOn(HistoryDatabase.prototype, "backgroundSaves", "get").mockImplementation(() => {
      throw new CodedError("no thread", "ERR_WORKER");
    });

    await expect(HistoryDatabase.openAsync(folder.path)).rejects.toThrow("no thread");
    expect(close).toHaveBeenCalledOnce();
  });

  it("deletes the file with all that belongs to it, and nothing else", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    for (const name of ["history.sqlite", "history.sqlite-wal", "history.sqlite-shm", "history.sqlite-journal", "browser.sqlite"])
      await writeFile(path.join(folder.path, name), "x");
    for (const name of ["history-copies", "history.sqlite-unreadable-2026"]) {
      await mkdir(path.join(folder.path, name));
      await writeFile(path.join(folder.path, name, "history.sqlite"), "x");
    }

    await HistoryDatabase.deleteAsync(folder.path);

    expect(await readdir(folder.path)).toEqual(["browser.sqlite"]);
  });

  it("finds a damaged file, and nothing wrong with a sound one", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    using database: HistoryDatabase = await HistoryDatabase.openAsync(folder.path);
    database.check();
    const read = vi.spyOn(database, "read").mockReturnValue({ quick_check: "Page 4: btreeInitPage() returns error code 11" });

    expect(() => database.check()).toThrow(DatabaseDamagedException);
    expect(read).toHaveBeenCalledExactlyOnceWith("PRAGMA quick_check(1)");
  });

  it("tells a damaged file from any other failure, also as the cause of another", () => {
    const failures: readonly unknown[] = [11, 26, 267, 5].map(t => Object.assign(new Error("failed"), { errcode: t }));

    expect([...failures, new Error("outer", { cause: failures[0] }), new Error("outer"), "text"].map(t => HistoryDatabase.isDamage(t))).toEqual([true, true, true, false, true, false, false]);
  });
});
