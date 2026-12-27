/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication } from "playwright/test";

type Preparation = (application: ElectronApplication) => Promise<void>;

// The system's secret storage as the app finds it. A test sets it in the main process right after each launch, before a tab from last time asks for it.
export class SecretStorage {
  // What the launch settings give: a stand-in Keychain on macOS, the account's own protection on Windows and, on Linux, none that keeps a secret.
  public static readonly SYSTEM: SecretStorage = new SecretStorage(() => Promise.resolve());
  // One on every system. It hides nothing: what it writes is only marked, so it isn't readable as it is.
  public static readonly PRESENT: SecretStorage = new SecretStorage(async t => {
    if (process.platform === "linux")
      await SecretStorage.standInAsync(t);
  });
  public static readonly ABSENT: SecretStorage = new SecretStorage(t => t.evaluate(({ safeStorage }): void => {
    safeStorage.isAsyncEncryptionAvailable = () => Promise.resolve(false);
  }));

  public readonly prepareAsync: Preparation;

  private constructor(prepareAsync: Preparation) {
    this.prepareAsync = prepareAsync;
  }

  private static standInAsync(application: ElectronApplication): Promise<void> {
    return application.evaluate(({ safeStorage }): void => {
      const mark = "stand-in:";
      safeStorage.isAsyncEncryptionAvailable = () => Promise.resolve(true);
      safeStorage.encryptStringAsync = (text: string) => Promise.resolve(Buffer.from(mark + Buffer.from(text).toString("base64")));
      safeStorage.decryptStringAsync = (sealed: Buffer) => {
        const text = sealed.toString();
        if (!text.startsWith(mark))
          return Promise.reject(new Error("The stand-in storage didn't write this."));
        return Promise.resolve({ result: Buffer.from(text.slice(mark.length), "base64").toString(), shouldReEncrypt: false });
      };
    });
  }
}
