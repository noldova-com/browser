/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The text of one part of a link's label, measured as it is drawn, also where its element shows less of it.
export class LabelText {
  // The width in pixels of the whole text.
  public readonly width: number;
  private readonly text: Node;
  private readonly length: number;
  private readonly range: Range;

  private constructor(element: HTMLElement) {
    this.text = element.firstChild ?? element;
    this.length = this.text.nodeValue?.length ?? 0;
    this.range = element.ownerDocument.createRange();
    this.width = this.measure(0, this.length);
  }

  public static of(element: HTMLElement): LabelText {
    return new LabelText(element);
  }

  // The width of the most characters from the text's beginning that fit into the room.
  public firstWithin(room: number): number {
    return this.within(room, t => this.measure(0, t));
  }

  // The width of the most characters up to the text's end that fit into the room.
  public lastWithin(room: number): number {
    return this.within(room, t => this.measure(this.length - t, this.length));
  }

  private within(room: number, measure: (count: number) => number): number {
    let fits: number = 0;
    let over: number = this.length + 1;
    while (over - fits > 1) {
      const middle: number = Math.floor((fits + over) / 2);
      if (measure(middle) > room)
        over = middle;
      else
        fits = middle;
    }
    return measure(fits);
  }

  private measure(from: number, to: number): number {
    if (from === to)
      return 0;
    this.range.setStart(this.text, from);
    this.range.setEnd(this.text, to);
    return this.range.getBoundingClientRect().width;
  }
}
