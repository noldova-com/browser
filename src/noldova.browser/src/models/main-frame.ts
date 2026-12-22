/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A view's main frame and the address it shows, which a pending navigation leaves as it is until its document comes. The view's history can't
// tell it then: while the view goes back or forward, its current entry is the one it goes to.
export class MainFrame {
  private currentId: string;
  private currentAddress: string;

  public constructor(id: string, address: string) {
    this.currentId = id;
    this.currentAddress = address;
  }

  public get id(): string {
    return this.currentId;
  }

  public get address(): string {
    return this.currentAddress;
  }

  public show(id: string, address: string): void {
    this.currentId = id;
    this.currentAddress = address;
  }

  // A move within its document gives the frame another address.
  public move(address: string): void {
    this.currentAddress = address;
  }
}
