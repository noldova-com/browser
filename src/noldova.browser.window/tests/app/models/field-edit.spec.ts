/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { FieldEdit } from "../../../src/app/models/field-edit.ts";

describe("FieldEdit", () => {
  function fieldWith(value: string, caret: number): HTMLInputElement {
    const field: HTMLInputElement = document.createElement("input");
    field.value = value;
    field.setSelectionRange(caret, caret);
    return field;
  }

  function factsOf(edit: FieldEdit): unknown[] {
    return [edit.value, edit.input, edit.data, edit.isComposing, edit.isAtEnd, edit.isTyping, edit.isDeletion];
  }

  it("tells what the person typed, and whether at the end", () => {
    const typed: InputEvent = new InputEvent("input", { inputType: "insertText", data: "t" });

    expect(factsOf(FieldEdit.of(fieldWith("rust", 4), typed))).toEqual(["rust", "insertText", "t", false, true, true, false]);
    expect(factsOf(FieldEdit.of(fieldWith("rust", 2), new InputEvent("input", { inputType: "deleteContentBackward" })))).toEqual(["rust", "deleteContentBackward", null, false, false, false, true]);
  });

  it("takes a change that doesn't say how it was made, as a password manager or another tool sends it, for neither typing nor a deletion", () => {
    expect(factsOf(FieldEdit.of(fieldWith("rust", 4), new Event("input")))).toEqual(["rust", "", null, false, true, false, false]);
  });
});
