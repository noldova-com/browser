/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";
import { BrowserEvents, BrowserMethods, type PageBlocking, PageRequest, SiteList, SiteListingRequest, TrackingSites } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

export class PageBlockings {
  private readonly context: IWindowPartContext;
  private readonly current: WritableSignal<ReadonlyMap<string, PageBlocking>> = signal(new Map<string, PageBlocking>());
  private readonly stop: () => void;

  public readonly pages: Signal<ReadonlyMap<string, PageBlocking>> = this.current.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.stop = context.onEvent(BrowserEvents.pageBlocking, t => this.receive(t));
  }

  public async readAsync(instance: string): Promise<void> {
    try {
      this.receive(await this.context.requestAsync(BrowserMethods.readBlocking, new PageRequest(instance).toJson()));
    }
    catch (error) {
      this.context.log(Resources.formatBlockingNotRead(error));
    }
  }

  // The site is the page's host without www., so turning a protection off there covers the site's other names too.
  public static siteOf(url: string): string | null {
    const host: string | null = SiteList.siteOf(url);
    if (Object.isNull(host) || !host.startsWith(Resources.wwwPrefix))
      return host;
    return SiteList.siteOf(Resources.formatDefaultSchemeAddress(host.slice(Resources.wwwPrefix.length)));
  }

  public static checkTrackingSites(text: string): string | null {
    const hosts: readonly string[] = TrackingSites.refusedIn(text);
    return hosts.length === 0 ? null : Resources.formatRefusedTrackingSites(hosts);
  }

  // The runtime part changes the list, since another window may change it at the same time. An entry with www. covers the page too, so turning a
  // protection on again names the page's whole host.
  public async turnAsync(setting: string, url: string, isOn: boolean): Promise<void> {
    const site: string | null = isOn ? SiteList.siteOf(url) : PageBlockings.siteOf(url);
    if (!Object.isNull(site))
      await this.context.requestAsync(BrowserMethods.listSite, new SiteListingRequest(setting, site, !isOn).toJson());
  }

  public forget(instance: string): void {
    this.current.update(t => new Map<string, PageBlocking>([...t].filter(([u]) => u !== instance)));
  }

  public close(): void {
    this.stop();
    this.current.set(new Map<string, PageBlocking>());
  }

  private receive(payload: JsonValue): void {
    const blocking: PageBlocking = PageAnswers.readBlocking(payload);
    this.current.update(t => new Map<string, PageBlocking>(t).set(blocking.instance, blocking));
  }
}
