/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What led a tab to its first address when a page chose it, not the person: the page's origin, and the form it sends there. Noldova Desktop then
// opens an address on this computer or its network as other browsers do for another site's page.
export class PageLead {
  public readonly origin: string | null;
  public readonly form: string | null;

  public constructor(origin: string | null, form: string | null = null) {
    this.origin = origin;
    this.form = form;
  }
}
