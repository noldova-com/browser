/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ElectronApplication, expect } from "playwright/test";

interface IToolsContents {
  getURL(): string;
  executeJavaScript(code: string): Promise<unknown>;
  sendInputEvent(event: IToolsKey): void;
}

interface IToolsKey {
  readonly type: "keyDown" | "keyUp";
  readonly keyCode: string;
}

// The windows of the pages' developer tools, which the engine loads from an address of its own.
export class DeveloperTools {
  private static readonly SCHEME: string = "devtools://";
  private static readonly SELECTED: string = `(() => {
    const all = root => [...root.querySelectorAll("*")].flatMap(t => [t, ...t.shadowRoot === null ? [] : all(t.shadowRoot)]);
    return all(document).find(t => t.matches("li.selected") && t.getRootNode().host?.localName === "devtools-tree")?.textContent.replaceAll("\\u200b", "") ?? "";
  })()`;

  private readonly application: ElectronApplication;

  public constructor(application: ElectronApplication) {
    this.application = application;
  }

  public countAsync(): Promise<number> {
    return this.application.evaluate(({ webContents }, scheme: string): number => {
      const contents: IToolsContents[] = webContents.getAllWebContents();
      return contents.filter(t => t.getURL().startsWith(scheme)).length;
    }, DeveloperTools.SCHEME);
  }

  public async expectCountAsync(count: number, message: string): Promise<void> {
    await expect.poll(() => this.countAsync(), { message, timeout: 20_000 }).toBe(count);
  }

  // The element selected in the one open window's tree, as its line there reads.
  public selectedAsync(): Promise<string> {
    return this.application.evaluate(async ({ webContents }, [scheme, code]: readonly [string, string]): Promise<string> => {
      const contents: IToolsContents[] = webContents.getAllWebContents();
      const tools = contents.find(t => t.getURL().startsWith(scheme));
      return tools === undefined ? "" : String(await tools.executeJavaScript(code));
    }, [DeveloperTools.SCHEME, DeveloperTools.SELECTED] as const);
  }

  public async pressAsync(keyCode: string): Promise<void> {
    await this.application.evaluate(({ webContents }, [scheme, key]: readonly [string, string]): void => {
      const contents: IToolsContents[] = webContents.getAllWebContents();
      const tools = contents.find(t => t.getURL().startsWith(scheme));
      for (const type of ["keyDown", "keyUp"] as const)
        tools?.sendInputEvent({ type, keyCode: key });
    }, [DeveloperTools.SCHEME, keyCode] as const);
  }
}
