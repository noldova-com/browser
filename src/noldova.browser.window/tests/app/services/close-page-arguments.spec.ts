/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { ClosePageArgumentsInvalidException } from "../../../src/app/exceptions/close-page-arguments-invalid.exception.ts";
import { PageClosing } from "../../../src/app/models/page-closing.ts";
import { ClosePageArguments } from "../../../src/app/services/close-page-arguments.ts";

const INSTANCE: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";

describe("ClosePageArguments", () => {
  it("reads the workspace's profile key and the page's instance", () => {
    expect(ClosePageArguments.read({ profileKey: "workspace-1", instance: INSTANCE })).toStrictEqual(new PageClosing("workspace-1", INSTANCE));
    expect(ClosePageArguments.isValid({ profileKey: "workspace-1", instance: INSTANCE })).toBe(true);
  });

  it("refuses arguments that aren't an object, leave a field out or misspell it, or name the person's own links workspace", () => {
    for (const commandArguments of [null, INSTANCE, [INSTANCE], {}, { instance: INSTANCE }, { profileKey: "workspace-1" }, { profileKey: "links", instance: INSTANCE },
      { profileKey: 1, instance: INSTANCE }, { profileKey: "Workspace", instance: INSTANCE },
      { profileKey: "workspace-1", instance: 1 }, { profileKey: "workspace-1", instance: "page-1" }, { profileKey: "workspace-1", instance: INSTANCE.toUpperCase() }]) {
      expect(ClosePageArguments.isValid(commandArguments), JSON.stringify(commandArguments)).toBe(false);
      expect(() => ClosePageArguments.read(commandArguments), JSON.stringify(commandArguments)).toThrow(ClosePageArgumentsInvalidException);
    }
  });
});
