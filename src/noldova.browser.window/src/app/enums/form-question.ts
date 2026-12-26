/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const FormQuestion = {
  None: "None",
  Due: "Due",
  Asked: "Asked"
} as const;

export type FormQuestion = (typeof FormQuestion)[keyof typeof FormQuestion];
