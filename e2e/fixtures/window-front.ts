/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ElectronApplication, type Page, expect, test } from "playwright/test";

import { HangLimits } from "./hang-limits.ts";
import { TestProjects } from "./test-projects.ts";

interface IFrontWindow {
  readonly id: number;
  destroy(): void;
  focus(): void;
  isFocused(): boolean;
}

// Whether the app's window is in front of the others, as the system counts it. Playwright's own presses reach a window wherever it is.
// Another test's app takes the front as it starts, so a test that needs its window there has the tag TestProjects.FOREGROUND_FOCUS_TAG.
export class WindowFront {
  private readonly application: ElectronApplication;
  private readonly window: Page;

  public constructor(application: ElectronApplication, window: Page) {
    this.application = application;
    this.window = window;
  }

  // Brings the app's first window to the front, as a person's press on it does.
  public async bringAsync(timeout: number = HangLimits.CI_TEST_COVERS_A_COLD_APP_START_AND_QUIT_MS): Promise<void> {
    await this.askAsync();
    await expect.poll(() => this.application.evaluate(({ BrowserWindow }): boolean => {
      const windows: IFrontWindow[] = BrowserWindow.getAllWindows();
      return windows.sort((a, b) => a.id - b.id)[0]?.isFocused() === true;
    }), { message: "The app's window never came to the front.", timeout }).toBe(true);
  }

  // Asks the system for the front without waiting for it.
  public async askAsync(): Promise<void> {
    if (!TestProjects.ALONE.includes(test.info().project.name))
      throw new Error(`A test that brings its window to the front needs the tag ${TestProjects.FOREGROUND_FOCUS_TAG}.`);
    await this.application.evaluate(({ app, BrowserWindow }): void => {
      const windows: IFrontWindow[] = BrowserWindow.getAllWindows();
      app.focus({ steal: true });
      windows.sort((a, b) => a.id - b.id)[0]?.focus();
    });
  }

  // Puts another window before the app's for as long as the call runs, and ends once the app's page has heard that it is in front again.
  public async whileBehindAsync(callAsync: () => Promise<void>): Promise<void> {
    await this.window.evaluate((): void => {
      if (desktop === undefined)
        throw new Error("The window has no bridge to the app.");
      const fronts: boolean[] = [];
      globalThis.browserTestFronts = fronts;
      desktop.onInFront(t => { fronts.push(t); });
    });
    const id: number = await this.application.evaluate(({ BrowserWindow }): number => {
      const other: IFrontWindow = new BrowserWindow({ width: 300, height: 200 });
      other.focus();
      return other.id;
    });
    await this.hearAsync(false);
    await callAsync();
    await this.bringAsync();
    await this.hearAsync(true);
    await this.application.evaluate(({ BrowserWindow }, t: number): void => {
      const other: IFrontWindow | null = BrowserWindow.fromId(t);
      other?.destroy();
    }, id);
  }

  // The window's part is told first, and has acted on it two frames later.
  private async hearAsync(isInFront: boolean): Promise<void> {
    await expect.poll(() => this.window.evaluate(async (): Promise<boolean | undefined> => {
      const last: boolean | undefined = globalThis.browserTestFronts?.at(-1);
      await new Promise(t => { requestAnimationFrame(() => requestAnimationFrame(t)); });
      return last;
    }), { message: `The app's page never heard that its window is ${isInFront ? "in front" : "behind another"}.` }).toBe(isInFront);
  }
}
