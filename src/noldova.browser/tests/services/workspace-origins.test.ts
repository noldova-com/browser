/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TypedAddressRequest, TypedRedirectRequest } from "@noldova/browser.protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TypedRedirectAfterAgentException } from "../../src/exceptions/typed-redirect-after-agent.exception.ts";
import { AddressRefusedException } from "../../src/exceptions/address-refused.exception.ts";
import { TypedRedirectPageNotOpenException } from "../../src/exceptions/typed-redirect-page-not-open.exception.ts";
import { DatabaseHoldStore } from "../../src/services/database-hold-store.ts";
import { DatabaseOriginStore } from "../../src/services/database-origin-store.ts";
import { WorkspaceOrigins } from "../../src/services/workspace-origins.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

class HeldApplies {
  private readonly reaching: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly holding: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public constructor(surface: ScriptedViews) {
    surface.allowing = () => {
      this.reaching.resolve();
      return this.holding.promise;
    };
  }

  public get reached(): Promise<void> {
    return this.reaching.promise;
  }

  public release(): void {
    this.holding.resolve();
  }
}

describe("WorkspaceOrigins", () => {
  const SETTINGS: readonly string[] = ["https://docs.example", "http://localhost:3000"];
  let surface: ScriptedViews;
  let database: SqliteModuleDatabase;
  let origins: WorkspaceOrigins;
  let readsBefore: number;

  function keep(profileKey: string, kept: readonly string[]): void {
    kept.forEach((origin, position) => database.run("INSERT INTO allowed_origins (profile_key, origin, position) VALUES (?, ?, ?)", profileKey, origin, position));
  }

  function keptOrigins(profileKey: string): readonly unknown[] {
    return database.readAll("SELECT origin FROM allowed_origins WHERE profile_key = ? ORDER BY position", profileKey).map(t => t["origin"]);
  }

  function writes(): number {
    return database.callsOf("transaction").length;
  }

  function reads(): number {
    return database.callsOf("readAll").length - readsBefore;
  }

  beforeEach(() => {
    surface = new ScriptedViews(["view-1", "view-2", "view-3"]);
    surface.profileKeys.set("view-3", "workspace-2");
    database = new SqliteModuleDatabase([...DatabaseOriginStore.migrations, DatabaseHoldStore.migration]);
    origins = new WorkspaceOrigins(surface.webViews, new DatabaseOriginStore(database), new DatabaseHoldStore(database), SETTINGS);
    readsBefore = database.callsOf("readAll").length;
  });

  afterEach(() => {
    database[Symbol.dispose]();
  });

  it("answers Left and keeps nothing when the typed address is left before its origin is kept", async () => {
    expect(await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/docs"), () => true)).toEqual({ kind: "Left" });

    expect([writes(), keptOrigins("workspace-1"), [...surface.allowedOrigins]]).toEqual([0, [], []]);
  });

  it("allows a typed address's origin in its workspace, keeps it, and gives every view of that workspace only, the settings' origins first", async () => {
    expect(await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/docs"))).toEqual({ kind: "Allowed", origin: "https://example.com" });

    expect([writes(), keptOrigins("workspace-1")]).toEqual([1, ["https://example.com"]]);
    expect([...surface.allowedOrigins]).toEqual([
      ["view-1", ["https://docs.example", "http://localhost:3000", "https://example.com"]],
      ["view-2", ["https://docs.example", "http://localhost:3000", "https://example.com"]]
    ]);
  });

  it("gives the hosts of the origins the address field can complete, so none with a port of its own or without https", async () => {
    keep("workspace-1", ["https://kept.example", "https://kept.example:8443", "http://plain.example"]);

    expect([await origins.readSecureHostsAsync("workspace-1"), [...await origins.readHostsAsync("workspace-1")].sort()])
      .toEqual([["docs.example", "kept.example"], ["docs.example", "kept.example", "kept.example:8443", "localhost:3000", "plain.example"]]);
  });

  it("keeps an origin once, and keeps none that the app's settings already give", async () => {
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/a"));
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/b"));
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://docs.example/guide"));
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "http://localhost:3000/"));

    expect([writes(), keptOrigins("workspace-1")]).toEqual([1, ["https://example.com"]]);
    expect(surface.allowedOrigins.get("view-1")).toEqual(["https://docs.example", "http://localhost:3000", "https://example.com"]);
  });

  it("allows an address on this computer or its network the person opened in a tab of their own, and never keeps it or gives it to a view", async () => {
    surface.profileKeys.set("view-1", "links");

    const answers = [
      await origins.allowTypedAsync(new TypedAddressRequest("links", "http://192.168.1.20/", null, false, true)),
      await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "http://192.168.1.20/", null, false, true)),
      await origins.allowTypedAsync(new TypedAddressRequest("links", "http://192.168.1.20/"))
    ];

    expect(answers).toEqual([{ kind: "Allowed", origin: "http://192.168.1.20" }, { kind: "Refused", reason: "Local" }, { kind: "Refused", reason: "Local" }]);
    expect([keptOrigins("links"), keptOrigins("workspace-1")]).toEqual([[], []]);
    expect(JSON.stringify([...surface.allowedOrigins])).not.toContain("192.168.1.20");
  });

  it("refuses an address the policy refuses, and keeps and gives nothing", async () => {
    expect(await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "http://192.168.1.2/"))).toEqual({ kind: "Refused", reason: "Local" });
    expect(await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "file:///etc/hosts"))).toEqual({ kind: "Refused", reason: "NotWeb" });
    expect(await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://*.com/"))).toEqual({ kind: "Refused", reason: "NotAnAddress" });

    expect([reads(), writes(), surface.allowedOrigins.size]).toEqual([0, 0, 0]);
  });

  it("starts from the origins kept for the workspace, read once", async () => {
    keep("workspace-1", ["https://kept.example"]);

    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/"));
    await origins.applyAsync("view-1", "workspace-1");

    expect([reads(), writes(), keptOrigins("workspace-1")]).toEqual([1, 1, ["https://kept.example", "https://example.com"]]);
    expect(surface.allowedOrigins.get("view-1")).toEqual(["https://docs.example", "http://localhost:3000", "https://kept.example", "https://example.com"]);
  });

  it("says an origin is allowed in a workspace when the settings give it or that workspace keeps it", async () => {
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-2", "https://example.com/"));

    expect(await Promise.all([
      origins.isAllowedAsync("workspace-2", "https://example.com"),
      origins.isAllowedAsync("workspace-1", "https://example.com"),
      origins.isAllowedAsync("workspace-1", "https://docs.example"),
      origins.isAllowedAsync("workspace-1", "https://docs.example.evil")
    ])).toEqual([true, false, true, false]);
  });

  it("gives a view that opens its workspace's origins", async () => {
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-2", "https://example.com/"));
    surface.allowedOrigins.clear();

    await origins.applyAsync("view-1", "workspace-1");
    await origins.applyAsync("view-3", "workspace-2");

    expect([...surface.allowedOrigins]).toEqual([
      ["view-1", ["https://docs.example", "http://localhost:3000"]],
      ["view-3", ["https://docs.example", "http://localhost:3000", "https://example.com"]]
    ]);
  });

  it("gives every open view of each workspace the settings' new origins with the ones it keeps, and judges by them from then on", async () => {
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-2", "https://example.com/"));
    surface.allowedOrigins.clear();

    await origins.changeSettingsAsync(["http://127.0.0.1:4173"]);

    expect(surface.allowedOrigins).toEqual(new Map([
      ["view-1", ["http://127.0.0.1:4173"]],
      ["view-2", ["http://127.0.0.1:4173"]],
      ["view-3", ["http://127.0.0.1:4173", "https://example.com"]]
    ]));
    expect([origins.judge("http://127.0.0.1:4173/form"), origins.judge("http://localhost:3000/"), await origins.isAllowedAsync("workspace-1", "https://docs.example")])
      .toEqual([{ kind: "Allowed", origin: "http://127.0.0.1:4173" }, { kind: "Refused", reason: "Local" }, false]);
  });

  it("refuses and keeps no local origin whose setting was removed while its typed address waited for the workspace's turn", async () => {
    const held: HeldApplies = new HeldApplies(surface);
    const first: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://one.example/"));
    const local: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "http://localhost:3000/"));
    await held.reached;

    const changing: Promise<void> = origins.changeSettingsAsync(["https://docs.example"]);
    held.release();

    expect(await local).toEqual({ kind: "Refused", reason: "Local" });
    await Promise.all([first, changing]);
    expect([keptOrigins("workspace-1"), await origins.isAllowedAsync("workspace-1", "http://localhost:3000")]).toEqual([["https://one.example"], false]);
  });

  it("gives no closed view the origins", async () => {
    surface.close("view-2");

    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/"));

    expect([...surface.allowedOrigins.keys()]).toEqual(["view-1"]);
  });

  it("fails when the kept origins can't be read, and reads them again next time", async () => {
    database.failNext("readAll", new Error("The database is closed."));

    await expect(origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/"))).rejects.toThrow("The database is closed.");
    expect(await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/"))).toEqual({ kind: "Allowed", origin: "https://example.com" });

    expect(reads()).toBe(2);
  });

  it("fails and allows nothing when the origin can't be kept, and keeps it the next time", async () => {
    database.failNext("transaction", new Error("The disk is full."));

    await expect(origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/"))).rejects.toThrow("The disk is full.");
    expect([await origins.isAllowedAsync("workspace-1", "https://example.com"), keptOrigins("workspace-1"), surface.allowedOrigins.size]).toEqual([false, [], 0]);
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/"));

    expect(keptOrigins("workspace-1")).toEqual(["https://example.com"]);
  });

  it("writes one at a time, each with the whole set, the next only once the one before it was given to the views", async () => {
    const held: HeldApplies = new HeldApplies(surface);

    const first: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://one.example/"));
    const second: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://two.example/"));
    await held.reached;
    const whileHeld: readonly unknown[] = [writes(), keptOrigins("workspace-1")];
    held.release();
    await Promise.all([first, second]);

    expect(whileHeld).toEqual([1, ["https://one.example"]]);
    expect([writes(), keptOrigins("workspace-1")]).toEqual([2, ["https://one.example", "https://two.example"]]);
  });

  it("writes again after a write failed before it, and keeps only what that write kept", async () => {
    database.failNext("transaction", new Error("The disk is full."));

    const first: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://one.example/"));
    const second: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://two.example/"));

    await expect(first).rejects.toThrow("The disk is full.");
    expect(await second).toEqual({ kind: "Allowed", origin: "https://two.example" });
    expect(keptOrigins("workspace-1")).toEqual(["https://two.example"]);
    expect(surface.allowedOrigins.get("view-1")).toEqual(["https://docs.example", "http://localhost:3000", "https://two.example"]);
  });

  it("gives a view that opens while the views are being given a kept origin that origin, once they have it", async () => {
    const held: HeldApplies = new HeldApplies(surface);

    const allowing: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/"));
    const applying: Promise<void> = origins.applyAsync("view-2", "workspace-1");
    await held.reached;
    const whileHeld: number = surface.allowedOrigins.size;
    held.release();
    await Promise.all([allowing, applying]);

    expect(whileHeld).toBe(0);
    expect(surface.allowedOrigins.get("view-2")).toEqual(["https://docs.example", "http://localhost:3000", "https://example.com"]);
  });

  it("rechecks workspace policy before temporarily allowing a shared navigation", async () => {
    await expect(origins.passSharedAsync("view-1", "links", "file:///example")).rejects.toBeInstanceOf(AddressRefusedException);
    expect(origins.isPassing("view-1")).toBe(false);
  });

  it("lets a page's view alone follow a typed address's redirect, keeps nothing, and gives it back its workspace's origins once the load ends", async () => {
    surface.instances.set("view-1", "page-1");
    const pass = (url: string): Promise<unknown> => origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", url));

    expect([await pass("https://www.example.com/"), await pass("https://consent.example.net/a")])
      .toEqual([{ kind: "Allowed", origin: "https://www.example.com" }, { kind: "Allowed", origin: "https://consent.example.net" }]);
    expect([writes(), [...surface.allowedOrigins], origins.isPassing("view-1"), await origins.isAllowedAsync("workspace-1", "https://www.example.com")]).toEqual([0,
      [["view-1", [...SETTINGS, "https://www.example.com", "https://consent.example.net"]]], true, false]);
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://consent.example.net/"));
    expect([...surface.allowedOrigins]).toEqual([["view-1", [...SETTINGS, "https://consent.example.net", "https://www.example.com"]], ["view-2", [...SETTINGS, "https://consent.example.net"]]]);
    await origins.endPassingAsync("page-1");

    expect([surface.allowedOrigins.get("view-1"), origins.isPassing("view-1")]).toEqual([[...SETTINGS, "https://consent.example.net"], false]);
    surface.allowedOrigins.clear();
    await origins.endPassingAsync("page-1");
    await origins.stopPassingAsync("view-1", "workspace-1");
    expect(surface.allowedOrigins.size).toBe(0);
  });

  it("follows none of a typed load's redirects once an agent's call started before the first one, until the person types an address in that page again", async () => {
    surface.instances.set("view-1", "page-1");
    surface.instances.set("view-2", "page-2");
    const pass = (): Promise<unknown> => origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", "https://www.example.com/"));

    origins.stopRedirects("view-1");

    await expect(pass()).rejects.toThrow(TypedRedirectAfterAgentException);
    expect([surface.allowedOrigins.get("view-1"), origins.isPassing("view-1")]).toEqual([undefined, false]);
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-2", "https://example.com/", "page-2"));
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://192.168.1.2/", "page-1"));
    await expect(pass()).rejects.toThrow(TypedRedirectAfterAgentException);
    await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/", "page-1"));
    expect(await pass()).toEqual({ kind: "Allowed", origin: "https://www.example.com" });
  });

  it("keeps a page's redirects stopped when the address the person typed there is left before its turn keeps it", async () => {
    surface.instances.set("view-1", "page-1");
    origins.stopRedirects("view-1");

    const answer: unknown = await origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/", "page-1"), () => true);

    expect(answer).toEqual({ kind: "Left" });
    await expect(origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", "https://www.example.com/"))).rejects.toThrow(TypedRedirectAfterAgentException);
  });

  it("keeps a page's redirects stopped when an agent's call starts there while the turn of the address the person typed waits", async () => {
    surface.instances.set("view-1", "page-1");
    const held: HeldApplies = new HeldApplies(surface);

    const first: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://one.example/"));
    const typed: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://example.com/", "page-1"));
    await held.reached;
    origins.stopRedirects("view-1");
    held.release();

    expect(await Promise.all([first, typed])).toEqual([{ kind: "Allowed", origin: "https://one.example" }, { kind: "Allowed", origin: "https://example.com" }]);
    await expect(origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", "https://www.example.com/"))).rejects.toThrow(TypedRedirectAfterAgentException);
  });

  it("keeps a page's redirects stopped when the address the person typed there is refused in its turn, as the settings no longer name it", async () => {
    surface.instances.set("view-1", "page-1");
    origins.stopRedirects("view-1");
    const held: HeldApplies = new HeldApplies(surface);
    const first: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "https://one.example/"));
    const local: Promise<unknown> = origins.allowTypedAsync(new TypedAddressRequest("workspace-1", "http://localhost:3000/", "page-1"));
    await held.reached;

    const changing: Promise<void> = origins.changeSettingsAsync(["https://docs.example"]);
    held.release();

    expect(await local).toEqual({ kind: "Refused", reason: "Local" });
    await Promise.all([first, changing]);
    await expect(origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", "https://www.example.com/"))).rejects.toThrow(TypedRedirectAfterAgentException);
  });

  it("refuses a redirect the policy refuses, fails one for a page that isn't open in its workspace, and gives nothing", async () => {
    surface.instances.set("view-3", "page-3");

    expect(await origins.passTypedAsync(new TypedRedirectRequest("page-3", "workspace-2", "http://192.168.1.2/"))).toEqual({ kind: "Refused", reason: "Local" });
    expect(await origins.passTypedAsync(new TypedRedirectRequest("page-3", "workspace-2", "https://*.com/"))).toEqual({ kind: "Refused", reason: "NotAnAddress" });
    await expect(origins.passTypedAsync(new TypedRedirectRequest("page-3", "workspace-1", "https://example.com/"))).rejects.toThrow(TypedRedirectPageNotOpenException);
    await expect(origins.passTypedAsync(new TypedRedirectRequest("page-9", "workspace-2", "https://example.com/"))).rejects.toThrow(TypedRedirectPageNotOpenException);
    expect([writes(), surface.allowedOrigins.size, origins.isPassing("view-3")]).toEqual([0, 0, false]);
  });

  it("ends a redirect whose end the window sent before the view got its origin", async () => {
    surface.instances.set("view-1", "page-1");

    const passing: Promise<unknown> = origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", "https://www.example.com/"));
    await origins.endPassingAsync("page-1");
    await passing;

    expect([surface.allowedOrigins.get("view-1"), origins.isPassing("view-1")]).toEqual([SETTINGS, false]);
  });

  it("follows none of a typed load's redirects once an agent's call ended them, until the window ends that load", async () => {
    surface.instances.set("view-1", "page-1");
    const pass = (): Promise<unknown> => origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", "https://www.example.com/"));
    await pass();

    await origins.stopPassingAsync("view-1", "workspace-1");

    expect(surface.allowedOrigins.get("view-1")).toEqual(SETTINGS);
    await expect(pass()).rejects.toThrow(TypedRedirectAfterAgentException);
    expect([surface.allowedOrigins.get("view-1"), origins.isPassing("view-1")]).toEqual([SETTINGS, false]);
    await origins.endPassingAsync("page-1");
    expect(await pass()).toEqual({ kind: "Allowed", origin: "https://www.example.com" });
  });

  it("forgets the redirects of a view that closed, and that an agent acted on it", async () => {
    surface.instances.set("view-1", "page-1");
    const pass = (): Promise<unknown> => origins.passTypedAsync(new TypedRedirectRequest("page-1", "workspace-1", "https://www.example.com/"));
    await pass();
    await origins.stopPassingAsync("view-1", "workspace-1");
    await pass().catch(() => null);

    origins.forgetView("view-1");

    expect([origins.isPassing("view-1"), await pass()]).toEqual([false, { kind: "Allowed", origin: "https://www.example.com" }]);
  });

  it("refuses a link to a host that holds a star, and keeps and gives nothing", async () => {
    expect(await origins.allowTypedAsync(new TypedAddressRequest("links", "https://*.com/"))).toEqual({ kind: "Refused", reason: "NotAnAddress" });

    expect([keptOrigins("links"), writes(), surface.allowedOrigins.size]).toEqual([[], 0, 0]);
  });

  it("allows an origin in a workspace that no open view has yet, as a link's first page needs, and gives it to that workspace's first view", async () => {
    expect(await origins.allowTypedAsync(new TypedAddressRequest("links", "https://example.com/"))).toEqual({ kind: "Allowed", origin: "https://example.com" });

    expect([keptOrigins("links"), surface.allowedOrigins.size]).toEqual([["https://example.com"], 0]);
    surface.open("view-9", "links");
    await origins.applyAsync("view-9", "links");
    expect(surface.allowedOrigins.get("view-9")).toEqual(["https://docs.example", "http://localhost:3000", "https://example.com"]);
  });

  describe("in the person's own tabs", () => {
    function openTab(viewId: string, instance: string): void {
      surface.instances.set(viewId, instance);
      surface.open(viewId, "links");
    }

    beforeEach(() => {
      openTab("tab-1", "page-1");
      openTab("tab-2", "page-2");
    });

    it("opens them to any website, and no agent's view, nor a view of theirs without a page or that isn't open", async () => {
      surface.instances.set("view-1", "page-9");
      surface.open("bare", "links");

      await Promise.all([origins.applyAsync("tab-1", "links"), origins.applyAsync("view-1", "workspace-1"), origins.applyAsync("bare", "links")]);
      const opened: string[] = [...surface.publicViews];
      surface.close("tab-2");

      await expect(origins.applyAsync("tab-2", "links")).rejects.toThrow();
      expect([opened, [...surface.publicViews]]).toEqual([["tab-1"], ["tab-1"]]);
    });

    it("keeps a tab to the list from an agent's first action until its control ends, whatever changes the list meanwhile, and leaves the others open", async () => {
      await origins.readyAsync("page-1");
      await origins.readyAsync("page-2");

      await origins.holdAsync("page-1", "tab-1", "links");
      const held: string[] = [...surface.publicViews];
      await origins.allowTypedAsync(new TypedAddressRequest("links", "https://example.com/", "page-1"));
      await origins.changeSettingsAsync([]);
      const changed: string[] = [...surface.publicViews];
      await origins.releaseAsync("page-1");

      expect([held, changed, [...surface.publicViews].sort()]).toEqual([["tab-2"], ["tab-2"], ["tab-1", "tab-2"]]);
      expect(surface.allowedOrigins.get("tab-1")).toEqual(["https://example.com"]);
    });

    it("counts what agents begin in a page and in one opened from there, tells whether the person went on after it, and forgets both with the page", async () => {
      const start: readonly unknown[] = [origins.holdCountOf("page-1"), origins.isResumed("page-1")];
      await origins.holdAsync("page-1", "tab-1", "links");
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      const held: readonly unknown[] = [origins.holdCountOf("page-1"), origins.holdCountOf("page-2"), origins.isResumed("page-1")];
      await origins.resumeAsync("page-1");
      const resumed: readonly unknown[] = [origins.holdCountOf("page-1"), origins.isResumed("page-1"), origins.isResumed("page-2")];
      await origins.holdAsync("page-1", "tab-1", "links");
      const again: boolean = origins.isResumed("page-1");
      origins.forgetPage("page-1");

      expect([start, held, resumed, again, origins.holdCountOf("page-1")]).toEqual([[0, false], [2, 1, false], [2, true, false], false, 0]);
    });

    it("closes a tab whose opening still waits for its turn when the agent's action comes", async () => {
      const held: HeldApplies = new HeldApplies(surface);
      const first: Promise<unknown> = origins.readyAsync("page-2");
      const opening: Promise<unknown> = origins.readyAsync("page-1");
      await held.reached;

      const holding: Promise<void> = origins.holdAsync("page-1", "tab-1", "links");
      held.release();
      await Promise.all([first, opening, holding]);

      expect([...surface.publicViews]).toEqual(["tab-2"]);
    });

    it("keeps a tab on the list when another agent acts there before the release of the one before it", async () => {
      await origins.holdAsync("page-1", "tab-1", "links");

      const releasing: Promise<void> = origins.releaseAsync("page-1");
      await origins.holdAsync("page-1", "tab-1", "links");
      await releasing;

      expect([...surface.publicViews]).toEqual([]);
    });

    it("refuses downloads in a tab before an agent acts there, makes those of the page it left wait, and asks nothing for a chat's page", async () => {
      await origins.readyAsync("page-1");
      await origins.applyAsync("view-1", "workspace-1");
      await origins.holdAsync("page-1", "tab-1", "links");
      const held: readonly unknown[] = surface.webViews.callsOf("setDownloadsAsync").slice();
      await origins.releaseAsync("page-1");

      expect(held).toEqual([["tab-1", "Allow"], ["tab-1", "Refuse"]]);
      expect(surface.webViews.callsOf("setDownloadsAsync").slice(2)).toEqual([["tab-1", "Wait"]]);
    });

    it("fails a hold whose tab can still download, so no agent acts there", async () => {
      surface.webViews.answer("setDownloadsAsync", () => Promise.reject(new Error("The window is gone.")));

      await expect(origins.holdAsync("page-1", "tab-1", "links")).rejects.toThrow("The window is gone.");
    });

    it("doesn't open a tab again after a hold that failed until the tab is released", async () => {
      await origins.readyAsync("page-1");
      surface.allowing = () => Promise.reject(new Error("The window is gone."));
      await expect(origins.holdAsync("page-1", "tab-1", "links")).rejects.toThrow("The window is gone.");
      surface.allowing = async () => undefined;

      await origins.readyAsync("page-1");
      const after: string[] = [...surface.publicViews];
      await origins.releaseAsync("page-1");

      expect([after, [...surface.publicViews]]).toEqual([[], ["tab-1"]]);
    });

    it("tells each change of the held tabs and the pages opened from them, and nothing when none changes", async () => {
      const told: unknown[] = [];
      origins.onListed(t => told.push(t.toJson()));

      await origins.holdAsync("page-1", "tab-1", "links");
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-3", "page-9");
      origins.noteOpening("page-2", "page-1");
      const listed: unknown = origins.listed.toJson();
      await origins.releaseAsync("page-1");
      await origins.releaseAsync("page-1");

      expect(told).toEqual([{ held: ["page-1"], opened: [], asking: [] }, { held: ["page-1"], opened: ["page-2"], asking: [] }, { held: [], opened: [], asking: [] }]);
      expect(listed).toEqual({ held: ["page-1"], opened: ["page-2"], asking: [] });
    });

    it("tells that a tab and the pages opened from it are off the list only once their views are open, and lets the person's next step there wait for that", async () => {
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      const told: unknown[] = [];
      origins.onListed(t => told.push([t.toJson(), [...surface.publicViews].sort()]));
      const held: HeldApplies = new HeldApplies(surface);

      const releasing: Promise<void> = origins.releaseAsync("page-1");
      const steps: Promise<unknown> = Promise.all(["page-1", "page-2"].map(t => origins.resumeAsync(t).then(() => surface.publicViews.has(t === "page-1" ? "tab-1" : "tab-2"))));
      await held.reached;
      const listed: unknown = origins.listed.toJson();
      const toldBefore: number = told.length;
      held.release();
      await releasing;

      expect([listed, toldBefore, await steps]).toEqual([{ held: ["page-1"], opened: ["page-2"], asking: [] }, 0, [true, true]]);
      expect(told).toEqual([[{ held: [], opened: [], asking: [] }, ["tab-1", "tab-2"]]]);
    });

    it("tells that a page opened from a held tab is off the list only once its view is open, as the person goes on there", async () => {
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      const told: unknown[] = [];
      origins.onListed(t => told.push([t.toJson(), [...surface.publicViews]]));

      await origins.resumeAsync("page-2");

      expect(told).toEqual([[{ held: ["page-1"], opened: [], asking: [] }, ["tab-2"]]]);
    });

    it("takes a tab off the list also when its view couldn't be opened, as one that closed meanwhile", async () => {
      await origins.holdAsync("page-1", "tab-1", "links");
      const told: unknown[] = [];
      origins.onListed(t => told.push(t.toJson()));
      surface.allowing = () => Promise.reject(new Error("The window is gone."));

      await expect(origins.releaseAsync("page-1")).rejects.toThrow("The window is gone.");

      expect(told).toEqual([{ held: [], opened: [], asking: [] }]);
    });

    it("keeps a page opened from a held tab on the list until its view is open when that tab closes right after the person took it back", async () => {
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      const told: unknown[] = [];
      origins.onListed(t => told.push([t.toJson(), [...surface.publicViews]]));
      const reached: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      const holding: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      surface.allowing = () => {
        surface.allowing = () => {
          reached.resolve();
          return holding.promise;
        };
        return Promise.reject(new Error("The tab closed."));
      };

      const releasing: Promise<unknown> = origins.releaseAsync("page-1").catch((error: unknown) => String(error));
      const step: Promise<boolean> = origins.resumeAsync("page-2").then(() => surface.publicViews.has("tab-2"));
      await reached.promise;
      const listed: unknown = origins.listed.toJson();
      const toldBefore: number = told.length;
      holding.resolve();

      expect([await releasing, await step, listed, toldBefore]).toEqual(["Error: The tab closed.", true, { held: ["page-1"], opened: ["page-2"], asking: [] }, 0]);
      expect(told).toEqual([[{ held: [], opened: [], asking: [] }, ["tab-2"]]]);
    });

    it("opens a page the person goes on in, also one opened from a held tab, and leaves the other pages from there", async () => {
      openTab("tab-3", "page-3");
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      origins.noteOpening("page-3", "page-1");
      const holders: unknown = ["page-1", "page-2", "page-9"].map(t => origins.holdersOf(t));
      await origins.resumeAsync("page-9");
      await origins.resumeAsync("page-2");
      const opened: string[] = [...surface.publicViews];
      await origins.resumeAsync("page-1");

      expect([holders, opened, [...surface.publicViews].sort()]).toEqual([[["page-1"], ["page-1"], []], ["tab-2"], ["tab-1", "tab-2", "tab-3"]]);
    });

    it("forgets a page that is gone, and keeps those opened from it on the list until the person goes on in them", async () => {
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      const told: unknown[] = [];
      origins.onListed(t => told.push(t.toJson()));

      origins.forgetPage("page-9");
      origins.forgetPage("page-1");
      await origins.readyAsync("page-2");
      const kept: string[] = [...surface.publicViews];
      origins.forgetPage("page-2");

      expect([kept, told]).toEqual([[], [{ held: [], opened: ["page-2"], asking: [] }, { held: [], opened: [], asking: [] }]]);
    });

    it("keeps a held tab and each page opened from it on the list after a restart, until the person goes on in each", async () => {
      openTab("tab-3", "page-3");
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      const again: WorkspaceOrigins = new WorkspaceOrigins(surface.webViews, new DatabaseOriginStore(database), new DatabaseHoldStore(database), SETTINGS);
      const listed: unknown = again.listed.toJson();
      for (const page of ["page-1", "page-2", "page-3"])
        await again.readyAsync(page);
      const opened: string[] = [...surface.publicViews];

      await again.resumeAsync("page-1");
      const resumed: string[] = [...surface.publicViews].sort();
      await again.resumeAsync("page-2");

      expect(listed).toEqual({ held: ["page-1", "page-2"], opened: [], asking: [] });
      expect([opened, resumed, [...surface.publicViews].sort()]).toEqual([["tab-3"], ["tab-1", "tab-3"], ["tab-1", "tab-2", "tab-3"]]);
      expect(new DatabaseHoldStore(database).read()).toEqual([]);
    });

    it("opens after a restore only the tabs opened since, those the person went on in and those opened from one of them they took back", async () => {
      openTab("tab-3", "page-3");
      const again: WorkspaceOrigins = new WorkspaceOrigins(surface.webViews, new DatabaseOriginStore(database), new DatabaseHoldStore(database), SETTINGS, true);
      const unknown: readonly string[] = again.meetTabs(["page-1", "tab-without-view"]).map(t => t.id);
      const isOpenAtFirst: readonly boolean[] = ["page-1", "page-2", "page-3"].map(t => again.isOpenPage(t));
      again.noteOpening("page-2", "page-1");
      await again.readyAsync("page-3");
      const isOpenAfterReady: readonly boolean[] = ["page-1", "page-2", "page-3"].map(t => again.isOpenPage(t));
      const met: readonly unknown[] = again.meetTabs(["page-1", "page-2", "page-3"]);
      await again.releaseAsync("page-1");
      const isOpenAfterRelease: readonly boolean[] = ["page-1", "page-2", "page-3"].map(t => again.isOpenPage(t));
      again.forgetPage("page-3");

      expect([unknown, met]).toEqual([["tab-1"], []]);
      expect([isOpenAtFirst, isOpenAfterReady, isOpenAfterRelease]).toEqual([[false, false, false], [false, false, true], [true, true, true]]);
      expect([again.isOpenPage("page-3"), origins.meetTabs(["page-1"])]).toEqual([false, []]);
      expect(new DatabaseHoldStore(database).read()).toEqual(["tab-without-view"]);
    });

    it("keeps the mark of a page another held tab still keeps to the list, and drops each mark once its page is freed or gone", async () => {
      const marks = (): readonly string[] => new DatabaseHoldStore(database).read();
      await origins.holdAsync("page-1", "tab-1", "links");
      await origins.holdAsync("page-2", "tab-2", "links");
      origins.noteOpening("page-3", "page-1");
      origins.noteOpening("page-4", "page-3");
      const read: (readonly string[])[] = [marks()];

      await origins.releaseAsync("page-1");
      read.push(marks());
      origins.noteOpening("page-1", "page-2");
      await origins.holdAsync("page-1", "tab-1", "links");
      await origins.releaseAsync("page-1");
      read.push(marks());
      origins.forgetPage("page-1");
      read.push(marks());
      await origins.releaseAsync("page-2");

      expect([...read, marks()]).toEqual([["page-1", "page-2", "page-3", "page-4"], ["page-2"], ["page-2", "page-1"], ["page-2"], []]);
    });

    it("holds no tab and opens no page whose mark can't be kept, and opens a freed one whose mark can't be dropped", async () => {
      await origins.readyAsync("page-1");
      database.failNext("run", new Error("disk I/O error"));
      await expect(origins.holdAsync("page-1", "tab-1", "links")).rejects.toThrow("disk I/O error");
      const unheld: unknown = origins.listed.toJson();
      await origins.holdAsync("page-1", "tab-1", "links");
      database.failNext("run", new Error("disk I/O error"));
      expect(() => origins.noteOpening("page-2", "page-1")).toThrow("disk I/O error");
      const listed: unknown = origins.listed.toJson();
      database.failNext("run", new Error("disk I/O error"));

      await expect(origins.releaseAsync("page-1")).rejects.toThrow("disk I/O error");

      expect([unheld, listed, [...surface.publicViews]]).toEqual([{ held: [], opened: [], asking: [] }, { held: ["page-1"], opened: [], asking: [] }, ["tab-1"]]);
    });

    it("gives nothing as a page that was never held is released", async () => {
      await origins.releaseAsync("page-1");

      expect(surface.allowedOrigins.size).toBe(0);
    });

    it("keeps the pages opened from a held tab, and from those, on the list until that tab is released, and opens one from any other tab at once", async () => {
      openTab("tab-3", "page-3");
      openTab("tab-4", "page-4");
      await origins.holdAsync("page-1", "tab-1", "links");
      const noted: boolean[] = [origins.noteOpening("page-2", "page-1"), origins.noteOpening("page-3", "page-2"), origins.noteOpening("page-4", "page-9")];
      await Promise.all(["page-2", "page-3", "page-4"].map(t => origins.readyAsync(t)));
      const held: string[] = [...surface.publicViews];

      await origins.releaseAsync("page-1");

      expect([noted, held, [...surface.publicViews].sort()]).toEqual([[true, true, false], ["tab-4"], ["tab-1", "tab-2", "tab-3", "tab-4"]]);
    });

    it("keeps a page opened from a held tab on the list while an agent acts on it too, until both are released", async () => {
      openTab("tab-3", "page-3");
      await origins.holdAsync("page-1", "tab-1", "links");
      origins.noteOpening("page-2", "page-1");
      await origins.holdAsync("page-2", "tab-2", "links");
      origins.noteOpening("page-3", "page-2");

      await origins.releaseAsync("page-1");
      const first: string[] = [...surface.publicViews];
      await origins.releaseAsync("page-2");

      expect([first, [...surface.publicViews].sort()]).toEqual([["tab-1"], ["tab-1", "tab-2", "tab-3"]]);
    });

    it("keeps a page opened from a held tab on the list when an agent's control of another tab ends", async () => {
      openTab("tab-3", "page-3");
      await origins.holdAsync("page-1", "tab-1", "links");
      await origins.holdAsync("page-2", "tab-2", "links");
      origins.noteOpening("page-3", "page-1");
      await origins.readyAsync("page-3");

      await origins.releaseAsync("page-2");
      const first: string[] = [...surface.publicViews];
      await origins.releaseAsync("page-1");

      expect([first, [...surface.publicViews].sort()]).toEqual([["tab-2"], ["tab-1", "tab-2", "tab-3"]]);
    });

    it("still refuses to keep a local address the person typed or pressed there", async () => {
      expect(await origins.allowTypedAsync(new TypedAddressRequest("links", "http://192.168.1.2/", "page-1"))).toEqual({ kind: "Refused", reason: "Local" });
      expect(keptOrigins("links")).toEqual([]);
    });
  });
});
