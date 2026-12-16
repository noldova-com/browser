/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

// Says whether a hiding rule's selector is one this app knows all of, from its first character to its last. The engine joins the selectors
// into a style sheet as they are, and nothing here can ask the page's own parser how it reads one, so what isn't known is refused: a
// parenthesis opens only after a name below, so no `url(` can make the page read the quotes and braces after it otherwise than here.
export class SelectorReader {
  private readonly selector: string;
  private at: number = 0;
  private isWithin: boolean = false;

  private constructor(selector: string) {
    this.selector = selector;
  }

  public static takes(selector: string): boolean {
    const reader: SelectorReader = new SelectorReader(selector);
    return !Resources.selectorLookalikePattern.test(selector) && reader.readList(0, false) && reader.at === selector.length;
  }

  private readList(depth: number, isRelative: boolean): boolean {
    do
      if (!this.readPath(depth, isRelative))
        return false;
    while (this.takeText(","));
    return true;
  }

  // Elements one after another, with what stands between them, which may also start a path within `:has()`.
  private readPath(depth: number, isRelative: boolean): boolean {
    this.takeBlank();
    if (isRelative && this.take(Resources.selectorCombinatorPattern))
      this.takeBlank();
    while (this.readElement(depth)) {
      const isPart: boolean = depth === 0 && this.take(Resources.selectorPartPattern);
      const isParted: boolean = this.takeBlank();
      if (this.isAtEnd())
        return true;
      if (isPart || !this.take(Resources.selectorCombinatorPattern) && !isParted)
        return false;
      this.takeBlank();
    }
    return false;
  }

  private readElement(depth: number): boolean {
    const start: number = this.at;
    if (!this.takeText("*"))
      this.take(Resources.selectorElementPattern);
    while ([".", "#", "[", ":"].includes(this.mark) && !this.selector.startsWith("::", this.at))
      if (!this.readTrait(depth))
        return false;
    return this.at > start;
  }

  private readTrait(depth: number): boolean {
    if (this.mark === "[")
      return this.readAttribute();
    if (this.mark === ":")
      return this.readState(depth);
    this.at += 1;
    return this.take(Resources.selectorWordPattern);
  }

  private readAttribute(): boolean {
    this.at += 1;
    this.takeBlank();
    if (!this.take(Resources.selectorWordPattern))
      return false;
    this.takeBlank();
    if (this.take(Resources.selectorComparisonPattern)) {
      this.takeBlank();
      if (!this.take(Resources.selectorTextPattern) && !this.take(Resources.selectorWordPattern))
        return false;
      this.takeBlank();
      this.take(Resources.selectorCaseFlagPattern);
      this.takeBlank();
    }
    return this.takeText("]");
  }

  private readState(depth: number): boolean {
    if (this.take(Resources.selectorStatePattern))
      return true;
    if (this.take(Resources.selectorPlacePattern))
      return true;
    if (depth === Resources.maximumSelectorDepth)
      return false;
    if (this.take(Resources.selectorGroupPattern))
      return this.readList(depth + 1, false) && this.takeText(")");
    if (this.isWithin || !this.take(Resources.selectorWithinPattern))
      return false;
    this.isWithin = true;
    const isRead: boolean = this.readList(depth + 1, true) && this.takeText(")");
    this.isWithin = false;
    return isRead;
  }

  private get mark(): string {
    return this.selector.charAt(this.at);
  }

  private isAtEnd(): boolean {
    return [",", ")", ""].includes(this.mark);
  }

  private takeBlank(): boolean {
    return this.take(Resources.selectorBlankPattern);
  }

  private takeText(text: string): boolean {
    const isNext: boolean = this.selector.startsWith(text, this.at);
    if (isNext)
      this.at += text.length;
    return isNext;
  }

  // Each pattern holds only at the place it is asked about.
  private take(pattern: RegExp): boolean {
    pattern.lastIndex = this.at;
    const isNext: boolean = pattern.test(this.selector);
    if (isNext)
      this.at = pattern.lastIndex;
    return isNext;
  }
}
