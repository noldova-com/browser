/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpath, stat } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "../fixtures/app-test.ts";
import { LaunchSettings } from "../fixtures/launch-settings.ts";
import { TestAppLayout } from "../fixtures/test-app-layout.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { DownloadSession } from "../fixtures/view-pages.ts";

test.describe("the test app", () => {
  test("a quit after the app has closed doesn't ask Playwright for the closed app", async ({ loopbackProxy }, testInfo) => {
    const app = await TestApp.launchAsync(TestAppLayout.FIXTURE_APP, testInfo, {}, LaunchSettings.forRun(loopbackProxy.address));
    // The command line's quit finds the app only once its runtime is running, which the start's end shows.
    await app.waitForStartAsync();
    await app.quitAsync();
    await app.closedAsync();

    const failure: unknown = await app.quitAsync().then(() => null, (error: unknown) => error);

    expect(failure, "The second quit asked Playwright for the app it had already closed.").not.toBeInstanceOf(TypeError);
  });

  test("a resize to a size the screen's work area has no room for fails at once on macOS, naming that area", async ({ app }) => {
    test.skip(process.platform !== "darwin", "Windows and Linux let a window grow past the screen's work area.");
    const failure: unknown = await app.resizeAsync(20000, 20000).then(() => null, (error: unknown) => error);

    expect(String(failure), "The resize didn't fail for a size beyond the screen.").toMatch(/^Error: The screen's work area, \d+ by \d+, has no room for a window whose page is 20000 by 20000\.$/);
  });

  test("the app's downloads folder is one of its own folders, never the account's, and a page's session downloads there, one the restart restores too", async ({ app, servers }) => {
    const root: string = await realpath(path.dirname(app.dataDirectory));
    const placeAsync = async (): Promise<string> => path.relative(root, await realpath(await app.application.evaluate(({ app: running }): string => running.getPath("downloads"))));
    const site = await servers.startAsync("allowed.localhost", { "/": "<!doctype html><title>Kept</title>" });
    await app.allowLocalSitesAsync([site.origin]);
    await app.openPageAsync(site.url("/"));
    await expect.poll(() => app.viewPages.downloadSessionsAsync(), { message: "The page's view never opened." }).toEqual([new DownloadSession(site.url("/"), true)]);
    const place: string = await placeAsync();

    await app.restartAsync();

    await expect.poll(() => app.viewPages.downloadSessionsAsync(), { message: "The restored page's session doesn't download to the app's own folder." })
      .toEqual([new DownloadSession(site.url("/"), true)]);
    for (const each of [place, await placeAsync()])
      expect(each.startsWith("..") || path.isAbsolute(each), `The app's downloads folder, ${each}, isn't in the test's folder.`).toBe(false);
  });

  test("the fixture points to the running app's data folder before and after restart", async ({ app }) => {
    const discovery = path.join(app.dataDirectory, "discovery", "runtime.json");
    expect((await stat(discovery)).isFile(), "The running app did not publish discovery in the fixture’s data folder.").toBe(true);
    await app.restartAsync();
    expect((await stat(discovery)).isFile(), "The restarted app used a different data folder.").toBe(true);
  });
});
