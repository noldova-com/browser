/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EntryAnswer } from "../enums/entry-answer.ts";

export class TypedEntry {
  private readonly answer: PromiseWithResolvers<EntryAnswer> = Promise.withResolvers<EntryAnswer>();
  private isDue: boolean = false;

  public get left(): Promise<EntryAnswer> {
    return this.answer.promise;
  }

  // Whether the load of the entry's own navigation is still to come: the pane may tell of it before Noldova Desktop answers that it started.
  public get isLoadDue(): boolean {
    return this.isDue;
  }

  public expectLoad(): void {
    this.isDue = true;
  }

  // True for the entry's own load, which leaves nothing.
  public takeLoad(): boolean {
    const isOwn: boolean = this.isDue;
    this.isDue = false;
    return isOwn;
  }

  public end(): void {
    this.answer.resolve(EntryAnswer.Left);
  }
}
