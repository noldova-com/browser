/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ElementFacts } from "../../src/models/element-facts.ts";
import { NodeFacts } from "../../src/models/node-facts.ts";
import { PageFacts } from "../../src/models/page-facts.ts";

export class ElementFactsFixture {
  public static readonly PAGE: PageFacts = new PageFacts("https://docs.example.com/cart/", "Cart");
  public static readonly FORM: NodeFacts = new NodeFacts("FORM", new Map());

  public static node(name: string, attributes: Readonly<Record<string, string>> = {}): NodeFacts {
    return new NodeFacts(name, new Map(Object.entries(attributes)));
  }

  public static facts(path: readonly NodeFacts[] | null, form: readonly NodeFacts[] = [], formName: string = ""): ElementFacts {
    return new ElementFacts(path, form, formName, ElementFactsFixture.PAGE);
  }
}
