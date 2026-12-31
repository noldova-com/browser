/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { CompletionMatch } from "@noldova/ui.components.angular";
import { expect, it } from "vitest";

import { TextPartsComponent } from "../../../../src/app/components/text-parts/text-parts.component.ts";

it("shows a name as it is, with only the letters that match in bold", async () => {
  const fixture: ComponentFixture<TextPartsComponent> = TestBed.createComponent(TextPartsComponent);
  const host = fixture.nativeElement as HTMLElement;
  fixture.componentRef.setInput("text", "Old wood shelf");
  fixture.autoDetectChanges();
  const seen: unknown[] = [];
  for (const match of [null, new CompletionMatch(4, 4), new CompletionMatch(0, 3), new CompletionMatch(9, 5)]) {
    fixture.componentRef.setInput("match", match);
    await fixture.whenStable();
    seen.push([host.textContent?.trim(), host.querySelector("b")?.textContent]);
  }

  expect(seen).toEqual([["Old wood shelf", undefined], ["Old wood shelf", "wood"], ["Old wood shelf", "Old"], ["Old wood shelf", "shelf"]]);
});
