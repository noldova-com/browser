/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PopupOffer } from "../../../src/app/models/popup-offer.ts";

describe("PopupOffer", () => {
  it("keeps the address asked for and the origin that asked", () => {
    const offer: PopupOffer = new PopupOffer("https://ads.example/", "https://one.example");

    expect([offer.address, offer.origin, offer.form]).toEqual(["https://ads.example/", "https://one.example", null]);
    expect(new PopupOffer("http://127.0.0.1:1455/", null, "form-1").form).toBe("form-1");
  });
});
