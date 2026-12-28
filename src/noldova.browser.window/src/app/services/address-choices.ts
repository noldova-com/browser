/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";
import type { ChosenAddress } from "../models/chosen-address.ts";
import type { PageLead } from "../models/page-lead.ts";
import { StartedLoad } from "../models/started-load.ts";

// Who chose the address on this computer or its network that a tab shows, the person or a page. The person's choice holds while the tab stays on
// the origin they opened, but not for an address there that a page chose, which stays the page's until the person opens that very address.
export class AddressChoices {
  // As many as a tab's history holds.
  private static readonly KEPT: number = 50;

  private readonly isLocal: (address: string) => boolean;
  // Whether a page chose each address the tab showed, the latest last.
  private readonly known: Map<string, boolean> = new Map<string, boolean>();
  private shown: string = "";
  private isShownLed: boolean = true;
  private shownLead: PageLead | null = null;
  // The address that is to open, until it shows or its load ended without it.
  private opening: ChosenAddress | null = null;
  private loading: StartedLoad | null = null;
  // The load the present one replaced. Its page may still show after that one started, which says nothing of where the present one leads.
  private replaced: StartedLoad | null = null;
  // Whether the tab goes back or forward, which may lead to an address from before a restart, whose choice nobody knows anymore.
  private isStepping: boolean = false;

  public constructor(isLocal: (address: string) => boolean) {
    this.isLocal = isLocal;
  }

  public get isLed(): boolean {
    return this.isShownLed;
  }

  // What led the tab to the address it shows, while it is still that address.
  public get lead(): PageLead | null {
    return this.shownLead;
  }

  public open(address: ChosenAddress | null): void {
    this.opening = address;
    this.isStepping = false;
  }

  public start(url: string, address: ChosenAddress | null): void {
    this.open(address);
    this.replaced = this.loading;
    this.loading = new StartedLoad(url, address);
  }

  public step(): void {
    this.open(null);
    this.isStepping = true;
  }

  public answerStep(isStarted: boolean): void {
    this.isStepping &&= isStarted;
  }

  public answer(address: ChosenAddress | null, isStarted: boolean): void {
    if (address === null || this.opening !== address)
      return;
    if (isStarted)
      address.isAnswered = true;
    else
      this.opening = null;
  }

  // The view's own start at about:blank is no address the tab went on to.
  public show(address: string, isLoading: boolean): void {
    if (address === this.opening?.address)
      this.showOpened(this.opening);
    else if (address !== this.shown && address !== Resources.blankPage) {
      if (address === this.replaced?.address)
        this.showReplaced(address, this.replaced.choice);
      else
        this.showOther(address);
    }
    if (!isLoading && this.opening?.isAnswered === true)
      this.opening = null;
  }

  // A redirect chose its address, not the person, so a page left there by a refused one isn't brought back as theirs.
  public refuseRedirect(): void {
    this.isShownLed = true;
    this.opening = null;
  }

  private showOpened(opened: ChosenAddress): void {
    this.opening = null;
    this.forgetLoads();
    this.set(opened.address, opened.isLed, opened.lead);
  }

  // The opened address is still to come.
  private showReplaced(address: string, choice: ChosenAddress | null): void {
    this.replaced = null;
    this.set(address, choice?.isLed ?? true, choice?.lead ?? null);
  }

  private forgetLoads(): void {
    this.loading = null;
    this.replaced = null;
  }

  // The tab went on by itself or in its history: an address a site leads to on another origin is a page's choice, whoever chose it before.
  private showOther(address: string): void {
    const origin: string | null = AddressChoices.originOf(address);
    const shownOrigin: string | null = AddressChoices.originOf(this.shown);
    let isLed: boolean = true;
    this.forgetLoads();
    if (this.opening !== null && origin === this.opening.origin)
      isLed = this.opening.isLed || this.known.get(address) === true;
    else {
      if (origin === shownOrigin)
        isLed = this.known.get(address) ?? (this.isStepping || this.isShownLed);
      // The tab went past the opened address, or its load started and led here instead.
      if (this.opening?.isAnswered === true || shownOrigin === this.opening?.origin)
        this.opening = null;
    }
    this.set(address, isLed, null);
  }

  private set(address: string, isLed: boolean, lead: PageLead | null): void {
    this.shown = address;
    this.isShownLed = isLed;
    this.shownLead = lead;
    this.isStepping = false;
    if (this.isLocal(address))
      this.keep();
  }

  private keep(): void {
    this.known.delete(this.shown);
    this.known.set(this.shown, this.isShownLed);
    const [oldest] = this.known.keys();
    if (this.known.size > AddressChoices.KEPT && !Object.isUndefined(oldest))
      this.known.delete(oldest);
  }

  private static originOf(address: string): string | null {
    return URL.parse(address)?.origin ?? null;
  }
}
