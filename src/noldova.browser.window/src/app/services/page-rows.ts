/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";
import { WebViewMenuMedia } from "@noldova/desktop.protocol";
import { CommandContribution, type IWindowPartContext, LinkPlace, MenuRowContribution } from "@noldova/desktop.window";
import type { IconName } from "@noldova/ui.components.angular";

import { Resources } from "../../resources.ts";
import type { PaneTab } from "../models/pane-tab.ts";
import { PageAnswers } from "./page-answers.ts";
import type { Pages } from "./pages.ts";
import { SearchArguments } from "./search-arguments.ts";

// Browser's own rows in the menu Noldova Desktop opens on a page's right click. A row that can't do anything there is left out.
export class PageRows {
  private readonly context: IWindowPartContext;
  private readonly pages: Pages;

  public constructor(context: IWindowPartContext, pages: Pages) {
    this.context = context;
    this.pages = pages;
  }

  public register(): void {
    this.registerAddressCommand(Resources.openInTabCommand, Resources.openInTab, Resources.openInTabGlyph, (url, tab) => this.pages.openPressed(tab, url));
    this.registerAddressCommand(Resources.openPictureCommand, Resources.openPicture, Resources.openInTabGlyph, (url, tab) => this.pages.openPicture(tab, url));
    if (!this.context.isBrowserApp)
      this.registerAddressCommand(Resources.openOutsideCommand, Resources.openExternal, Resources.externalGlyph, t => this.context.openLinkAsync(t, { place: LinkPlace.System }));
    this.registerPageCommand(Resources.goBackCommand, Resources.back, Resources.backGlyph, t => t.controller.status.canGoBack, t => t.controller.goBackAsync());
    this.registerPageCommand(Resources.goForwardCommand, Resources.forward, Resources.forwardGlyph, t => t.controller.status.canGoForward, t => t.controller.goForwardAsync());
    this.registerPageCommand(Resources.reloadCommand, Resources.reload, Resources.reloadGlyph, t => t.showsPage, t => t.controller.reloadAsync());
    this.registerPageCommand(Resources.findCommand, Resources.findOnPage, Resources.findGlyph, t => Resources.findableStates.includes(t.controller.status.state), t => t.isFindAsked.set(true));
    this.context.provideMenuGroup(Resources.pageLinkGroup, t => this.listLink(t));
    this.context.provideMenuGroup(Resources.pagePictureGroup, t => PageRows.listPicture(t));
    this.context.provideMenuGroup(Resources.pageSearchGroup, t => this.listSearch(t));
    this.context.provideMenuGroup(Resources.pageGoGroup, t => PageRows.listGo(t));
  }

  private registerAddressCommand(name: string, title: string, glyph: IconName, run: (url: string, tab: PaneTab) => unknown): void {
    this.registerCommand(name, title, glyph, t => {
      const tab: PaneTab | null = this.findTab(t);
      const url: string | null = PageRows.readAddress(t, Resources.addressArgument);
      return Object.isNull(tab) || Object.isNull(url) ? null : () => run(url, tab);
    });
  }

  private registerPageCommand(name: string, title: string, glyph: IconName, isEnabled: (tab: PaneTab) => boolean, run: (tab: PaneTab) => unknown): void {
    this.registerCommand(name, title, glyph, t => {
      const tab: PaneTab | null = this.findTab(t);
      return Object.isNull(tab) || !isEnabled(tab) ? null : () => run(tab);
    });
  }

  private registerCommand(name: string, title: string, glyph: IconName, find: (value: JsonValue) => (() => unknown) | null): void {
    this.context.registerCommand(new CommandContribution(name, title, glyph, null, async value => {
      await find(value)?.();
      return null;
    }, t => !Object.isNull(find(t)), null, t => !Object.isNull(PageRows.readText(t, Resources.viewArgument)), true));
  }

  private findTab(value: JsonValue): PaneTab | null {
    const view: string | null = PageRows.readText(value, Resources.viewArgument);
    return Object.isNull(view) ? null : this.pages.findTab(view);
  }

  private listSearch(place: JsonObject): readonly MenuRowContribution[] {
    const tab: PaneTab | null = this.findTab(place);
    const text: string | null = PageRows.readText(place, Resources.selectionArgument);
    if (Object.isNull(tab) || Object.isNull(text) || this.pages.isWithAgent(tab) || !SearchArguments.isValid({ text }))
      return [];
    const words: string = SearchArguments.read({ text }).replaceAll(Resources.unshownPattern, "").trim();
    return words === "" ? [] : [new MenuRowContribution(Resources.searchCommand, { text: words }, Resources.formatSearchFor(words), Resources.findFieldGlyph)];
  }

  // An app that is a browser itself keeps its links: its menu offers no other browser.
  private listLink(place: JsonObject): readonly MenuRowContribution[] {
    const link: JsonObject | null = PageRows.toAddress(place, Resources.linkArgument);
    if (Object.isNull(link))
      return [];
    const commands: readonly string[] = this.context.isBrowserApp ? [Resources.openInTabCommand] : [Resources.openInTabCommand, Resources.openOutsideCommand];
    return commands.map(t => new MenuRowContribution(t, link));
  }

  private static listPicture(place: JsonObject): readonly MenuRowContribution[] {
    const picture: JsonObject | null = PageRows.readText(place, Resources.mediaArgument) === WebViewMenuMedia.Image ? PageRows.toAddress(place, Resources.mediaAddressArgument) : null;
    return Object.isNull(picture) ? [] : [new MenuRowContribution(Resources.openPictureCommand, picture)];
  }

  // Where a person right-clicks away from everything the page's menu has rows for, the rows are about the page.
  private static listGo(place: JsonObject): readonly MenuRowContribution[] {
    const view: string | null = PageRows.readText(place, Resources.viewArgument);
    const isPart: boolean = Resources.pageParts.some(t => t === place[Resources.mediaArgument]);
    if (Object.isNull(view) || isPart || place[Resources.isEditableArgument] === true || [Resources.linkArgument, Resources.selectionArgument].some(t => Object.isString(place[t])))
      return [];
    return Resources.goCommands.map(t => new MenuRowContribution(t, { [Resources.viewArgument]: view }));
  }

  private static toAddress(place: JsonObject, name: string): JsonObject | null {
    const view: string | null = PageRows.readText(place, Resources.viewArgument);
    const url: string | null = PageRows.readAddress(place, name);
    return Object.isNull(view) || Object.isNull(url) ? null : { [Resources.viewArgument]: view, [Resources.addressArgument]: url };
  }

  private static readAddress(value: JsonValue, name: string): string | null {
    const address: string | null = PageRows.readText(value, name);
    return Object.isNull(address) || !Resources.webSchemes.includes(URL.parse(address)?.protocol ?? "") ? null : address;
  }

  private static readText(value: JsonValue, name: string): string | null {
    const text: JsonValue | undefined = PageAnswers.isObject(value) ? value[name] : undefined;
    return Object.isString(text) ? text : null;
  }
}
