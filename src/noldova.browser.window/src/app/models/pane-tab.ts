/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import type { IWebViewHandle } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PaneState } from "../enums/pane-state.ts";
import { PageAppLinks } from "../services/page-app-links.ts";
import { PagePermissions } from "../services/page-permissions.ts";
import { PageSecurityKeys } from "../services/page-security-keys.ts";
import { PaneController } from "../services/pane-controller.ts";

export class PaneTab {
  private static readonly SCHEME: RegExp = /^https?:\/\//u;
  private static readonly TRAILING_SLASH: RegExp = /\/$/u;

  public readonly id: string;
  public readonly view: IWebViewHandle | null;
  public readonly controller: PaneController;
  public readonly permissions: PagePermissions;
  public readonly securityKeys: PageSecurityKeys;
  public readonly appLinks: PageAppLinks;
  // The address the tab opens with, until its page has an address of its own or the first load ends without one.
  public readonly startAddress: WritableSignal<string | null> = signal(null);
  // Whether the page's menu asked for the find bar, until the page opens it.
  public readonly isFindAsked: WritableSignal<boolean> = signal(false);

  // Whether the address field holds text the person typed and didn't enter, as the page component says.
  public hasDraft: () => boolean = () => false;

  public constructor(id: string, view: IWebViewHandle | null, keepsToList?: () => boolean, resume?: () => Promise<void> | null, keepsAsking?: () => boolean,
    isLocal?: (address: string) => boolean) {
    this.id = id;
    this.view = view;
    this.controller = new PaneController(view, keepsToList, resume, keepsAsking, isLocal);
    this.permissions = PagePermissions.of(this.controller);
    this.securityKeys = PageSecurityKeys.of(this.controller);
    this.appLinks = PageAppLinks.of(this.controller);
  }

  public get title(): string {
    return this.controller.status.refusedName ?? this.pageTitle;
  }

  // The name of the page the tab holds, also while a refusal is shown in its place.
  public get pageTitle(): string {
    const status = this.controller.status;
    return !String.isNullOrEmpty(status.title) ? status.title : !String.isNullOrEmpty(status.url) ? Resources.displayAddress(status.url, false) : Resources.newTab;
  }

  public get settledTitle(): string | null {
    const status = this.controller.status;
    const isLoading: boolean = status.state === PaneState.Loading;
    const isUntitled: boolean = String.isNullOrEmpty(status.title) || (isLoading && PaneTab.isAddressShown(status.title, status.url));
    return isUntitled && (isLoading || String.isNullOrEmpty(status.url)) ? null : this.title;
  }

  private static isAddressShown(title: string, address: string): boolean {
    const shown: string = address.replace(PaneTab.SCHEME, "");
    return [address, address.replace(PaneTab.TRAILING_SLASH, ""), shown, shown.replace(PaneTab.TRAILING_SLASH, "")].includes(title);
  }

  public get showsPage(): boolean {
    const state = this.controller.status.state;
    return state === PaneState.Loading || state === PaneState.Loaded;
  }
}
