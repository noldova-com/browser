/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ListedPages, type TypedAddressAllowed, type TypedAddressAnswer, TypedAddressAnswerKind, TypedAddressLeft, type TypedAddressRefused, type TypedAddressRequest,
  type TypedRedirectRequest } from "@noldova/browser.protocol";
import type { WebViewInfo } from "@noldova/desktop.protocol";
import type { IRuntimeWebViews } from "@noldova/desktop.runtime";

import { AddressRefusedException } from "../exceptions/address-refused.exception.ts";
import { TypedRedirectAfterAgentException } from "../exceptions/typed-redirect-after-agent.exception.ts";
import { TypedRedirectPageNotOpenException } from "../exceptions/typed-redirect-page-not-open.exception.ts";
import { Resources } from "../resources.ts";
import type { DatabaseHoldStore } from "./database-hold-store.ts";
import type { DatabaseOriginStore } from "./database-origin-store.ts";
import { DownloadPermits } from "./download-permits.ts";
import { TypedAddressPolicy } from "./typed-address-policy.ts";

export class WorkspaceOrigins {
  private readonly views: IRuntimeWebViews;
  private readonly store: DatabaseOriginStore;
  private readonly holds: DatabaseHoldStore;
  private readonly downloads: DownloadPermits;
  private settingsOrigins: readonly string[];
  private readonly kept: Map<string, Promise<ReadonlySet<string>>> = new Map<string, Promise<ReadonlySet<string>>>();
  private readonly turns: Map<string, Promise<void>> = new Map<string, Promise<void>>();
  private readonly passing: Map<string, ReadonlySet<string>> = new Map<string, ReadonlySet<string>>();
  // Each page whose redirects an agent's call stopped, with the number of that stop, counted across the pages.
  private readonly stopped: Map<string, number> = new Map<string, number>();
  private stops: number = 0;
  // The person's shared tabs an agent acted on, from before its first action until the person has the tab back, which may open only the
  // workspace's sites. Each tab a restart of the runtime part found marked is one too, also one that had been opened from such a tab.
  private readonly acting: Set<string>;
  // Each page opened from such a tab, or from one of its pages, with those of these tabs it came from.
  private readonly openedFrom: Map<string, Set<string>> = new Map<string, Set<string>>();
  // The pages the person has back whose views Noldova Desktop hasn't opened yet. They count as listed until then, so the window neither says
  // that such a page opens any website nor goes there too early.
  private readonly opening: Set<ListedPages> = new Set<ListedPages>();

  // How often an agent began an action in a page, or a page opened from one an agent acts in, and that count at the person's last own step there.
  private readonly holdCounts: Map<string, number> = new Map<string, number>();
  private readonly resumedCounts: Map<string, number> = new Map<string, number>();

  // After the module's database was restored from a backup, what an agent did in a tab since then isn't known. So only the tabs here open any
  // website: those opened since, and those the person went on in. Null without a restore.
  private readonly known: Set<string> | null;

  private publish: (listed: ListedPages) => void = () => undefined;

  public constructor(views: IRuntimeWebViews, store: DatabaseOriginStore, holds: DatabaseHoldStore, settingsOrigins: readonly string[], isRestored: boolean = false) {
    this.views = views;
    this.store = store;
    this.holds = holds;
    this.downloads = new DownloadPermits(views);
    this.acting = new Set<string>(holds.read());
    this.settingsOrigins = settingsOrigins;
    this.known = isRestored ? new Set<string>() : null;
  }

  // The person's tabs that may open only the workspace's sites because of an agent.
  public get listed(): ListedPages {
    const opening: readonly ListedPages[] = [...this.opening];
    return new ListedPages([...new Set<string>([...this.acting, ...opening.flatMap(t => t.held)])],
      [...new Set<string>([...this.openedFrom.keys(), ...opening.flatMap(t => t.opened)])], []);
  }

  public onListed(publish: (listed: ListedPages) => void): void {
    this.publish = publish;
  }

