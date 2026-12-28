/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { describe, expect, it } from "vitest";

import { IconLookReader } from "../services/icon-look-reader.ts";

describe("IconLookReader", () => {
  const root: string = path.resolve(import.meta.dirname, "../..");
  const icon: string = '<div class="notice"><span class="material-symbols-rounded mark">{{ resources.icon }}</span></div>';

  // An icon belongs here only when its color or size says something of its own, such as a state, or belongs to a larger drawing.
  const kept: readonly string[] = [
    // The small tag that names an agent at its pointer.
    "agent-mark .nol-browser-agent-mark-glyph (glyph()): color of the text around it",
    "agent-mark .nol-browser-agent-mark-glyph (glyph()): font-size var(--nol-browser-mark-glyph-size)",
    // The icon's box is a row high, so the icon stands on the name's line.
    "downloads .failed.glyph (resources.downloadGlyphOf(row)): height var(--nol-browser-downloads-row)",
    // The place of a page's picture, the kit's icon size in a row and larger in a tile.
    "new-page .image (resources.pageImageGlyph): font-size var(--nol-browser-new-page-image)",
    "new-page .image (resources.pageImageGlyph): height var(--nol-browser-new-page-image)",
    "new-page .image (resources.pageImageGlyph): width var(--nol-browser-new-page-image)",
    // The large drawing over a page's state.
    "page-state .nol-browser-page-state-glyph (text().glyph): font-size var(--nol-browser-state-glyph-size)",
    "page-state .nol-browser-page-state-glyph (text().glyph): height var(--nol-browser-state-glyph-size)",
    "page-state .nol-browser-page-state-glyph (text().glyph): width var(--nol-browser-state-glyph-size)"
  ];

  it("finds no icon that takes another color or size than the shared components', but the ones kept on purpose", async () => {
    expect(await IconLookReader.findAsync(root)).toEqual(kept);
  });

  it.each([
    ["", ["part .mark (resources.icon): color of the text around it"]],
    [".notice { color: var(--nol-text-muted); }", ["part .mark (resources.icon): color of the text around it"]],
    [".mark { color: var(--nol-icon-color); font-size: 1rem; }", ["part .mark (resources.icon): font-size 1rem"]],
    [".mark { color: var(--nol-icon-color); } .notice > .mark { color: var(--nol-text); }", ["part .mark (resources.icon): color var(--nol-text)"]],
    [".notice { & .mark { width: 0.875rem; color: var(--nol-icon-color); } }", ["part .mark (resources.icon): width 0.875rem"]],
    [".mark { color: var(--nol-icon-color); font-size: var(--nol-icon); } .mark:hover { color: var(--nol-text); }", []],
    [":host :is(.other, .notice) .mark { color: var(--nol-warning); } .other .mark { color: var(--nol-text); }", []],
    [":host > * { width: 10rem; } .notice > * { color: var(--nol-icon-color); }", []],
    [".mark { color: currentcolor; fill: var(--nol-icon-color); }", ["part .mark (resources.icon): color of the text around it"]],
    [".mark { background-color: var(--nol-icon-color); }", ["part .mark (resources.icon): color of the text around it"]],
    [".mark { color: var(--nol-icon-color); @media (forced-colors: active) { color: CanvasText; } }", []]
  ])("reads the look that a style gives an icon: %s", (css, found) => {
    expect(IconLookReader.find("part", icon, css)).toEqual(found);
  });

  it.each([
    [".failed { color: var(--nol-error); }", ["part .failed.mark (icon): color of the text around it"]],
    [".mark { color: var(--nol-icon-color); } .failed { color: var(--nol-error); }", []],
    [".mark { color: var(--nol-icon-color); } .failed { color: var(--nol-text); }", ["part .failed.mark (icon): color var(--nol-text)"]],
    [".late .mark { color: var(--nol-icon-color); }", ["part .failed.mark (icon): color of the text around it"]]
  ])("reads an icon's look with and without the classes that come and go: %s", (css, found) => {
    expect(IconLookReader.find("part", '<p [class.late]="isLate"><span class="ms mark" [class.failed]="hasFailed">{{ icon }}</span></p>', css)).toEqual(found);
  });

  it.each([
    [".octicon { fill: var(--nol-icon-color); }", []],
    [".octicon { color: var(--nol-icon-color); fill: currentcolor; }", []],
    [".octicon { fill: currentcolor; }", ["part .octicon (drawing): color of the text around it"]],
    [".octicon { color: var(--nol-icon-color); }", ["part .octicon (drawing): color of a drawing without a fill"]],
    [".octicon { fill: var(--nol-text); }", ["part .octicon (drawing): color var(--nol-text)"]]
  ])("reads a drawing's color from its fill: %s", (css, found) => {
    expect(IconLookReader.find("part", '<svg class="octicon"><path /></svg>', css)).toEqual(found);
  });

  it("leaves out a button's own icon, and an icon whose color the template binds", () => {
    expect(IconLookReader.find("part", '<button><span class="ms" nolButtonIcon>{{ icon }}</span></button>@if (item) {<span class="ms" [style.color]="color">{{ icon }}</span>}', "")).toEqual([]);
  });
});
