/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { RefusedRequest } from "../../../src/app/enums/refused-request.ts";
import { ViewEventKind } from "../../../src/app/enums/view-event-kind.ts";
import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import { ViewFilesEvent } from "../../../src/app/models/view-files-event.ts";
import { ViewEvent } from "../../../src/app/models/view-event.ts";
import { PaneHearing } from "../../../src/app/services/pane-hearing.ts";

describe("ViewFilesEvent", () => {
  it("is the event of a page that got files, as a view event of its kind", () => {
    const event: ViewFilesEvent = new ViewFilesEvent();

    expect(event).toBeInstanceOf(ViewEvent);
    expect([event.kind]).toEqual([ViewEventKind.FilesGiven]);
  });

  it("takes a refused file's line away, and has the hearing change the status by it", () => {
    const event: ViewFilesEvent = new ViewFilesEvent();
    const changes: ViewEvent[] = [];
    const hearing: PaneHearing = new PaneHearing(t => changes.push(t));

    event.followIn(hearing);

    expect(event.applyTo(PaneStatus.empty.refuseRequest(RefusedRequest.FileChooser)).refusedRequest).toBeNull();
    expect(changes).toStrictEqual([event]);
  });
});