  // An address that doesn't join is judged as any other, and the person's tab goes there all the same. One on this computer or its network that
  // the person opened themself in a tab of their own never joins, since Noldova Desktop opens it for that load alone.
  public async allowTypedAsync(request: TypedAddressRequest, isLeft: () => boolean = () => false, joins: boolean = true): Promise<TypedAddressAnswer> {
    const opensLocal: boolean = request.opensLocal && request.profileKey === Resources.linkProfile;
    const answer: TypedAddressAllowed | TypedAddressRefused = TypedAddressPolicy.judge(request.url, this.settingsOrigins, opensLocal);
    if (answer.kind === TypedAddressAnswerKind.Refused)
      return answer;
    const stopsBefore: number = this.stops;
    return this.inTurnAsync(request.profileKey, async () => {
      const origins: ReadonlySet<string> = await this.readAsync(request.profileKey);
      if (isLeft())
        return new TypedAddressLeft();
      // The settings may have changed while the address waited for its turn, so a local origin they no longer name is refused, never kept.
      const judged: TypedAddressAllowed | TypedAddressRefused = TypedAddressPolicy.judge(request.url, this.settingsOrigins, opensLocal);
      if (judged.kind === TypedAddressAnswerKind.Refused)
        return judged;
      const mayJoin: boolean = joins && this.judge(request.url).kind === TypedAddressAnswerKind.Allowed;
      if (mayJoin && !origins.has(judged.origin) && !this.settingsOrigins.includes(judged.origin)) {
        const next: ReadonlySet<string> = new Set([...origins, judged.origin]);
        await this.store.writeAsync(request.profileKey, [...next]);
        this.kept.set(request.profileKey, Promise.resolve(next));
      }
      // A kept address the person typed in a page starts a typed load there, whose redirects pass again until an agent's call starts on it;
      // one left or refused starts none, so the mark stays, and so does a mark of a call that started after the person typed.
      if (!Object.isNull(request.instance))
        for (const view of this.viewsOf(request.instance)) {
          const stop: number | undefined = this.stopped.get(view.id);
          if (!Object.isUndefined(stop) && stop <= stopsBefore)
            this.stopped.delete(view.id);
        }
      await this.applyToWorkspaceAsync(request.profileKey);
      return judged;
    });
  }

  public async passTypedAsync(request: TypedRedirectRequest): Promise<TypedAddressAnswer> {
    const answer: TypedAddressAllowed | TypedAddressRefused = TypedAddressPolicy.judge(request.url, this.settingsOrigins);
    if (answer.kind === TypedAddressAnswerKind.Refused)
      return answer;
    const view: WebViewInfo | undefined = this.viewsOf(request.instance).find(t => t.profileKey === request.profileKey);
    if (Object.isUndefined(view))
      throw new TypedRedirectPageNotOpenException(request.instance, request.profileKey);
    if (this.stopped.has(view.id))
      throw new TypedRedirectAfterAgentException(request.instance);
    this.passing.set(view.id, new Set([...this.passing.get(view.id) ?? [], answer.origin]));
    return this.inTurnAsync(request.profileKey, async () => {
      await this.setAsync(view.id, request.profileKey);
      return answer;
    });
  }

  // A single approved navigation can pass in this view only. It never enters the workspace store.
  public async passSharedAsync(viewId: string, profileKey: string, url: string): Promise<void> {
    await this.inTurnAsync(profileKey, async () => {
      const answer = this.judge(url);
      if (answer.kind === TypedAddressAnswerKind.Refused)
        throw new AddressRefusedException(answer.reason);
      this.passing.set(viewId, new Set([answer.origin]));
      await this.setAsync(viewId, profileKey);
    });
  }

