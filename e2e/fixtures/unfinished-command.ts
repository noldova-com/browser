/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UnfinishedCommand extends Error {
  public readonly output: string;

  public constructor(message: string, output: string) {
    super(message);
    this.output = output;
  }
}
