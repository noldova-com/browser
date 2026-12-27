/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";

export class AddressParts {
  // The shortest part after the host that tells the address from the others, which are of the same host. What all of them start with is left out, and
  // an address that differs in nothing after its host, but in its scheme, comes with both. Empty without others.
  public static tell(address: string, others: readonly string[]): string {
    if (others.length === 0)
      return "";
    const own: readonly string[] = AddressParts.split(address);
    const rest: readonly (readonly string[])[] = others.map(t => AddressParts.split(t));
    const limit: number = Math.min(own.length, ...rest.map(t => t.length)) - 1;
    let start: number = 0;
    while (start < limit && rest.every(t => t[start] === own[start]))
      start++;
    let end: number = start + 1;
    while (end < own.length && rest.some(t => own.slice(0, end).every((part, index) => part === t[index])))
      end++;
    const shared: string = own.slice(0, start).join("");
    const part: string = `${shared.length > Resources.leftOutPath.length ? Resources.leftOutPath : shared}${own.slice(start, end).join("")}`;
    const isSchemeApart: boolean = rest.some(t => t.join("") === own.join(""));
    return Resources.formatTooltipAddress(isSchemeApart ? `${new URL(address).origin}${part}` : part);
  }

  // Reads the text, not the URL's own parts, which leave out a "?" or "#" that nothing follows.
  private static split(address: string): readonly string[] {
    return (URL.parse(address)?.href ?? address).replace(Resources.addressHostPattern, "").split(Resources.addressPartPattern);
  }
}
