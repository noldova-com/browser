/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { ZoomStep } from "../../../src/app/enums/zoom-step.ts";
import { PageKeys } from "../../../src/app/services/page-keys.ts";

describe("PageKeys", () => {
  function press(init: KeyboardEventInit): KeyboardEvent {
    return new KeyboardEvent("keydown", init);
  }

  it("declares reload on Ctrl+R and F5, and Cmd+R alone on macOS, a new page on Ctrl+T, the tab closed last on Ctrl+Shift+T, the address field on Ctrl+L, find on Ctrl+F and the zoom's reset on Ctrl+0, Cmd on macOS, as webViews.json does", () => {
    expect(PageKeys.all.map(t => t.toJson())).toEqual([
      { name: "reload", keys: ["Mod+R", "F5"], macKeys: ["Mod+R"] },
      { name: "newPage", keys: ["Mod+T"], macKeys: ["Mod+T"] },
      { name: "reopen", keys: ["Mod+Shift+T"], macKeys: ["Mod+Shift+T"] },
      { name: "focusAddress", keys: ["Mod+L"], macKeys: ["Mod+L"] },
      { name: "find", keys: ["Mod+F"], macKeys: ["Mod+F"] },
      { name: "resetZoom", keys: ["Mod+0"], macKeys: ["Mod+0"] }
    ]);
  });

  it("names Noldova Desktop's platform from the browser's, Linux for any it doesn't know", () => {
    expect(["MacIntel", "Win32", "Linux x86_64", ""].map(t => PageKeys.platformOf(t))).toEqual(["darwin", "win32", "linux", "linux"]);
  });

  it("shows Noldova Desktop's zoom keys with Cmd on macOS and Ctrl elsewhere", () => {
    expect(["darwin", "win32", "linux"].map(t => PageKeys.zoomKeysOf(t))).toEqual([
      { [ZoomStep.In]: "⌘=", [ZoomStep.Out]: "⌘-", [ZoomStep.Reset]: "⌘0" },
      { [ZoomStep.In]: "Ctrl+=", [ZoomStep.Out]: "Ctrl+-", [ZoomStep.Reset]: "Ctrl+0" },
      { [ZoomStep.In]: "Ctrl+=", [ZoomStep.Out]: "Ctrl+-", [ZoomStep.Reset]: "Ctrl+0" }
    ]);
  });

  it("shows the find key with Cmd on macOS and Ctrl elsewhere", () => {
    expect(["darwin", "win32", "linux"].map(t => PageKeys.findKeyOf(t))).toEqual(["⌘F", "Ctrl+F", "Ctrl+F"]);
  });

  it("finds the key a press is on each platform, and none for another press", () => {
    expect([
      PageKeys.nameOf(press({ key: "r", code: "KeyR", ctrlKey: true }), "win32"),
      PageKeys.nameOf(press({ key: "F5", code: "F5" }), "linux"),
      PageKeys.nameOf(press({ key: "r", code: "KeyR", metaKey: true }), "darwin"),
      PageKeys.nameOf(press({ key: "t", code: "KeyT", ctrlKey: true }), "linux"),
      PageKeys.nameOf(press({ key: "t", code: "KeyT", metaKey: true }), "darwin"),
      PageKeys.nameOf(press({ key: "T", code: "KeyT", ctrlKey: true, shiftKey: true }), "linux"),
      PageKeys.nameOf(press({ key: "t", code: "KeyT", metaKey: true, shiftKey: true }), "darwin"),
      PageKeys.nameOf(press({ key: "l", code: "KeyL", ctrlKey: true }), "win32"),
      PageKeys.nameOf(press({ key: "f", code: "KeyF", ctrlKey: true }), "linux"),
      PageKeys.nameOf(press({ key: "f", code: "KeyF", metaKey: true }), "darwin"),
      PageKeys.nameOf(press({ key: "0", code: "Digit0", ctrlKey: true }), "win32"),
      PageKeys.nameOf(press({ key: "0", code: "Digit0", metaKey: true }), "darwin"),
      PageKeys.nameOf(press({ key: "F5", code: "F5" }), "darwin"),
      PageKeys.nameOf(press({ key: "r", code: "KeyR" }), "win32")
    ]).toEqual(["reload", "reload", "reload", "newPage", "newPage", "reopen", "reopen", "focusAddress", "find", "find", "resetZoom", "resetZoom", null, null]);
  });
});
