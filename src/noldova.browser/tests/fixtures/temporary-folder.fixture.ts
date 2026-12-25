/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";

import { TemporaryRoot } from "./temporary-root.fixture.ts";

export class TemporaryFolder implements AsyncDisposable {
  public readonly path: string;

  private constructor(folder: string) {
    this.path = folder;
  }

  public static async createAsync(): Promise<TemporaryFolder> {
    return new TemporaryFolder(await mkdtemp(path.join(TemporaryRoot.path, "noldova-browser-")));
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await rm(this.path, { recursive: true, force: true });
  }
}
