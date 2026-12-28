/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { expect } from "vitest";

export class IconColorFixture {
  public static async expectKitColorAsync(...icons: readonly HTMLElement[]): Promise<void> {
    await IconColorFixture.expectColorAsync("icon-color", ...icons);
  }

  // The icons have the named color of the kit in every theme and mode.
  // The pointer goes off the page first: an earlier test's can rest where the icon is now, and an icon in a button under it takes the text's color.
  public static async expectColorAsync(name: string, ...icons: readonly HTMLElement[]): Promise<void> {
    (await AppearanceFixture.parkPointerAsync()).remove();
    try {
      for (const theme of AppearanceFixture.themes)
        for (const mode of AppearanceFixture.modes) {
          AppearanceFixture.apply(theme, mode);
          expect(icons.map(t => getComputedStyle(t).color)).toEqual(icons.map(() => AppearanceFixture.readColor(theme, mode, name)));
        }
    }
    finally {
      AppearanceFixture.reset();
    }
  }

  public static expectKitSize(...icons: readonly HTMLElement[]): void {
    const style: CSSStyleDeclaration = document.documentElement.style;
    const before: string = style.getPropertyValue("--nol-icon");
    style.setProperty("--nol-icon", "23px");
    try {
      expect(icons.map(t => getComputedStyle(t)).map(t => [t.width, t.height, t.fontSize])).toEqual(icons.map(() => ["23px", "23px", "23px"]));
    }
    finally {
      style.setProperty("--nol-icon", before);
    }
  }
}
