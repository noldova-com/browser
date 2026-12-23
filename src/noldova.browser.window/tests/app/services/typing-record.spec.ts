/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { FieldEdit } from "../../../src/app/models/field-edit.ts";
import { TypingRecord } from "../../../src/app/services/typing-record.ts";

function edit(value: string, input: string, data: string | null = null): FieldEdit {
  return new FieldEdit(value, input, data, false, true);
}

describe("TypingRecord", () => {
  it("counts text as typed once it takes the place of all the field held, and as long as the person types or deletes", () => {
    const record: TypingRecord = new TypingRecord();
    const typed: boolean[] = [record.isTyped];

    for (const next of [edit("https://one.example/r", "insertText", "r"), edit("r", "insertText", "r"), edit("ru", "insertText", "u"), edit("r", "deleteContentBackward"),
      edit("\u30eb", "insertCompositionText", "\u30eb")]) {
      record.note(next, null);
      typed.push(record.isTyped);
    }

    expect(typed).toEqual([false, false, true, true, true, true]);
  });

  it.each(["insertFromPaste", "insertFromDrop", "historyUndo", "historyRedo", "insertReplacementText", "insertFromYank", ""])(
    "stops counting text as typed after %j, until the field is empty",
    (input: string) => {
      const record: TypingRecord = new TypingRecord();
      record.note(edit("r", "insertText", "r"), null);

      record.note(edit("rust", input, "ust"), null);
      const isPasted: boolean = record.isTyped;
      record.note(edit("rusts", "insertText", "s"), null);
      const isTypedOn: boolean = record.isTyped;
      record.note(edit("", "deleteContentBackward"), null);

      expect([isPasted, isTypedOn, record.isTyped]).toEqual([false, false, true]);
    });

  it("counts a key or a deletion that takes the completed part away, and not one that keeps it", () => {
    const over: TypingRecord = new TypingRecord();
    over.note(edit("g", "insertText", "g"), null);
    over.note(edit("gi", "insertText", "i"), "g");
    const isTypedOver: boolean = over.isTyped;
    over.note(edit("gi", "deleteContentBackward"), "gi");
    const isDeleted: boolean = over.isTyped;
    over.note(edit("github.coms", "insertText", "s"), "gi");

    expect([isTypedOver, isDeleted, over.isTyped]).toEqual([true, true, false]);
  });

  it("forgets what was typed", () => {
    const record: TypingRecord = new TypingRecord();
    record.note(edit("r", "insertText", "r"), null);

    record.forget();

    expect(record.isTyped).toBe(false);
  });
});
