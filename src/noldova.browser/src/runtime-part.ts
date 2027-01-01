/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import { type Bookmark, type BookmarkEditRequest, type BookmarkFolderRequest, type BookmarkMoveRequest, type BookmarkPageRequest, type BookmarkRequest, BrowserEvents,
  BrowserMethods, type BrowsingDataLeft, BrowsingDataPart, BrowsingDataRequest, ClosedPage, type ClosedPageRequest, type KeepTabGroupRequest, HeldPages, ListedPages, LocalSites, type OpenPagesRequest, PageAgent, PageClaim, type PageClosingRequest, type PageOpeningRequest, type PageRecord, type PageShareRequest,
  PutAwayPages, SearchOpening, type SearchRequest,
  SiteList, type SiteListingRequest, type SiteRequest, SiteZooms, SuggestedPhrases, type TypedAddressAnswer, TypedAddressAnswerKind, TypedAddressLeft, TypedAddressRequest, type TypedRedirectRequest, TypedSites, type VisitRequest, type ZoomRequest } from "@noldova/browser.protocol";
import { Failure, FailureCode, ShellClients, WebViewEventKind, type WebViewEvent, type WebViewInfo } from "@noldova/desktop.protocol";
import { type EventChannel, type IModuleLog, type IRuntimePart, type IRuntimePartContext, MethodFailureException, type Migration, ModuleDeactivatedException,
  ProductInfo, type RequestContext, WebViewFailureException } from "@noldova/desktop.runtime";

import { TabOpener } from "./enums/tab-opener.ts";
import { KeptTabsNotClearedException } from "./exceptions/kept-tabs-not-cleared.exception.ts";
import { TabNotPersonsException } from "./exceptions/tab-not-persons.exception.ts";
import { BrowserLimits } from "./models/browser-limits.ts";
import { ClosedTab } from "./models/closed-tab.ts";
import type { FrameFacts } from "./models/frame-facts.ts";
import { PageHolders } from "./models/page-holders.ts";
import { SessionStates } from "./models/session-states.ts";
import type { TabShare } from "./models/tab-share.ts";
import { TabShares } from "./models/tab-shares.ts";
import { KeptTabGroups } from "./services/kept-tab-groups.ts";
import { ToolKit } from "./models/tool-kit.ts";
import { Visit } from "./models/visit.ts";
import type { WaitingMove } from "./models/waiting-move.ts";
import { Resources } from "./resources.ts";
import { AdBlocker } from "./services/ad-blocker.ts";
import { AddressSearches } from "./services/address-searches.ts";
import { BookmarkStore } from "./services/bookmark-store.ts";
import { AskingPages } from "./services/asking-pages.ts";
import { BrowsingDataClearing } from "./services/browsing-data-clearing.ts";
import { ClosedTabs } from "./services/closed-tabs.ts";
import { DatabaseAskingStore } from "./services/database-asking-store.ts";
import { DatabaseHoldStore } from "./services/database-hold-store.ts";
import { DatabaseLastTabStore } from "./services/database-last-tab-store.ts";
import { DatabaseOriginStore } from "./services/database-origin-store.ts";
import { DatabasePageStore } from "./services/database-page-store.ts";
import { DownloadWork } from "./services/download-work.ts";
import { FilterDownloads } from "./services/filter-downloads.ts";
import { FilterStore } from "./services/filter-store.ts";
import { FilterUpdates } from "./services/filter-updates.ts";
import { History } from "./services/history.ts";
import { KeptFilterTexts } from "./services/kept-filter-texts.ts";
import { KeptTabs } from "./services/kept-tabs.ts";
import { LastPages } from "./services/last-pages.ts";
import { LastTab } from "./services/last-tab.ts";
import { PageRequests } from "./services/page-requests.ts";
import { ScriptletArchive } from "./services/scriptlet-archive.ts";
import { TargetTabs } from "./services/target-tabs.ts";
import { ToolHost } from "./services/tool-host.ts";
import { TrackingProtection } from "./services/tracking-protection.ts";
import { TypedAddressPolicy } from "./services/typed-address-policy.ts";
import { UnseenTabs } from "./services/unseen-tabs.ts";
import { VisitWatch } from "./services/visit-watch.ts";
import { WorkspaceOrigins } from "./services/workspace-origins.ts";
import { BrowserTools } from "./tools/browser-tools.ts";
import type { JsonValue } from "./types/json-value.ts";

export class RuntimePart implements IRuntimePart {
  private registrations: readonly Disposable[] = [];
  private stopEvents: (() => void) | null = null;
  // A database's applied migrations must be a prefix of this list, so a new migration goes last.
  public readonly migrations: readonly Migration[] = [...DatabaseOriginStore.migrations, ...DatabasePageStore.migrations, DatabaseOriginStore.dropStarredMigration,
    DatabasePageStore.imageMigration, DatabaseHoldStore.migration, BookmarkStore.migration, BookmarkStore.favoritesMigration, DatabasePageStore.titleMigration,
    DatabaseAskingStore.migration, ...DatabaseLastTabStore.migrations, UnseenTabs.migration, DatabaseLastTabStore.openerMigration,
    DatabasePageStore.ledMigration, DatabaseLastTabStore.ledMigration];
  // After a restore, an agent may have acted in any of the person's tabs since the backup, so each counts as one it acted in.
  public readonly settlesRestore: boolean = true;

