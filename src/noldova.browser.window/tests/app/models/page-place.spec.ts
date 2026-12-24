/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PagePlace } from "../../../src/app/models/page-place.ts";

describe("PagePlace", () => {
  it("keeps the page's workspace, address, icon and title", () => {
    const place: PagePlace = new PagePlace("links", "https://docs.example.com/", "data:image/png;base64,iVBORw0KGgo=", "Docs");
    const bare: PagePlace = new PagePlace("workspace-1", "");

    expect([place.profileKey, place.url, place.image, place.title, bare.image, bare.title]).toEqual(["links", "https://docs.example.com/", "data:image/png;base64,iVBORw0KGgo=", "Docs", null, ""]);
  });
});
