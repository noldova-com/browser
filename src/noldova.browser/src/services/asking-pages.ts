/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DatabaseAskingStore } from "./database-asking-store.ts";

// The tabs where an earlier answer to what a page may use doesn't count: those an agent has controlled, those opened from one, and after a restore
// from a backup every tab, since what an agent did there meanwhile isn't known. A tab stays one until it's gone. The view itself tells when a page the
// person asked for ends it there, and only a view made anew, as after a restart, asks here.
export class AskingPages {
  private readonly store: DatabaseAskingStore;
  private readonly marked: Set<string>;
  private publish: () => void = () => undefined;

  public constructor(store: DatabaseAskingStore) {
    this.store = store;
    this.marked = new Set<string>(store.read());
  }

  public get instances(): readonly string[] {
    return [...this.marked];
  }

  public onChanged(publish: () => void): void {
    this.publish = publish;
  }

  public has(instance: string): boolean {
    return this.marked.has(instance);
  }

  // A mark that can't be written throws first, so no agent acts in a tab that a restart would forget.
  public note(instances: readonly string[]): void {
    const added: readonly string[] = instances.filter(t => !this.marked.has(t));
    for (const instance of added) {
      this.store.add(instance);
      this.marked.add(instance);
    }
    if (added.length > 0)
      this.publish();
  }

  // The caller has written the marks.
  public follow(instances: readonly string[]): void {
    if (instances.length === 0)
      return;
    for (const instance of instances)
      this.marked.add(instance);
    this.publish();
  }

  // A tab that opens from one of them is one too.
  public noteOpening(instance: string, opener: string): void {
    if (this.marked.has(opener))
      this.note([instance]);
  }

  public forget(instance: string): void {
    if (!this.marked.delete(instance))
      return;
    this.publish();
    this.store.remove(instance);
  }
}
