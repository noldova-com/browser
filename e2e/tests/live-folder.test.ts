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

const { afterRead, beforeRead } = vi.hoisted(() => ({ afterRead: vi.fn<(folder: string) => void>(), beforeRead: vi.fn<(entry: string) => void>() }));

// Runs a test's change right before a folder or a file is read, and right after a folder was, before anything else reads on.
vi.mock("node:fs/promises", async importOriginal => {
  const files = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...files,
    readFile: async (file: string) => {
      beforeRead(file);
      return files.readFile(file);
    },
    readdir: async (folder: string, options: { readonly withFileTypes: true }) => {
      beforeRead(folder);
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
    beforeRead.mockReset();
    rmSync(root, { recursive: true, force: true });
  });

  const pathsAsync = async (folder: string): Promise<readonly string[]> =>
    (await LiveFolder.entriesAsync(folder)).map(t => path.relative(root, path.join(t.parentPath, t.name))).sort();

  const refusal = (): Error => Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM" });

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

  it("takes a folder that Windows refuses while it's being removed as one that holds nothing", async () => {
    beforeRead.mockImplementation(t => {
      if (t !== waiting)
        return;
      rmSync(waiting, { recursive: true });
      throw refusal();
    });

    expect(await pathsAsync(root)).toEqual([".download-1", "saved.txt"]);
  });

  it("fails for a refused folder that is still there", async () => {
    const refused = refusal();
    beforeRead.mockImplementation(t => {
      if (t === waiting)
        throw refused;
    });

    await expect(pathsAsync(root)).rejects.toBe(refused);
  });

  it("reads null for a refused file that is gone, also with its folder, and fails for one that is still there", async () => {
    const file = path.join(waiting, "waiting");
    const refused = refusal();
    beforeRead.mockImplementation(t => {
      if (t === file)
        throw refused;
    });

    await expect(LiveFolder.readAsync(file)).rejects.toBe(refused);
    rmSync(file);
    expect(await LiveFolder.readAsync(file)).toBeNull();
    rmSync(waiting, { recursive: true });
    expect(await LiveFolder.readAsync(file)).toBeNull();
  });

  it("reads a file, and null for one that is gone", async () => {
    expect((await LiveFolder.readAsync(path.join(root, "saved.txt")))?.toString()).toBe("Saved");
    expect(await LiveFolder.readAsync(path.join(root, "none.txt"))).toBeNull();
  });
});
