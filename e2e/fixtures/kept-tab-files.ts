/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { JsonReader } from "@noldova/context.json";

import { LiveFolder } from "./live-folder.ts";
import type { TestApp } from "./test-app.ts";

// What Noldova Desktop keeps on the disk of the person's tabs for the next start, read as the app itself would.
export class KeptTabFiles {
  private static readonly EXTENSION: string = ".session";
  private readonly app: TestApp;

  public constructor(app: TestApp) {
    this.app = app;
  }

  public async countAsync(): Promise<number> {
    return (await this.filesAsync()).length;
  }

  // Each file's text: the addresses and titles, and each page's state, which holds what was typed there, as text too. One that goes away meanwhile holds nothing.
  public async textsAsync(): Promise<readonly string[]> {
    const texts: string[] = [];
    for (const file of await this.filesAsync()) {
      const sealed = await LiveFolder.readAsync(file);
      if (!Object.isNull(sealed))
        texts.push(KeptTabFiles.readable(await this.openAsync(sealed)));
    }
    return texts;
  }

  // The addresses kept, without the empty page a new tab starts on.
  public async addressesAsync(): Promise<readonly string[]> {
    return (await this.textsAsync()).flatMap(t => t.split("\n").filter(u => u.startsWith("address ") && u !== "address about:blank").map(u => u.slice("address ".length)));
  }

  // Whether a file holds the text as it lies on the disk, without the system's key.
  public async liesOpenAsync(text: string): Promise<boolean> {
    const contents = await Promise.all((await this.filesAsync()).map(t => LiveFolder.readAsync(t)));
    return contents.some(t => t?.includes(text) === true || t?.includes(Buffer.from(text, "utf16le")) === true);
  }

  private async filesAsync(): Promise<readonly string[]> {
    return (await LiveFolder.entriesAsync(this.app.dataDirectory)).filter(t => t.isFile() && t.name.endsWith(KeptTabFiles.EXTENSION)).map(t => path.join(t.parentPath, t.name));
  }

  private openAsync(sealed: Buffer): Promise<string> {
    return this.app.application.evaluate(async ({ safeStorage }, text: string): Promise<string> => (await safeStorage.decryptStringAsync(Buffer.from(text, "base64"))).result, sealed.toString("base64"));
  }

  private static readable(text: string): string {
    const entries = JsonReader.parse(text).readObjectArray("entries");
    return [text, ...entries.map(t => {
      const state = t.hasField("pageState") ? t.readString("pageState") : "";
      return `address ${t.readString("address")}\n${Buffer.from(state, "base64").toString("latin1").replaceAll("\0", "")}`;
    })].join("\n");
  }
}
