/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SearchEngine } from "@noldova/browser.protocol";

// One of the search engines a person can choose, and where it searches and suggests.
export class SearchSite {
  private readonly hostPattern: RegExp;
  private readonly searchAddress: string;
  private readonly suggestAddress: string;
  public readonly engine: SearchEngine;

  public constructor(engine: SearchEngine, hostPattern: RegExp, searchAddress: string, suggestAddress: string) {
    this.engine = engine;
    this.hostPattern = hostPattern;
    this.searchAddress = searchAddress;
    this.suggestAddress = suggestAddress;
  }

  public searchFor(text: string): string {
    return `${this.searchAddress}${encodeURIComponent(text.toWellFormed())}`;
  }

  public suggestFor(text: string): string {
    return `${this.suggestAddress}${encodeURIComponent(text)}`;
  }

  // Whether the address is one of the engine's own, such as its results page or the address its results' links go through.
  public holds(url: string): boolean {
    return this.hostPattern.test(URL.parse(url)?.hostname ?? "");
  }
}
