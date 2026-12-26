/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, SiteZoomsRequest, ZoomRequest } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

// The zoom of each site the person zoomed, by workspace: their own change in this window at once, and whatever the runtime part keeps as it says so.
export class SiteZoomBook {
  private readonly context: IWindowPartContext;
  private readonly tell: () => void;
  private readonly zooms: Map<string, ReadonlyMap<string, number> | null> = new Map<string, ReadonlyMap<string, number> | null>();
  private readonly firstReads: Map<string, Promise<void>> = new Map<string, Promise<void>>();
  private readonly changes: Map<string, number> = new Map<string, number>();
  private readonly stops: readonly (() => void)[];

  public constructor(context: IWindowPartContext, tell: () => void) {
    this.context = context;
    this.tell = tell;
    this.stops = [
      context.onEvent(BrowserEvents.siteZoomsChanged, () => void this.readAsync()),
      context.onSettingChanged(Resources.saveHistorySetting, () => {
        this.tell();
        void this.readAsync();
      })
    ];
  }

  // The zooms of a workspace's sites by host name. Null while no site's is remembered: the history isn't saved, or its file can't be opened or written.
  public hostsOf(profileKey: string): ReadonlyMap<string, number> | null {
    if (this.context.readSetting(Resources.saveHistorySetting) !== true)
      return null;
    const hosts: ReadonlyMap<string, number> | null | undefined = this.zooms.get(profileKey);
    return hosts === undefined ? new Map<string, number>() : hosts;
  }

  // Settles once the workspace's zooms are known, or couldn't be read.
  public prepareAsync(profileKey: string): Promise<void> {
    const reading: Promise<void> = this.firstReads.get(profileKey) ?? this.readWorkspaceAsync(profileKey).then(() => undefined);
    this.firstReads.set(profileKey, reading);
    return reading;
  }

  public remember(instance: string, profileKey: string, host: string, zoom: number | null): void {
    const hosts: Map<string, number> = new Map<string, number>(this.zooms.get(profileKey));
    if (zoom === null)
      hosts.delete(host);
    else
      hosts.set(host, zoom);
    this.changes.set(profileKey, this.changesOf(profileKey) + 1);
    this.zooms.set(profileKey, hosts);
    this.tell();
    // The runtime part may leave it, as for a tab an agent just began to use, so what it keeps counts afterwards.
    void this.context.requestAsync(BrowserMethods.rememberZoom, new ZoomRequest(instance, host, zoom).toJson())
      .catch((error: unknown) => this.context.log(Resources.formatSiteZoomNotKept(error)))
      .then(() => this.readWorkspaceAsync(profileKey));
  }

  // Reads again the workspaces this window shows pages of.
  public async readAsync(): Promise<boolean> {
    return (await Promise.all([...this.firstReads.keys()].map(t => this.readWorkspaceAsync(t)))).every(Boolean);
  }

  public close(): void {
    for (const stop of this.stops)
      stop();
  }

  private changesOf(profileKey: string): number {
    return this.changes.get(profileKey) ?? 0;
  }

  // What was read before the person's latest change in the workspace doesn't count, since a later reading follows that change.
  private async readWorkspaceAsync(profileKey: string): Promise<boolean> {
    const changes: number = this.changesOf(profileKey);
    try {
      const { hosts } = PageAnswers.readSiteZooms(await this.context.requestAsync(BrowserMethods.readSiteZooms, new SiteZoomsRequest(profileKey).toJson()));
      if (changes === this.changesOf(profileKey)) {
        this.zooms.set(profileKey, hosts);
        this.tell();
      }
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatSiteZoomsNotRead(error));
      return false;
    }
  }
}
