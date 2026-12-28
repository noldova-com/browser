/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { setTimeout as pause } from "node:timers/promises";

import type { AppProcess } from "./app-process.ts";
import { CheckSite } from "./check-site.ts";
import type { PageReport } from "./page-report.ts";
import type { SystemInput } from "./system-input.ts";

// Uses the packaged app as a person does, in named steps. What a page told its server proves a step, never a wait alone.
export class PackageCheck {
  private static readonly START_TIMEOUT: number = 90_000;
  private static readonly FIRST_PAGE_WAIT: number = 5_000;
  private static readonly DOWNLOAD_TIMEOUT: number = 15_000;
  private static readonly PAUSE: number = 500;
  // Nothing outside the app tells when a field or a new page takes keys and presses, so the check waits as a person would.
  private static readonly SETTLE: number = 1_500;
  private readonly app: Pick<AppProcess, "start" | "end">;
  private readonly site: CheckSite;
  private readonly input: Pick<SystemInput, keyof SystemInput>;
  private readonly evidence: string;
  private readonly fileName: string;
  private readonly failed: string[];

  public constructor(app: Pick<AppProcess, "start" | "end">, site: CheckSite, input: Pick<SystemInput, keyof SystemInput>, fileName: string, evidence: string) {
    this.app = app;
    this.site = site;
    this.input = input;
    this.fileName = fileName;
    this.evidence = evidence;
    this.failed = [];
  }

  // The names of the steps that failed.
  public async runAsync(): Promise<readonly string[]> {
    if (!await this.stepAsync("the app starts", () => this.startAsync()))
      return this.failed;
    await this.stepAsync("a typed address opens", async () => void await this.openAsync("typed"));
    await this.stepAsync("a link opens a new tab", () => this.openLinkAsync());
    await this.stepAsync("a file downloads", () => this.downloadAsync());
    await this.stepAsync("Back shows the page before", () => this.goBackAsync());
    // Last, since a pop-up that fails stays in front and takes the keys of every step after it.
    await this.stepAsync("a sign-in in a pop-up reaches its page", () => this.signInAsync());
    return this.failed;
  }

  private async stepAsync(name: string, act: () => Promise<void>): Promise<boolean> {
    const began = Date.now();
    let failure: string | null = null;
    try {
      await act();
    }
    catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    const seconds = ((Date.now() - began) / 1000).toFixed(1);
    await this.input.takePictureAsync(path.join(this.evidence, name.replaceAll(/[^a-z]+/giu, "-")))
      .catch((error: unknown) => console.log(`No picture of the screen: ${String(error)}`));
    // Only now, so an app that ends while its picture is taken fails the step too.
    if (this.app.end !== null)
      failure = `${failure ?? "Its page told what it should."} The app doesn't run: ${this.app.end}.`;
    if (failure !== null)
      this.failed.push(name);
    console.log(failure === null ? `Passed: ${name} (${seconds} s)` : `::error::Failed: ${name}. ${failure}`);
    return failure === null;
  }

  private async startAsync(): Promise<void> {
    this.app.start();
    const end = Date.now() + PackageCheck.START_TIMEOUT;
    let front = "";
    while (Date.now() < end && this.app.end === null) {
      front = await this.input.readFrontAsync().catch((error: unknown) => String(error));
      if (front.toLowerCase().replaceAll(/[^a-z]/gu, "").includes("noldovabrowser"))
        return await this.openFirstAsync(end);
      await pause(PackageCheck.PAUSE);
    }
    throw new Error(`Its window didn't come to the front; in front is ${front || "nothing"}.`);
  }

  // The window comes to the front while the app still starts and loses keys, which nothing outside tells, so an address is typed until the app asks
  // for its page. The first load it asks for has to show it, not a later one. Every later step types once.
  private async openFirstAsync(end: number): Promise<void> {
    let typed = 0;
    let first: number | null = null;
    while (first === null && (typed === 0 || Date.now() < end && this.app.end === null)) {
      typed += 1;
      await this.typeAddressAsync(`started/${typed}`);
      first = await this.site.firstTryAsync("started", PackageCheck.FIRST_PAGE_WAIT);
    }
    if (first === null)
      throw new Error(`It asked for no page, though its address was typed ${typed} times.`);
    // A first load the app asks for only while its address is typed again has the next try's tab in front of it, and a page behind another draws nothing.
    for (let tab = first; tab < typed; tab += 1) {
      await pause(PackageCheck.SETTLE);
      await this.input.closeTabAsync();
    }
    await this.settleAsync(await this.site.waitAsync(`started/${first}`, "shown"));
  }

  private async openAsync(page: string): Promise<PageReport> {
    await this.typeAddressAsync(page);
    return await this.settleAsync(await this.site.waitAsync(page, "shown"));
  }

  private async typeAddressAsync(page: string): Promise<void> {
    await this.input.newTabAsync();
    await pause(PackageCheck.SETTLE);
    await this.input.addressFieldAsync();
    await pause(PackageCheck.PAUSE);
    await this.input.typeAsync(this.site.address(page));
    await pause(PackageCheck.PAUSE);
    await this.input.enterAsync();
  }

  private async settleAsync(report: PageReport): Promise<PageReport> {
    await pause(PackageCheck.SETTLE);
    return report;
  }

  private async openLinkAsync(): Promise<void> {
    await this.input.pressAsync(await this.openAsync("links"));
    await this.settleAsync(await this.site.waitAsync("linked", "shown"));
    // Closing the new tab brings back the very page that was behind it. A link that took its place would leave none to come back.
    const told = this.site.told;
    await this.input.closeTabAsync();
    await this.settleAsync(await this.site.waitAsync("links", "visible", told));
  }

  private async signInAsync(): Promise<void> {
    await this.input.pressAsync(await this.openAsync("signin"));
    await this.input.pressAsync(await this.settleAsync(await this.site.waitAsync("account", "shown")));
    // The page's button is under the pop-up, so its press proves the pop-up closed and the page is back in front.
    await this.input.pressAsync(await this.settleAsync(await this.site.waitAsync("signin", "signed in")));
    await this.site.waitAsync("signin", "pressed");
  }

  private async downloadAsync(): Promise<void> {
    await this.input.pressAsync(await this.openAsync("files"));
    // A Linux home without its own folders gets the file itself.
    const places = [path.join(homedir(), "Downloads", this.fileName), path.join(homedir(), this.fileName)];
    const end = Date.now() + PackageCheck.DOWNLOAD_TIMEOUT;
    while (Date.now() < end) {
      const file = places.find(t => existsSync(t));
      if (file !== undefined && await readFile(file, "utf8") === CheckSite.FILE_TEXT)
        return;
      await pause(PackageCheck.PAUSE);
    }
    throw new Error(`The whole file didn't come to ${places.join(" or ")}.`);
  }

  private async goBackAsync(): Promise<void> {
    await this.input.pressAsync(await this.openAsync("first"));
    await this.settleAsync(await this.site.waitAsync("second", "shown"));
    const told = this.site.told;
    await this.input.backAsync();
    await this.site.waitAsync("first", "shown", told);
  }
}
