/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { StartPage } from "../../../src/app/services/start-page.ts";

describe("StartPage", () => {
  const LOCAL: readonly string[] = ["http://localhost:4173"];

  it.each([
    ["example.com", "https://example.com/"], [" https://example.com/a?b#c ", "https://example.com/a?b#c"], ["http://example.com", "http://example.com/"], ["localhost:4173", "http://localhost:4173/"]
  ])("reads %j as the address field does", (text, address) => {
    expect([StartPage.read(text, LOCAL), StartPage.check(text, LOCAL, "TeamRun's browser")]).toEqual([address, null]);
  });

  it.each(["", "  "])("takes no page, %j, and reads none", text => {
    expect([StartPage.read(text, LOCAL), StartPage.check(text, LOCAL, null)]).toEqual([null, null]);
  });

  it.each([
    ["my notes", "Type a web address, such as example.com."],
    ["notes", "Type a web address, such as example.com."],
    ["file:///etc/hosts", "TeamRun's browser opens only addresses that start with http: or https:."],
    ["https://person@example.com", "The start page can't hold a user name or password."],
    ["https://:secret@example.com", "The start page can't hold a user name or password."],
    ["http://169.254.1.1", "TeamRun's browser never opens this address."],
    ["http://0.0.0.0", "TeamRun's browser never opens this address."],
    ["localhost:5000", "The start page can be on this computer or its network only once Settings names its site, under Sites on this computer or network."]
  ])("refuses %j with a reason, and doesn't read it", (text, reason) => {
    expect([StartPage.read(text, LOCAL), StartPage.check(text, LOCAL, "TeamRun's browser")]).toEqual([null, reason]);
  });

  it.each([["localhost:5000", "http://localhost:5000/"], ["http://169.254.1.1", "http://169.254.1.1/"], ["http://0.0.0.0", "http://0.0.0.0/"]])(
    "takes %j in an app that opens every address, and still no password", (text, address) => {
      expect([StartPage.read(text, LOCAL, true), StartPage.check(text, LOCAL, null, true), StartPage.check("https://a:b@example.com", LOCAL, null, true)])
        .toEqual([address, null, "The start page can't hold a user name or password."]);
    });
});
