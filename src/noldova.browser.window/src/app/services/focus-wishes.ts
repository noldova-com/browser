/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";

// The tabs the person opened with a search or from the closed ones, whose page takes the focus once its view shows. A key or a press since then
// that took the focus elsewhere ends that, as the person has gone on by themself. A menu that gives the focus back as it closes doesn't.
export class FocusWishes {
  private readonly waiting: Map<string, boolean> = new Map<string, boolean>();
  private readonly listener = (): void => this.noteInput();

  public constructor() {
    for (const name of Resources.personInputEvents)
      document.addEventListener(name, this.listener, true);
  }

  public add(instance: string): void {
    this.waiting.set(instance, false);
  }

  public delete(instance: string): void {
    this.waiting.delete(instance);
  }

  // Once for each tab.
  public take(instance: string, isElsewhere: boolean): boolean {
    const hasActed: boolean | undefined = this.waiting.get(instance);
    this.waiting.delete(instance);
    return !Object.isUndefined(hasActed) && !(hasActed && isElsewhere);
  }

  public close(): void {
    for (const name of Resources.personInputEvents)
      document.removeEventListener(name, this.listener, true);
    this.waiting.clear();
  }

  private noteInput(): void {
    for (const instance of this.waiting.keys())
      this.waiting.set(instance, true);
  }
}
