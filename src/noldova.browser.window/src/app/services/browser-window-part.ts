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
    context.registerCommand(new CommandContribution(Resources.shareTabCommand, Resources.shareTabTitle, Resources.sharedGlyph, null,
      (commandArguments: JsonValue) => {
        const request: PageShareRequest | null = ShareTabArguments.read(commandArguments);
        if (!Object.isNull(request))
          pages.share(request.instance, request.session, request.agentName);
        return Promise.resolve(null);
      }, t => BrowserWindowPart.canShare(pages, t), t => BrowserWindowPart.isSharedWith(pages, t), t => !Object.isNull(ShareTabArguments.read(t))));
    context.registerCommand(new CommandContribution(Resources.stopSharingTabCommand, Resources.stopSharingTabTitle, Resources.stopSharingGlyph, null,
      (commandArguments: JsonValue) => {
        const instance: string | null = ShareTabArguments.readInstance(commandArguments);
        if (!Object.isNull(instance))
          pages.stopSharing(instance);
        return Promise.resolve(null);
      }, () => true, null, t => BrowserWindowPart.isShared(pages, t)));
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
    return isReported && isRead && isShareRead && this.pages === pages;
  }

  // Only a page of the person's own workspace open here can be shared.
  private static canShare(pages: Pages, commandArguments: JsonValue): boolean {
    const request: PageShareRequest | null = ShareTabArguments.read(commandArguments);
    return !Object.isNull(request) && pages.canShare(request.instance);
  }

  private static isSharedWith(pages: Pages, commandArguments: JsonValue): boolean {
    const request: PageShareRequest | null = ShareTabArguments.read(commandArguments);
    if (Object.isNull(request))
      return false;
    const share: PageShare | undefined = pages.shares().get(request.instance);
    return !Object.isUndefined(share) && share.session === request.session;
  }

  private static isShared(pages: Pages, commandArguments: JsonValue): boolean {
    const instance: string | null = ShareTabArguments.readInstance(commandArguments);
    return !Object.isNull(instance) && pages.shares().has(instance);
  }

  public deactivateAsync(): Promise<void> {
    if (!Object.isNull(this.pages))
      this.pages.close();
    this.pages = null;
    return Promise.resolve();
  }
}
