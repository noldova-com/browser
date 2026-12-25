/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";
import type { TestInfo } from "playwright/test";

import { FixtureServers } from "./fixture-servers.ts";
import { LaunchSettings } from "./launch-settings.ts";
import { RecordingProxy } from "./recording-proxy.ts";
import { TestApp } from "./test-app.ts";

// One started app, with its proxy and its fixture servers, for tests that leave it as they found it. Its first test starts it, and Playwright
// ends the worker that holds it after a failed test, so the test after a failed one starts a new app.
export class SharedApp {
  public static readonly REQUESTS_LOG: string = "requests.log";
  public static readonly PROXY_LOG: string = "proxy.log";

  public readonly servers: FixtureServers = new FixtureServers();
  public readonly proxy: RecordingProxy;
  private app: TestApp | null = null;
  private prepared: string | null = null;

  private constructor(proxy: RecordingProxy) {
    this.proxy = proxy;
  }

  public static async createAsync(): Promise<SharedApp> {
    return new SharedApp(await RecordingProxy.startAsync());
  }

  // Starts the app for its first test. For each test, it waits until the app is started and answers, and attaches its logs when it doesn't.
  public async startAsync(testInfo: TestInfo): Promise<TestApp> {
    if (Object.isNull(this.app))
      this.app = await TestApp.launchAsync(testInfo, {}, LaunchSettings.forRun(this.proxy.address));
    else
      this.app.reportTo(testInfo);
    try {
      await this.app.waitForStartAsync();
    }
    catch (error: unknown) {
      await this.app.attachViewLogAsync();
      await this.app.attachLogsAsync();
      throw error;
    }
    return this.app;
  }

  // What the first test's preparation returned, such as the state of the page it opened, for every test after it to compare with.
  public async prepareAsync(prepare: () => Promise<string>): Promise<string> {
    this.prepared ??= await prepare();
    return this.prepared;
  }

  // Quits the app. No test's report is open by then, so an app that fails here leaves its logs in the run's report folder.
  public async closeAsync(): Promise<void> {
    try {
      await this.endAsync();
    }
    catch (error: unknown) {
      await this.keepLogsAsync();
      throw error;
    }
    finally {
      try {
        await this.proxy.closeAsync();
      }
      finally {
        await this.servers.closeAsync();
      }
    }
  }

  private async endAsync(): Promise<void> {
    await this.app?.endAsync();
    const late = this.proxy.take();
    if (late.length > 0)
      throw new Error(`The recording proxy received a request after the last test's guard read it, while the shared app quit: ${late.join(", ")}`);
  }

  private async keepLogsAsync(): Promise<void> {
    if (Object.isNull(this.app))
      return;
    const folder = await this.app.keepLogsAsync();
    await writeFile(path.join(folder, SharedApp.REQUESTS_LOG), this.servers.log.join("\n"));
    await writeFile(path.join(folder, SharedApp.PROXY_LOG), this.proxy.log.join("\n"));
    console.log(`The shared app failed as it quit, so its logs are in ${folder}.`);
  }
}
