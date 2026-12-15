/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState, SiteList } from "@noldova/browser.protocol";
import { WebViewPrivacy, WebViewReferrer, WebViewThirdPartyCookies } from "@noldova/desktop.protocol";
import { type IModuleLog, type IModuleSettings, type IRuntimeWebViews, ModuleDeactivatedException, WebViewFailureException } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";

export class TrackingProtection {
  private readonly webViews: IRuntimeWebViews;
  private readonly settings: IModuleSettings;
  private readonly log: IModuleLog;
  private readonly applied: Map<string, Promise<void>> = new Map<string, Promise<void>>();
  private isOn: boolean = false;
  private sites: SiteList = SiteList.read("");

  public constructor(webViews: IRuntimeWebViews, settings: IModuleSettings, log: IModuleLog) {
    this.webViews = webViews;
    this.settings = settings;
    this.log = log;
    this.read();
  }

  public stateOf(url: string): BlockingState {
    if (!this.isOn)
      return BlockingState.Off;
    return this.sites.matches(url) ? BlockingState.SiteOff : BlockingState.On;
  }

  public readSettings(): void {
    this.read();
    for (const profileKey of [...this.applied.keys()])
      this.set(profileKey);
  }

  public applyAsync(profileKey: string): Promise<void> {
    return this.applied.get(profileKey) ?? this.set(profileKey);
  }

  // Resolves once the main process has what Settings says now for the page's workspace, so a page loaded after it goes by that.
  public async readyAsync(instance: string): Promise<void> {
    const views = this.webViews.list().filter(t => t.pane.name.text === Resources.pageDocument && t.pane.instance === instance);
    await Promise.all(views.map(t => this.applyAsync(t.profileKey)));
  }

  private read(): void {
    this.isOn = this.settings.read(Resources.stopTrackingSetting) === true;
    const hosts: readonly string[] = SiteList.read(String(this.settings.read(Resources.trackingSitesSetting))).hosts;
    this.sites = SiteList.read(hosts.filter(t => Resources.exemptSitePattern.test(t)).slice(0, Resources.maximumExemptSites).join());
  }

  private set(profileKey: string): Promise<void> {
    const setting: Promise<void> = this.webViews.setPrivacyAsync(profileKey, this.describe()).catch((error: unknown) => {
      if (this.applied.get(profileKey) === setting)
        this.applied.delete(profileKey);
      if (!(error instanceof WebViewFailureException || error instanceof ModuleDeactivatedException))
        throw error;
      this.log.write(Resources.formatPrivacyNotApplied(profileKey, String(error)));
    });
    this.applied.set(profileKey, setting);
    return setting;
  }

  private describe(): WebViewPrivacy {
    return this.isOn ? new WebViewPrivacy(WebViewThirdPartyCookies.Block, WebViewReferrer.OriginAcrossOrigins, false, true, this.sites.hosts) : new WebViewPrivacy();
  }
}
