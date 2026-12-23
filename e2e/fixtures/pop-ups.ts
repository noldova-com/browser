/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication } from "playwright/test";

interface IPopUpContents {
  getURL(): string;
  executeJavaScript(code: string, userGesture: boolean): Promise<unknown>;
}

interface IPopUpWindow {
  readonly webContents: IPopUpContents | null;
  getParentWindow(): unknown;
  getTitle(): string;
  close(): void;
}

interface IPopUpRecord {
  title: string;
  url: string;
}

// A pop-up a page opened: its window's title, and the address its page is at.
export class PopUp {
  public readonly title: string;
  public readonly url: string;

  public constructor(title: string, url: string) {
    this.title = title;
    this.url = url;
  }
}

// The pop-ups that pages of the app's views opened: the windows that stand over another window.
export class PopUps {
  private readonly application: ElectronApplication;

  public constructor(application: ElectronApplication) {
    this.application = application;
  }

  public async listAsync(): Promise<readonly PopUp[]> {
    const records = await this.application.evaluate(({ BrowserWindow }): IPopUpRecord[] => {
      const windows: IPopUpWindow[] = BrowserWindow.getAllWindows();
      // A window that is closing has no page any more, for a moment before it goes itself.
      return windows.flatMap(t => t.getParentWindow() === null || t.webContents === null ? [] : [{ title: t.getTitle(), url: t.webContents.getURL() }]);
    });
    return records.map(t => new PopUp(t.title, t.url));
  }

  // Runs the script in the one open pop-up's page, and gives its value as text.
  public async runAsync(script: string): Promise<string> {
    return this.application.evaluate(async ({ BrowserWindow }, code: string): Promise<string> => {
      const windows: IPopUpWindow[] = BrowserWindow.getAllWindows();
      const popUps = windows.filter(t => t.getParentWindow() !== null);
      const [popUp] = popUps;
      if (popUps.length !== 1 || popUp === undefined || popUp.webContents === null)
        throw new Error(`The app has ${popUps.length} pop-ups, not one.`);
      return String(await popUp.webContents.executeJavaScript(code, true));
    }, script);
  }

  // Closes each open pop-up as its close button does.
  public async closeAsync(): Promise<void> {
    await this.application.evaluate(({ BrowserWindow }): void => {
      const windows: IPopUpWindow[] = BrowserWindow.getAllWindows();
      for (const popUp of windows.filter(t => t.getParentWindow() !== null))
        popUp.close();
    });
  }
}
