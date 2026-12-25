/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Dirent } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

// Reads a folder the app changes at the same time. Node.js's own recursive read fails as a whole when a folder it listed is gone before it reads that one.
export class LiveFolder {
  private static readonly GONE: string = "ENOENT";
  // What Windows gives for a folder or a file that is just being removed, and also for one it doesn't let the test read.
  private static readonly REFUSED: string = "EPERM";

  // Every file and folder under the folder. One that is gone when it's read, such as a finished download's own folder, holds nothing.
  public static async entriesAsync(folder: string): Promise<readonly Dirent[]> {
    const entries = await LiveFolder.unlessGoneAsync(folder, readdir(folder, { withFileTypes: true })) ?? [];
    const under = await Promise.all(entries.filter(t => t.isDirectory()).map(t => LiveFolder.entriesAsync(path.join(folder, t.name))));
    return [...entries, ...under.flat()];
  }

  // The file's content, or null for a file that is gone.
  public static async readAsync(file: string): Promise<Buffer | null> {
    return LiveFolder.unlessGoneAsync(file, readFile(file));
  }

  private static async unlessGoneAsync<T>(entry: string, read: Promise<T>): Promise<T | null> {
    try {
      return await read;
    }
    catch (error) {
      if (await LiveFolder.isGoneAsync(entry, error))
        return null;
      throw error;
    }
  }

  // Whether the error means that the entry is gone. A refused one is gone only when its folder no longer lists it, or is gone itself.
  private static async isGoneAsync(entry: string, error: unknown): Promise<boolean> {
    const code = error instanceof Error && "code" in error ? error.code : null;
    const folder = path.dirname(entry);
    if (code !== LiveFolder.REFUSED || folder === entry)
      return code === LiveFolder.GONE;
    try {
      return (await readdir(folder, { withFileTypes: true })).every(t => t.name !== path.basename(entry));
    }
    catch (refusal) {
      return LiveFolder.isGoneAsync(folder, refusal);
    }
  }
}
