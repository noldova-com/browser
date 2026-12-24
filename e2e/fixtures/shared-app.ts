/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { TestInfo } from "playwright/test";

import { FixtureServers } from "./fixture-servers.ts";
import { LaunchSettings } from "./launch-settings.ts";
import { RecordingProxy } from "./recording-proxy.ts";
import { TestApp } from "./test-app.ts";

// One started app, with its proxy and its fixture servers, for tests that leave it as they found it. Its first test starts it, and Playwright
// ends the worker that holds it after a failed test, so the test after a failed one starts a new app.
export class SharedApp {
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

  public async startAsync(testInfo: TestInfo): Promise<TestApp> {
    if (!Object.isNull(this.app)) {
      this.app.reportTo(testInfo);
      return this.app;
    }
    this.app = await TestApp.launchAsync(testInfo, {}, LaunchSettings.forRun(this.proxy.address));
    await this.app.waitForStartAsync();
    return this.app;
  }

  // What the first test's preparation returned, such as the state of the page it opened, for every test after it to compare with.
  public async prepareAsync(prepare: () => Promise<string>): Promise<string> {
    this.prepared ??= await prepare();
    return this.prepared;
  }

  public async closeAsync(): Promise<void> {
    try {
      await this.app?.endAsync();
      const late = this.proxy.take();
      if (late.length > 0)
        throw new Error(`The recording proxy received a request after the last test's guard read it, while the shared app quit: ${late.join(", ")}`);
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
}
