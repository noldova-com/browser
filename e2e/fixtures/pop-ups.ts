/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication } from "playwright/test";

interface IPopUpContents {
  isDestroyed(): boolean;
  getURL(): string;
  executeJavaScript(code: string, userGesture: boolean): Promise<unknown>;
  once(event: "destroyed", listener: () => void): unknown;
  removeListener(event: "destroyed", listener: () => void): unknown;
}

interface IPopUpWindow {
  readonly webContents: IPopUpContents | null;
  isDestroyed(): boolean;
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
      return windows.flatMap(t => {
        if (t.isDestroyed() || t.getParentWindow() === null)
          return [];
        const page = t.webContents;
        return page === null || page.isDestroyed() ? [] : [{ title: t.getTitle(), url: page.getURL() }];
      });
    });
    return records.map(t => new PopUp(t.title, t.url));
  }

  // Runs the script in the one open pop-up's page, and gives its value as text. Electron never answers for a page that goes away meanwhile, so that fails here.
  public async runAsync(script: string): Promise<string> {
    return this.application.evaluate(async ({ BrowserWindow }, code: string): Promise<string> => {
      const windows: IPopUpWindow[] = BrowserWindow.getAllWindows();
      const pages = windows.flatMap(t => {
        if (t.isDestroyed() || t.getParentWindow() === null)
          return [];
        const page = t.webContents;
        return page === null || page.isDestroyed() ? [] : [page];
      });
      const [page] = pages;
      if (pages.length !== 1 || page === undefined)
        throw new Error(`The app has ${pages.length} pop-ups, not one.`);
      const gone = Promise.withResolvers<never>();
      const end = (): void => gone.reject(new Error("The pop-up closed before its page answered."));
      page.once("destroyed", end);
      try {
        return String(await Promise.race([page.executeJavaScript(code, true), gone.promise]));
      }
      finally {
        page.removeListener("destroyed", end);
      }
    }, script);
  }

  // Sends the one open pop-up's page to the address, once it has answered, since a refusal can close it at once.
  public async leaveForAsync(url: string): Promise<void> {
    await this.runAsync(`setTimeout(() => { location.href = ${JSON.stringify(url)}; }); ""`);
  }

  // Closes each open pop-up as its close button does.
  public async closeAsync(): Promise<void> {
    await this.application.evaluate(({ BrowserWindow }): void => {
      const windows: IPopUpWindow[] = BrowserWindow.getAllWindows();
      for (const popUp of windows) {
        if (!popUp.isDestroyed() && popUp.getParentWindow() !== null && popUp.webContents?.isDestroyed() === false)
          popUp.close();
      }
    });
  }
}
