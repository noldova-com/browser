/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewPermission, WebViewPermissionSetting, WebViewSitePermission } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { SiteDetail } from "../../../src/app/models/site-detail.ts";
import { SitePermissions } from "../../../src/app/services/site-permissions.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("SitePermissions", () => {
  it("lets only a page with a secure connection, or one on this computer, ask", () => {
    expect(["https://example.com/a", "http://example.com/", "http://localhost:4173/", "http://app.localhost/", "http://127.0.0.1/", "http://[::1]/", "about:blank", ""].map(t => SitePermissions.canAsk(t)))
      .toEqual([true, false, true, true, true, true, false, false]);
  });

  it("reads one row for each permission of the page's own site, which asks where the person chose nothing", async () => {
    const context: WindowContext = new WindowContext();
    const asked: string[] = [];
    context.webViews.answer("permissionsAsync", profileKey => {
      asked.push(profileKey);
      return Promise.resolve([
        new WebViewSitePermission("https://example.com", WebViewPermission.Camera, WebViewPermissionSetting.Allow),
        new WebViewSitePermission("https://other.example", WebViewPermission.Microphone, WebViewPermissionSetting.Block)
      ]);
    });

    const rows = await new SitePermissions(context).readAsync("links", "https://example.com/a?b#c");

    expect([asked, rows.map(t => [t.origin, t.permission, t.setting])]).toEqual([["links"], [
      ["https://example.com", "Camera", "Allow"], ["https://example.com", "Microphone", "Ask"], ["https://example.com", "ClipboardRead", "Ask"]
    ]]);
  });

  it("keeps a choice for the site it names", async () => {
    const context: WindowContext = new WindowContext();
    const kept: unknown[] = [];
    context.webViews.answer("setPermissionAsync", (profileKey, choice) => {
      kept.push([profileKey, choice.toJson()]);
      return Promise.resolve(true);
    });

    expect(await new SitePermissions(context).setAsync("links", new SiteDetail("https://example.com", WebViewPermission.Camera, WebViewPermissionSetting.Block))).toBe(true);
    expect(kept).toEqual([["links", { origin: "https://example.com", permission: "Camera", setting: "Block" }]]);
  });
});
