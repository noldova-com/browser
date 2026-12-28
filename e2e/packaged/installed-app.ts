/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { cp, readdir, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

// The package of this system, installed as a person installs it and started with nothing attached.
export class InstalledApp {
  private static readonly INSTALL_TIMEOUT: number = 120_000;
  private static readonly STOP_TIMEOUT: number = 10_000;
  private static readonly DATA_FOLDER: string = path.join(homedir(), ".noldova");
  private readonly program: string;
  private process: ChildProcess | null;

  private constructor(program: string) {
    this.program = program;
    this.process = null;
  }

  public static async installAsync(folder: string, version: string, architecture: string): Promise<InstalledApp> {
    const run = promisify(execFile);
    const options = { timeout: InstalledApp.INSTALL_TIMEOUT };
    const packageOf = (system: string, extension: string): string => path.join(folder, `NoldovaBrowser-${version}-${system}-${architecture}.${extension}`);
    if (process.platform === "win32") {
      await run(packageOf("windows", "exe"), ["/S"], options);
      return new InstalledApp(path.join(process.env["LOCALAPPDATA"] ?? "", "Programs", "Noldova", "Noldova Browser", "Noldova Browser.exe"));
    }
    if (process.platform === "darwin") {
      await run("sudo", ["--non-interactive", "installer", "-pkg", packageOf("macos", "pkg"), "-target", "/"], options);
      return new InstalledApp("/Applications/Noldova/Noldova Browser.app/Contents/MacOS/Noldova Browser");
    }
    await run("sudo", ["--non-interactive", "env", "DEBIAN_FRONTEND=noninteractive", "apt-get", "-o", "DPkg::Lock::Timeout=60", "install", "-y", path.resolve(packageOf("linux", "deb"))], options);
    // The command stands in the app's resources/bin.
    return new InstalledApp(path.join(path.dirname(await realpath("/usr/bin/noldova-browser")), "..", "..", "noldova-browser"));
  }

  public start(): void {
    this.process = spawn(this.program, [], { stdio: "ignore" });
    this.process.on("error", t => console.error(`The app didn't start: ${t.message}`));
  }

  // Why the app no longer runs, or null while it does.
  public get end(): string | null {
    if (this.process === null || this.process.pid === undefined)
      return "it never started";
    const { exitCode, signalCode } = this.process;
    return exitCode === null && signalCode === null ? null : `it ended with ${exitCode ?? signalCode}`;
  }

  // Waits until the app has ended, so its log is whole.
  public async stopAsync(): Promise<void> {
    if (this.process === null || this.end !== null)
      return;
    const ended = once(this.process, "exit", { signal: AbortSignal.timeout(InstalledApp.STOP_TIMEOUT) });
    this.process.kill();
    try {
      await ended;
    }
    catch (error) {
      console.log(`The app didn't end within ${InstalledApp.STOP_TIMEOUT / 1000} s, so it is killed: ${String(error)}`);
      this.process.kill("SIGKILL");
    }
  }

  // The app keeps its log in its data folder, which has another name when an administrator runs it on Windows.
  public static async keepLogsAsync(folder: string): Promise<void> {
    for (const name of await readdir(InstalledApp.DATA_FOLDER))
      await cp(path.join(InstalledApp.DATA_FOLDER, name, "logs"), path.join(folder, `${name}-logs`), { recursive: true });
  }
}