  // Closes the person's tab to every site outside the list and to downloads, and settles once Noldova Desktop did, which also stops an open load still going.
  // A failure there leaves it closed as far as this part knows, so a later change can't open it before its release. The mark that outlives a
  // restart comes first, so an agent never acts in a tab that a restart would open.
  public async holdAsync(instance: string, viewId: string, profileKey: string): Promise<void> {
    this.countHold(instance);
    if (!this.acting.has(instance)) {
      this.holds.add(instance);
      this.acting.add(instance);
      this.publish(this.listed);
    }
    await this.applyAsync(viewId, profileKey);
  }

  // The person has the tab back, so it and the pages opened from it open any website again, but for a page that also came
  // from another tab still held.
  public async releaseAsync(instance: string): Promise<void> {
    this.known?.add(instance);
    if (!this.acting.delete(instance))
      return;
    const freed: string[] = [];
    for (const [page, holders] of this.openedFrom)
      if (holders.delete(instance)) {
        freed.push(page);
        if (holders.size === 0)
          this.openedFrom.delete(page);
      }
    await this.openAsync(new ListedPages([instance], freed, []));
  }

  // The window names the tabs it has open. After a restore, one that isn't known counts as one an agent acted in, as those with a record do.
  // Returns the views of those, which need their origins again.
  public meetTabs(instances: readonly string[]): readonly WebViewInfo[] {
    if (Object.isNull(this.known))
      return [];
    const unknown: readonly string[] = instances.filter(t => !this.known?.has(t) && !this.acting.has(t) && this.viewsOf(t).every(u => u.profileKey === Resources.linkProfile));
    if (unknown.length === 0)
      return [];
    for (const instance of unknown) {
      this.holds.add(instance);
      this.acting.add(instance);
    }
    this.publish(this.listed);
    return unknown.flatMap(t => this.viewsOf(t));
  }

  // The held tabs that keep a page to the list: itself, or those it came from.
  public holdersOf(instance: string): readonly string[] {
    return [...this.acting.has(instance) ? [instance] : [], ...this.openedFrom.get(instance) ?? []];
  }

  // Whether the person's tab opens only the workspace's sites, also one a restored database says nothing about.
  public keepsToList(instance: string): boolean {
    return this.holdersOf(instance).length > 0 || this.known?.has(instance) === false;
  }

  // A closed tab that kept to the workspace's sites comes back with a mark of its own, since those it was opened from may be gone. The caller has written the marks.
  public followHeld(instances: readonly string[]): void {
    if (instances.length === 0)
      return;
    for (const instance of instances) {
      this.countHold(instance);
      this.acting.add(instance);
    }
    this.publish(this.listed);
  }

  // The person goes on in a page themself, so it opens any website again, whichever tab it came from. The other pages from there stay as they are.
  // A page that is already opening settles once it is open.
  public async resumeAsync(instance: string): Promise<void> {
    this.known?.add(instance);
    this.resumedCounts.set(instance, this.holdCountOf(instance));
    const wasOpened: boolean = this.openedFrom.delete(instance);
    if (this.acting.has(instance))
      return this.releaseAsync(instance);
    if (wasOpened)
      await this.openAsync(new ListedPages([], [instance], []));
    else if ([...this.opening].some(t => t.held.includes(instance) || t.opened.includes(instance)))
      await this.readyAsync(instance);
  }

  // The page is gone for good. Those opened from it stay on the list until the person goes on in them.
  public forgetPage(instance: string): void {
    this.holdCounts.delete(instance);
    this.resumedCounts.delete(instance);
    this.known?.delete(instance);
    const wasActing: boolean = this.acting.delete(instance);
    if (!this.openedFrom.delete(instance) && !wasActing)
      return;
    this.publish(this.listed);
    this.holds.remove([instance]);
  }

  // A page that opens from a tab an agent acts on stays on the list as long as that tab does, so no agent's click opens another site there.
  // Returns whether it does.
  public noteOpening(instance: string, opener: string): boolean {
    const holders: Set<string> = new Set<string>(this.openedFrom.get(opener));
    if (this.acting.has(opener))
      holders.add(opener);
    if (holders.size === 0)
      return false;
    this.countHold(instance);
    this.known?.add(instance);
    this.holds.add(instance);
    this.openedFrom.set(instance, holders);
    this.publish(this.listed);
    return true;
  }

