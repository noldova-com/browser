/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, input, output, type Signal } from "@angular/core";
import { BlockingState, type PageBlocking, TrackingSites } from "@noldova/browser.protocol";
import { PopoverDirective, SwitchComponent, ToolbarButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { PageBlockings } from "../../services/page-blockings.ts";

// What the shield opens: the page's site, how it loads, whether ads are blocked on it, with how many requests were, and whether cross-site tracking is stopped.
@Component({
  selector: "nol-browser-site-details",
  imports: [SwitchComponent, ToolbarButtonComponent],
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
  protected readonly detail: Signal<string> = computed(() => Resources.formatBlocking(this.blocking()));

  public readonly url = input.required<string>();
  public readonly blocking = input.required<PageBlocking | null>();
  public readonly blockingTurned = output<boolean>();
  public readonly trackingTurned = output<boolean>();
  public readonly closed = output<void>();
}
