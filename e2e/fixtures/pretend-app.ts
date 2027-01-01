/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";

import type { CheckSite } from "../packaged/check-site.ts";
import type { PageReport } from "../packaged/page-report.ts";

export type AppFault = "link replaces its tab" | "pop-up stays in front" | "first load never shows" | "first load is late" | "first load is late and never shows" |
  "first keys are lost" | "no keys arrive" | "ends with the last picture";

// An app that is a browser as far as the package check sees one: it takes the person's input and its pages tell the site, all before an input returns.
export class PretendApp {
  private readonly site: CheckSite;
  private readonly downloads: string;
  private readonly fileName: string;
  private readonly fault: AppFault | null;
  private readonly tabs: string[] = [];
  private typed: string = "";
  private entries: number = 0;
  private popUp: "open" | "stuck" | null = null;
  private isSignedIn: boolean = false;
  public end: string | null = null;

  public constructor(site: CheckSite, downloads: string, fileName: string, fault: AppFault | null) {
    this.site = site;
    this.downloads = downloads;
    this.fileName = fileName;
    this.fault = fault;
  }

  public get addresses(): number {
    return this.entries;
  }

  public start(): void {
    this.tabs.push("");
  }

  public readFrontAsync(): Promise<string> {
    return Promise.resolve("Noldova Browser");
  }

  public async newTabAsync(): Promise<void> {
    await this.hideAsync();
    this.tabs.push("");
  }

  public async closeTabAsync(): Promise<void> {
    this.tabs.pop();
    await this.tellAsync(this.shown, "visible");
    if (this.fault === "first load is late" && this.shown === "started/1")
      await this.tellAsync(this.shown, "shown");
  }

  public addressFieldAsync(): Promise<void> {
    return Promise.resolve();
  }

  public async typeAsync(text: string): Promise<void> {
    this.typed = text;
    if (this.entries === 1 && this.isFirstLate)
      await fetch(this.site.address("started/1"));
  }

  public async enterAsync(): Promise<void> {
    this.entries += 1;
    if (this.fault === "no keys arrive" || this.entries === 1 && this.fault === "first keys are lost")
      return;
    const page = new URL(this.typed).pathname.slice(1);
    if (this.entries === 1 && this.isFirstLate)
      this.tabs[this.tabs.length - 1] = page;
    else
      await this.loadAsync(page, this.entries > 1 || this.fault !== "first load never shows");
  }

  public async backAsync(): Promise<void> {
    await this.loadAsync("first");
  }

  public clearWayAsync(): Promise<void> {
    return Promise.resolve();
  }

  public expectFocusAsync(): Promise<void> {
    return Promise.resolve();
  }

  public dragAsync(): Promise<void> {
    return Promise.resolve();
  }

  public prepareAsync(): Promise<void> {
    return Promise.resolve();
  }

  public async pressAsync(_place: PageReport): Promise<void> {
    if (this.popUp === "stuck")
      return;
    if (this.popUp === "open") {
      this.popUp = this.fault === "pop-up stays in front" ? "stuck" : null;
      this.isSignedIn = true;
      await this.tellAsync("signin", "signed in");
      return;
    }
    switch (this.shown) {
      case "links":
        await this.hideAsync();
        if (this.fault !== "link replaces its tab")
          this.tabs.push("");
        await this.loadAsync("linked");
        break;
      case "files":
        await writeFile(path.join(this.downloads, this.fileName), await (await fetch(this.site.address("file"))).text());
        break;
      case "first":
        await this.loadAsync("second");
        break;
      case "signin":
        await this.pressSignInAsync();
        break;
    }
  }

  public takePictureAsync(file: string): Promise<void> {
    if (this.fault === "ends with the last picture" && file.endsWith("a-sign-in-in-a-pop-up-reaches-its-page"))
      this.end = "it ended with SIGSEGV";
    return Promise.resolve();
  }

  // The app asks for its first page only while the next address is typed.
  private get isFirstLate(): boolean {
    return this.fault === "first load is late" || this.fault === "first load is late and never shows";
  }

  private get shown(): string {
    return this.tabs.at(-1) ?? "";
  }

  private async pressSignInAsync(): Promise<void> {
    if (this.isSignedIn) {
      await this.tellAsync("signin", "pressed");
      return;
    }
    this.popUp = "open";
    await fetch(this.site.address("account"));
    await this.tellAsync("account", "shown");
  }

  private async loadAsync(page: string, shows: boolean = true): Promise<void> {
    this.tabs[this.tabs.length - 1] = page;
    await fetch(this.site.address(page));
    if (shows)
      await this.tellAsync(page, "shown");
  }

  private async hideAsync(): Promise<void> {
    await this.tellAsync(this.shown, "hidden");
  }

  private async tellAsync(page: string, kind: string): Promise<void> {
    if (page !== "")
      await fetch(this.site.address("tell"), { method: "POST", body: JSON.stringify({ page, kind, x: 1, y: 1 }) });
  }
}
