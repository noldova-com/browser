/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The user name and the password an address can hold. Only Noldova Desktop gets them, to sign in with, so whatever else takes an address takes
// it without them.
export class AddressLogins {
  public static holds(address: string): boolean {
    const url: URL | null = URL.parse(address);
    return !Object.isNull(url) && !(String.isNullOrEmpty(url.username) && String.isNullOrEmpty(url.password));
  }

  public static without(address: string): string {
    if (!AddressLogins.holds(address))
      return address;
    const url: URL = new URL(address);
    url.username = "";
    url.password = "";
    return url.href;
  }
}
