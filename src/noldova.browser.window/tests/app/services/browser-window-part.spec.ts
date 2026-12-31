/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DialogRef } from "@angular/cdk/dialog";
import { type Signal, type Type, computed } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import { UnansweredCallException } from "@noldova/desktop.protocol/testing";
import { type CommandContribution, ContentPadding, type IInAppBrowser, type IWindowDialog, LinkPlace, type SettingsPageContribution } from "@noldova/desktop.window";
import { DialogService, LinkGesture } from "@noldova/ui.components.angular";
import { describe, expect, it, vi } from "vitest";

import { FilterListsComponent } from "../../../src/app/components/filter-lists/filter-lists.component.ts";
import { BookmarksComponent } from "../../../src/app/components/bookmarks/bookmarks.component.ts";
import { BrowsingDataDialogComponent } from "../../../src/app/components/browsing-data-dialog/browsing-data-dialog.component.ts";
import { HistoryComponent } from "../../../src/app/components/history/history.component.ts";
import { NoTabComponent } from "../../../src/app/components/no-tab/no-tab.component.ts";
import { PageComponent } from "../../../src/app/components/page/page.component.ts";
import { PaneState } from "../../../src/app/enums/pane-state.ts";
import { ClosePageArgumentsInvalidException } from "../../../src/app/exceptions/close-page-arguments-invalid.exception.ts";
import { OpenPageArgumentsInvalidException } from "../../../src/app/exceptions/open-page-arguments-invalid.exception.ts";
import { PagesInactiveException } from "../../../src/app/exceptions/pages-inactive.exception.ts";
import { SearchArgumentsInvalidException } from "../../../src/app/exceptions/search-arguments-invalid.exception.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { BrowserWindowPart } from "../../../src/app/services/browser-window-part.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

type Answer = (method: string, parameters: JsonValue) => Promise<JsonValue>;
type SettingCheck = (value: string) => string | null;

