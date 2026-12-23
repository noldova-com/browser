/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";
import type { FieldEdit } from "../models/field-edit.ts";

// Whether everything in the address field came from the person's typing. Pasted, dropped, restored or completed text, and the page's own
// address, isn't theirs to send, until they empty the field or type over all of it.
export class TypingRecord {
  private isTypedValue: boolean = false;

  public get isTyped(): boolean {
    return this.isTypedValue;
  }

  // `before` is what the person had typed when the field showed a completed address after it, which their next key takes the place of.
  public note(edit: FieldEdit, before: string | null): void {
    const isInserted: boolean = Resources.typedInputs.includes(edit.input);
    if (String.isNullOrEmpty(edit.value) || isInserted && edit.data === edit.value)
      this.isTypedValue = true;
    else if (!isInserted && !edit.isDeletion || !Object.isNull(before) && edit.value !== `${before}${edit.data ?? ""}`)
      this.isTypedValue = false;
  }

  public forget(): void {
    this.isTypedValue = false;
  }
}
