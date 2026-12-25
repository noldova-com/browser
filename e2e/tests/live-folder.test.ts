/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveFolder } from "../fixtures/live-folder.ts";

const { afterRead } = vi.hoisted(() => ({ afterRead: vi.fn<(folder: string) => void>() }));

// Runs a test's change right after a folder was read, before anything else reads on.
vi.mock("node:fs/promises", async importOriginal => {
  const files = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...files,
    readdir: async (folder: string, options: { readonly withFileTypes: true }) => {
      const entries = await files.readdir(folder, options);
      afterRead(folder);
      return entries;
    }
  };
});

describe("LiveFolder", () => {
  let root: string;
  let waiting: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "browser-live-folder-"));
    waiting = path.join(root, ".download-1");
    mkdirSync(waiting);
    writeFileSync(path.join(root, "saved.txt"), "Saved");
    writeFileSync(path.join(waiting, "waiting"), "Waiting");
  });

  afterEach(() => {
    afterRead.mockReset();
    rmSync(root, { recursive: true, force: true });
  });

  const pathsAsync = async (folder: string): Promise<readonly string[]> =>
    (await LiveFolder.entriesAsync(folder)).map(t => path.relative(root, path.join(t.parentPath, t.name))).sort();

  it("lists every file and folder under a folder", async () => {
    expect(await pathsAsync(root)).toEqual([".download-1", path.join(".download-1", "waiting"), "saved.txt"]);
  });

  it("takes a folder that goes away between the two reads as one that holds nothing", async () => {
    afterRead.mockImplementation(t => {
      if (t === root)
        rmSync(waiting, { recursive: true });
    });

    expect(await pathsAsync(root)).toEqual([".download-1", "saved.txt"]);
  });

  it("lists nothing for a folder that isn't there", async () => {
    expect(await pathsAsync(path.join(root, "none"))).toEqual([]);
  });

  it("fails with any other error", async () => {
    const refused = Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    afterRead.mockImplementation(t => {
      if (t === waiting)
        throw refused;
    });

    await expect(pathsAsync(root)).rejects.toBe(refused);
  });

  it("reads a file, and null for one that is gone", async () => {
    expect((await LiveFolder.readAsync(path.join(root, "saved.txt")))?.toString()).toBe("Saved");
    expect(await LiveFolder.readAsync(path.join(root, "none.txt"))).toBeNull();
  });
});
