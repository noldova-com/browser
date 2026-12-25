/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AddressKind, AddressKinds, TypedAddressRefusal } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";
import type { AddressReading } from "../models/address-reading.ts";
import { AddressReader } from "./address-reader.ts";

// The page the person chose for the app's start, whose address reads as one typed in the address field.
export class StartPage {
  // Null while no page is chosen, and for one that wouldn't open, as when its site left the ones on this computer or network.
  public static read(text: string, localSites: readonly string[]): string | null {
    return Object.isNull(StartPage.refusalOf(text, localSites)) ? AddressReader.read(text, localSites).address : null;
  }

  public static check(text: string, localSites: readonly string[], browserName: string | null): string | null {
    const refusal: TypedAddressRefusal | null = String.isNullOrEmpty(text.trim()) ? null : StartPage.refusalOf(text, localSites);
    if (Object.isNull(refusal))
      return null;
    return refusal === TypedAddressRefusal.Local ? Resources.localStartPage : Resources.formatRefusedAddress(refusal, browserName);
  }

  // The runtime part judges the address again as it opens. Here the person hears of it before it is saved, above all of a password in it.
  private static refusalOf(text: string, localSites: readonly string[]): TypedAddressRefusal | null {
    const { address, refusal }: AddressReading = AddressReader.read(text, localSites);
    if (!Object.isNull(refusal))
      return refusal;
    const url: URL = new URL(address);
    if (!String.isNullOrEmpty(url.username) || !String.isNullOrEmpty(url.password))
      return TypedAddressRefusal.Credentials;
    const kind: AddressKind = AddressKinds.ofHost(url.hostname);
    if (kind === AddressKind.LinkLocal || kind === AddressKind.Unspecified)
      return TypedAddressRefusal.NeverAllowed;
    return kind === AddressKind.Public || localSites.includes(url.origin) ? null : TypedAddressRefusal.Local;
  }
}
