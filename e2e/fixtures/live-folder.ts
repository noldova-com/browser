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

  // Every file and folder under the folder. One that is gone when it's read, such as a finished download's own folder, holds nothing.
  public static async entriesAsync(folder: string): Promise<readonly Dirent[]> {
    const entries = await LiveFolder.unlessGoneAsync(readdir(folder, { withFileTypes: true })) ?? [];
    const under = await Promise.all(entries.filter(t => t.isDirectory()).map(t => LiveFolder.entriesAsync(path.join(folder, t.name))));
    return [...entries, ...under.flat()];
  }

  // The file's content, or null for a file that is gone.
  public static async readAsync(file: string): Promise<Buffer | null> {
    return LiveFolder.unlessGoneAsync(readFile(file));
  }

  private static async unlessGoneAsync<T>(read: Promise<T>): Promise<T | null> {
    try {
      return await read;
    }
    catch (error) {
      if (error instanceof Error && "code" in error && error.code === LiveFolder.GONE)
        return null;
      throw error;
    }
  }
}
