/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";
import { AddressRefusal } from "../enums/address-refusal.ts";
import { PaneState } from "../enums/pane-state.ts";
import { RefusalCause } from "../enums/refusal-cause.ts";
import type { RefusedRequest } from "../enums/refused-request.ts";
import type { PopupOffer } from "./popup-offer.ts";
import type { ViewEvent } from "./view-event.ts";
import type { ViewLoadFailureEvent } from "./view-load-failure-event.ts";
import type { ViewStateEvent } from "./view-state-event.ts";

export class PaneStatus {
  public static readonly empty: PaneStatus = new PaneStatus(PaneState.Empty, "", "", false, false, null, null, null, null, null, null);
  public static readonly unavailable: PaneStatus = new PaneStatus(PaneState.Unavailable, "", "", false, false, null, null, null, null, null, null);

  private static readonly NAMING_STATES: readonly PaneState[] = [PaneState.Failed, PaneState.Refused];
  private readonly replaced: PaneStatus | null;
  private readonly holdsRefusedLoad: boolean;

  public readonly state: PaneState;
  public readonly url: string;
  public readonly title: string;
  public readonly canGoBack: boolean;
  public readonly canGoForward: boolean;
  public readonly failureReason: string | null;
  public readonly refusedOrigin: string | null;
  public readonly refusedRequest: RefusedRequest | null;
  public readonly refusedTarget: string | null;
  public readonly refusedAddress: AddressRefusal | null;
  public readonly popup: PopupOffer | null;
  public readonly refusalCause: RefusalCause;

  private constructor(
    state: PaneState,
    url: string,
    title: string,
    canGoBack: boolean,
    canGoForward: boolean,
    failureReason: string | null,
    refusedOrigin: string | null,
    refusedRequest: RefusedRequest | null,
    refusedTarget: string | null,
    refusedAddress: AddressRefusal | null,
    popup: PopupOffer | null,
    replaced: PaneStatus | null = null,
    holdsRefusedLoad: boolean = false,
    refusalCause: RefusalCause = RefusalCause.Address) {
    this.state = state;
    this.url = url;
    this.title = title;
    this.canGoBack = canGoBack;
    this.canGoForward = canGoForward;
    this.failureReason = failureReason;
    this.refusedOrigin = refusedOrigin;
    this.refusedRequest = refusedRequest;
    this.refusedTarget = refusedTarget;
    this.refusedAddress = refusedAddress;
    this.popup = popup;
    this.replaced = replaced;
    this.holdsRefusedLoad = holdsRefusedLoad;
    this.refusalCause = refusalCause;
  }

  public apply(event: ViewEvent, keepsToList: boolean = true): PaneStatus {
    return event.applyTo(this, keepsToList);
  }

  // Noldova Desktop starts each new view at about:blank, titled with that address, and the window part may hear that start or not, so
  // about:blank is no address, and its title no title, whichever comes first.
  public show(state: ViewStateEvent): PaneStatus {
    const isBlank: boolean = state.address === Resources.blankPage;
    if (isBlank && this.isWaiting)
      return this;
    const address: string = isBlank ? "" : state.address;
    const title: string = isBlank && state.title === state.address ? "" : state.title;
    if (state.isLoading && this.holdsRefusedLoad && address === this.url)
      return new PaneStatus(PaneState.Refused, this.url, this.title, state.canGoBack, state.canGoForward, null, this.refusedOrigin, this.refusedRequest, this.refusedTarget, null,
        this.popup, null, false, this.refusalCause);
    if (state.isLoading)
      return new PaneStatus(PaneState.Loading, address, title, state.canGoBack, state.canGoForward, null, null, this.loadRequest(), this.loadTarget(), this.loadAddress(),
        this.loadPopup());
    // The first load ended without a page, as a stopped one, a download's or an answer without content does, so the tab is as empty as before it.
    if (this.state === PaneState.Loading && String.isNullOrEmpty(address) && !state.canGoBack)
      return new PaneStatus(PaneState.Empty, "", "", false, state.canGoForward, null, null, this.refusedRequest, this.refusedTarget, this.refusedAddress, this.popup);
    return new PaneStatus(this.state === PaneState.Loading ? PaneState.Loaded : this.state, address, title, state.canGoBack, state.canGoForward, this.failureReason,
      this.refusedOrigin, this.refusedRequest, this.refusedTarget, this.refusedAddress, this.popup, this.replaced, false, this.refusalCause);
  }

  // The end of a load that led to another address isn't the end for the person while Pages goes on there, so the tab isn't empty meanwhile.
  public passOn(): PaneStatus {
    return this.state === PaneState.Empty ? this.withState(PaneState.Loaded) : this;
  }

  // Once nobody goes on there, a tab that still has no page is empty after all.
  public settle(): PaneStatus {
    return this.state === PaneState.Loaded && String.isNullOrEmpty(this.url) && !this.canGoBack ? this.withState(PaneState.Empty) : this;
  }

  public fail(failure: ViewLoadFailureEvent): PaneStatus {
    return new PaneStatus(PaneState.Failed, failure.address, this.title, this.canGoBack, this.canGoForward, failure.description, null, this.loadRequest(), this.loadTarget(),
      this.loadAddress(), this.loadPopup());
  }

  public crash(): PaneStatus {
    return new PaneStatus(PaneState.Crashed, this.url, this.title, this.canGoBack, this.canGoForward, null, null, this.refusedRequest, this.refusedTarget, this.refusedAddress, this.popup);
  }

