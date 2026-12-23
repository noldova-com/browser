/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { EntryKind } from "../../../src/app/enums/entry-kind.ts";
import { EntryReading } from "../../../src/app/models/entry-reading.ts";
import { EntryReader } from "../../../src/app/services/entry-reader.ts";

describe("EntryReader", () => {
  it.each([
    "file:/Users/me/My Documents", "file:///etc/hosts", "javascript:alert(1)", "javascript: alert(1)", "C:/Users/me/My Documents", "mailto:a@example.com", "ftp://example.com", "note:today",
    "user:pass word@host", "user: pass word@host", "https://user:password@host.example", "user@example.com", "user:password@host.example", "1:2@host",
    "localhost:3000/my page", "192.168.1.5/a b", "[::1]:3000/a b", "https://localhost:3000/a b",
    "https://exa mple.com", "http://a b", "https://", "", "   "
  ])("refuses %j and offers no search for it", (text: string) => {
    expect(EntryReader.read(text, [])).toStrictEqual(new EntryReading(text.trim(), EntryKind.Refused, false));
  });

  it.each([
    "localhost", "localhost:3000", "http://localhost:3000", "app.localhost:4200/x", "127.0.0.1", "192.168.1.5:8080", "10.1", "127.1:9000", "169.254.1.1", "box.local", "printer.local.:631/jobs",
    "0.0.0.0:3000", "[::]:3000", "[::1]:3000", "[fd00::1]", "localhost?q=words"
  ])("reads %j as an address on this computer or its network, and offers no search for it", (text: string) => {
    expect(EntryReader.read(text, [])).toStrictEqual(new EntryReading(text, EntryKind.Address, false));
  });

  it.each([
    "2026", "3.14", "1.2.3", "2130706433", "rust borrow checker", "weather", "nas", "c#", "c++", "50%", "AT&T", "3,14", "@angular", "what is this: a test", "localhost is down",
    "site:example.com rust", "0x10", "what's up?"
  ])("reads %j as words to search for", (text: string) => {
    expect(EntryReader.read(` ${text} `, [])).toStrictEqual(new EntryReading(text, EntryKind.Search, true));
  });

  it.each(["example.com", "node.js", "8.8.8.8", "https://example.com/a?b=c", "https://nas/", "example.com:8080/app", "[2606:4700::1111]"])(
    "reads %j as an address, and offers to search for it",
    (text: string) => {
      expect(EntryReader.read(text, [])).toStrictEqual(new EntryReading(text, EntryKind.Address, true));
    });

  it.each(["nas:8080", "TCP/IP", "@angular/core", "\\\\server\\share"])("refuses %j as an address, and offers to search for it", (text: string) => {
    expect(EntryReader.read(text, [])).toStrictEqual(new EntryReading(text, EntryKind.Refused, true));
  });
});