  // Whether the page is a tab of the person's own that opens any website, which no agent acts in.
  public isOpenPage(instance: string): boolean {
    return this.viewsOf(instance).some(t => this.isOpen(t.id, t.profileKey));
  }

  // Rises each time an agent begins an action in the page, so two moments with the same count have none between them.
  public holdCountOf(instance: string): number {
    return this.holdCounts.get(instance) ?? 0;
  }

  // Whether the person's own step in the page came after everything an agent did there.
  public isResumed(instance: string): boolean {
    return this.resumedCounts.get(instance) === this.holdCountOf(instance);
  }

  public async readHostsAsync(profileKey: string): Promise<readonly string[]> {
    return [...new Set([...await this.readAsync(profileKey)].map(t => new URL(t).host))];
  }

  // The sites the address field can complete, since it writes a name without scheme and port.
  public async readSecureHostsAsync(profileKey: string): Promise<readonly string[]> {
    return [...await this.readAsync(profileKey)].map(t => new URL(t)).filter(t => t.protocol === Resources.secureScheme && String.isNullOrEmpty(t.port)).map(t => t.host);
  }

  public isPassing(viewId: string): boolean {
    return this.passing.has(viewId);
  }

  public async endPassingAsync(instance: string): Promise<void> {
    await Promise.all(this.viewsOf(instance).map(t => {
      this.stopped.delete(t.id);
      return this.endViewPassingAsync(t.id, t.profileKey);
    }));
  }

  public stopRedirects(viewId: string): void {
    this.stops += 1;
    this.stopped.set(viewId, this.stops);
  }

  public stopPassingAsync(viewId: string, profileKey: string): Promise<void> {
    this.stopRedirects(viewId);
    if (!this.passing.has(viewId))
      return Promise.resolve();
    return this.endViewPassingAsync(viewId, profileKey);
  }

  public meetView(viewId: string): void {
    this.downloads.meet(viewId);
  }

  public forgetView(viewId: string): void {
    this.downloads.forget(viewId);
    this.passing.delete(viewId);
    this.stopped.delete(viewId);
  }

  public judge(url: string): TypedAddressAllowed | TypedAddressRefused {
    return TypedAddressPolicy.judge(url, this.settingsOrigins);
  }

  public async isAllowedAsync(profileKey: string, origin: string): Promise<boolean> {
    return (await this.originsOfAsync(profileKey)).includes(origin);
  }

  // Whether the view may open the origin, as one of the workspace's sites or one that passes in this view alone.
  public async opensAsync(viewId: string, profileKey: string, origin: string): Promise<boolean> {
    return (await this.originsOfViewAsync(viewId, profileKey)).includes(origin);
  }

  public async changeSettingsAsync(settingsOrigins: readonly string[]): Promise<void> {
    this.settingsOrigins = settingsOrigins;
    const workspaces: ReadonlySet<string> = new Set(this.views.list().map(t => t.profileKey));
    await Promise.all([...workspaces].map(t => this.inTurnAsync(t, async () => this.applyToWorkspaceAsync(t))));
  }

  // The window asks for this before a tab's first address, so the tab is one it opens now.
  public async readyAsync(instance: string): Promise<boolean> {
    this.known?.add(instance);
    const views: readonly WebViewInfo[] = this.viewsOf(instance);
    await Promise.all(views.map(t => this.applyAsync(t.id, t.profileKey)));
    return views.length > 0;
  }

  public applyAsync(viewId: string, profileKey: string): Promise<void> {
    return this.inTurnAsync(profileKey, () => this.setAsync(viewId, profileKey));
  }

