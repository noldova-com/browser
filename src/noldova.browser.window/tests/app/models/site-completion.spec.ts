/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { SiteCompletion } from "../../../src/app/models/site-completion.ts";

describe("SiteCompletion", () => {
  it.each([
    ["git", "github.com", "github.com", "https://github.com/"], ["GIT", "github.com", "GIThub.com", "https://github.com/"], ["goo", "www.google.com", "google.com", "https://www.google.com/"],
    ["www.g", "www.google.com", "www.google.com", "https://www.google.com/"]
  ])("completes %j for %s to %j and opens %s", (typed: string, host: string, text: string, address: string) => {
    const completion: SiteCompletion | null = SiteCompletion.match(typed, host);

    expect([completion?.text, completion?.address]).toEqual([text, address]);
  });

  it.each([["", "github.com"], [" ", "github.com"], ["github.com", "github.com"], ["google.com", "www.google.com"], ["hub", "github.com"], ["github.com/a", "github.com"]])("completes nothing for %j at %s", (typed: string, host: string) => {
    expect(SiteCompletion.match(typed, host)).toBeNull();
  });
});
