/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import type { TestApp } from "./test-app.ts";

export interface IPoint {
  readonly x: number;
  readonly y: number;
}

interface IOpenWindow {
  readonly id: number;
}

// Where a part of the app is on the screen, as the system's mouse counts.
export class ScreenPlace {
  // A point of a window's page; the windows count from the first one opened.
  public static async ofAsync(app: TestApp, point: IPoint, index: number = 0): Promise<IPoint> {
    return app.application.evaluate(({ BrowserWindow, screen }, { x, y, place: nth }) => {
      const area = BrowserWindow.getAllWindows().sort((a: IOpenWindow, b: IOpenWindow) => a.id - b.id)[nth]?.getContentBounds() ?? { x: 0, y: 0 };
      const place = { x: area.x + x, y: area.y + y };
      const pixel = process.platform === "darwin" ? place : screen.dipToScreenPoint(place);
      return { x: Math.round(pixel.x), y: Math.round(pixel.y) };
    }, { ...point, place: index });
  }

  // A point inside an element of the first window, counted from the element's corner.
  public static async inAsync(app: TestApp, element: Locator, point: IPoint): Promise<IPoint> {
    const box = await element.boundingBox();
    if (box === null)
      throw new Error("The element the mouse should press isn't in view.");
    return ScreenPlace.ofAsync(app, { x: box.x + point.x, y: box.y + point.y });
  }
}
