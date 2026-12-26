/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Page } from "playwright/test";

const KEY = "Enter";

// The Enter that opens what the person wrote in the address field.
export class EntryKey {
  // The page that opens takes the focus while the key goes up. The key-up can then reach a document the engine is just replacing, which never
  // answers it, so nothing waits for that answer. The window has handled the key once it is down.
  public static async pressAsync(window: Page): Promise<void> {
    await window.keyboard.down(KEY);
    window.keyboard.up(KEY).catch(() => undefined);
  }
}
