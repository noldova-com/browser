/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PageShare, PageShareRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { CommandContribution, ContentPadding, DocumentContribution, type IWindowPart, type IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { LinkPlaces } from "./link-places.ts";
import { LocalSiteCheck } from "./local-site-check.ts";
import { OpenPageArguments } from "./open-page-arguments.ts";
import { PageAnswers } from "./page-answers.ts";
import { Pages } from "./pages.ts";
import { ShareTabArguments } from "./share-tab-arguments.ts";

export class BrowserWindowPart implements IWindowPart {
  private pages: Pages | null = null;

  public readonly moduleId: string = Resources.moduleId;

  public activateAsync(context: IWindowPartContext): Promise<void> {
    const pages: Pages = new Pages(context);
    context.registerDocument(new DocumentContribution(Resources.pageDocument,
      () => import("../components/page/page.component.ts").then(t => t.PageComponent), ContentPadding.None, { tabRowPlace: Resources.pageTabRowPlace }));
    context.registerCommand(new CommandContribution(Resources.openPageCommand, Resources.openPageTitle, null, null, async (commandArguments: JsonValue) => {
      const { profileKey, url, instance } = OpenPageArguments.read(commandArguments);
      return pages.openAsync(profileKey, url, instance);
    }, () => true, null, t => OpenPageArguments.isValid(t)));
    context.registerCommand(new CommandContribution(Resources.newPageCommand, Resources.newPageTitle, Resources.newPageGlyph, Resources.newPageChord, (commandArguments: JsonValue) => {
      pages.openBeside(commandArguments);
      return Promise.resolve(null);
    }, t => pages.canOpenBeside(t)));
    // Desktop retains the row arguments from menu resolution through dispatch. Capture the
    // displayed generation and recipient here so an old menu cannot act on a replacement.
    const choices = new WeakMap<object, () => Promise<void>>();
    const stops = new WeakMap<object, () => Promise<void>>();
    context.registerCommand(new CommandContribution(Resources.shareTabCommand, Resources.shareTabTitle, Resources.sharedGlyph, null,
      async value => {
        const request = ShareTabArguments.read(value);
        if (request !== null)
          pages.share(request.instance, request.session, request.agentName);
        else if (PageAnswers.isObject(value))
          await choices.get(value)?.();
        return null;
      }, value => {
        const instance = ShareTabArguments.readInstance(value);
        if (instance === null || !pages.canShare(instance) || !PageAnswers.isObject(value))
          return false;
        const tab = pages.targets.tabs().get(instance);
        const choice = ShareTabArguments.target(value);
        if (choice === null)
          return ShareTabArguments.read(value) !== null && !tab?.recipient;
        if (tab === undefined)
          return false;
        choices.set(value, () => pages.changeTargetAsync(tab, choice));
        return true;
      }, t => BrowserWindowPart.isSharedWith(pages, t), t => ShareTabArguments.read(t) !== null || ShareTabArguments.target(t) !== null));
    context.registerCommand(new CommandContribution(Resources.stopSharingTabCommand, Resources.stopSharingTabTitle, Resources.stopSharingGlyph, null,
      async value => {
        if (PageAnswers.isObject(value))
          await stops.get(value)?.();
        return null;
      }, () => true, null, value => {
        const instance = ShareTabArguments.readInstance(value);
        if (instance === null || !PageAnswers.isObject(value))
          return false;
        const tab = pages.targets.tabs().get(instance);
        if (tab?.recipient)
          stops.set(value, () => pages.changeTargetAsync(tab, null));
        else if (pages.shares().has(instance))
          stops.set(value, async () => pages.stopDirectSharing(instance));
        else
          return false;
        return true;
      }));
    const places: LinkPlaces = new LinkPlaces(context);
    context.registerInAppBrowser({ placeFor: (url, gesture) => places.placeFor(url, gesture), openAsync: url => pages.openLinkAsync(url) });
    context.provideSettingCheck(Resources.systemSitesSetting, t => LinkPlaces.checkSites(t));
    context.provideSettingCheck(Resources.popupSitesSetting, t => LinkPlaces.checkSites(t));
    context.provideSettingCheck(Resources.localSitesSetting, t => LocalSiteCheck.check(t));
    this.pages = pages;
    void pages.reportOpenAsync();
    return Promise.resolve();
  }

  public async reconnectAsync(): Promise<boolean> {
    const pages: Pages | null = this.pages;
    if (Object.isNull(pages))
      return false;
    const isReported: boolean = await pages.reportOpenAsync();
    if (this.pages !== pages)
      return false;
    const isRead: boolean = await pages.readActivitiesAsync();
    const isShareRead: boolean = await pages.readSharesAsync();
    const targetsRead = await pages.targets.refreshAsync();
    return isReported && isRead && isShareRead && targetsRead && this.pages === pages;
  }

  private static isSharedWith(pages: Pages, commandArguments: JsonValue): boolean {
    const instance = ShareTabArguments.readInstance(commandArguments);
    const choice = ShareTabArguments.target(commandArguments);
    if (instance !== null && choice !== null)
      return pages.targets.tabs().get(instance)?.recipient?.targetId === choice.targetId;
    const request: PageShareRequest | null = ShareTabArguments.read(commandArguments);
    if (Object.isNull(request))
      return false;
    const share: PageShare | undefined = pages.shares().get(request.instance);
    return !Object.isUndefined(share) && share.session === request.session;
  }

  public deactivateAsync(): Promise<void> {
    if (!Object.isNull(this.pages))
      this.pages.close();
    this.pages = null;
    return Promise.resolve();
  }
}
