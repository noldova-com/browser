/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolRisk } from "@noldova/desktop.runtime";

import type { ElementFacts } from "./element-facts.ts";
import type { ShownElement } from "./shown-element.ts";

export class ApprovedElement {
  public readonly facts: ElementFacts;
  public readonly shown: ShownElement;
  public readonly risk: ToolRisk;

  public constructor(facts: ElementFacts, shown: ShownElement, risk: ToolRisk) {
    this.facts = facts;
    this.shown = shown;
    this.risk = risk;
  }
}
