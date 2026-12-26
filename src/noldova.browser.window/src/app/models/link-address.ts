/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";

// A link's address in the parts its label shows: the scheme unless it is https, the website's name, and the rest in two halves, between which
// the label cuts it. The name is in the form the address field shows it in, so one written with look-alike letters doesn't pass for another,
// and a user name in front of it, which could pass for the website's, is left out as in the field.
export class LinkAddress {
  public readonly scheme: string;
  public readonly host: string;
  public readonly start: string;
  public readonly end: string;

  private constructor(scheme: string, host: string, rest: string) {
    const split: number = rest.length - Math.min(Resources.linkEndLength, Math.floor(rest.length / 2));
    this.scheme = scheme;
    this.host = host;
    this.start = rest.slice(0, split);
    this.end = rest.slice(split);
  }

  public static read(address: string): LinkAddress | null {
    const url: URL | null = URL.parse(address);
    if (Object.isNull(url))
      return null;
    if (String.isNullOrEmpty(url.host))
      return new LinkAddress(url.protocol, "", url.href.slice(url.protocol.length));
    return new LinkAddress(url.protocol === Resources.secureProtocol ? "" : `${url.protocol}${Resources.hostOpening}`, url.host, `${url.pathname}${url.search}${url.hash}`);
  }
}
