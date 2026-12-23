/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AddressKinds } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";
import { EntryKind } from "../enums/entry-kind.ts";
import type { AddressReading } from "../models/address-reading.ts";
import { EntryReading } from "../models/entry-reading.ts";
import { AddressReader } from "./address-reader.ts";

// Whether the address field's text is an address or words to search for. The first rule that fits decides, and the ones that keep a text from a
// search engine come first: a refused scheme, a user name or password, and a host on this computer or its network.
export class EntryReader {
  public static read(text: string, localSites: readonly string[]): EntryReading {
    const typed: string = text.trim();
    if (String.isNullOrEmpty(typed) || EntryReader.isRefusedScheme(typed) || EntryReader.namesUser(typed))
      return new EntryReading(typed, EntryKind.Refused);
    const isSpaced: boolean = Resources.spacePattern.test(typed);
    const first: string = isSpaced ? typed.slice(0, typed.search(Resources.spacePattern)) : typed;
    if ((!isSpaced || Resources.hostEndPattern.test(first)) && EntryReader.isLocal(first))
      return new EntryReading(typed, isSpaced ? EntryKind.Refused : EntryKind.Address);
    const isWeb: boolean = Resources.webAddressPattern.test(typed);
    if (isSpaced)
      return new EntryReading(typed, isWeb ? EntryKind.Refused : EntryKind.Search);
    if (!Resources.addressMarkPattern.test(typed) || Resources.shortNumberPattern.test(typed))
      return new EntryReading(typed, EntryKind.Search);
    const reading: AddressReading = AddressReader.read(typed, localSites);
    return Object.isNull(reading.refusal) ? new EntryReading(typed, EntryKind.Address, true) : new EntryReading(typed, EntryKind.Refused, !isWeb);
  }

  // A word before a colon is also how a sentence starts, so with spaces only a path after the colon, or a scheme's own name, makes it one.
  private static isRefusedScheme(typed: string): boolean {
    const colon: number = typed.indexOf(Resources.schemeEnd);
    const name: string = typed.slice(0, Math.max(colon, 0)).toLowerCase();
    const rest: string = typed.slice(colon + 1);
    if (!Resources.schemePattern.test(name) || Resources.portPattern.test(rest) || Resources.webSchemeNames.includes(name))
      return false;
    return !Resources.spacePattern.test(typed) || rest.startsWith(Resources.pathStart) || Resources.refusedSchemeNames.includes(name);
  }

  private static namesUser(typed: string): boolean {
    const url: URL | null = EntryReader.parse(typed);
    return Resources.userPattern.test(typed) || !Object.isNull(url) && !(String.isNullOrEmpty(url.username) && String.isNullOrEmpty(url.password));
  }

  // A number alone also reads as an IPv4 address, such as 2130706433, but nobody means one by it.
  private static isLocal(first: string): boolean {
    const hostname: string | undefined = EntryReader.parse(first)?.hostname;
    if (Object.isUndefined(hostname))
      return false;
    const isNumber: boolean = Resources.numberHostPattern.test(hostname) && !Resources.addressMarkPattern.test(first);
    return !isNumber && (Resources.localAddressKinds.includes(AddressKinds.ofHost(hostname)) || Resources.anyAddresses.includes(hostname)
      || hostname.replace(Resources.trailingDotsPattern, "").endsWith(Resources.networkNameSuffix));
  }

  private static parse(text: string): URL | null {
    return URL.parse(Resources.webAddressPattern.test(text) ? text : Resources.formatDefaultSchemeAddress(text));
  }
}
