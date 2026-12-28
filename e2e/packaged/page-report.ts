/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a page of the check told its server.
export class PageReport {
  public readonly page: string;
  public readonly kind: string;
  // The middle of the page, in the system's points for its mouse.
  public readonly x: number;
  public readonly y: number;

  private constructor(page: string, kind: string, x: number, y: number) {
    this.page = page;
    this.kind = kind;
    this.x = x;
    this.y = y;
  }

  public static parse(text: string): PageReport {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null || !("page" in value) || !("kind" in value) || !("x" in value) || !("y" in value) ||
      typeof value.page !== "string" || typeof value.kind !== "string" || typeof value.x !== "number" || typeof value.y !== "number")
      throw new Error(`A page told something else: ${text}`);
    return new PageReport(value.page, value.kind, value.x, value.y);
  }
}
