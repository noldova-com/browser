/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";

// Turns the wheel's turns over the browser's own parts into zoom steps, with Ctrl, or Cmd on macOS, as Noldova Desktop does over a page: the first turn
// after a pause or the other way steps at once, and a turn that goes on steps again for each further distance, once at most for each event.
export class ZoomWheel {
  private readonly isMac: boolean;
  private direction: number = 0;
  private distance: number = 0;
  private pause: ReturnType<typeof setTimeout> | null = null;

  public constructor(platform: string) {
    this.isMac = platform === Resources.macPlatform;
  }

  // 1 to zoom in, -1 to zoom out and 0 for neither. A turn that is for the zoom goes no further, so it doesn't zoom the window itself.
  public turn(event: WheelEvent): number {
    if ((this.isMac ? !event.metaKey : !event.ctrlKey) || event.deltaY === 0)
      return 0;
    event.preventDefault();
    const direction: number = Math.sign(event.deltaY);
    const isFirst: boolean = this.pause === null || direction !== this.direction;
    if (this.pause !== null)
      clearTimeout(this.pause);
    this.pause = setTimeout(() => {
      this.pause = null;
    }, Resources.zoomWheelPauseMilliseconds);
    this.direction = direction;
    this.distance = isFirst ? 0 : this.distance + Math.abs(event.deltaY);
    if (!isFirst && this.distance < Resources.zoomWheelDistance)
      return 0;
    this.distance = 0;
    return -direction;
  }
}
