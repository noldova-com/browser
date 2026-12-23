/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";

// One change of the address field, as its input event tells it.
export class FieldEdit {
  public readonly value: string;
  public readonly input: string;
  public readonly data: string | null;
  public readonly isComposing: boolean;
  public readonly isAtEnd: boolean;

  public constructor(value: string, input: string, data: string | null, isComposing: boolean, isAtEnd: boolean) {
    this.value = value;
    this.input = input;
    this.data = data;
    this.isComposing = isComposing;
    this.isAtEnd = isAtEnd;
  }

  public static of(field: HTMLInputElement, event: Event): FieldEdit {
    const input: InputEvent | null = event instanceof InputEvent ? event : null;
    return new FieldEdit(field.value, input?.inputType ?? "", input?.data ?? null, input?.isComposing ?? false, field.selectionStart === field.value.length);
  }

  public get isDeletion(): boolean {
    return this.input.startsWith(Resources.deletedInput);
  }

  public get isTyping(): boolean {
    return Resources.typedInputs.includes(this.input);
  }
}