  // Gives the pages' views their origins again, and drops the marks of those that keep to the list no longer. When a mark can't be dropped, the
  // page opens all the same, and only a restart brings its list back. The window hears of it once every view has its
  // origins or failed, so one that closed meanwhile takes no other page off the list too early.
  private async openAsync(pages: ListedPages): Promise<void> {
    const instances: readonly string[] = [...new Set<string>([...pages.held, ...pages.opened])];
    this.opening.add(pages);
    const applying: Promise<PromiseSettledResult<void>[]> = Promise.allSettled(instances.flatMap(t => this.viewsOf(t)).map(t => this.applyAsync(t.id, t.profileKey)));
    try {
      this.holds.remove(instances.filter(t => this.holdersOf(t).length === 0));
    }
    finally {
      await applying;
      this.opening.delete(pages);
      this.publish(this.listed);
    }
    const failed: PromiseRejectedResult | undefined = (await applying).find((t): t is PromiseRejectedResult => t.status === "rejected");
    if (!Object.isUndefined(failed))
      throw failed.reason;
  }

  private countHold(instance: string): void {
    this.holdCounts.set(instance, this.holdCountOf(instance) + 1);
  }

  private async applyToWorkspaceAsync(profileKey: string): Promise<void> {
    const views: readonly WebViewInfo[] = this.views.list().filter(t => t.profileKey === profileKey);
    await Promise.all(views.map(t => this.setAsync(t.id, profileKey)));
  }

  // Runs in the workspace's turn. Whether the view is open to any website is read as each call is sent, so a hold that came meanwhile counts.
  // Only the person's own workspace has tabs that may download files.
  private async setAsync(viewId: string, profileKey: string): Promise<void> {
    const origins: readonly string[] = await this.originsOfViewAsync(viewId, profileKey);
    if (profileKey === Resources.linkProfile)
      await this.downloads.applyAsync(viewId, this.isOpen(viewId, profileKey));
    await this.views.setAllowedOriginsAsync(viewId, origins, this.isOpen(viewId, profileKey));
  }

  // Only a tab of the person's own workspace opens any website, and only while no agent acts on it or on the tab it came from.
  private isOpen(viewId: string, profileKey: string): boolean {
    if (profileKey !== Resources.linkProfile)
      return false;
    const instance: string | null = this.views.list().find(t => t.id === viewId)?.pane.instance ?? null;
    return !Object.isNull(instance) && !this.acting.has(instance) && !this.openedFrom.has(instance) && (Object.isNull(this.known) || this.known.has(instance));
  }

  private async originsOfAsync(profileKey: string): Promise<readonly string[]> {
    return [...new Set([...this.settingsOrigins, ...await this.readAsync(profileKey)])];
  }

  private async originsOfViewAsync(viewId: string, profileKey: string): Promise<readonly string[]> {
    return [...new Set([...await this.originsOfAsync(profileKey), ...this.passing.get(viewId) ?? []])];
  }

  private endViewPassingAsync(viewId: string, profileKey: string): Promise<void> {
    return this.passing.delete(viewId) ? this.applyAsync(viewId, profileKey) : Promise.resolve();
  }

  private viewsOf(instance: string): readonly WebViewInfo[] {
    return this.views.list().filter(t => t.pane.name.text === Resources.pageDocument && t.pane.instance === instance);
  }

  private inTurnAsync<T>(profileKey: string, work: () => Promise<T>): Promise<T> {
    const result: Promise<T> = (this.turns.get(profileKey) ?? Promise.resolve()).then(work);
    this.turns.set(profileKey, result.then(() => undefined, () => undefined));
    return result;
  }

  private readAsync(profileKey: string): Promise<ReadonlySet<string>> {
    let origins: Promise<ReadonlySet<string>> | undefined = this.kept.get(profileKey);
    if (Object.isUndefined(origins)) {
      origins = this.store.readAsync(profileKey).then(t => new Set(t), error => {
        this.kept.delete(profileKey);
        throw error;
      });
      this.kept.set(profileKey, origins);
    }
    return origins;
  }
}
