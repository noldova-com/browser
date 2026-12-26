/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a test checks once its app has quit, such as the files the app leaves. The app's fixture quits it and the guard reads its requests first.
export class QuitChecks {
  private readonly checks: (() => Promise<void>)[] = [];

  public add(check: () => Promise<void>): void {
    this.checks.push(check);
  }

  public async runAsync(): Promise<void> {
    for (const check of this.checks)
      await check();
  }
}
