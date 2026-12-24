/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { FilterDownloadException } from "../../src/exceptions/filter-download.exception.ts";
import { Resources } from "../../src/resources.ts";
import { Download } from "../../src/services/download.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";

const { signal }: AbortController = new AbortController();

describe("Download", () => {
  it("follows a redirect only when it may, and gives up on one that leads around", async () => {
    await using server: FilterServer = await FilterServer.startAsync();

    const followed: Uint8Array = await Download.readAsync(server.address("/moved.txt"), "follow", 40_000, signal);

    expect(new TextDecoder().decode(followed)).toBe(server.list);
    await expect(Download.readAsync(server.address("/moved.txt"), "error", 40_000, signal)).rejects.toThrow(FilterDownloadException);
    server.requests.length = 0;
    await expect(Download.readAsync(server.address("/around.zip"), "follow", 40_000, signal)).rejects.toThrow("the server answered 302");
    expect(server.requests.length).toBe(Resources.maximumDownloadRedirects + 1);
  });

  it("follows no redirect to another scheme, so a list asked over https never comes over http", async () => {
    await using server: FilterServer = await FilterServer.startAsync();

    await expect(Download.readAsync(server.address("/other-scheme.zip"), "follow", 40_000, signal)).rejects.toThrow("the server answered 302");
    expect(server.requests).toEqual(["/other-scheme.zip"]);
  });

  it("stops an answer that never comes once its time is over", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    server.holdsArchive = true;

    await expect(Download.readAsync(server.address("/scriptlets.zip"), "error", 50, signal)).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("stops an answer that stalls after its first bytes once its time is over", async () => {
    await using server: FilterServer = await FilterServer.startAsync();

    await expect(Download.readAsync(server.address("/stalled.txt"), "error", 500, signal)).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("refuses a small answer that unpacks past the limit, also when its server closed the connection meanwhile", async () => {
    await using server: FilterServer = await FilterServer.startAsync();

    await expect(Download.readAsync(server.address("/unpacks.txt"), "error", 40_000, signal)).rejects.toThrow(Resources.filterListTooLarge);
  });

  it("gives up on a connection that closes without an answer", async () => {
    await using server: FilterServer = await FilterServer.startAsync();

    await expect(Download.readAsync(server.address("/upgraded.txt"), "error", 40_000, signal)).rejects.toThrow(Resources.noAnswer);
  });

  it("fails an answer that names no length when its connection is reset, and reads the whole of one whose server closes it", async () => {
    await using server: FilterServer = await FilterServer.startAsync();

    await expect(Download.readAsync(server.address("/reset.txt"), "error", 40_000, signal)).rejects.toMatchObject({ code: "ECONNRESET" });
    const whole: Uint8Array = await Download.readAsync(server.address("/plain.txt"), "error", 40_000, signal);

    expect(new TextDecoder().decode(whole)).toBe(server.list);
  });

  it("keeps a list that had arrived whole when its connection fails while the list is unpacked", async () => {
    await using server: FilterServer = await FilterServer.startAsync();
    server.list = "||ads.example^\n".repeat(200_000);
    FilterServer.failOnceArrived(new Error("reset"));

    const read: Uint8Array = await Download.readAsync(server.address("/packed.txt"), "error", 40_000, signal);

    expect(read.byteLength).toBe(server.list.length);
  });

  it("asks an https address over TLS alone", async () => {
    await using server: FilterServer = await FilterServer.startAsync();

    await expect(Download.readAsync(server.address("/list.txt").replace("http:", "https:"), "error", 40_000, signal)).rejects.toMatchObject({ code: expect.stringMatching(/SSL|EPROTO|ECONNRESET/u) });
    expect(server.requests).toEqual([]);
  });
});
