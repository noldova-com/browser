/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PageShare, PageShareRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { CommandContribution, ContentPadding, DocumentContribution, type IDocumentContributionOptions, type IWindowDialog, type IWindowPart, type IWindowPartContext, SettingsPageContribution, SettingsRow } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import type { BrowsingDataDialogComponent } from "../components/browsing-data-dialog/browsing-data-dialog.component.ts";
import { ClearingChoice } from "../enums/clearing-choice.ts";
import { ShareChangedException } from "../exceptions/share-changed.exception.ts";
import { ClosePageArguments } from "./close-page-arguments.ts";
import { DataClearing } from "./data-clearing.ts";
import { FilterListUpdates } from "./filter-list-updates.ts";
import { LinkPlaces } from "./link-places.ts";
import { LocalSiteCheck } from "./local-site-check.ts";
import { OpenPageArguments } from "./open-page-arguments.ts";
import { PageAnswers } from "./page-answers.ts";
import { PageBlockings } from "./page-blockings.ts";
import { PageRows } from "./page-rows.ts";
import { PageTabKey } from "./page-tab-key.ts";
import { Pages } from "./pages.ts";
import { SearchArguments } from "./search-arguments.ts";
import { ShareTabArguments } from "./share-tab-arguments.ts";
import { StartPage } from "./start-page.ts";

export class BrowserWindowPart implements IWindowPart {
  private pages: Pages | null = null;
  private browser: IWindowPartContext | null = null;
  private links: Promise<void> = Promise.resolve();
  private askDefaultAsync: (() => Promise<void>) | null = null;
  private updates: FilterListUpdates | null = null;
  private hasStarted: boolean = false;

  public readonly moduleId: string = Resources.moduleId;

