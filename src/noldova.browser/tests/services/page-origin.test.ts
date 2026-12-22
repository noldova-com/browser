/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PageOrigin } from "../../src/services/page-origin.ts";

describe("PageOrigin", () => {
  it("keeps a page's web origin", () => {
    expect([PageOrigin.of("https://shop.test"), PageOrigin.of("http://localhost:4200")]).toEqual(["https://shop.test", "http://localhost:4200"]);
  });

  it("marks a page with an opaque origin, such as a blank tab, a data URL or an error page, as the module's opaque origin", () => {
    expect(["null", "://", "", "chrome-error://chromewebdata"].map(t => PageOrigin.of(t))).toEqual(Array(4).fill("browser:opaque"));
  });

  it("gives the origin of a page's address, and the opaque one for an address with none or that isn't a URL", () => {
    expect(["https://shop.test/cart/?item=1", "about:blank", "no address", ""].map(t => PageOrigin.ofAddress(t)))
      .toEqual(["https://shop.test", "browser:opaque", "browser:opaque", "browser:opaque"]);
  });
});
