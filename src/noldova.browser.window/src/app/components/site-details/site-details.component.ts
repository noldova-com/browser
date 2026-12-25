/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, effect, input, output, signal, type Signal, type WritableSignal } from "@angular/core";
import { BlockingState, type PageBlocking, TrackingSites } from "@noldova/browser.protocol";
import { WebViewPermissionSetting } from "@noldova/desktop.protocol";
import { PopoverDirective, SelectComponent, SwitchComponent, ToolbarButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { SiteDetail } from "../../models/site-detail.ts";
import { PageBlockings } from "../../services/page-blockings.ts";

// What the shield opens: the page's site, how it loads, whether ads are blocked on it, with how many requests were, whether cross-site
// tracking is stopped, and what its pages may use.
@Component({
  selector: "nol-browser-site-details",
  imports: [SelectComponent, SwitchComponent, ToolbarButtonComponent],
  templateUrl: "./site-details.component.html",
  styleUrl: "./site-details.component.css",
  hostDirectives: [{ directive: PopoverDirective, inputs: ["label"] }],
  host: { "class": "nol-browser-site-details" }
})
export class SiteDetailsComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly site: Signal<string | null> = computed(() => PageBlockings.siteOf(this.url()));
  protected readonly scheme: Signal<string> = computed(() => this.url().startsWith(Resources.secureScheme) ? Resources.httpsAddress : Resources.httpAddress);
  protected readonly isBlocking: Signal<boolean> = computed(() => this.blocking()?.state !== BlockingState.SiteOff);
  protected readonly hasBlocking: Signal<boolean> = computed(() => this.blocking()?.state !== BlockingState.Off);
  protected readonly hasTrackingChoice: Signal<boolean> = computed(() => (this.blocking()?.tracking ?? BlockingState.Off) !== BlockingState.Off);
  // A page loaded before Settings turned the protection off everywhere still has it, so the section stays until the page loads again.
  protected readonly hasTracking: Signal<boolean> = computed(() => this.hasTrackingChoice() || this.blocking()?.isTrackingPending === true);
  protected readonly isTrackingStopped: Signal<boolean> = computed(() => this.blocking()?.tracking === BlockingState.On);
  protected readonly canTurnTrackingOff: Signal<boolean> = computed(() => TrackingSites.canHold(this.url()));
  protected readonly trackingDetail: Signal<string> = computed(() => Resources.formatTracking(this.blocking(), this.canTurnTrackingOff()));
  protected readonly hosts: Signal<string> = computed(() => Resources.formatBlockedHosts(this.blocking()?.hosts ?? []));
  private readonly details: WritableSignal<readonly SiteDetail[]> = signal([]);
  // Another site's rows go at once, before its own are read.
  protected readonly permissions: Signal<readonly SiteDetail[]> = computed(() => this.details().filter(t => t.origin === URL.parse(this.url())?.origin));
  protected readonly detail: Signal<string> = computed(() => Resources.formatBlocking(this.blocking()));

  public readonly url = input.required<string>();
  public readonly blocking = input.required<PageBlocking | null>();
  public readonly blockingTurned = output<boolean>();
  public readonly trackingTurned = output<boolean>();
  // Reads what the person chose for the site, one for each permission; none for a page that can't ask.
  public readonly readPermissions = input<() => Promise<readonly SiteDetail[]>>(() => Promise.resolve([]));
  // Keeps a choice and answers once the rows can be read again.
  public readonly choosePermission = input<(detail: SiteDetail) => Promise<void>>(() => Promise.resolve());
  // Whether an agent acts in the tab, which changes nothing here then.
  public readonly isHeld = input<boolean>(false);
  public readonly keepsAsking = input<boolean>(false);
  public readonly closed = output<void>();
  public readonly failed = output<unknown>();

  public constructor() {
    effect(() => void this.readAsync());
  }

  protected choose({ origin, permission }: SiteDetail, value: string): void {
    const setting: WebViewPermissionSetting | undefined = Object.values(WebViewPermissionSetting).find(t => t === value);
    if (!Object.isUndefined(setting))
      this.choosePermission()(new SiteDetail(origin, permission, setting)).then(() => this.readAsync(), (error: unknown) => this.failed.emit(error));
  }

  private async readAsync(): Promise<void> {
    const url: string = this.url();
    try {
      const details: readonly SiteDetail[] = await this.readPermissions()();
      if (url === this.url())
        this.details.set(details);
    }
    catch (error) {
      this.failed.emit(error);
    }
  }
}