  public activateAsync(context: IWindowPartContext): Promise<void> {
    const pages: Pages = new Pages(context);
    context.registerDocument(new DocumentContribution(Resources.pageDocument,
      () => import("../components/page/page.component.ts").then(t => t.PageComponent), ContentPadding.None, {
        tabRowPlace: Resources.pageTabRowPlace,
        drawsWindowRow: true,
        ...(context.isBrowserApp ? { loadWhenNone: () => import("../components/no-tab/no-tab.component.ts").then(t => t.NoTabComponent) } : {})
      }));
    context.registerCommand(new CommandContribution(Resources.openPageCommand, Resources.openPageTitle, null, null, async (commandArguments: JsonValue) => {
      const { profileKey, url, instance } = OpenPageArguments.read(commandArguments);
      return pages.openAsync(profileKey, url, instance);
    }, () => true, null, t => OpenPageArguments.isValid(t), true));
    context.registerCommand(new CommandContribution(Resources.newPageCommand, Resources.newTab, Resources.newPageGlyph, Resources.newPageChord, (commandArguments: JsonValue) => {
      pages.openBeside(commandArguments);
      return Promise.resolve(null);
    }, t => pages.canOpenBeside(t)));
    context.registerCommand(new CommandContribution(Resources.reopenCommand, Resources.reopenTitle, Resources.reopenGlyph, Resources.reopenChord, async () => {
      await pages.reopenAsync(null);
      return null;
    }, t => pages.canReopenBeside(t)));
    // Desktop retains the row arguments from menu resolution through dispatch. Capture the
    // displayed generation and recipient here so an old menu cannot act on a replacement.
    const choices = new WeakMap<object, () => Promise<void>>();
    const stops = new WeakMap<object, () => Promise<void>>();
    context.registerCommand(new CommandContribution(Resources.shareTabCommand, Resources.shareTabTitle, Resources.sharedGlyph, null,
      async value => {
        const request = ShareTabArguments.read(value);
        if (!Object.isNull(request))
          pages.share(request.instance, request.session, request.agentName);
        else if (PageAnswers.isObject(value))
          await choices.get(value)?.();
        return null;
      }, value => {
        const instance = ShareTabArguments.readInstance(value);
        if (Object.isNull(instance) || !pages.canShare(instance) || !PageAnswers.isObject(value))
          return false;
        const tab = pages.targets.tabs().get(instance);
        const choice = ShareTabArguments.target(value);
        if (Object.isNull(choice))
          return !Object.isNull(ShareTabArguments.read(value)) && !tab?.recipient;
        if (Object.isUndefined(tab))
          return false;
        choices.set(value, () => pages.changeTargetAsync(tab, choice));
        return true;
      }, t => BrowserWindowPart.isSharedWith(pages, t), t => !Object.isNull(ShareTabArguments.read(t)) || !Object.isNull(ShareTabArguments.target(t)), true));
    context.registerCommand(new CommandContribution(Resources.stopSharingTabCommand, Resources.stopSharingTabTitle, Resources.stopSharingGlyph, null,
      async value => {
        if (!PageAnswers.isObject(value))
          throw new ShareChangedException();
        const stop = stops.get(value);
        stops.delete(value);
        if (Object.isUndefined(stop))
          throw new ShareChangedException();
        await stop();
        return null;
      }, t => BrowserWindowPart.captureStop(pages, stops, t), null, t => BrowserWindowPart.captureStop(pages, stops, t), true));
    context.registerCommand(new CommandContribution(Resources.closePageCommand, Resources.closePageTitle, null, null, async (commandArguments: JsonValue) => {
      const { profileKey, instance } = ClosePageArguments.read(commandArguments);
      await pages.closeAsync(profileKey, instance);
      return null;
    }, () => true, null, t => ClosePageArguments.isValid(t), true));
    context.registerCommand(new CommandContribution(Resources.searchCommand, Resources.searchTitle, null, null,
      async (commandArguments: JsonValue) => pages.searchInNewTabAsync(SearchArguments.read(commandArguments)),
      () => true, null, t => SearchArguments.isValid(t), true));
    // Beside the history or the bookmarks alone, a browser's person still opens a new tab from the row.
    const ownRow: IDocumentContributionOptions = context.isBrowserApp ? { tabRowPlace: Resources.pageTabRowPlace } : {};
    context.registerDocument(new DocumentContribution(Resources.historyDocument,
      () => import("../components/history/history.component.ts").then(t => t.HistoryComponent), ContentPadding.None, ownRow));
    context.registerCommand(new CommandContribution(Resources.showHistoryCommand, Resources.showHistoryTitle, Resources.historyGlyph, null, () => {
      pages.showHistory();
      return Promise.resolve(null);
    }));
    context.registerDocument(new DocumentContribution(Resources.bookmarksDocument,
      () => import("../components/bookmarks/bookmarks.component.ts").then(t => t.BookmarksComponent), ContentPadding.None, ownRow));
    context.registerCommand(new CommandContribution(Resources.showBookmarksCommand, Resources.showBookmarksTitle, Resources.bookmarksGlyph, null, () => {
      pages.showBookmarks();
      return Promise.resolve(null);
    }));
    context.registerCommand(new CommandContribution(Resources.deleteSiteDataCommand, Resources.deleteSiteDataTitle, Resources.clearGlyph, null, async () => {
      await BrowserWindowPart.askToClearAsync(context);
      return null;
    }));
    this.browser = context.isBrowserApp ? context : null;
    context.registerCommand(new CommandContribution(Resources.makeDefaultCommand, Resources.makeDefaultTitle, null, null, async () => {
      await this.askDefaultAsync?.();
      return null;
    }, () => !Object.isNull(this.askDefaultAsync), null, () => context.isBrowserApp));
    context.registerCommand(new CommandContribution(Resources.duplicateCommand, Resources.duplicateTitle, Resources.duplicateGlyph, null, async (commandArguments: JsonValue) => {
      await pages.duplicateAsync(commandArguments);
      return null;
    }, t => pages.canDuplicate(t), null, t => Pages.isPageTab(t)));
    new PageRows(context, pages).register();
    context.registerCommand(new CommandContribution(Resources.sleepTabCommand, Resources.sleepTabTitle, Resources.sleepTabGlyph, null, async (commandArguments: JsonValue) => {
      const instance: string | null = PageTabKey.instanceOf(commandArguments);
      if (!Object.isNull(instance))
        await pages.sleeping.sleepAsync(instance);
      return null;
    }, t => pages.sleeping.canSleep(PageTabKey.instanceOf(t) ?? ""), null, t => !Object.isNull(PageTabKey.instanceOf(t)), true));
    context.registerCommand(new CommandContribution(Resources.newPageInGroupCommand, Resources.newPageInGroupTitle, Resources.newPageGlyph, null, (commandArguments: JsonValue) => {
      pages.openAfter(commandArguments);
      return Promise.resolve(null);
    }, t => !Object.isNull(t) && Pages.isPageTab(t)));
    const places: LinkPlaces = new LinkPlaces(context);
    context.registerInAppBrowser({ placeFor: (url, gesture) => places.placeFor(url, gesture), openAsync: url => pages.openLinkAsync(url) });
    context.provideSettingCheck(Resources.systemSitesSetting, t => LinkPlaces.checkSites(t));
    context.provideSettingCheck(Resources.awakeSitesSetting, t => LinkPlaces.checkSites(t));
    context.provideSettingCheck(Resources.popupSitesSetting, t => LinkPlaces.checkSites(t));
    context.provideSettingCheck(Resources.localSitesSetting, t => LocalSiteCheck.check(t));
    context.provideSettingCheck(Resources.startPageSetting, t => StartPage.check(t, pages.localOrigins, pages.browserName(), context.isBrowserApp));
    context.provideSettingCheck(Resources.unblockedSitesSetting, t => LinkPlaces.checkSites(t));
    context.provideSettingCheck(Resources.trackingSitesSetting, t => LinkPlaces.checkSites(t) ?? PageBlockings.checkTrackingSites(t));
    this.updates = new FilterListUpdates(context);
    context.registerSettingsPage(new SettingsPageContribution(Resources.filterListsPage,
      () => import("../components/filter-lists/filter-lists.component.ts").then(t => t.FilterListsComponent)));
    context.setSettingsRows(Resources.filterListsPage, [new SettingsRow(Resources.updateListsRow, Resources.filterListsTitle, Resources.filterListsDescription)]);
    this.pages = pages;
    this.links = this.hasStarted ? pages.start.resumeAsync() : pages.start.startAsync();
    this.hasStarted = true;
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
    const isListingRead: boolean = await pages.listings.readAsync();
    const areZoomsRead: boolean = await pages.siteZooms.readAsync();
    const areBookmarksRead: boolean = await pages.bookmarks.readAsync();
    await pages.closedPages.readAsync();
    await pages.keptGroups.readAsync();
    const targetsRead = await pages.targets.refreshAsync();
    return isReported && isRead && isShareRead && isListingRead && areZoomsRead && areBookmarksRead && targetsRead && this.pages === pages;
  }

