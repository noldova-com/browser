/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWebViewPoint } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";

// Where a link's label stands over its page: in the bottom left corner, unless the person's mouse is there. It then stands in the right one, or,
// when it is too wide for the space beside the mouse, on the side with more space, no wider than that, so it never covers what they point at.
export class LabelPlace {
  public readonly isAtEnd: boolean;
  // The greatest width in pixels, or null for the page's own.
  public readonly limit: number | null;

  private constructor(isAtEnd: boolean, limit: number | null) {
    this.isAtEnd = isAtEnd;
    this.limit = limit;
  }

  public static find(pointer: IWebViewPoint | null, labelWidth: number, pageWidth: number, pageHeight: number, rem: number): LabelPlace {
    const near: number = Resources.linkLabelDistance * rem;
    const edge: number = Resources.linkLabelEdge * rem;
    if (Object.isNull(pointer) || pointer.y < pageHeight - edge - Resources.linkLabelHeight * rem - near)
      return new LabelPlace(false, null);
    const before: number = pointer.x - near - edge;
    const after: number = pageWidth - pointer.x - near - Resources.linkLabelEndEdge * rem;
    if (labelWidth <= before)
      return new LabelPlace(false, null);
    const isAtEnd: boolean = labelWidth <= after || after >= before;
    return new LabelPlace(isAtEnd, Math.max(0, isAtEnd ? after : before));
  }
}
