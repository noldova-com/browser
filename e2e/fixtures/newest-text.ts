/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

// Keeps the newest part of what a program writes, from a line's start, so that a flood costs its oldest lines and not the whole reading.
export class NewestText {
  private static readonly MOST: number = 64 * 1024 * 1024;

  private readonly most: number;
  private kept: string = String.empty;
  private length: number = 0;

  public constructor(most: number = NewestText.MOST) {
    this.most = most;
  }

  public get isCut(): boolean {
    return this.length > this.most;
  }

  public get text(): string {
    const newest = this.kept.slice(-this.most);
    return this.isCut ? newest.slice(newest.indexOf("\n") + 1) : newest;
  }

  public get cutNote(): string {
    return `cut: these are the newest of ${this.length} characters.`;
  }

  public add(part: string): void {
    this.length += part.length;
    this.kept += part;
    if (this.kept.length > 2 * this.most)
      this.kept = this.kept.slice(-this.most);
  }
}
