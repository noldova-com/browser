/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.ts";
import { ClosePageArgumentsInvalidException } from "../exceptions/close-page-arguments-invalid.exception.ts";
import { PageClosing } from "../models/page-closing.ts";
import { PageAnswers } from "./page-answers.ts";

export class ClosePageArguments {
  public static isValid(commandArguments: JsonValue): boolean {
    return !Object.isNull(ClosePageArguments.tryRead(commandArguments));
  }

  public static read(commandArguments: JsonValue): PageClosing {
    const closing: PageClosing | null = ClosePageArguments.tryRead(commandArguments);
    if (Object.isNull(closing))
      throw new ClosePageArgumentsInvalidException();
    return closing;
  }

  private static tryRead(commandArguments: JsonValue): PageClosing | null {
    if (!PageAnswers.isObject(commandArguments))
      return null;
    const { profileKey, instance } = commandArguments;
    if (!Object.isString(profileKey) || !Resources.profileKeyPattern.test(profileKey) || profileKey === Resources.linkProfile)
      return null;
    if (!Object.isString(instance) || !Resources.instancePattern.test(instance))
      return null;
    return new PageClosing(profileKey, instance);
  }
}
