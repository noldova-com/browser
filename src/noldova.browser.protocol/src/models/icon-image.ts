/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

// A page's icon as Noldova Desktop makes it: a small PNG picture in a data address.
export class IconImage {
  public static isOne(text: string): boolean {
    return text.length <= Resources.imageLimit && Resources.imagePattern.test(text);
  }
}
