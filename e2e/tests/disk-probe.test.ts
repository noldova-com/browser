/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DiskProbe } from "../fixtures/disk-probe.ts";

describe("DiskProbe", () => {
  it("says how long the write took, and leaves nothing on the disk", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "browser-disk-test-"));
    try {
      expect(await new DiskProbe(() => DiskProbe.writeAsync(folder)).readAsync(10_000)).toMatch(/^4 KB written and synced in \d+\.\d ms$/u);
      expect(readdirSync(folder)).toEqual([]);
    }
    finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("names a failure by its code alone, without the folder or the file", async () => {
    const missing = path.join(tmpdir(), "browser-disk-no-such-folder");

    expect(await new DiskProbe(() => DiskProbe.writeAsync(missing)).readAsync(10_000)).toBe("not written: ENOENT");
    expect(await new DiskProbe(() => Promise.reject(new Error(`no code for ${missing}`))).readAsync(10_000)).toBe("not written: unknown error");
  });

  it("starts no second write while one hangs, says that it still runs, and writes again once it ended", async () => {
    const writes: PromiseWithResolvers<void>[] = [];
    const probe = new DiskProbe(() => {
      const write = Promise.withResolvers<void>();
      writes.push(write);
      return write.promise;
    });

    expect(await probe.readAsync(20)).toBe("4 KB not written and synced within 20 ms");
    expect(await probe.readAsync(20)).toMatch(/^an earlier write of 4 KB still runs after \d+ ms$/u);
    expect(writes).toHaveLength(1);

    writes[0]?.resolve();
    await expect.poll(() => probe.readAsync(20)).toBe("4 KB not written and synced within 20 ms");
    expect(writes).toHaveLength(2);
    writes[1]?.reject(new Error("ended"));
  });
});