describe("BrowserWindowPart", () => {
  function present<T>(value: T | null | undefined, part: string): T {
    if (Object.isNullOrUndefined(value))
      throw new MissingPartError(part);
    return value;
  }

  function commandAt(context: WindowContext, index: number): CommandContribution {
    return present(context.commands[index], `command ${index}`);
  }

  function checkOf(context: WindowContext, setting: string): SettingCheck {
    return present(context.settingChecks.get(setting), `check of ${setting}`);
  }

  it("is the browser module's part, and has nothing to continue before it activates", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();

    expect(part.moduleId).toBe("browser");
    expect(await part.reconnectAsync()).toBe(false);
  });

  it("registers the page document, edge to edge with its tab row's place and its toolbar as the window's row while the tabs are in a panel, and the pages of its context, and continues when the runtime starts again", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const context: WindowContext = new WindowContext();

    await part.activateAsync(context);

    expect(context.documents.map(t => [t.name, t.padding, t.tabRowPlace, t.drawsWindowRow]))
      .toEqual([["browser.page", ContentPadding.None, "browser.pageTabRow", true], ["browser.history", ContentPadding.None, null, false], ["browser.bookmarks", ContentPadding.None, null, false]]);
    expect(await present(context.documents[0], "page document").loadComponent()).toBe(PageComponent);
    expect(await present(context.documents[1], "history document").loadComponent()).toBe(HistoryComponent);
    expect(await present(context.documents[2], "bookmarks document").loadComponent()).toBe(BookmarksComponent);
    expect(Pages.of(context)).toBeInstanceOf(Pages);
    expect(await part.reconnectAsync()).toBe(true);
  });

  it("shows a page of its own for a window without a tab and a new tab's button beside the history and the bookmarks only in an app that is a browser", async () => {
    const other: WindowContext = new WindowContext();
    const browser: WindowContext = new WindowContext();
    browser.answer("isBrowserApp", true);

    await new BrowserWindowPart().activateAsync(other);
    await new BrowserWindowPart().activateAsync(browser);

    expect(other.documents.map(t => t.loadWhenNone)).toEqual([null, null, null]);
    expect(browser.documents.map(t => t.tabRowPlace)).toEqual(["browser.pageTabRow", "browser.pageTabRow", "browser.pageTabRow"]);
    expect(await browser.documents[0]?.loadWhenNone?.()).toBe(NoTabComponent);
  });

  it("shows the system choice and asks only on a press in a browser app", async () => {
    const context = new WindowContext();
    context.answer("isBrowserApp", true);
    const note = vi.spyOn(context, "setSettingNote");
    const part = new BrowserWindowPart();
    const ask = vi.fn(async () => undefined);
    await part.activateAsync(context);
    const command = commandAt(context, 10);
    expect(command.isApplicable(null)).toBe(true);
    expect(command.isEnabled(null)).toBe(false);
    part.defaultBrowserChanged(null, null, ask);
    expect(note).toHaveBeenCalledWith("browser.defaultBrowser", "Couldn’t tell which browser opens web links.");
    part.defaultBrowserChanged(true, false, ask);
    expect(note).toHaveBeenCalledWith("browser.defaultBrowser", "HTTP: default · HTTPS: not default");
    part.defaultBrowserChanged(null, true, ask);
    expect(note).toHaveBeenCalledWith("browser.defaultBrowser", "HTTP: unknown · HTTPS: default");
    part.defaultBrowserChanged(false, false, ask);
    expect(note).toHaveBeenCalledWith("browser.defaultBrowser", "This isn’t your default browser.");
    expect(command.isEnabled(null)).toBe(true);
    expect(ask).not.toHaveBeenCalled();

    await command.runAsync(null);
    part.defaultBrowserChanged(true, true, ask);

    expect(note).toHaveBeenCalledWith("browser.defaultBrowser", "This is your default browser.");
    expect(command.isEnabled(null)).toBe(false);
    await command.runAsync(null);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("duplicates the tab its menu opened on, or the one with the focus, and offers it for no other document's tab", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages: Pages = Pages.of(context);
    const duplicate = vi.spyOn(pages, "duplicateAsync").mockResolvedValue();
    const command: CommandContribution = commandAt(context, 11);
    const tab: JsonValue = { tab: "document/browser.page/page-1" };
    vi.spyOn(pages, "canDuplicate").mockImplementation(t => t === tab);

    expect([command.name, command.title, [null, tab, { tab: "document/browser.history" }].map(t => command.isApplicable(t)), [null, tab].map(t => command.isEnabled(t))])
      .toEqual(["browser.duplicateTab", "Duplicate tab", [true, true, false], [false, true]]);
    expect(await command.runAsync(tab)).toBeNull();
    expect(duplicate.mock.calls).toEqual([[tab]]);
  });

  it("ignores the system callbacks in an app that only embeds the browser", async () => {
    const context = new WindowContext();
    const part = new BrowserWindowPart();
    await part.activateAsync(context);
    part.defaultBrowserChanged(false, false, async () => undefined);
    part.openBrowserLink("https://example.com/");
    expect(commandAt(context, 10).isApplicable(null)).toBe(false);
    expect(commandAt(context, 10).isEnabled(null)).toBe(false);
    expect(context.opened).toEqual([]);
  });

  it("drops a queued link when its window part has already closed", async () => {
    const context = new WindowContext();
    context.answer("isBrowserApp", true);
    const part = new BrowserWindowPart();
    await part.activateAsync(context);
    part.openBrowserLink("https://example.com/");
    await part.deactivateAsync();
    expect(context.requests.some(t => t.method === BrowserMethods.prepareBrowserLink)).toBe(false);
  });

  it("uses the supplied tab instance only for a file and ignores a file without one", async () => {
    const context = new WindowContext();
    context.answer("isBrowserApp", true);
    const part = new BrowserWindowPart();
    await part.activateAsync(context);
    const instance = crypto.randomUUID();
    part.openBrowserLink("file:///ignored.html");
    part.openBrowserLink("file:///page.html", false, instance);
    part.openBrowserLink("https://example.com/", false, instance);
    await vi.waitFor(() => expect(context.opened.map(t => t.title)).toEqual(["New tab", "page.html", "https://example.com/"]));
    expect(context.opened[1]?.instance).toBe(instance);
    expect(context.opened[2]?.instance).not.toBe(instance);
  });

  it("opens two external links once each in separate foreground tabs", async () => {
    const context = new WindowContext();
    context.openDocuments = ["3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d"];
    context.answer("isBrowserApp", true);
    const part = new BrowserWindowPart();
    await part.activateAsync(context);
    const addresses = ["https://example.com/", "http://localhost:3000/"];
    for (const address of addresses)
      part.openBrowserLink(address);
    await vi.waitFor(() => expect(context.opened.map(t => t.title)).toEqual(addresses));
    expect(new Set(context.opened.map(t => t.instance)).size).toBe(2);
    expect(context.opened.every(t => t.activate !== false)).toBe(true);
  });

  it("keeps the address and the error out of the log if the tab cannot open", async () => {
    const context = new WindowContext();
    context.openDocuments = ["3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d"];
    context.answer("isBrowserApp", true);
    const address = "https://failed.example/";
    context.answer("openDocument", () => {
      throw new Error(address);
    });
    const part = new BrowserWindowPart();
    await part.activateAsync(context);
    part.openBrowserLink(address);

    await vi.waitFor(() => expect(context.logs).toContain("Browser couldn’t open the link from another program."));
    expect(context.logs.join()).not.toContain(address);
  });

  it.each(["NewTab", "EmptyTab", "LastTabs", "LastTabsAndNewTab"])("opens the launch link in front of a pending link and drops only the unused tab with %s", async choice => {
    const context = new WindowContext();
    context.answer("isBrowserApp", true);
    context.settings.set("browser.startTabs", choice);
    const part = new BrowserWindowPart();
    await part.activateAsync(context);
    const earlier = "https://example.com/earlier";
    const launch = "https://example.com/launch";
    part.openBrowserLink(earlier, false);
    part.openBrowserLink(launch, true);
    await vi.waitFor(() => expect(context.closed).toContain(context.opened[0]?.instance));
    expect(context.opened.map(t => t.title)).toEqual(["New tab", earlier, launch]);
    expect(context.opened[2]?.activate).not.toBe(false);
    expect(context.closed).not.toContain(context.opened[1]?.instance);
    expect(context.closed).not.toContain(context.opened[2]?.instance);
  });

  it("opens the link after the startup tab and continues after a delivery fails", async () => {
    const context = new WindowContext();
    context.answer("isBrowserApp", true);
    context.settings.set("browser.startTabs", "NewTab");
    const part = new BrowserWindowPart();
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.prepareBrowserLink && JSON.stringify(parameters).includes("failed.example")
      ? Promise.reject(new Error("failed")) : answer(method, parameters);
    await part.activateAsync(context);
    part.openBrowserLink("https://failed.example/");
    part.openBrowserLink("https://example.com/");
    await vi.waitFor(() => expect(context.opened.map(t => t.title)).toEqual(["New tab", "New tab", "https://example.com/"]));
    expect(context.logs.some(t => t.includes("another program"))).toBe(true);
  });

  it("registers Settings' Filter lists page", async () => {
    const context: WindowContext = new WindowContext();
    const register = vi.spyOn(context, "registerSettingsPage");

    await new BrowserWindowPart().activateAsync(context);

    const pages: readonly SettingsPageContribution[] = register.mock.calls.map(([page]) => page);
    expect([pages.map(t => t.name), await pages[0]?.loadComponent()]).toEqual([["browser.filterLists"], FilterListsComponent]);
  });

  it("opens a new tab beside the last ones only at the window's start, and not when it activates again", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const contexts: readonly WindowContext[] = [new WindowContext(), new WindowContext()];
    const opened: number[] = [];
    for (const context of contexts) {
      context.settings.set("browser.startTabs", "LastTabsAndNewTab");
      context.openDocuments = ["0f8fad5b-d9cb-469f-a165-70867728950e"];
      await part.activateAsync(context);
      await vi.waitFor(() => expect(context.requests.some(t => t.method === BrowserMethods.holdPages)).toBe(true));
      opened.push(context.opened.length);
      await part.deactivateAsync();
    }

    expect(opened).toEqual([1, 0]);
  });

  it("checks the page to start with by the sites Settings names and the app's name", async () => {
    const context: WindowContext = new WindowContext();
    context.settings.set("browser.localSites", "http://localhost:4173");
    await new BrowserWindowPart().activateAsync(context);
    const check = present(context.settingChecks.get("browser.startPage"), "check of the page to start with");

    expect([check("localhost:4173"), check("example.com"), check("my notes")]).toEqual([null, null, "Type a web address, such as example.com."]);
  });

  it("shows each page's calls as the runtime answers them when it starts again, and none of the run that ended", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const context: WindowContext = new WindowContext();
    await part.activateAsync(context);
    const acting: JsonObject = { instance: "page-1", activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, acting);
    const answer: Answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readActivities
      ? Promise.resolve([{ ...acting, instance: "page-2", activity: "call-2" }]) : answer(method, parameters);

    expect(await part.reconnectAsync()).toBe(true);

    expect([...Pages.of(context).activities().keys()]).toEqual(["page-2"]);
  });

  it("shows no closed tab of the run that ended once the runtime starts again", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const context: WindowContext = new WindowContext();
    const answer: Answer = context.answerRequest;
    let kept: readonly JsonObject[] = [{ instance: "closed-1", url: "https://shop.example/", title: "Shop", image: null }];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readClosedPages ? Promise.resolve({ pages: kept }) : answer(method, parameters);
    await part.activateAsync(context);
    const { closedPages }: Pages = Pages.of(context);
    await vi.waitFor(() => expect(closedPages.pages().map(t => t.title)).toEqual(["Shop"]));
    kept = [];

    expect(await part.reconnectAsync()).toBe(true);

    expect(closedPages.pages()).toEqual([]);
  });

  it("asks to be rebuilt when the runtime starts again but the window can't tell it its open pages or read the pages' calls again", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const context: WindowContext = new WindowContext();
    await part.activateAsync(context);
    context.openDocuments = ["0f8fad5b-d9cb-469f-a165-70867728950e"];
    const answer: Answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.reject(new UnansweredCallException(method)) : answer(method, parameters);
    const unreported: boolean = await part.reconnectAsync();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readActivities ? Promise.resolve(null) : answer(method, parameters);

    expect([unreported, await part.reconnectAsync()]).toEqual([false, false]);
  });

  it("asks to be rebuilt, reading no calls, when it deactivates while it tells the runtime its open pages again", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const context: WindowContext = new WindowContext();
    await part.activateAsync(context);
    await vi.waitFor(() => expect(context.requests.some(t => t.method === BrowserMethods.holdPages)).toBe(true));
    context.openDocuments = ["0f8fad5b-d9cb-469f-a165-70867728950e"];
    const answer: Answer = context.answerRequest;
    context.answerRequest = async (method, parameters) => {
      if (method === BrowserMethods.holdPages)
        await part.deactivateAsync();
      return answer(method, parameters);
    };
    const asked: number = context.requests.length;

    expect(await part.reconnectAsync()).toBe(false);

    expect(context.requests.slice(asked).map(t => t.method)).toEqual([BrowserMethods.holdPages]);
    expect(() => Pages.of(context)).toThrow(PagesInactiveException);
  });

  it("asks to be rebuilt when it deactivates while it reads the pages' calls again", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const context: WindowContext = new WindowContext();
    await part.activateAsync(context);
    const answer: Answer = context.answerRequest;
    context.answerRequest = async (method, parameters) => {
      if (method === BrowserMethods.readActivities)
        await part.deactivateAsync();
      return answer(method, parameters);
    };

    expect(await part.reconnectAsync()).toBe(false);
  });

  it("checks browser.systemSites, refusing a list with an entry that isn't a host by naming it, and saving hosts and addresses read as their hosts", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const check: SettingCheck = checkOf(context, "browser.systemSites");

    expect([...context.settingChecks.keys()]).toEqual(["browser.systemSites", "browser.awakeSites", "browser.popupSites", "browser.localSites", "browser.startPage", "browser.unblockedSites", "browser.trackingSites"]);
    expect([check(""), check("code.example, *.example.org"), check("https://example.com, http://code.example/team")]).toEqual([null, null, null]);
    expect(check("code.example, code example")).toBe("\"code example\" isn't a host. Enter hosts separated by commas, such as example.com.");
    expect(check("https://, code.example, 1.2.3.256")).toBe("\"https://\", \"1.2.3.256\" aren't hosts. Enter hosts separated by commas, such as example.com.");
  });

  it("refuses a host Noldova Desktop can't leave out of the protection from cross-site tracking, by naming it, and takes it for ads", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);

    expect([checkOf(context, "browser.trackingSites")("shop.example, login_box.example"), checkOf(context, "browser.unblockedSites")("login_box.example")])
      .toEqual(["\"login_box.example\" can't be left out. Enter at most 1,000 hosts of letters, digits, hyphens and dots, separated by commas, such as example.com.", null]);
  });

  it.each(["browser.awakeSites", "browser.popupSites", "browser.unblockedSites", "browser.trackingSites"])("checks %s as it does browser.systemSites, refusing an entry that isn't a host by naming it", async setting => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const check: SettingCheck = checkOf(context, setting);

    expect([check(""), check("docs.example.com, https://code.example/team"), check("code.example, code example")])
      .toEqual([null, null, "\"code example\" isn't a host. Enter hosts separated by commas, such as example.com."]);
  });

  it("checks browser.localSites, refusing by name an entry the runtime part leaves out, and saving exact local http: and https: origins", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const check: SettingCheck = checkOf(context, "browser.localSites");

    expect([check(""), check("http://127.0.0.1:4173, https://192.168.1.20:8443/, HTTP://LOCALHOST:3000, http://[::1]:5000")]).toEqual([null, null]);
    expect(check("http://127.0.0.1:4173/form")).toBe("\"http://127.0.0.1:4173/form\" isn't a site's address on this computer or network. Enter addresses with http:// or https://, as localhost or an IP address, and no path, separated by commas, such as http://localhost:4173; for a server on 0.0.0.0, enter http://127.0.0.1:<port>.");
    expect(check("127.0.0.1:4173, http://127.0.0.1:4173, http://user:secret@127.0.0.1, ftp://127.0.0.1"))
      .toBe("\"127.0.0.1:4173\", \"http://user:secret@127.0.0.1\", \"ftp://127.0.0.1\" aren't sites' addresses on this computer or network. Enter addresses with http:// or https://, as localhost or an IP address, and no path, separated by commas, such as http://localhost:4173; for a server on 0.0.0.0, enter http://127.0.0.1:<port>.");
    expect(check("http://0.0.0.0:3000, http://[::]:3000, http://[fe80::1]:3000, http://169.254.1.1, http://server.local:5000, https://example.com, http://*.localhost:3000, http://127.0.0.1..:4173, http://localhost..:4173"))
      .toBe("\"http://0.0.0.0:3000\", \"http://[::]:3000\", \"http://[fe80::1]:3000\", \"http://169.254.1.1\", \"http://server.local:5000\", \"https://example.com\", \"http://*.localhost:3000\", \"http://127.0.0.1..:4173\", \"http://localhost..:4173\" aren't sites' addresses on this computer or network. Enter addresses with http:// or https://, as localhost or an IP address, and no path, separated by commas, such as http://localhost:4173; for a server on 0.0.0.0, enter http://127.0.0.1:<port>.");
  });

  it("registers browser.openPage, which opens a page on the workspace it names, at the address it gives, and answers the page's instance", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 0);

    expect([context.commands.length, command.name, command.title]).toEqual([21, "browser.openPage", "Open a page"]);
    const answers: JsonValue[] = [
      await command.runAsync({ profileKey: "workspace-1", url: "https://docs.example.com/" }),
      await command.runAsync({ profileKey: "workspace-2" }),
      await command.runAsync({ profileKey: "workspace-1", instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" })
    ];
    expect(answers).toEqual(context.opened.map(t => t.instance));
    expect(context.opened.map(t => t.title)).toEqual(["https://docs.example.com/", "New tab", "New tab"]);
    expect(present(context.opened[2], "third page").instance).toBe("3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d");
  });

  it("opens browser.openPage's page in the person's own browsing, links, when it names no workspace, at the address when it gives one", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages: Pages = Pages.of(context);
    const command: CommandContribution = commandAt(context, 0);

    expect(await command.runAsync({})).toBe(present(context.opened[0], "empty page").instance);
    expect(await command.runAsync({ url: "https://docs.example.com/" })).toBe(present(context.opened[1], "docs page").instance);
    const empty: PaneTab = present(await pages.showAsync(present(context.opened[0], "empty page").instance), "empty page's tab");
    present(await pages.showAsync(present(context.opened[1], "docs page").instance), "docs page's tab");

    expect([context.opened.map(t => t.title), empty.controller.status.state, context.views.views.map(t => t.profileKey)])
      .toEqual([["New tab", "https://docs.example.com/"], PaneState.Empty, ["links", "links"]]);
  });

  it("refuses browser.openPage with an instance and no workspace, so no agent session binds to the person's own browsing", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 0);

    expect(command.isApplicable({ instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" })).toBe(false);
    await expect(command.runAsync({ instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" })).rejects.toThrow(OpenPageArgumentsInvalidException);
    expect(context.opened).toEqual([]);
  });

  it("applies browser.openPage only to its arguments, and rejects others", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 0);

    expect([command.isApplicable({ profileKey: "workspace-1" }), command.isApplicable(null), command.isEnabled(null)]).toEqual([true, false, true]);
    await expect(command.runAsync(null)).rejects.toThrow(OpenPageArgumentsInvalidException);
    expect(context.opened).toEqual([]);
  });

  it("registers browser.closePage, which closes the page it names, answers nothing, and leaves browser.openPage to open it again", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const instance: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const target: JsonObject = { profileKey: "workspace-1", instance };
    await commandAt(context, 0).runAsync(target);
    context.openDocuments = [instance];
    const command: CommandContribution = commandAt(context, 5);

    expect([command.name, command.title, await command.runAsync(target), context.closed]).toEqual(["browser.closePage", "Close a page", null, [instance]]);
    expect(await commandAt(context, 0).runAsync(target)).toBe(instance);
    expect(context.opened.map(t => t.instance)).toEqual([instance, instance]);
  });

  it("applies browser.closePage only to its arguments, and rejects others", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 5);

    expect([command.isApplicable({ profileKey: "workspace-1", instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" }), command.isApplicable(null), command.isEnabled(null)]).toEqual([true, false, true]);
    await expect(command.runAsync({ profileKey: "links", instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" })).rejects.toThrow(ClosePageArgumentsInvalidException);
    expect(context.closed).toEqual([]);
  });

  it("registers browser.search, which searches for its text in a new tab and answers the tab's instance, and rejects other arguments", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 6);

    expect([command.name, command.title, command.isApplicable({ text: "words" }), command.isApplicable({}), command.isEnabled(null)])
      .toEqual(["browser.search", "Search the web", true, false, true]);
    expect(await command.runAsync({ text: " words " })).toBe(present(context.opened[0], "search page").instance);
    await expect(command.runAsync({ text: " " })).rejects.toThrow(SearchArgumentsInvalidException);

    expect(context.opened.map(t => t.title)).toEqual(["https://duckduckgo.com/?q=words"]);
  });

  it("registers browser.showHistory, Show history, which opens the one History tab", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 7);

    expect([command.name, command.title, command.icon, command.defaultKey, command.isEnabled(null)]).toEqual(["browser.showHistory", "Show history", "history", null, true]);
    expect([await command.runAsync(null), await command.runAsync(null)]).toEqual([null, null]);
    expect(context.opened.map(t => [t.name, t.instance, t.title, t.imageGlyph])).toEqual([["browser.history", "history", "History", "history"], ["browser.history", "history", "History", "history"]]);
  });

  it("registers browser.showBookmarks, Show bookmarks, which opens the one Bookmarks tab", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 8);

    expect([command.name, command.title, command.icon, command.defaultKey, command.isEnabled(null)]).toEqual(["browser.showBookmarks", "Show bookmarks", "bookmarks", null, true]);
    expect([await command.runAsync(null), await command.runAsync(null)]).toEqual([null, null]);
    expect(context.opened.map(t => [t.name, t.instance, t.title, t.imageGlyph])).toEqual([["browser.bookmarks", "bookmarks", "Bookmarks", "bookmarks"], ["browser.bookmarks", "bookmarks", "Bookmarks", "bookmarks"]]);
  });

  it("registers browser.deleteSiteData, Delete what sites saved…, which opens the window that clears browsing data with only what sites saved chosen, and clears nothing by itself", async () => {
    const context: WindowContext = new WindowContext();
    const openDialogAsync = async <T>(load: () => Promise<Type<T>>, initialFocus?: string): Promise<IWindowDialog<T>> => {
      const component: Type<T> = await load();
      expect(component).toBe(BrowsingDataDialogComponent);
      const dialog: DialogRef<unknown, T> = TestBed.inject(DialogService).open(component, initialFocus);
      return { componentRef: dialog.componentRef, closed: new Promise(resolve => dialog.closed.subscribe(() => resolve())), close: () => dialog.close() };
    };
    context.answer("openDialogAsync", openDialogAsync);
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution = commandAt(context, 9);
    const checked = (): readonly boolean[] => [...document.querySelectorAll<HTMLInputElement>("nol-browser-browsing-data-dialog input")].map(t => t.checked);

    expect([command.name, command.title, command.icon, command.defaultKey, command.isEnabled(null)]).toEqual(["browser.deleteSiteData", "Delete what sites saved…", "delete_sweep", null, true]);
    expect(await command.runAsync(null)).toBeNull();
    await vi.waitFor(() => expect(checked()).toEqual([false, true, false, false]));
    await vi.waitFor(() => expect(document.activeElement?.classList.contains("nol-browser-clear-data-cancel")).toBe(true));
    document.querySelector<HTMLElement>(".nol-browser-clear-data-cancel")?.click();
    await vi.waitFor(() => expect(checked()).toEqual([]));

    expect(context.requests.filter(t => t.method === BrowserMethods.clearBrowsingData)).toEqual([]);
  });

  it("clears nothing when the part went while the window loaded", async () => {
    const context: WindowContext = new WindowContext();
    context.answer("openDialogAsync", () => Promise.resolve(null));
    await new BrowserWindowPart().activateAsync(context);

    expect(await commandAt(context, 9).runAsync(null)).toBeNull();
    expect(context.requests.filter(t => t.method === BrowserMethods.clearBrowsingData)).toEqual([]);
  });

  it("registers browser.newPage, New tab with the add glyph on Ctrl+T, or Cmd+T on macOS, which opens an empty page on the workspace of the page the tab row names, and is unavailable for any other", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages: Pages = Pages.of(context);
    const instance: string = pages.open("workspace-2", "https://docs.example.com/");
    await pages.showAsync(instance);
    const command: CommandContribution = commandAt(context, 1);
    const row: JsonObject = { tabGroup: "2", document: "browser.page", instance };

    expect([command.name, command.title, command.icon, command.defaultKey?.text]).toEqual(["browser.newPage", "New tab", "add", "Mod+T"]);
    expect([command.isEnabled(row), command.isEnabled({ tabGroup: "2" }), command.isEnabled({ ...row, document: "notes.note" }),
      command.isEnabled({ ...row, instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" }), command.isEnabled({ ...row, instance: 2 }), command.isEnabled([row])])
      .toEqual([true, false, false, false, false, false]);
    expect(await command.runAsync({ tabGroup: "2" })).toBeNull();
    expect(await command.runAsync(row)).toBeNull();
    const shown: PaneTab = present(await pages.showAsync(present(context.opened.at(-1), "new page").instance), "new page's tab");

    expect([context.opened.map(t => t.title), shown.controller.status.state, context.views.views.at(-1)?.profileKey])
      .toEqual([["https://docs.example.com/", "New tab"], PaneState.Empty, "workspace-2"]);
  });

  it("registers browser.reopenClosedTab, Reopen closed tab on Ctrl+Shift+T, or Cmd+Shift+T on macOS, which opens the person's tab closed last beside a page, and is unavailable while none is kept", async () => {
    const context: WindowContext = new WindowContext();
    const closed: JsonObject = { instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d", url: "https://docs.example.com/", title: "Docs", image: null };
    let kept: readonly JsonObject[] = [];
    const declared: Answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readClosedPages ? Promise.resolve({ pages: kept }) : method === BrowserMethods.reopenClosedPage ? Promise.resolve(closed) : declared(method, parameters);
    await new BrowserWindowPart().activateAsync(context);
    const pages: Pages = Pages.of(context);
    const instance: string = pages.open("workspace-2", "https://shop.example/");
    await pages.showAsync(instance);
    const command: CommandContribution = commandAt(context, 2);
    const row: JsonObject = { tabGroup: "2", document: "browser.page", instance };
    const whileNone: boolean = command.isEnabled(row);
    kept = [closed];
    context.emit(BrowserEvents.closedPagesChanged, null);
    await vi.waitFor(() => expect(pages.closedPages.pages()).toHaveLength(1));

    expect([command.name, command.title, command.icon, command.defaultKey?.text]).toEqual(["browser.reopenClosedTab", "Reopen closed tab", "undo", "Mod+Shift+T"]);
    expect([whileNone, command.isEnabled(row), command.isEnabled({ tabGroup: "2" }), command.isEnabled(null)]).toEqual([false, true, false, false]);
    expect([await command.runAsync(row), context.opened.at(-1)?.instance, context.requests.filter(t => t.method === BrowserMethods.reopenClosedPage).map(t => t.parameters)])
      .toEqual([null, closed["instance"], [{ instance: null }]]);
  });

  it("registers browser.newPageInGroup, New tab in this group, which opens a tab of the person's own right after the group's last tab, also one that never showed", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const command: CommandContribution | undefined = context.commands.find(t => t.name === "browser.newPageInGroup");
    if (Object.isUndefined(command))
      throw new MissingPartError("browser.newPageInGroup");
    const row: JsonObject = { document: "browser.page", instance: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" };

    expect([command.title, command.icon, command.isEnabled(row), command.isEnabled(null), command.isEnabled({ document: "other.page", instance: "a" })]).toEqual(["New tab in this group", "add", true, false, false]);
    expect([await command.runAsync(row), context.opened.map(t => [t.title, t.after])]).toEqual([null, [["New tab", row["instance"]]]]);
    vi.spyOn(context, "openDocument").mockImplementation(() => {
      throw new Error("Not now.");
    });
    expect([await command.runAsync(row), context.logs]).toEqual([null, ["The new page didn't open: Error."]]);
  });

  it("enables browser.newPage for a tab row's page as its page shows and disables it once the page goes, so a tab row that reads it in a computed follows", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages: Pages = Pages.of(context);
    const instance: string = pages.open("workspace-1", null);
    const command: CommandContribution = commandAt(context, 1);
    const isEnabled: Signal<boolean> = computed(() => command.isEnabled({ tabGroup: "1", document: "browser.page", instance }));

    const beforeShown: boolean = isEnabled();
    const tab: PaneTab = present(await pages.showAsync(instance), "page's tab");
    const whileShown: boolean = isEnabled();
    pages.release(tab);

    expect([beforeShown, whileShown, isEnabled()]).toEqual([false, true, false]);
  });

  it("rejects an omitted recipient but accepts an explicitly unshared tab", async () => {
    const context = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages = Pages.of(context);
    const instance = "d545901d-0337-45ec-8172-643f2008623a";
    const header = { version: 1, epoch: "6948e566-34c6-4a52-9098-9d694c150e2c", revision: 1 };
    const tab = { instance, generation: 1 };
    const answer = context.answerRequest;
    let row: JsonObject = { ...tab, unexpected: null };
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTargetShares
      ? Promise.resolve({ ...header, tabs: [row] }) : answer(method, parameters);
    expect(await pages.targets.refreshAsync()).toBe(false);
    expect(pages.targets.tabs().has(instance)).toBe(false);
    row = { ...tab, recipient: null };
    expect(await pages.targets.refreshAsync()).toBe(true);
    expect(pages.targets.tabs().get(instance)?.recipient).toBeNull();
  });

  it("keeps the tab generation and Stop identity shown when a target row was opened", async () => {
    const context = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages = Pages.of(context);
    const instance = pages.open("links", "https://mail.test/");
    await pages.showAsync(instance);
    const epoch = "6948e566-34c6-4a52-9098-9d694c150e2c";
    const targetId = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const shareId = "d545901d-0337-45ec-8172-643f2008623a";
    const targetLabel = "Research";
    const documentRow = { tabGroup: "1", document: "browser.page", instance };
    const row = { ...documentRow, targetId, targetLabel };
    const share = commandAt(context, 3);
    const stop = commandAt(context, 4);
    expect(share.isEnabled(row)).toBe(false);
    expect(await share.runAsync(null)).toBeNull();
    await expect(stop.runAsync(null)).rejects.toThrow();
    const answer = context.answerRequest;
    let generation = 1;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTargetShares
      ? Promise.resolve({ version: 1, epoch, revision: generation, tabs: [{ instance, generation, recipient: {
        kind: "target", targetId, targetLabel, shareId: generation === 1 ? shareId : "d9aa3ec0-52b9-4014-9763-4031fc905682"
      } }] }) : answer(method, parameters);
    await pages.targets.refreshAsync();
    expect(share.isApplicable({ ...row, session: "mixed" })).toBe(false);
    expect(share.isApplicable({ ...row, targetId: "" })).toBe(false);
    expect(share.isApplicable(row)).toBe(true);
    expect(share.isEnabled(row)).toBe(true);
    expect(share.isChecked?.(row)).toBe(true);
    expect(stop.isApplicable(documentRow)).toBe(true);
    generation = 2;
    await pages.targets.refreshAsync();
    await expect(stop.runAsync(row)).rejects.toThrow();
    await share.runAsync(documentRow);
    await share.runAsync({ ...row });
    await share.runAsync(row);
    expect(stop.isEnabled(documentRow)).toBe(true);
    await stop.runAsync(documentRow);
    const fresh = { instance };
    expect(stop.isEnabled(fresh)).toBe(true);
    await stop.runAsync(fresh);
    const original = { version: 1, epoch, instance, generation: 1 };
    expect(context.requests.filter(t => t.method === BrowserMethods.sharePageWithTarget).map(t => t.parameters))
      .toEqual([{ ...original, targetId, targetLabel }]);
    expect(context.requests.filter(t => t.method === BrowserMethods.stopTargetShare).map(t => t.parameters))
      .toEqual([{ ...original, shareId }, { ...original, generation: 2, shareId: "d9aa3ec0-52b9-4014-9763-4031fc905682" }]);
    expect(pages.targets.tabs().get(instance)?.generation).toBe(2);
  });

  it("registers browser.shareTab, which shares a shown page of the person's workspace with its row's session, checked while shared with it", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages: Pages = Pages.of(context);
    const own: string = pages.open("links", "https://mail.test/");
    const app: string = pages.open("workspace-1", "https://docs.test/");
    await pages.showAsync(own);
    await pages.showAsync(app);
    const command: CommandContribution = commandAt(context, 3);
    const row: JsonObject = { tabGroup: "1", document: "browser.page", instance: own, session: "session-1", agentName: "Scout" };

    expect([command.name, command.title, command.icon]).toEqual(["browser.shareTab", "Let a teammate use this tab", "group"]);
    expect([command.isApplicable(row), command.isApplicable({ ...row, session: "" }), command.isEnabled(row), command.isEnabled({ ...row, instance: app }),
      command.isEnabled({ ...row, session: "" })]).toEqual([true, false, true, false, false]);
    expect(await command.runAsync(row)).toBeNull();
    expect(await command.runAsync({ ...row, session: "" })).toBeNull();
    const checkedBefore: boolean | undefined = command.isChecked?.(row);
    context.emit(BrowserEvents.pageShares, { shares: [{ instance: own, session: "session-1", agentName: "Scout", sites: [] }] });

    expect([checkedBefore, command.isChecked?.(row), command.isChecked?.({ ...row, session: "session-2" }), command.isChecked?.({ ...row, session: "" })])
      .toEqual([false, true, false, false]);
    expect(context.requests.filter(t => t.method === BrowserMethods.sharePage).map(t => t.parameters))
      .toEqual([{ instance: own, session: "session-1", agentName: "Scout" }]);
  });

  it("marks the commands that run only with arguments, so Settings lists no key for them", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);

    expect(context.commands.filter(t => t.needsArguments).map(t => t.name))
      .toEqual(["browser.openPage", "browser.shareTab", "browser.stopSharingTab", "browser.closePage", "browser.search",
        "browser.openInTab", "browser.openPicture", "browser.openOutside", "browser.goBack", "browser.goForward", "browser.reload", "browser.findOnPage", "browser.putTabToSleep"]);
  });

  it("registers browser.putTabToSleep, which a page's tab offers once the page said nothing keeps it awake, and puts it to sleep", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const pages: Pages = Pages.of(context);
    const instance: string = pages.open("links", "https://docs.example.com/");
    await pages.showAsync(instance);
    const view = present(context.views.views.at(-1), "view of the page");
    view.mount(document.createElement("div"));
    await vi.waitFor(() => expect(view.calls).toContain("navigate https://docs.example.com/"));
    const command: CommandContribution = commandAt(context, 19);
    const tab = { tab: `document/browser.page/${instance}` };
    const other = { tab: "document/browser.history/main" };

    const before: boolean = command.isEnabled(tab);
    await vi.waitFor(() => expect(command.isEnabled(tab)).toBe(true));
    expect([command.name, command.title, command.icon, before, command.isEnabled(other)]).toEqual(["browser.putTabToSleep", "Put to sleep", "bedtime", false, false]);
    expect([command.isApplicable(tab), command.isApplicable(other)]).toEqual([true, false]);
    expect([await command.runAsync(other), view.isClosed, await command.runAsync(tab), view.isClosed]).toEqual([null, false, null, true]);
  });

  it("registers browser.stopSharingTab, which applies to a shared tab's row only and stops sharing it", async () => {
    const context: WindowContext = new WindowContext();
    await new BrowserWindowPart().activateAsync(context);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const command: CommandContribution = commandAt(context, 4);
    const row: JsonObject = { tabGroup: "1", document: "browser.page", instance };

    const pages = Pages.of(context);
    const answer = context.answerRequest;
    let generation = 1;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTargetShares
      ? Promise.resolve(WindowContext.directTab(instance, generation)) : answer(method, parameters);
    expect(command.isEnabled(row)).toBe(false);
    await pages.targets.refreshAsync();
    const before: boolean = command.isApplicable(row);
    context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "session-1", agentName: "Scout", sites: [] }] });

    expect([command.name, command.title, command.icon, command.isChecked])
      .toEqual(["browser.stopSharingTab", "Stop sharing this tab", "stop_screen_share", null]);
    expect([before, command.isApplicable(row), command.isApplicable({ ...row, document: "notes.note" }), command.isEnabled(row)])
      .toEqual([false, true, false, true]);
    generation++;
    await pages.targets.refreshAsync();
    context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "session-2", agentName: "Scout", sites: [] }] });
    expect(command.isEnabled(row)).toBe(true);
    await command.runAsync(row);
    expect(command.isEnabled(row)).toBe(true);
    await command.runAsync(row);
    expect(context.requests.filter(t => t.method === BrowserMethods.stopTargetShare).map(t => t.parameters))
      .toMatchObject([{ instance, generation: 1, session: "session-1" }, { instance, generation: 2, session: "session-2" }]);
    const withSnapshot = context.answerRequest;
    for (const response of [null, { outcome: "stale", revision: 3 }]) {
      context.answerRequest = (method, parameters) => method === BrowserMethods.stopTargetShare ? Promise.resolve(response) : withSnapshot(method, parameters);
      expect(command.isEnabled(row)).toBe(true);
      await expect(command.runAsync(row)).rejects.toThrow();
    }
  });

  it("registers as the in-app browser, which places a link as the settings say and opens one in a new tab on the links workspace", async () => {
    const context: WindowContext = new WindowContext();
    const answer: Answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress
      ? Promise.resolve({ kind: "Allowed", origin: "https://example.com" }) : answer(method, parameters);
    await new BrowserWindowPart().activateAsync(context);
    const browser: IInAppBrowser = present(context.inAppBrowser, "in-app browser");
    context.settings.set("browser.systemSites", "code.example");

    const places: LinkPlace[] = [browser.placeFor("https://example.com/", LinkGesture.Plain), browser.placeFor("https://example.com/", LinkGesture.Middle),
      browser.placeFor("https://code.example/", LinkGesture.Plain)];
    await browser.openAsync("https://example.com/docs");

    expect(places).toEqual([LinkPlace.InApp, LinkPlace.System, LinkPlace.System]);
    expect([context.requests.find(t => t.method === BrowserMethods.allowTypedAddress)?.parameters, context.opened.map(t => t.title)]).toEqual([{ profileKey: "links", url: "https://example.com/docs" }, ["https://example.com/docs"]]);
  });

  it("closes its pages once it deactivates, so none can be reached, and has the window activate it again rather than continue", async () => {
    const part: BrowserWindowPart = new BrowserWindowPart();
    const context: WindowContext = new WindowContext();
    await part.activateAsync(context);
    const pages: Pages = Pages.of(context);
    const instance: string = pages.open("workspace-1", null);

    await part.deactivateAsync();
    await part.deactivateAsync();

    expect(await pages.showAsync(instance)).toBeNull();
    expect(() => Pages.of(context)).toThrow(PagesInactiveException);
    expect(await part.reconnectAsync()).toBe(false);
  });
});
