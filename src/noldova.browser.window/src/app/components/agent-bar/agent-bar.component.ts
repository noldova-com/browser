/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, computed, effect, inject, input, output } from "@angular/core";
import { type PageActivity, PageActivityState, type PageShare } from "@noldova/browser.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonSize, ButtonVariant } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";

@Component({
  selector: "nol-browser-agent-bar",
  imports: [ButtonComponent],
  templateUrl: "./agent-bar.component.html",
  styleUrl: "./agent-bar.component.css",
  host: {
    "class": "nol-browser-agent-bar"
  }
})
// The teammate's bar over a page: while an agent acts on it, with Take over and Stop teammate, and while the person shares the tab with one,
// with Stop sharing, and Take over for as long as the tab keeps to the workspace's sites because of the teammate, also once its session ended.
export class AgentBarComponent {
  private readonly announcer: Announcer = inject(Announcer);
  private readonly message: Signal<string> = computed(() => this.isIdle()
    ? Resources.formatSharedMessage(this.name(), this.site())
    : Resources.formatAgentMessage(this.name(), this.phrase()));

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly name: Signal<string> = computed(() => {
    const activity: PageActivity | null = this.activity();
    const share: Pick<PageShare, "agentName"> | null = this.share();
    if (this.isIdle() && !Object.isNull(share))
      return Resources.formatSharedName(share.agentName);
    return Resources.formatAgentName(Object.isNull(activity) ? "" : activity.agentName);
  });
  // A shared tab where no call runs shows the share rather than the agent.
  protected readonly isIdle: Signal<boolean> = computed(() => {
    const activity: PageActivity | null = this.activity();
    return !Object.isNull(this.share()) && (Object.isNull(activity) || activity.state === PageActivityState.Idle);
  });
  protected readonly isActing: Signal<boolean> = computed(() => {
    const activity: PageActivity | null = this.activity();
    return !this.isIdle() && !Object.isNull(activity) && activity.state !== PageActivityState.Asking;
  });
  protected readonly canTakeOver: Signal<boolean> = computed(() => this.isActing() || (this.isIdle() && this.isHeld()));
  protected readonly isShared: Signal<boolean> = computed(() => !Object.isNull(this.share()));
  protected readonly phrase: Signal<string> = computed(() => this.isActing() ? Resources.agentActing : Resources.agentAsking);

  public readonly activity = input<PageActivity | null>(null);
  public readonly share = input<Pick<PageShare, "agentName"> | null>(null);
  // Whether the shared tab keeps to the workspace's sites because the agent acted there.
  public readonly isHeld = input<boolean>(false);
  // The host of the shared tab's site while the person lets the agent use it, or null.
  public readonly site = input<string | null>(null);
  public readonly tookOver = output<void>();
  public readonly stopped = output<void>();
  public readonly sharingStopped = output<void>();

  public constructor() {
    effect(() => this.announcer.announce(this.message(), AnnouncementPoliteness.Polite));
  }
}
