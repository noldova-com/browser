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

// The fixture host app's switch: while true, each web view the module's window part opens fails, as when the base gives it none.
declare var browserTestFailsViewOpens: boolean | undefined;
