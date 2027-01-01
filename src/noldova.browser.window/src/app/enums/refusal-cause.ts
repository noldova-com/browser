/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Why Noldova Desktop may have refused a navigation, as far as the window part can tell: the browser never opens such an address, or the answer
// to a call didn't say; the workspace's sites leave the address out; its name wasn't found or leads to this computer or its
// network, which Desktop says of a site the tab may open; or the app itself uses the address's port.
export const RefusalCause = {
  Address: "Address",
  Sites: "Sites",
  Name: "Name",
  AppPort: "AppPort"
} as const;

export type RefusalCause = (typeof RefusalCause)[keyof typeof RefusalCause];
