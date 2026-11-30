/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

interface IDesktopBridge {
  request(method: string, payload: unknown): Promise<unknown>;
}

declare var desktop: IDesktopBridge | undefined;

// The fixture host app's count of the next web views the module's window part opens that fail, as when the base gives a page none.
declare var browserTestViewOpenFailures: number | undefined;
