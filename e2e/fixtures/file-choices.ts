/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ElectronApplication } from "playwright/test";

interface IDragPlace {
  readonly left: number;
  readonly top: number;
  readonly file: string;
}

interface IDragWindow {
  readonly debugger: {
    attach(version: string): void;
    detach(): void;
    sendCommand(method: string, parameters: object): Promise<unknown>;
  };
}

interface IDragContents {
  readonly hostWebContents: IDragWindow | null;
  getType(): string;
}

// The person's choices of files: the answer to the system's window for choosing files, and a drag from outside the app.
export class FileChoices {
  private readonly application: ElectronApplication;

  public constructor(application: ElectronApplication) {
    this.application = application;
  }

  // Answers each window for choosing files with the path from now on, in place of the system's window, which no test can press.
  public async answerAsync(file: string): Promise<void> {
    await this.application.evaluate(({ dialog }, chosen: string): void => {
      Reflect.set(dialog, "showOpenDialog", async () => ({ canceled: false, filePaths: [chosen] }));
    }, file);
  }

  // Drops the file or folder at the place in the app's window, as the system reports a drag from another program.
  public async dropAsync(file: string, left: number, top: number): Promise<void> {
    await this.application.evaluate(async ({ webContents }, place: IDragPlace): Promise<void> => {
      const window: IDragWindow | null | undefined = webContents.getAllWebContents().find((t: IDragContents) => t.getType() === "webview")?.hostWebContents;
      if (window === null || window === undefined)
        throw new Error("The app has no page to drop a file on.");
      window.debugger.attach("1.3");
      try {
        for (const type of ["dragEnter", "dragOver", "drop"])
          await window.debugger.sendCommand("Input.dispatchDragEvent", { type, x: place.left, y: place.top, data: { items: [], files: [place.file], dragOperationsMask: 1 } });
      }
      finally {
        window.debugger.detach();
      }
    }, { left, top, file });
  }
}