  public activateAsync(context: IRuntimePartContext): Promise<void> {
    const sessions: SessionStates = new SessionStates();
    const host: ToolHost = new ToolHost(context.tools, sessions, context.settings);
    const pages: DatabasePageStore = new DatabasePageStore(context.database);
    const lastPages: LastPages = new LastPages(pages);
    const holds: DatabaseHoldStore = new DatabaseHoldStore(context.database);
    const askingStore: DatabaseAskingStore = new DatabaseAskingStore(context.database);
    const isRestored: boolean = RuntimePart.markRestored(context, pages, holds, askingStore);
    const asking: AskingPages = new AskingPages(askingStore);
    let isUnsettled: boolean = isRestored;
    const origins: WorkspaceOrigins = new WorkspaceOrigins(context.webViews, new DatabaseOriginStore(context.database), holds, RuntimePart.readLocalSites(context), isRestored);
    context.dailyBackup.turn(true);
    context.settings.onChanged(Resources.localSitesSetting, () => void origins.changeSettingsAsync(RuntimePart.readLocalSites(context))
      .catch((error: unknown) => context.log.write(Resources.formatLocalSitesNotApplied(String(RuntimePart.unapplied(error))))));
    const holders: PageHolders = new PageHolders();
    const registrations: Disposable[] = [host.start()];
    try {
      const activities: EventChannel = context.declareEvent(BrowserEvents.pageActivity);
      registrations.push(activities);
      const shared: EventChannel = context.declareEvent(BrowserEvents.pageShares);
      registrations.push(shared);
      const listed: EventChannel = context.declareEvent(BrowserEvents.listedPages);
      registrations.push(listed);
      const readListed = (): ListedPages => new ListedPages(origins.listed.held, origins.listed.opened, asking.instances);
      origins.onListed(() => listed.publish(readListed().toJson()));
      asking.onChanged(() => listed.publish(readListed().toJson()));
      const cleared: EventChannel = context.declareEvent(BrowserEvents.iconsCleared);
      registrations.push(cleared);
      const changed: EventChannel = context.declareEvent(BrowserEvents.targetSharesChanged);
      registrations.push(changed);
      const blocking: EventChannel = context.declareEvent(BrowserEvents.pageBlocking);
      registrations.push(blocking);
      const lists: EventChannel = context.declareEvent(BrowserEvents.filterListsChanged);
      registrations.push(lists);
      const downloadWork: DownloadWork = new DownloadWork(context);
      registrations.push(downloadWork);
      const readFolderAsync = (): Promise<string> => context.getWorkFolderAsync();
      const downloads: FilterDownloads = new FilterDownloads(Resources.filterSources, new ScriptletArchive(Resources.scriptletSource, readFolderAsync),
        new KeptFilterTexts(readFolderAsync));
      const updates: FilterUpdates = new FilterUpdates(downloads, new FilterStore(readFolderAsync), context.log, () => {
        lists.publish(updates.state.toJson());
        blocker.tellAll();
      });
      registrations.push(updates);
      const tracking: TrackingProtection = new TrackingProtection(context.webViews, context.settings, context.log);
      const blocker: AdBlocker = new AdBlocker(context.webViews, context.settings, () => updates.engine, tracking,
        t => blocking.publish(t.toJson()));
      registrations.push(blocker, { [Symbol.dispose]: context.webViews.filter(blocker) });
      const applyBlocking = (): void => {
        blocker.readSettings();
        void updates.turnAsync(blocker.isBlocking, blocker.runsScriptlets);
      };
      for (const setting of [Resources.blockAdsSetting, Resources.runScriptletsSetting])
        context.settings.onChanged(setting, applyBlocking);
      context.settings.onChanged(Resources.unblockedSitesSetting, () => blocker.readSettings());
      for (const setting of [Resources.stopTrackingSetting, Resources.trackingSitesSetting])
        context.settings.onChanged(setting, () => {
          tracking.readSettings();
          blocker.tellAll();
        });
      void updates.turnAsync(blocker.isBlocking, blocker.runsScriptlets);
      const searches: AddressSearches = new AddressSearches(context.settings, Resources.searchSites, () => LocalSites.read(String(context.settings.read(Resources.localSitesSetting))).origins,
        context.log);
      registrations.push(searches);
      const shares: TabShares = new TabShares(t => shared.publish(t), () => context.permissions.supportsPersonOnly === true,
        (instance, session) => kit.stops.stopShare(instance, session),
        () => changed.publish({ version: 1, epoch: shares.epoch, revision: shares.revision }), id => context.tools.isSessionActive(id));
      const targets: TargetTabs = new TargetTabs(context.webViews, holders, shares, t => kit.stops.free(t), context.log);
      const kit: ToolKit = new ToolKit(context.webViews, sessions, origins, shares, t => activities.publish(t),
        t => {
          asking.note([t.instance]);
          RuntimePart.record(() => pages.writeAgent(t.instance, t.agentName), Resources.formatAgentNotRecorded, context.log);
        }, context.log);
      registrations.unshift(shares);
      context.publishService(Resources.shareTargetsService, shares.service);
      registrations.push(context.tools.onSessionEnded(t => {
        kit.stops.endSession(t);
        shares.endSession(t);
      }));
      registrations.push(kit.navigations);
      const historyChanged: EventChannel = context.declareEvent(BrowserEvents.historyChanged);
      registrations.push(historyChanged);
      const historyRemoved: EventChannel = context.declareEvent(BrowserEvents.historyRemoved);
      registrations.push(historyRemoved);
      const zoomsChanged: EventChannel = context.declareEvent(BrowserEvents.siteZoomsChanged);
      registrations.push(zoomsChanged);
      const tabGroupsChanged: EventChannel = context.declareEvent(BrowserEvents.tabGroupsChanged);
      registrations.push(tabGroupsChanged);
      const tabGroupsCleared: EventChannel = context.declareEvent(BrowserEvents.tabGroupsCleared);
      registrations.push(tabGroupsCleared);
      const history: History = new History(context.moduleFolder, () => context.settings.read(Resources.saveHistorySetting) === true, isRemoval => {
        if (isRemoval)
          historyRemoved.publish(null);
        historyChanged.publish(null);
      }, () => zoomsChanged.publish(null), () => tabGroupsChanged.publish(null), context.log);
      registrations.push(history);
      const unseen: UnseenTabs = new UnseenTabs(context.database);
      const visits: VisitWatch = new VisitWatch(context.webViews, origins, history, t => kit.navigations.frameOf(t),
        t => RuntimePart.record(() => unseen.remove(t), Resources.formatTabNotSeen, context.log));
      registrations.unshift(visits);
      context.settings.onChanged(Resources.saveHistorySetting, () => visits.dropMoves());
      history.start();
      const keptTabs: KeptTabs = new KeptTabs(context.webViews, history, context.log);
      for (const tool of BrowserTools.create(kit))
        registrations.push(host.register(tool));
      const bookmarksChanged: EventChannel = context.declareEvent(BrowserEvents.bookmarksChanged);
      registrations.push(bookmarksChanged);
      const bookmarks: BookmarkStore = new BookmarkStore(context.database);
      const closedPagesChanged: EventChannel = context.declareEvent(BrowserEvents.closedPagesChanged);
      registrations.push(closedPagesChanged);
      const lastTab: LastTab = new LastTab(new DatabaseLastTabStore(context.database), isRestored);
      const closedTabs: ClosedTabs = new ClosedTabs(t => lastTab.follow(t), () => closedPagesChanged.publish(null));
      if (!Object.isNull(lastTab.fromLastTime))
        closedTabs.add(lastTab.fromLastTime);
      // The tabs that close with their kept group, which aren't among the closed ones too, and those whose group is still being saved.
      const grouped: Set<string> = new Set<string>();
      const grouping: Set<string> = new Set<string>();
      const tellBookmarks = (isChanged: boolean): boolean => {
        if (isChanged)
          bookmarksChanged.publish(null);
        return isChanged;
      };
      context.registerMethod(BrowserMethods.allowTypedAddress, {
        handleAsync: async t => {
          const request: TypedAddressRequest = PageRequests.readTypedAddress(RuntimePart.fromWindow(t).payload);
          const movesOn = (): number | null => Object.isNull(request.instance) ? null : kit.stops.movesOn(request.instance);
          const moves: number | null = movesOn();
          const answer: TypedAddressAnswer = await origins.allowTypedAsync(request, () => movesOn() !== moves,
            !RuntimePart.isPressedEngine(request, searches) && RuntimePart.keepsSites(context, request.profileKey));
          if (movesOn() !== moves)
            return new TypedAddressLeft().toJson();
          if (answer.kind === TypedAddressAnswerKind.Allowed && request.profileKey === Resources.linkProfile)
            history.completeAgain(RuntimePart.hostOf(request.url));
          if (answer.kind === TypedAddressAnswerKind.Allowed && !Object.isNull(request.instance)) {
            visits.expectChosen(request.instance, request.url);
            await kit.resumeAsync(request.instance);
          }
          return answer.toJson();
        }
      });
      context.registerMethod(BrowserMethods.suggest, {
        handleAsync: async t => new SuggestedPhrases(await searches.suggestAsync(PageRequests.readSuggestion(RuntimePart.fromWindow(t).payload).text)).toJson()
      });
      // A search runs only in a tab of the person's own that no agent acts in, and whoever they share it with asks again before reading the engine's pages.
      context.registerMethod(BrowserMethods.openSearch, {
        handleAsync: async t => {
          const request: SearchRequest = PageRequests.readSearch(RuntimePart.fromWindow(t).payload);
          const url: string = searches.site.searchFor(request.text);
          if (url.length > BrowserLimits.maximumUrlLength)
            return new SearchOpening(null, false).toJson();
          visits.expectChosen(request.instance, url);
          await kit.resumeAsync(request.instance);
          const isOpen: boolean = origins.isOpenPage(request.instance);
          if (isOpen)
            shares.disallow(request.instance, u => searches.isEngine(u));
          return new SearchOpening(url, !isOpen).toJson();
        }
      });
      context.registerMethod(BrowserMethods.readTypedSites, {
        handleAsync: async t => {
          RuntimePart.fromWindow(t);
          return new TypedSites(RuntimePart.keepsSites(context, Resources.linkProfile) ? await history.completableAsync(await origins.readSecureHostsAsync(Resources.linkProfile))
            : await history.visitedHostsAsync()).toJson();
        }
      });
      context.registerMethod(BrowserMethods.passTypedRedirect, {
        handleAsync: async t => {
          const request: TypedRedirectRequest = PageRequests.readRedirect(RuntimePart.fromWindow(t).payload);
          const answer: TypedAddressAnswer = await origins.passTypedAsync(request);
          if (answer.kind === TypedAddressAnswerKind.Allowed)
            visits.expectChosen(request.instance, request.url);
          return answer.toJson();
        }
      });
      context.registerMethod(BrowserMethods.endTypedRedirects, {
        handleAsync: async t => {
          await origins.endPassingAsync(PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance);
          return null;
        }
      });
      context.registerMethod(BrowserMethods.readyPage, {
        handleAsync: async t => {
          const instance: string = PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance;
          const [hasView]: readonly [boolean, void, void] = await Promise.all([origins.readyAsync(instance), tracking.readyAsync(instance), kit.navigations.readyAsync(instance)]);
          if (!hasView)
            context.log.write(Resources.formatNoViewToReady(instance));
          return null;
        }
      });
      context.registerMethod(BrowserMethods.prepareBrowserLink, {
        handleAsync: t => RuntimePart.answer(() => {
          const request: TypedAddressRequest = PageRequests.readTypedAddress(RuntimePart.fromWindow(t).payload);
          if (Object.isNull(request.instance) || request.profileKey !== Resources.linkProfile || RuntimePart.keepsSites(context, request.profileKey))
            return new TypedAddressLeft().toJson();
          const answer: TypedAddressAnswer = TypedAddressPolicy.judgeBrowserLink(request.url);
          if (answer.kind === TypedAddressAnswerKind.Allowed)
            asking.note([request.instance]);
          return answer.toJson();
        })
      });
      context.registerMethod(BrowserMethods.openFromPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const request: PageOpeningRequest = PageRequests.readOpening(RuntimePart.fromWindow(t).payload);
          asking.noteOpening(request.instance, request.opener);
          if (request.isByPage)
            visits.expectOpenedByPage(request.instance);
          return origins.noteOpening(request.instance, request.opener);
        })
      });
      context.registerMethod(BrowserMethods.rememberPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const record: PageRecord = PageRequests.readRecord(RuntimePart.fromWindow(t).payload);
          if (holders.claim(record.instance, t).isClaimed) {
            const unseenFrom: TabOpener | null = record.profileKey === Resources.linkProfile && Object.isNull(pages.read(record.instance)) ? visits.unseenFrom(record.instance) : null;
            if (!Object.isNull(unseenFrom))
              unseen.add(record.instance, unseenFrom);
            pages.write(record);
            tabGroups.finishPage(record.instance);
            if (Object.isString(record.image)) {
              visits.noteIcon(record.instance, record.url, record.image);
              tellBookmarks(bookmarks.writeIcon(RuntimePart.hostOf(record.url), record.image));
            }
          }
          return null;
        })
      });
      context.registerMethod(BrowserMethods.readPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const record: PageRecord | null = pages.read(PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance);
          return Object.isNull(record) ? null : record.toJson();
        })
      });
      // The window has no title for a tab whose content is gone or never came back after a restart, so the kept one stands in.
      const closedTabOf = ({ instance, url, title, image, isLed }: PageRecord, shownTitle: string): ClosedTab =>
        new ClosedTab(new ClosedPage(instance, url, Visit.titleOf(shownTitle) || (title ?? ""), image ?? null, isLed), origins.keepsToList(instance), asking.has(instance), Date.now(),
          unseen.openerOf(instance));
      // The opening of its group hears of it first, so it gives that instance out no more, whatever of it can't be forgotten.
      const forget = (instance: string): void => {
        tabGroups.forgetPage(instance);
        pages.delete(instance);
        unseen.remove(instance);
        holders.letGo(instance);
        targets.release(instance);
        kit.stops.close(instance);
        origins.forgetPage(instance);
        asking.forget(instance);
        visits.forgetPage(instance);
      };
      context.registerMethod(BrowserMethods.forgetPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const { instance, title }: PageClosingRequest = PageRequests.readClosing(RuntimePart.fromWindow(t).payload);
          if (!holders.isHeldElsewhere(instance, t)) {
            const record: PageRecord | null = pages.read(instance);
            const isKept: boolean = grouped.delete(instance);
            const isAside: boolean = grouping.delete(instance);
            if (!isKept && Object.isString(title) && !Object.isNull(record) && RuntimePart.isListable(record)) {
              const tab: ClosedTab = closedTabOf(record, title);
              if (isAside)
                closedTabs.setAside(tab);
              else
                closedTabs.add(tab);
            }
            forget(instance);
          }
          return null;
        })
      });
      context.registerMethod(BrowserMethods.claimPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const instance: string = PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance;
          const { isClaimed, isHere } = holders.claim(instance, t);
          lastPages.take([instance], t);
          if (isClaimed)
            lastTab.drop();
          const record: PageRecord | null = isClaimed ? pages.read(instance) : null;
          if (!Object.isNull(record))
            visits.expectBack(instance, record.url, unseen.openerOf(instance));
          return new PageClaim(isClaimed, isHere, record, isClaimed ? pages.readAgent(instance) : null).toJson();
        })
      });
      // Only a window knows the tabs the backup doesn't, so a start before one named them marks the tabs again.
      const settle = (): void => {
        if (isUnsettled)
          context.database.settleRestored?.();
        isUnsettled = false;
      };
      // The list keeps each tab's mark before the tab's record goes. The window names the tabs that stay with `browser.holdPages`.
      context.registerMethod(BrowserMethods.putAwayPages, {
        handleAsync: t => RuntimePart.answer(() => {
          const { instances }: OpenPagesRequest = PageRequests.readOpenPages(RuntimePart.fromWindow(t).payload);
          const isStart: boolean = lastPages.begin(instances, t);
          const records: readonly PageRecord[] = instances.filter(u => lastPages.isWaiting(u)).map(u => pages.read(u)).filter(u => !Object.isNull(u));
          const away: readonly string[] = records.map(u => u.instance);
          closedTabs.putAway(records.filter(u => RuntimePart.isListable(u)).map(u => closedTabOf(u, "")));
          for (const instance of away)
            forget(instance);
          lastPages.take(away, t);
          if (away.length > 0 && away.length === instances.length)
            settle();
          return new PutAwayPages(away, isStart).toJson();
        })
      });
      context.registerMethod(BrowserMethods.holdPages, {
        handleAsync: t => RuntimePart.answer(() => {
          const instances: readonly string[] = PageRequests.readOpenPages(RuntimePart.fromWindow(t).payload).instances;
          const held: readonly string[] = instances.filter(u => holders.claim(u, t).isClaimed);
          lastPages.take(instances, t);
          void keptTabs.settleAsync();
          if (held.length > 0)
            lastTab.drop();
          if (isRestored)
            asking.note(held);
          // A window that stayed while this part started again claims none of its tabs anew, so who opened one that nobody has looked at yet is told here.
          for (const unlooked of held.filter(u => unseen.openerOf(u) === TabOpener.Page && !Object.isNull(visits.unseenFrom(u))))
            visits.expectOpenedByPage(unlooked);
          for (const view of origins.meetTabs(held))
            RuntimePart.apply(origins, view.id, view.profileKey, context.log);
          if (held.length > 0)
            settle();
          const agents: readonly PageAgent[] = held.flatMap(u => {
            const agentName: string | null = pages.readAgent(u);
            return Object.isNull(agentName) ? [] : [new PageAgent(u, agentName)];
          });
          return new HeldPages(instances.filter(u => !held.includes(u)), agents, lastPages.hasArrived(t)).toJson();
        })
      });
      context.registerMethod(BrowserMethods.letGoPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const instance: string = PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance;
          if (holders.isHeldBy(instance, t)) {
            holders.letGo(instance);
            targets.release(instance);
          }
          return null;
        })
      });
      // The tab may stay after all, so its window keeps the page until another one claims it.
      context.registerMethod(BrowserMethods.leavePage, {
        handleAsync: t => RuntimePart.answer(() => {
          const record: PageRecord = PageRequests.readRecord(RuntimePart.fromWindow(t).payload);
          if (holders.isHeldElsewhere(record.instance, t))
            return null;
          if (Object.isNull(pages.read(record.instance)))
            pages.write(record);
          holders.leave(record.instance);
          lastPages.leave(record.instance);
          return null;
        })
      });
      context.registerMethod(BrowserMethods.readClosedPages, {
        handleAsync: t => RuntimePart.answer(() => {
          RuntimePart.fromWindow(t);
          return closedTabs.listing.toJson();
        })
      });
      // The first window that asks gets the tab. It comes back under a new instance, so nothing left of the closed one, such as its share or its place in Back, is taken for
      // it, and with its mark written before the window hears of it. This is no step of the person's in the page: it allows no site and ends no hold.
      // The marks of several tabs are written all or none.
      const holdAgain = (fresh: readonly (readonly [ClosedTab, string])[]): void => {
        const held: readonly string[] = fresh.filter(([t]) => t.isHeld).map(([, t]) => t);
        const asked: readonly string[] = fresh.filter(([t]) => t.isAsking).map(([, t]) => t);
        context.database.transaction(() => {
          for (const instance of held)
            holds.add(instance);
          for (const instance of asked)
            askingStore.add(instance);
        });
        origins.followHeld(held);
        asking.follow(asked);
      };
      // One that the window already has open went on from there by itself.
      const handOver = ({ page: { url, title, image, isLed }, unseenFrom }: ClosedTab, instance: string, window: RequestContext): ClosedPage => {
        holders.claim(instance, window);
        if (Object.isNull(pages.read(instance)))
          visits.expectBack(instance, url, unseenFrom);
        return new ClosedPage(instance, url, title, image, isLed);
      };
      const reopen = (tab: ClosedTab | null, window: RequestContext): JsonValue => {
        if (Object.isNull(tab))
          return null;
        const instance: string = randomUUID();
        holdAgain([[tab, instance]]);
        closedTabs.remove(tab);
        return handOver(tab, instance, window).toJson();
      };
      // The marks of a tab that a window opened stay with its record.
      const tabGroups: KeptTabGroups = new KeptTabGroups(history, holdAgain, handOver, instance => RuntimePart.record(() => {
        if (Object.isNull(pages.read(instance)))
          forget(instance);
      }, Resources.formatTabMarksNotDropped, context.log), t => tabGroupsCleared.publish(t.toJson()));
      context.registerMethod(BrowserMethods.readTabGroups, {
        handleAsync: async t => {
          RuntimePart.fromWindow(t);
          return (await tabGroups.listAsync()).toJson();
        }
      });
      context.registerMethod(BrowserMethods.keepTabGroup, {
        handleAsync: async t => {
          const { name, color, instances }: KeepTabGroupRequest = PageRequests.readTabGroup(RuntimePart.fromWindow(t).payload);
          const records: readonly PageRecord[] = [...new Set(instances)].filter(u => !holders.isHeldElsewhere(u, t)).map(u => pages.read(u)).filter(u => !Object.isNull(u)).filter(u => RuntimePart.isListable(u));
          if (records.length === 0)
            return null;
          // The window closes the tabs while the group is still being saved. They are closed tabs only when that fails.
          const kept: ReadonlySet<string> = new Set<string>(records.map(u => u.instance));
          for (const instance of kept)
            grouping.add(instance);
          try {
            await tabGroups.keepAsync(name, color, records.map(u => closedTabOf(u, "")));
          }
          catch (error) {
            for (const instance of kept)
              grouping.delete(instance);
            closedTabs.addAside(kept);
            throw error;
          }
          for (const instance of kept)
            if (grouping.delete(instance))
              grouped.add(instance);
          closedTabs.dropAside(kept);
          return null;
        }
      });
      context.registerMethod(BrowserMethods.reopenTabGroup, {
        handleAsync: async t => {
          const { instance }: ClosedPageRequest = PageRequests.readClosedPage(RuntimePart.fromWindow(t).payload);
          return Object.isNull(instance) ? null : (await tabGroups.openAsync(instance, t))?.toJson() ?? null;
        }
      });
      context.registerMethod(BrowserMethods.finishTabGroup, {
        handleAsync: async t => {
          const { instance }: ClosedPageRequest = PageRequests.readClosedPage(RuntimePart.fromWindow(t).payload);
          if (!Object.isNull(instance))
            await tabGroups.finishAsync(instance, t);
          return null;
        }
      });
      context.registerMethod(BrowserMethods.deleteTabGroup, {
        handleAsync: async t => {
          const { instance }: ClosedPageRequest = PageRequests.readClosedPage(RuntimePart.fromWindow(t).payload);
          return !Object.isNull(instance) && await tabGroups.deleteAsync(instance);
        }
      });
      context.registerMethod(BrowserMethods.restoreTabGroup, {
        handleAsync: async t => {
          const { instance }: ClosedPageRequest = PageRequests.readClosedPage(RuntimePart.fromWindow(t).payload);
          return !Object.isNull(instance) && await tabGroups.restoreAsync(instance);
        }
      });
      context.registerMethod(BrowserMethods.openTabGroupPage, {
        handleAsync: async t => {
          const { instance }: ClosedPageRequest = PageRequests.readClosedPage(RuntimePart.fromWindow(t).payload);
          return Object.isNull(instance) ? null : (await tabGroups.openPageAsync(instance, t))?.toJson() ?? null;
        }
      });
      context.registerMethod(BrowserMethods.reopenClosedPage, {
        handleAsync: t => RuntimePart.answer(() => reopen(closedTabs.find(PageRequests.readClosedPage(RuntimePart.fromWindow(t).payload).instance), t))
      });
      context.registerMethod(BrowserMethods.keepLastPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const { instance }: ClosedPageRequest = PageRequests.readClosedPage(RuntimePart.fromWindow(t).payload);
          const tab: ClosedTab | null = Object.isNull(instance) ? null : closedTabs.find(instance);
          // A new tab that never went anywhere isn't among the closed ones, so none comes back for it, and no older one either.
          if (Object.isNull(tab))
            lastTab.release(t);
          else
            lastTab.keep(tab, t);
          return null;
        })
      });
      context.registerMethod(BrowserMethods.reopenLastPage, {
        handleAsync: t => RuntimePart.answer(() => {
          return reopen(lastTab.tabFor(RuntimePart.fromWindow(t)), t);
        })
      });
      // A tab the person closes while the data is still being cleared shows what is cleared, so the closed tabs go once it is done.
      const clearHistoryAsync = async (since: number | null): Promise<void> => {
        visits.dropMoves();
        closedTabs.clear(since);
        tabGroups.forgetDeleted();
        const hosts: readonly string[] = await origins.readHostsAsync(Resources.linkProfile);
        await (Object.isNull(since) ? history.clearAsync(hosts) : history.clearSinceAsync(since, hosts));
        closedTabs.clear(since);
        await tabGroups.takeOutAsync(t => t.clear(since));
      };
      // The history's clearing noted it, so what fails here is done again later. The person hears that it isn't gone yet.
      const clearKeptTabsAsync = async (): Promise<void> => {
        if (!await keptTabs.settleAsync())
          throw new KeptTabsNotClearedException();
      };
      const clearIcons = (profileKey: string): void => {
        pages.clearImages(profileKey);
        cleared.publish(profileKey);
      };
      // The icons and the ended downloads of the person's own tabs go with the whole history, and stay with a part of it, since neither has a time. A workspace has no
      // history, so there they go with what the sites saved. What the person answered the sites is theirs and goes only as a part of its own, with an answer for once.
      const clearing: BrowsingDataClearing = new BrowsingDataClearing(context);
      const clearDataAsync = (request: BrowsingDataRequest, window: number | null, signal: AbortSignal): Promise<BrowsingDataLeft | null> => {
        const { profileKey, part, since }: BrowsingDataRequest = request;
        const clearPartAsync = (): Promise<void> => part === BrowsingDataPart.History ? clearHistoryAsync(since) : context.webViews.clearProfileAsync(profileKey, [Resources.clearedKinds[part]]);
        return clearing.runAsync(request, window, signal, clearPartAsync, async () => {
          if (Object.isNull(since) && part === (profileKey === Resources.linkProfile ? BrowsingDataPart.History : BrowsingDataPart.SiteData))
            clearIcons(profileKey);
          if (part === BrowsingDataPart.History)
            await clearKeptTabsAsync();
          if (profileKey !== Resources.linkProfile && part === BrowsingDataPart.SiteData)
            await history.clearZoomsAsync(profileKey);
        });
      };
      context.registerMethod(BrowserMethods.clearBrowsingData, {
        handleAsync: async t => {
          const left: BrowsingDataLeft | null = await clearDataAsync(PageRequests.readBrowsingData(RuntimePart.fromWindow(t).payload), t.window, t.signal);
          return left?.toJson() ?? null;
        }
      });
      context.registerMethod(BrowserMethods.sayNotCleared, {
        handleAsync: async t => {
          await clearing.of(PageRequests.readBrowsingData(RuntimePart.fromWindow(t).payload)).sayNotClearedAsync();
          return null;
        }
      });
      context.registerMethod(BrowserMethods.readHistory, {
        handleAsync: async t => (await history.listAsync(PageRequests.readHistory(RuntimePart.fromWindow(t).payload))).toJson()
      });
      context.registerMethod(BrowserMethods.suggestVisits, {
        handleAsync: async t => (await history.suggestAsync(PageRequests.readHistory(RuntimePart.fromWindow(t).payload).text)).toJson()
      });
      context.registerMethod(BrowserMethods.removeVisit, {
        handleAsync: async t => {
          const { id }: VisitRequest = PageRequests.readVisit(RuntimePart.fromWindow(t).payload);
          // The closed tabs go first, while the visit can still say which: a removal that failed there is whole again when the person repeats it.
          const moves: readonly WaitingMove[] = visits.waitingMoves();
          const url: string | null = await history.removeAsync(id, removed => {
            moves.filter(m => m.visit.url === removed).forEach(m => m.drop());
            tabGroups.forgetDeleted();
            if (!Object.isNull(removed))
              closedTabs.removePage(removed);
          });
          if (!Object.isNull(url)) {
            closedTabs.removePage(url);
            await tabGroups.takeOutAsync(u => u.removePage(url));
          }
          await keptTabs.settleAsync();
          return null;
        }
      });
      context.registerMethod(BrowserMethods.removeSiteVisits, {
        handleAsync: async t => {
          const { host }: SiteRequest = PageRequests.readSite(RuntimePart.fromWindow(t).payload);
          visits.waitingMoves().filter(m => m.visit.host === host).forEach(m => m.drop());
          closedTabs.removeSite(host);
          tabGroups.forgetDeleted();
          await history.removeSiteAsync(host, (await origins.readHostsAsync(Resources.linkProfile)).includes(host));
          closedTabs.removeSite(host);
          await tabGroups.takeOutAsync(u => u.removeSite(host));
          await keptTabs.settleAsync();
          return null;
        }
      });
      context.registerMethod(BrowserMethods.clearHistory, {
        handleAsync: async t => {
          RuntimePart.fromWindow(t);
          await clearDataAsync(new BrowsingDataRequest(Resources.linkProfile, BrowsingDataPart.History), t.window, t.signal);
          return null;
        }
      });
      context.registerMethod(BrowserMethods.settleRemovals, {
        handleAsync: async t => {
          RuntimePart.fromWindow(t);
          return await keptTabs.settleAsync();
        }
      });
      context.registerMethod(BrowserMethods.readSiteZooms, {
        handleAsync: async t => new SiteZooms(await history.readZoomsAsync(PageRequests.readSiteZooms(RuntimePart.fromWindow(t).payload).profileKey)).toJson()
      });
      // The workspace is the one the tab's view belongs to, whatever the window says. A tab that an agent has changes nothing.
      context.registerMethod(BrowserMethods.rememberZoom, {
        handleAsync: t => RuntimePart.answer(() => {
          const { instance, host, zoom }: ZoomRequest = PageRequests.readZoom(RuntimePart.fromWindow(t).payload);
          const view: WebViewInfo | undefined = context.webViews.list().find(u => u.pane.name.text === Resources.pageDocument && u.pane.instance === instance);
          if (Object.isUndefined(view) || (view.profileKey === Resources.linkProfile ? origins.keepsToList(instance) : asking.has(instance)))
            return null;
          if (Object.isNull(zoom))
            history.forgetZoom(view.profileKey, host);
          else
            history.rememberZoom(view.profileKey, host, zoom);
          return null;
        })
      });
      // Read and written in one go here, so that a change from another window, whose own copy of the list may be older, loses nothing.
      context.registerMethod(BrowserMethods.listSite, {
        handleAsync: async t => {
          const { setting, host, isListed }: SiteListingRequest = PageRequests.readSiteListing(RuntimePart.fromWindow(t).payload);
          const text: string = String(context.settings.read(setting));
          const changed: string = isListed ? SiteList.append(text, host) : SiteList.remove(text, `https://${host}`);
          if (changed !== text)
            context.settings.write(setting, changed);
          // Noldova Desktop answers for all the module's settings together, so another one's failed save fails this request too.
          await context.settings.savedAsync();
          return null;
        }
      });
      context.registerMethod(BrowserMethods.readBookmarks, {
        handleAsync: t => RuntimePart.answer(() => {
          RuntimePart.fromWindow(t);
          return bookmarks.readListing().toJson();
        })
      });
      context.registerMethod(BrowserMethods.addBookmark, {
        handleAsync: t => RuntimePart.answer(() => {
          const { url, name, image }: BookmarkPageRequest = PageRequests.readBookmarkPage(RuntimePart.fromWindow(t).payload);
          const bookmark: Bookmark | null = bookmarks.addPage(url, name, image);
          tellBookmarks(!Object.isNull(bookmark));
          return bookmark?.toJson() ?? null;
        })
      });
      context.registerMethod(BrowserMethods.addBookmarkFolder, {
        handleAsync: t => RuntimePart.answer(() => {
          const { folder, name }: BookmarkFolderRequest = PageRequests.readBookmarkFolder(RuntimePart.fromWindow(t).payload);
          const bookmark: Bookmark | null = bookmarks.addFolder(folder, name);
          tellBookmarks(!Object.isNull(bookmark));
          return bookmark?.toJson() ?? null;
        })
      });
      context.registerMethod(BrowserMethods.editBookmark, {
        handleAsync: t => RuntimePart.answer(() => {
          const { id, name, url, folder, isFavorite, known }: BookmarkEditRequest = PageRequests.readBookmarkEdit(RuntimePart.fromWindow(t).payload);
          return tellBookmarks(bookmarks.edit(id, name, url, folder, isFavorite, known));
        })
      });
      context.registerMethod(BrowserMethods.moveBookmark, {
        handleAsync: t => RuntimePart.answer(() => {
          const { id, folder, place }: BookmarkMoveRequest = PageRequests.readBookmarkMove(RuntimePart.fromWindow(t).payload);
          return tellBookmarks(bookmarks.move(id, folder, place));
        })
      });
      context.registerMethod(BrowserMethods.removeBookmark, {
        handleAsync: t => RuntimePart.answer(() => {
          const { id, inside }: BookmarkRequest = PageRequests.readBookmark(RuntimePart.fromWindow(t).payload);
          return tellBookmarks(bookmarks.remove(id, inside));
        })
      });
      context.registerMethod(BrowserMethods.stopPage, {
        handleAsync: t => RuntimePart.answer(() => {
          const { instance, isTakingOver } = PageRequests.readStop(RuntimePart.fromWindow(t).payload);
          kit.stops.stop(instance, isTakingOver);
          kit.stops.free(instance);
          return null;
        })
      });
      context.registerMethod(BrowserMethods.readActivities, {
        handleAsync: t => RuntimePart.answer(() => {
          RuntimePart.fromWindow(t);
          return kit.stops.activities();
        })
      });
      context.registerMethod(BrowserMethods.sharePage, {
        handleAsync: t => RuntimePart.answer(() => {
          const request: PageShareRequest = PageRequests.readShare(RuntimePart.fromWindow(t).payload);
          if (!shares.canShare() || !context.webViews.list().some(u => u.pane.name.text === Resources.pageDocument && u.pane.instance === request.instance
            && u.profileKey === Resources.linkProfile))
            throw new TabNotPersonsException();
          const ended: TabShare | null = shares.share(request.instance, request.session, request.agentName);
          if (!Object.isNull(ended) && ended.session !== request.session) {
            kit.stops.stop(request.instance, false);
            kit.stops.free(request.instance);
          }
          kit.stops.giveBack(request.instance, request.session);
          return null;
        })
      });
      context.registerMethod(BrowserMethods.stopSharing, {
        handleAsync: t => RuntimePart.answer(() => {
          const instance: string = PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance;
          if (Object.isNull(shares.find(instance)?.target) && !Object.isNull(shares.end(instance))) {
            kit.stops.stop(instance, false);
            kit.stops.free(instance);
          }
          return null;
        })
      });
      context.registerMethod(BrowserMethods.readShares, {
        handleAsync: t => RuntimePart.answer(() => {
          RuntimePart.fromWindow(t);
          return shares.toPayload();
        })
      });
      context.registerMethod(BrowserMethods.readListedPages, {
        handleAsync: t => RuntimePart.answer(() => {
          RuntimePart.fromWindow(t);
          return readListed().toJson();
        })
      });
      context.registerMethod(BrowserMethods.resumePage, {
        handleAsync: async t => {
          await kit.resumeAsync(PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance);
          return null;
        }
      });
      context.registerMethod(BrowserMethods.readTargetShares, {
        handleAsync: t => RuntimePart.answer(() => targets.read(RuntimePart.fromWindow(t)))
      });
      context.registerMethod(BrowserMethods.sharePageWithTarget, {
        handleAsync: t => RuntimePart.answer(() => targets.change(RuntimePart.fromWindow(t), false))
      });
      context.registerMethod(BrowserMethods.stopTargetShare, {
        handleAsync: t => RuntimePart.answer(() => targets.change(RuntimePart.fromWindow(t), true))
      });
      context.registerMethod(BrowserMethods.readBlocking, {
        handleAsync: t => RuntimePart.answer(() => blocker.read(PageRequests.readPage(RuntimePart.fromWindow(t).payload).instance).toJson())
      });
      context.registerMethod(BrowserMethods.readFilterLists, {
        handleAsync: t => RuntimePart.answer(() => {
          RuntimePart.fromWindow(t);
          return updates.state.toJson();
        })
      });
      context.registerMethod(BrowserMethods.updateFilterLists, {
        handleAsync: async t => {
          RuntimePart.fromWindow(t);
          await updates.updateAsync();
          return updates.state.toJson();
        }
      });
      context.registerMethod(BrowserMethods.readAppName, { handleAsync: () => RuntimePart.answer(() => ProductInfo.current.name) });
      context.onClientClosed(t => {
        for (const instance of holders.close(t))
          targets.release(instance);
        lastTab.closeWindow(t);
        tabGroups.closeWindow(t);
      });
      this.stopEvents = context.webViews.onViewEvent(t => {
        targets.follow(t);
        if (t.kind === WebViewEventKind.DownloadsRunning)
          downloadWork.follow(t.view, Number(t.details[Resources.runningField]));
        RuntimePart.followVisits(t, context, visits, history, searches);
        if (t.kind === WebViewEventKind.Closed)
          blocker.forget(t.view);
        if (t.kind === WebViewEventKind.Opened) {
          blocker.follow(t.view);
          void tracking.applyAsync(String(t.details[Resources.profileKeyField]));
        }
        kit.pdfs.follow(t);
        RuntimePart.follow(t, context, sessions, kit, origins, blocker, visits, searches);
      });
      for (const view of context.webViews.list()) {
        kit.letGoUnheld(view.id);
        blocker.follow(view.id);
        RuntimePart.watchVisits(view, visits, false);
        void tracking.applyAsync(view.profileKey);
        void RuntimePart.meetAsync(kit, blocker, visits, view.id);
      }
    }
    catch (error) {
      RuntimePart.dispose(registrations);
      return Promise.reject(error);
    }
    this.registrations = registrations;
    for (const view of context.webViews.list())
      RuntimePart.apply(origins, view.id, view.profileKey, context.log);
    return Promise.resolve();
  }

  // Only a tab of the person's own with an address can come back from the list.
  private static isListable(record: PageRecord): boolean {
    return record.profileKey === Resources.linkProfile && !String.isNullOrEmpty(record.url);
  }

  public deactivateAsync(): Promise<void> {
    this.stopEvents?.();
    this.stopEvents = null;
    RuntimePart.dispose(this.registrations);
    this.registrations = [];
    return Promise.resolve();
  }

  // The list of the person's own tabs says which sites an agent may open there. In an app that is a browser and has no agents it would only tell
  // where the person went, also with the history off or cleared, so none is kept, and the address field completes the sites in the history.
  private static keepsSites(context: IRuntimePartContext, profileKey: string): boolean {
    if (profileKey !== Resources.linkProfile)
      return true;
    const { browserModule, permissionsModule }: ProductInfo = ProductInfo.current;
    return !Object.isNull(permissionsModule) || browserModule !== context.moduleId;
  }

  // Marks every tab of the person's that the restored database knows. Returns whether there was a restore that isn't settled yet. Without agents
  // none acted in a tab, so nothing is left to settle.
  private static markRestored(context: IRuntimePartContext, pages: DatabasePageStore, holds: DatabaseHoldStore, asking: DatabaseAskingStore): boolean {
    if (Object.isNull(context.database.restoredFrom ?? null))
      return false;
    if (!RuntimePart.keepsSites(context, Resources.linkProfile)) {
      context.database.settleRestored?.();
      return false;
    }
    context.database.transaction(() => {
      for (const instance of pages.readInstancesOf(Resources.linkProfile))
        holds.add(instance);
      asking.addAll();
    });
    return true;
  }

  private static watchVisits(view: WebViewInfo | undefined, visits: VisitWatch, isNew: boolean): void {
    if (view?.profileKey === Resources.linkProfile && view.pane.name.text === Resources.pageDocument && !Object.isNull(view.pane.instance))
      visits.follow(view.id, view.pane.instance, isNew);
  }

  private static followVisits(event: WebViewEvent, context: IRuntimePartContext, visits: VisitWatch, history: History, searches: AddressSearches): void {
    switch (event.kind) {
      case WebViewEventKind.Opened:
        RuntimePart.watchVisits(context.webViews.list().find(t => t.id === event.view), visits, true);
        break;
      case WebViewEventKind.Closed:
        visits.forget(event.view);
        break;
      case WebViewEventKind.State:
        visits.noteTitle(event.view, String(event.details[Resources.addressField]), String(event.details[Resources.titleField]));
        break;
      case WebViewEventKind.LinkPressed: {
        const address: string = String(event.details[Resources.addressField]);
        visits.notePress(event.view, address);
        if (!searches.isEngine(address) && context.webViews.list().some(t => t.id === event.view && t.profileKey === Resources.linkProfile))
          history.completeAgain(RuntimePart.hostOf(address));
        break;
      }
      default:
        break;
    }
  }

  // The host as the list of the sites a workspace opens gives it.
  private static hostOf(address: string): string {
    return URL.parse(address)?.host ?? "";
  }

  private static async meetAsync(kit: ToolKit, blocker: AdBlocker, visits: VisitWatch, viewId: string): Promise<void> {
    const shown: FrameFacts | null = await kit.navigations.followAsync(viewId);
    blocker.meet(viewId, shown?.address ?? null);
    if (!Object.isNull(shown))
      visits.meet(viewId, shown);
  }

  // Noldova Desktop keeps a view's control mark through a restart of the runtime part, whose controls end with it, and lists or reports the
  // views again after it, so each that no control holds stops being marked.
  private static follow(event: WebViewEvent, context: IRuntimePartContext, sessions: SessionStates, kit: ToolKit, origins: WorkspaceOrigins, blocker: AdBlocker,
    visits: VisitWatch, searches: AddressSearches): void {
    switch (event.kind) {
      case WebViewEventKind.Opened:
        origins.meetView(event.view);
        RuntimePart.apply(origins, event.view, String(event.details[Resources.profileKeyField]), context.log);
        kit.letGoUnheld(event.view);
        void RuntimePart.meetAsync(kit, blocker, visits, event.view);
        break;
      case WebViewEventKind.Closed:
        kit.stops.closeView(event.view);
        RuntimePart.endClosedShares(kit);
        sessions.dropView(event.view);
        origins.forgetView(event.view);
        kit.domains.close(event.view);
        break;
      case WebViewEventKind.LinkPressed:
        if (!searches.isEngine(String(event.details[Resources.addressField])))
          RuntimePart.allowPressed(event, context, kit, origins);
        RuntimePart.resumePressed(event, kit);
        break;
      case WebViewEventKind.Crashed:
        sessions.dropReferences(event.view);
        kit.domains.drop(event.view);
        break;
      case WebViewEventKind.ProfileCleared:
        sessions.dropReferences(event.view);
        break;
      default:
        break;
    }
  }

  // A search engine's own address, which its results' links may go through, stays off the list of the person's own tabs when they pressed it.
  // Those tabs open any website, while a page of another workspace opens only the sites on its list, so there it joins.
  private static isPressedEngine(request: TypedAddressRequest, searches: AddressSearches): boolean {
    return request.isPressed && request.profileKey === Resources.linkProfile && searches.isEngine(request.url);
  }

  // The person's own press on a link chose its address, so its site joins the workspace as a typed address's does, though the tab needs no
  // leave to go there. Where the link forwards to joins nothing, so
  // neither does a search engine's own address, which its results' links may go through.
  private static allowPressed(event: WebViewEvent, context: IRuntimePartContext, kit: ToolKit, origins: WorkspaceOrigins): void {
    const profileKey: string | undefined = kit.webViews.list().find(t => t.id === event.view)?.profileKey;
    if (Object.isUndefined(profileKey))
      return;
    void origins.allowTypedAsync(new TypedAddressRequest(profileKey, String(event.details[Resources.addressField])), () => false,
      RuntimePart.keepsSites(context, profileKey))
      .catch((error: unknown) => context.log.write(Resources.formatPressNotAllowed(event.view, String(RuntimePart.unapplied(error)))));
  }

  // The press is also the person's own next step in the tab, wherever its link goes, as Noldova Desktop never reports an agent's click so.
  private static resumePressed(event: WebViewEvent, kit: ToolKit): void {
    const instance: string | null = kit.webViews.list().find(t => t.id === event.view)?.pane.instance ?? null;
    if (!Object.isNull(instance))
      void kit.resumeAsync(instance);
  }

  // A shared tab whose page closed, such as with its window, ends its share.
  private static endClosedShares(kit: ToolKit): void {
    const open: ReadonlySet<string> = new Set(kit.webViews.list().flatMap(t => Object.isNull(t.pane.instance) ? [] : [t.pane.instance]));
    for (const share of kit.shares.list())
      if (!open.has(share.instance)) {
        kit.shares.invalidateTab(share.instance);
        kit.stops.close(share.instance);
      }
  }

  // Writes what the page goes on without.
  private static record(write: () => void, describe: (error: string) => string, log: IModuleLog): void {
    try {
      write();
    }
    catch (error) {
      if (!RuntimePart.isDatabaseFailure(error))
        throw error;
      log.write(describe(String(error)));
    }
  }

  private static readLocalSites(context: IRuntimePartContext): readonly string[] {
    const sites: LocalSites = LocalSites.read(String(context.settings.read(Resources.localSitesSetting)));
    if (sites.ignored.length > 0)
      context.log.write(Resources.formatIgnoredLocalSites(sites.ignored));
    return sites.origins;
  }

  private static apply(origins: WorkspaceOrigins, viewId: string, profileKey: string, log: IModuleLog): void {
    void origins.applyAsync(viewId, profileKey)
      .catch((error: unknown) => log.write(Resources.formatOriginsNotApplied(viewId, String(RuntimePart.unapplied(error)))));
  }

  // Origins aren't applied when the main process fails the call, the part stops first or the database fails; anything else is a bug.
  private static unapplied(error: unknown): unknown {
    if (!(error instanceof WebViewFailureException || error instanceof ModuleDeactivatedException || RuntimePart.isDatabaseFailure(error)))
      throw error;
    return error;
  }

  // Noldova Desktop's database throws the engine's own error when a statement fails.
  private static isDatabaseFailure(error: unknown): boolean {
    return error instanceof Error && "code" in error && error.code === Resources.databaseFailureCode;
  }

  private static fromWindow(request: RequestContext): RequestContext {
    if (Object.isNull(request.window) || request.client !== ShellClients.mainProcess)
      throw new MethodFailureException(new Failure(FailureCode.Unauthorized, Resources.requestNotFromWindow));
    return request;
  }

  private static answer(run: () => JsonValue): Promise<JsonValue> {
    try {
      return Promise.resolve(run());
    }
    catch (error: unknown) {
      return Promise.reject(error);
    }
  }

  private static dispose(registrations: readonly Disposable[]): void {
    for (const registration of registrations)
      registration[Symbol.dispose]();
  }
}
