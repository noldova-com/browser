/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type BlockingState, TrackingSites } from "@noldova/browser.protocol";
import { type IModuleLog, type IModuleSettings, type IRuntimeWebViews, ModuleDeactivatedException, WebViewFailureException } from "@noldova/desktop.runtime";

import { TrackingChoice } from "../models/tracking-choice.ts";
import { TrackingProfile } from "../models/tracking-profile.ts";
import { Resources } from "../resources.ts";

export class TrackingProtection {
  private readonly webViews: IRuntimeWebViews;
  private readonly settings: IModuleSettings;
  private readonly log: IModuleLog;
  private readonly profiles: Map<string, TrackingProfile> = new Map<string, TrackingProfile>();
  private choice: TrackingChoice;

  public constructor(webViews: IRuntimeWebViews, settings: IModuleSettings, log: IModuleLog) {
    this.webViews = webViews;
    this.settings = settings;
    this.log = log;
    this.choice = this.read();
  }

  public stateOf(url: string): BlockingState {
    return this.choice.stateOf(url);
  }

  // A load's mark: what may be in force as it starts.
  public markOf(profileKey: string): number {
    return this.profileOf(profileKey).mark;
  }

  // Whether a page whose load has the mark, and which shows now, has the protection, or null when that isn't sure.
  public stops(profileKey: string, url: string, mark: number): boolean | null {
    return this.profileOf(profileKey).stops(url, mark);
  }

  // Whether a page has to load again before it surely goes by the person's choice, since it keeps what it was loaded with.
  public isPending(url: string, isLoadedStopped: boolean | null): boolean {
    return isLoadedStopped !== this.choice.stops(url);
  }

  public readSettings(): void {
    this.choice = this.read();
    for (const [profileKey, profile] of this.profiles)
      this.set(profileKey, profile);
  }

  public applyAsync(profileKey: string): Promise<void> {
    const profile: TrackingProfile = this.profileOf(profileKey);
    return profile.setting ?? this.set(profileKey, profile);
  }

  // Resolves once the main process has what Settings says now for the page's workspace, so a page loaded after it goes by that.
  public async readyAsync(instance: string): Promise<void> {
    const views = this.webViews.list().filter(t => t.pane.name.text === Resources.pageDocument && t.pane.instance === instance);
    await Promise.all(views.map(t => this.applyAsync(t.profileKey)));
  }

  private read(): TrackingChoice {
    return new TrackingChoice(this.settings.read(Resources.stopTrackingSetting) === true, TrackingSites.read(String(this.settings.read(Resources.trackingSitesSetting))));
  }

  private profileOf(profileKey: string): TrackingProfile {
    const profile: TrackingProfile = this.profiles.get(profileKey) ?? new TrackingProfile();
    this.profiles.set(profileKey, profile);
    return profile;
  }

  private set(profileKey: string, profile: TrackingProfile): Promise<void> {
    const choice: TrackingChoice = this.choice;
    const setting: Promise<void> = this.webViews.setPrivacyAsync(profileKey, choice.describe()).then(() => profile.take(setting), (error: unknown) => {
      profile.fail(setting);
      if (!(error instanceof WebViewFailureException || error instanceof ModuleDeactivatedException))
        throw error;
      this.log.write(Resources.formatPrivacyNotApplied(profileKey, String(error)));
    });
    profile.start(choice, setting);
    return setting;
  }
}
