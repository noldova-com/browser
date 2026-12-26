/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as waitAsync } from "node:timers/promises";

import "@noldova/context.core";

// How long a small write to the disk takes. A write that hangs can't be stopped and holds one of the process's few file workers, so there is never more than one: while
// it runs, each later reading only says so. A failure is named by its code alone, since the reports are public and its message holds the file's path.
export class DiskProbe {
  private static readonly KILOBYTES: number = 4;
  private static readonly KILOBYTE: number = 1024;

  private readonly write: () => Promise<void>;
  private started: number | null = null;

  public constructor(write: () => Promise<void> = () => DiskProbe.writeAsync(tmpdir())) {
    this.write = write;
  }

  public async readAsync(limit: number): Promise<string> {
    const now = performance.now();
    if (!Object.isNull(this.started))
      return `an earlier write of ${DiskProbe.KILOBYTES} KB still runs after ${Math.round(now - this.started)} ms`;
    this.started = now;
    const written = this.write().then(() => `${DiskProbe.KILOBYTES} KB written and synced in ${(performance.now() - now).toFixed(1)} ms`,
      (error: unknown) => `not written: ${DiskProbe.codeOf(error)}`).finally(() => {
      this.started = null;
    });
    return Promise.race([written, waitAsync(limit, `${DiskProbe.KILOBYTES} KB not written and synced within ${limit} ms`, { ref: false })]);
  }

  public static async writeAsync(folder: string): Promise<void> {
    const file = path.join(folder, `browser-disk-${randomUUID()}`);
    try {
      const handle = await open(file, "wx");
      try {
        await handle.writeFile(Buffer.alloc(DiskProbe.KILOBYTES * DiskProbe.KILOBYTE));
        await handle.sync();
      }
      finally {
        await handle.close();
      }
    }
    finally {
      await rm(file, { force: true });
    }
  }

  private static codeOf(error: unknown): string {
    return error instanceof Error && "code" in error && Object.isString(error.code) ? error.code : "unknown error";
  }
}
