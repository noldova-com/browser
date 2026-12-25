/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { tmpdir } from "node:os";

// Where the tests' temporary folders go. Linux has a folder in memory, so a save there never waits for a busy disk.
export class TemporaryRoot {
  private static readonly memoryFolder: string = "/dev/shm";

  public static readonly path: string = existsSync(TemporaryRoot.memoryFolder) ? TemporaryRoot.memoryFolder : tmpdir();
}
