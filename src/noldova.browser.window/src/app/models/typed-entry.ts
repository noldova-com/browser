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
  private isAwaiting: boolean = false;
  private isHeard: boolean = false;

  public get left(): Promise<EntryAnswer> {
    return this.answer.promise;
  }

  // Whether a load was heard while Noldova Desktop's answer to the entry's own navigation was awaited.
  public get hasLoaded(): boolean {
    return this.isHeard;
  }

  // Until its answer, each load may be the entry's own or one of the page before, such as its refresh, so none of them leaves the entry.
  public awaitAnswer(): void {
    this.isAwaiting = true;
  }

  public noteLoad(): boolean {
    this.isHeard ||= this.isAwaiting;
    return this.isAwaiting;
  }

  public end(): void {
    this.answer.resolve(EntryAnswer.Left);
  }
}
