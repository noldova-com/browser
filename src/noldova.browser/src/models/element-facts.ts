/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { NodeFacts } from "./node-facts.ts";
import type { PageFacts } from "./page-facts.ts";

export class ElementFacts {
  public readonly path: readonly NodeFacts[] | null;
  public readonly form: readonly NodeFacts[];
  public readonly formName: string;
  public readonly page: PageFacts;

  public constructor(path: readonly NodeFacts[] | null, form: readonly NodeFacts[], formName: string, page: PageFacts) {
    this.path = path;
    this.form = form;
    this.formName = formName;
    this.page = page;
  }

  // Compare the complete path and associated form, including destinations and methods,
  // without serializing field values or depending on attribute order.
  public matches(other: ElementFacts): boolean {
    return !Object.isNull(this.path) && !Object.isNull(other.path) && this.page.baseUrl === other.page.baseUrl && this.page.title === other.page.title
      && this.formName === other.formName && ElementFacts.sameNodes(this.path, other.path) && ElementFacts.sameNodes(this.form, other.form);
  }

  private static sameNodes(left: readonly NodeFacts[], right: readonly NodeFacts[]): boolean {
    return left.length === right.length && left.every((node, index) => {
      const next = right[index];
      return !Object.isUndefined(next) && node.nodeName === next.nodeName && node.attributes.size === next.attributes.size
        && [...node.attributes].every(([name, value]) => next.attributes.get(name) === value);
    });
  }
}
