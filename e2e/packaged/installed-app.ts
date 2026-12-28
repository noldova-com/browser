/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import { cp, readdir, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { AppProcess } from "./app-process.ts";

// The package of this system, installed as a person installs it.
export class InstalledApp {
  private static readonly INSTALL_TIMEOUT: number = 120_000;
  private static readonly DATA_FOLDER: string = path.join(homedir(), ".noldova");

  public static async installAsync(folder: string, version: string, architecture: string): Promise<AppProcess> {
    const run = promisify(execFile);
    const options = { timeout: InstalledApp.INSTALL_TIMEOUT };
    const packageOf = (system: string, extension: string): string => path.join(folder, `NoldovaBrowser-${version}-${system}-${architecture}.${extension}`);
    if (process.platform === "win32") {
      await run(packageOf("windows", "exe"), ["/S"], options);
      return new AppProcess(path.join(process.env["LOCALAPPDATA"] ?? "", "Programs", "Noldova", "Noldova Browser", "Noldova Browser.exe"));
    }
    if (process.platform === "darwin") {
      await run("sudo", ["--non-interactive", "installer", "-pkg", packageOf("macos", "pkg"), "-target", "/"], options);
      return new AppProcess("/Applications/Noldova/Noldova Browser.app/Contents/MacOS/Noldova Browser");
    }
    await run("sudo", ["--non-interactive", "env", "DEBIAN_FRONTEND=noninteractive", "apt-get", "-o", "DPkg::Lock::Timeout=60", "install", "-y", path.resolve(packageOf("linux", "deb"))], options);
    // The command stands in the app's resources/bin.
    return new AppProcess(path.join(path.dirname(await realpath("/usr/bin/noldova-browser")), "..", "..", "noldova-browser"));
  }

  // The app keeps its log in its data folder, which has another name when an administrator runs it on Windows.
  public static async keepLogsAsync(folder: string): Promise<void> {
    for (const name of await readdir(InstalledApp.DATA_FOLDER))
      await cp(path.join(InstalledApp.DATA_FOLDER, name, "logs"), path.join(folder, `${name}-logs`), { recursive: true });
  }
}