  // An opaque origin, such as about:srcdoc's, names nothing a person could recognize, so the refusal names the address instead.
  public refuse(origin: string, holdsRefusedLoad: boolean = false, address: string | null = null, refusalCause: RefusalCause = RefusalCause.Address): PaneStatus {
    const named: string = origin === Resources.opaqueOrigin && address !== null ? address : origin;
    return this.state === PaneState.Refused && this.refusedOrigin === named && this.refusedAddress === null && this.holdsRefusedLoad === holdsRefusedLoad
      && this.refusalCause === refusalCause
      ? this
      : new PaneStatus(PaneState.Refused, this.url, this.title, this.canGoBack, this.canGoForward, null, named, this.refusedRequest, this.refusedTarget, null, this.popup,
        null, holdsRefusedLoad, refusalCause);
  }

  // A tab that came back with an address on this computer or its network, which opens only once the person asks for it.
  public wait(url: string, title: string = ""): PaneStatus {
    return new PaneStatus(PaneState.Refused, url, title, false, false, null, new URL(url).origin, null, null, null, null, null, false, RefusalCause.Waiting);
  }

  public get isWaiting(): boolean {
    return this.state === PaneState.Refused && this.refusalCause === RefusalCause.Waiting;
  }

  // The refused address shown in the page's place, while the address and title stay those of the page before.
  public get refusedName(): string | null {
    return this.state === PaneState.Refused && !this.isWaiting && this.refusedOrigin !== Resources.opaqueOrigin ? this.refusedOrigin : null;
  }

  public navigate(): PaneStatus {
    const isLoading: boolean = this.state === PaneState.Loading;
    if (!this.holdsRefusedLoad && this.refusedRequest === null && (!isLoading || (this.refusedAddress === null && this.popup === null)))
      return this;
    return new PaneStatus(this.state, this.url, this.title, this.canGoBack, this.canGoForward, this.failureReason, this.refusedOrigin, null,
      isLoading ? null : this.addressTarget(), isLoading ? null : this.refusedAddress, isLoading ? null : this.popup, this.replaced, false, this.refusalCause);
  }

  // The notice about an address a page asked for names its origin, since no address field shows it.
  public refuseAddress(reason: AddressRefusal, origin: string | null = null): PaneStatus {
    const target: string | null = reason === AddressRefusal.LocalFromPage ? origin : null;
    if (origin !== null && PaneStatus.NAMING_STATES.includes(this.state))
      return this.state === PaneState.Refused && this.refusedOrigin === origin && this.refusedAddress === reason
        ? this
        : new PaneStatus(PaneState.Refused, this.url, this.title, this.canGoBack, this.canGoForward, null, origin, null, target, reason, this.popup, this.replaced ?? this);
    return this.refusedAddress === reason && this.addressTarget() === target
      ? this
      : new PaneStatus(this.state, this.url, this.title, this.canGoBack, this.canGoForward, this.failureReason, this.refusedOrigin, null, target, reason, this.popup,
        this.replaced, false, this.refusalCause);
  }

  public dismissRequest(): PaneStatus {
    return this.refusedRequest === null
      ? this
      : new PaneStatus(this.state, this.url, this.title, this.canGoBack, this.canGoForward, this.failureReason, this.refusedOrigin, null, this.addressTarget(),
        this.refusedAddress, this.popup, this.replaced, false, this.refusalCause);
  }

  // Once the page got a file or a folder, a line that says it didn't is no longer true.
  public takeFiles(): PaneStatus {
    return Resources.fileRequests.some(t => t === this.refusedRequest) ? this.dismissRequest() : this;
  }

  public dismissPopup(): PaneStatus {
    return this.withPopup(null);
  }

  public dismissAddress(): PaneStatus {
    if (this.replaced !== null)
      return this.replaced.dismissAddress().dismissRequest().withPopup(this.popup);
    return this.refusedAddress === null
      ? this
      : new PaneStatus(this.state, this.url, this.title, this.canGoBack, this.canGoForward, this.failureReason, this.refusedOrigin, null, null, null, this.popup,
        null, false, this.refusalCause);
  }

  public refuseRequest(request: RefusedRequest, target: string | null = null): PaneStatus {
    const base: PaneStatus = this.replaced ?? this;
    return this.refusedRequest === request && this.refusedTarget === target
      ? this
      : new PaneStatus(base.state, base.url, base.title, base.canGoBack, base.canGoForward, base.failureReason, base.refusedOrigin, request, target, null, this.popup,
        null, false, base.refusalCause);
  }

  public offerPopup(popup: PopupOffer): PaneStatus {
    return this.withPopup(popup);
  }

  private withState(state: PaneState): PaneStatus {
    return new PaneStatus(state, this.url, this.title, this.canGoBack, this.canGoForward, null, null, this.refusedRequest, this.refusedTarget, this.refusedAddress, this.popup);
  }

  private withPopup(popup: PopupOffer | null): PaneStatus {
    return this.popup === popup
      ? this
      : new PaneStatus(this.state, this.url, this.title, this.canGoBack, this.canGoForward, this.failureReason, this.refusedOrigin, this.refusedRequest, this.refusedTarget,
        this.refusedAddress, popup, this.replaced, this.holdsRefusedLoad, this.refusalCause);
  }

  private addressTarget(): string | null {
    return this.refusedAddress === AddressRefusal.LocalFromPage ? this.refusedTarget : null;
  }

  private loadRequest(): RefusedRequest | null {
    return this.state === PaneState.Loading ? this.refusedRequest : null;
  }

  private loadTarget(): string | null {
    return this.state === PaneState.Loading ? this.refusedTarget : null;
  }

  private loadAddress(): AddressRefusal | null {
    return this.state === PaneState.Loading ? this.refusedAddress : null;
  }

  private loadPopup(): PopupOffer | null {
    return this.state === PaneState.Loading ? this.popup : null;
  }
}
