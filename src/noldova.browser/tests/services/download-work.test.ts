/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { WorkKind } from "@noldova/desktop.protocol";
import { WorkItem } from "@noldova/desktop.runtime";
import { beforeEach, describe, expect, it } from "vitest";

import { DownloadWork } from "../../src/services/download-work.ts";

describe("DownloadWork", () => {
  let open: WorkItem[];
  let begun: unknown[];
  let work: DownloadWork;

  beforeEach(() => {
    open = [];
    begun = [];
    work = new DownloadWork({
      beginWork: (description, kind) => {
        const item: WorkItem = new WorkItem(description, t => open.splice(open.indexOf(t), 1));
        begun.push([description, kind]);
        open.push(item);
        return item;
      }
    });
  });

  it("reports each running download as work of its kind, and ends it when the download ends", () => {
    const counts: number[] = [];
    for (const [view, running] of [["tab-1", 1], ["tab-2", 2], ["tab-1", 0], ["tab-2", 1], ["tab-2", 0]] as const) {
      work.follow(view, running);
      counts.push(open.length);
    }

    expect(counts).toEqual([1, 3, 2, 1, 0]);
    expect(begun).toEqual(Array.from({ length: 3 }, () => ["Downloading a file", new WorkKind("download", "downloads")]));
  });

  it("keeps the same work while the count stays", () => {
    work.follow("tab-1", 2);
    work.follow("tab-1", 2);

    expect([begun.length, open.length]).toEqual([2, 2]);
  });

  it("ends all of it when the part stops", () => {
    work.follow("tab-1", 2);

    work[Symbol.dispose]();

    expect(open).toEqual([]);
  });
});
