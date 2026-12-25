/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Why an agent's navigation didn't open its address: the person denied its site, or Noldova Desktop didn't open the site's name.
export const PageRefusalCause = {
  Denied: "Denied",
  Name: "Name"
} as const;

export type PageRefusalCause = (typeof PageRefusalCause)[keyof typeof PageRefusalCause];
