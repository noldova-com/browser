/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

// Where an app that its build prepared keeps what a test starts and quits it with, and the control its window enables once its start is over.
export class AppLayout {
  public readonly folder: string;
  public readonly executableRecord: string;
  public readonly developmentPackage: string;
  public readonly buildCommandLine: string;
  public readonly startedControl: string;

  public constructor(folder: string, startedControl: string) {
    this.folder = folder;
    this.executableRecord = path.join(folder, "_build", "development-app", "path.txt");
    this.developmentPackage = path.join(folder, "_build", "development-package");
    this.buildCommandLine = path.join(folder, "node_modules", "@noldova", "desktop.build", "services", "build-command-line.js");
    this.startedControl = startedControl;
  }
}
