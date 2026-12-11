/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolFailureCode } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import { CallFailureException } from "./call-failure.exception.ts";

// A capture of a shared tab whose page holds a frame from another site the person hasn't allowed there, which the image would show with
// the person's sign-ins on that site.
export class FrameNotSharedException extends CallFailureException {
  public override readonly reason: ToolFailureCode = ToolFailureCode.Unavailable;
  public override readonly moduleCode: string | null = Resources.frameNotSharedCode;

  public constructor(origins: readonly string[]) {
    super(Resources.formatFrameNotShared(origins.map(t => Resources.formatHost(t))));
  }
}
