/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { ChosenAddress } from "../../../src/app/models/chosen-address.ts";
import { PageLead } from "../../../src/app/models/page-lead.ts";
import { AddressChoices } from "../../../src/app/services/address-choices.ts";
import { Resources } from "../../../src/resources.ts";

const ROUTER: string = "http://192.168.1.1/";
const LOGIN: string = "http://192.168.1.1/login";
const LED: string = "http://192.168.1.1/x?y=1";
const SITE: string = "https://one.example/";
const SIGN_IN: string = "https://sign-in.example/";
const SIGN_IN_START: string = "https://sign-in.example/start";

function create(): AddressChoices {
  return new AddressChoices(t => t.startsWith(ROUTER));
}

function open(choices: AddressChoices, url: string, lead: PageLead | null = null): void {
  const address: ChosenAddress = new ChosenAddress(url, lead);
  choices.open(address);
  choices.answer(address, true);
}

function show(choices: AddressChoices, ...addresses: readonly string[]): boolean[] {
  return addresses.map(t => {
    choices.show(t, false);
    return choices.isLed;
  });
}

describe("AddressChoices", () => {
  it("counts an address as a page's until the person opened it, and any other it shows on that origin as theirs then", () => {
    const choices: AddressChoices = create();
    const before: boolean[] = show(choices, ROUTER);
    open(choices, ROUTER);

    expect([before, show(choices, ROUTER, LOGIN, SITE, LOGIN)]).toEqual([[true], [false, false, true, true]]);
  });

  it("gives the person an address theirs redirects to, but not one there a page chose, nor any a page's address redirects to", () => {
    const answers: boolean[][] = [];
    for (const [first, lead] of [[SITE, null], [LOGIN, null], [SITE, new PageLead(null)]] as const) {
      const choices: AddressChoices = create();
      show(choices, first);
      open(choices, ROUTER, lead);
      answers.push(show(choices, LOGIN));
    }

    expect(answers).toEqual([[false], [true], [true]]);
  });

  it("keeps what led to an address only while the tab shows it", () => {
    const choices: AddressChoices = create();
    const lead: PageLead = new PageLead("https://one.example", "form-1");
    open(choices, LED, lead);
    show(choices, LED, LED);
    const shown: PageLead | null = choices.lead;
    show(choices, LOGIN, LED);

    expect([shown, choices.lead, choices.isLed]).toEqual([lead, null, true]);
  });

  it("waits through the view's own start and the pages before for the opened address, until its load ends without it", () => {
    const choices: AddressChoices = create();
    const address: ChosenAddress = new ChosenAddress(ROUTER, null);
    choices.open(address);
    show(choices, Resources.blankPage, SITE);
    choices.answer(address, true);
    choices.show(Resources.blankPage, true);
    choices.show(ROUTER, true);
    const came: boolean = choices.isLed;
    show(choices, SITE);
    open(choices, ROUTER);
    show(choices, SITE);

    expect([came, show(choices, ROUTER)]).toEqual([false, [true]]);
  });

  it("gives up an opened address that was refused, or that the tab went past to another origin, but not for an earlier one's answer", () => {
    const refused: AddressChoices = create();
    const first: ChosenAddress = new ChosenAddress(ROUTER, null);
    refused.open(first);
    refused.answer(first, false);
    const passed: AddressChoices = create();
    passed.open(new ChosenAddress(ROUTER, null));
    passed.show(LOGIN, true);
    passed.show(SITE, true);
    const replaced: AddressChoices = create();
    replaced.open(new ChosenAddress(ROUTER, null));
    replaced.answer(first, false);
    replaced.answer(null, false);

    expect([refused, passed, replaced].map(t => show(t, ROUTER))).toEqual([[true], [true], [false]]);
  });

  it("counts the way back from a site the opened address only redirected to as a page's, also before that site's load ends", () => {
    const comeBack = (before: string, back: string, isStarted: boolean): boolean => {
      const choices: AddressChoices = create();
      show(choices, before);
      const address: ChosenAddress = new ChosenAddress(ROUTER, null);
      choices.open(address);
      if (isStarted)
        choices.answer(address, true);
      choices.show(SIGN_IN, true);
      choices.show(back, true);
      return choices.isLed;
    };

    expect([SITE, SIGN_IN_START].flatMap(t => [ROUTER, LOGIN].map(back => [comeBack(t, back, true), comeBack(t, back, false)])))
      .toEqual([[true, false], [true, false], [true, false], [true, false]]);
  });

  it("still waits for the opened address when the page of the load it replaced shows after it started, and knows who chose that one", () => {
    const type = (before: ChosenAddress | string, ...addresses: readonly string[]): boolean[] => {
      const choices: AddressChoices = create();
      const [url, choice] = before instanceof ChosenAddress ? [before.address, before] as const : [before, null] as const;
      choices.start(url, choice);
      const typed: ChosenAddress = new ChosenAddress(ROUTER, null);
      choices.start(ROUTER, typed);
      choices.answer(typed, true);
      return addresses.map(t => {
        choices.show(t, true);
        return choices.isLed;
      });
    };

    expect([
      type("https://one.example", SITE, ROUTER),
      type(new ChosenAddress(SIGN_IN, new PageLead(null)), SIGN_IN, ROUTER),
      type(new ChosenAddress(LED, new PageLead(null)), LED, ROUTER),
      type(new ChosenAddress(LOGIN, null), LOGIN, ROUTER)
    ]).toEqual([[true, false], [true, false], [true, false], [false, false]]);
    // Any other site, or the same one a second time, is where the opened address led.
    expect([type(SITE, SIGN_IN, ROUTER), type(SITE, SITE, SIGN_IN, SITE, ROUTER), type("no address", SITE, ROUTER)])
      .toEqual([[true, true], [true, true, true, true], [true, true]]);
  });

  it("no longer waits for the page of a load whose page showed", () => {
    const choices: AddressChoices = create();
    const typed: ChosenAddress = new ChosenAddress(ROUTER, null);
    choices.start(SITE, null);
    show(choices, SITE, SIGN_IN);
    choices.start(ROUTER, typed);
    choices.answer(typed, true);
    choices.show(SITE, true);
    choices.show(ROUTER, true);

    expect(choices.isLed).toBe(true);
  });

  it("counts an address a step in the history leads to as a page's when nobody knows who chose it, and only that one", () => {
    const step = (isStarted: boolean, ...addresses: readonly string[]): boolean[] => {
      const choices: AddressChoices = create();
      open(choices, ROUTER);
      show(choices, ROUTER, LOGIN);
      choices.step();
      choices.answerStep(isStarted);
      return show(choices, ...addresses);
    };

    expect([step(true, LED, ROUTER, LOGIN), step(true, ROUTER, LED), step(false, LED)]).toEqual([[true, false, false], [false, false], [false]]);
  });

  it("counts the page a refused redirect left as a page's", () => {
    const choices: AddressChoices = create();
    open(choices, ROUTER);
    show(choices, ROUTER);
    choices.refuseRedirect();

    expect([choices.isLed, show(choices, LOGIN)]).toEqual([true, [true]]);
  });

  it("remembers as many addresses as a tab's history holds, the latest shown", () => {
    const choices: AddressChoices = create();
    const pages: readonly string[] = Array.from({ length: 51 }, (_, i) => `${ROUTER}${String(i)}`);
    show(choices, ...pages);
    open(choices, ROUTER);
    show(choices, ROUTER);

    expect([show(choices, `${ROUTER}0`), show(choices, ROUTER), show(choices, `${ROUTER}50`)]).toEqual([[false], [false], [true]]);
  });
});
