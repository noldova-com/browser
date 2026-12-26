/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const REASON = "Sites don't open in this copy of the app, because the system doesn't let it use the browser's sandbox. Only the person can change that, and the app's window tells them how.";

test.describe("while the engine's sandbox is off and sites stay closed", () => {
  test.skip(process.platform === "win32", "On Windows the app doesn't start with its sandbox off.");
  test.use({ opensSites: false });

  test("an agent that opens a site reads that only the person can change that, and the site gets no request", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": "<!doctype html><title>Docs</title><p>Docs</p>" });
    await app.allowLocalSitesAsync([docs.origin]);
    const bindings = { page: await app.openPageAsync(docs.url("/")), profileKey: TestApp.PROFILE_KEY };
    // The window shows it once the person's tab was refused its site, so the tab's view is open then.
    await expect(app.window.getByRole("region", { name: "Sites can't open safely in this copy" }), "The person never learned why no site opens.").toBeVisible();
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

    const result = await app.requestAsync("agent-double.callTool", { name: "browser_navigate", input: { url: docs.url("/") }, bindings });

    expect(ToolReply.refusalOf(result), "The agent didn't read Noldova Desktop's reason.").toBe(REASON);
    expect(docs.requests, "The site received a request.").toEqual([]);
  });
});
