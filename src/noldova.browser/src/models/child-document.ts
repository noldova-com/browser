/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ChildDocument {
  public readonly parentId: string;
  public readonly frameId: string;
  public readonly loaderId: string;

  public constructor(parentId: string, frameId: string, loaderId: string) {
    this.parentId = parentId;
    this.frameId = frameId;
    this.loaderId = loaderId;
  }

  public matches(other: ChildDocument | undefined): boolean {
    return this.parentId === other?.parentId && this.frameId === other.frameId && this.loaderId === other.loaderId;
  }
}
