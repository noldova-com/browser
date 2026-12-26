/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Page } from "playwright/test";

const COMMANDS_KEY = "ControlOrMeta+Shift+KeyP";
const REOPEN_KEY = "ControlOrMeta+Shift+KeyT";
const REOPEN_TITLE = "Reopen closed tab";

// The key that brings the tab closed last back, in an app that is a browser. Elsewhere the command needs a tab, which the list of commands doesn't give it.
export class ReopenKey {
  // The runtime part tells each window of a closed tab after the tab is gone. Until then the key does nothing, and the commands a window lists are
  // those that can run in it.
  public static async pressAsync(window: Page): Promise<void> {
    const commands = window.locator(".nol-search-pane");
    await window.keyboard.press(COMMANDS_KEY);
    // The commands show a moment before their field takes the focus, and until then a key goes to whatever had it.
    await expect(commands.getByRole("combobox"), "The window's commands didn't open.").toBeFocused();
    await window.keyboard.type(REOPEN_TITLE);
    await expect(commands.locator("[role=option][data-item='desktop.commands/browser.reopenClosedTab']"), "The window doesn't know of the closed tab.").toHaveCount(1);
    await window.keyboard.press("Escape");
    await expect(commands, "The window's commands didn't close.").toHaveCount(0);
    await window.keyboard.press(REOPEN_KEY);
  }
}
