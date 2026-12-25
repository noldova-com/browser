/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, inject, it } from "vitest";

import { TemporaryFolder } from "./temporary-folder.fixture.ts";

describe("TemporaryFolder", () => {
  it("keeps the tests' folders in memory on Linux, where a save doesn't wait for the disk", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const root: string = process.platform === "linux" ? "/dev/shm" : tmpdir();

    expect([folder.path, inject("moduleFolders")].map(t => path.dirname(t))).toEqual([root, root]);
  });
});