  // The same window as Clear browsing data in a page of the person's own, with only what the sites saved chosen.
  private static async askToClearAsync(context: IWindowPartContext): Promise<void> {
    const dialog: IWindowDialog<BrowsingDataDialogComponent> | null = await context.openDialogAsync(
      () => import("../components/browsing-data-dialog/browsing-data-dialog.component.ts").then(t => t.BrowsingDataDialogComponent), Resources.clearDataInitialFocus);
    dialog?.componentRef?.setInput("clearing", new DataClearing(context, Resources.linkProfile));
    dialog?.componentRef?.setInput("preset", [ClearingChoice.SiteData]);
    dialog?.componentRef?.instance.ended.subscribe(() => dialog.close());
  }

  private static captureStop(pages: Pages, stops: WeakMap<object, () => Promise<void>>, value: JsonValue): boolean {
    const instance = ShareTabArguments.readInstance(value);
    if (Object.isNull(instance) || !PageAnswers.isObject(value))
      return false;
    if (stops.has(value))
      return true;
    const stop = pages.stopAction(instance);
    if (Object.isNull(stop))
      return false;
    stops.set(value, stop);
    return true;
  }

  private static isSharedWith(pages: Pages, commandArguments: JsonValue): boolean {
    const instance = ShareTabArguments.readInstance(commandArguments);
    const choice = ShareTabArguments.target(commandArguments);
    if (!Object.isNull(instance) && !Object.isNull(choice))
      return pages.targets.tabs().get(instance)?.recipient?.targetId === choice.targetId;
    const request: PageShareRequest | null = ShareTabArguments.read(commandArguments);
    if (Object.isNull(request))
      return false;
    const share: PageShare | undefined = pages.shares().get(request.instance);
    return !Object.isUndefined(share) && share.session === request.session;
  }

  public defaultBrowserChanged(http: boolean | null, https: boolean | null, askAsync: () => Promise<void>): void {
    if (Object.isNull(this.browser))
      return;
    this.askDefaultAsync = http && https ? null : askAsync;
    this.browser.setSettingNote(Resources.defaultBrowserSetting, Resources.formatBrowserDefault(http, https));
  }

  public openBrowserLink(address: string, isStartup: boolean = false, instance?: string): void {
    const browser = this.browser;
    const pages = this.pages;
    if (!Object.isNull(browser) && !Object.isNull(pages))
      this.links = this.links.then(() => pages === this.pages ? pages.openBrowserLinkAsync(address, isStartup, instance) : undefined)
        .catch(() => browser.log(Resources.externalLinkFailure));
  }

  public deactivateAsync(): Promise<void> {
    this.askDefaultAsync = null;
    this.browser = null;
    if (!Object.isNull(this.pages))
      this.pages.close();
    this.updates?.close();
    this.updates = null;
    this.pages = null;
    return Promise.resolve();
  }
}
