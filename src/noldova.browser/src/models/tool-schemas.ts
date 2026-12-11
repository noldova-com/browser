/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDeadline, type IToolHints, type IToolRiskRange, ToolRisk } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import type { JsonObject } from "../types/json-value.ts";
import { BrowserLimits } from "./browser-limits.ts";

export class ToolSchemas {
  public static readonly acting: IToolHints = { isReadOnly: false, isDestructive: true, isOpenWorld: true };
  public static readonly reading: IToolHints = { isReadOnly: true, isDestructive: false, isOpenWorld: true };
  // A read raises no request of its own, but one in a tab the person shared asks for the tab's site first.
  public static readonly readingRisk: IToolRiskRange = { default: ToolRisk.Low, maximum: ToolRisk.Medium };
  public static readonly reference: JsonObject = { type: Resources.stringSchemaType, minLength: 1 };
  public static readonly tab: JsonObject = { type: Resources.stringSchemaType, minLength: 1, maxLength: BrowserLimits.maximumReferenceLength };
  public static readonly output: JsonObject = ToolSchemas.objectSchema({
    page: ToolSchemas.objectSchema({
      url: { type: Resources.stringSchemaType, maxLength: BrowserLimits.maximumShownUrlLength },
      title: { type: Resources.stringSchemaType, maxLength: BrowserLimits.maximumShownTextLength }
    }, [Resources.urlField, Resources.titleField]),
    element: ToolSchemas.objectSchema({
      role: { type: Resources.stringSchemaType, maxLength: BrowserLimits.maximumShownTextLength },
      name: { type: Resources.stringSchemaType, maxLength: BrowserLimits.maximumShownTextLength },
      isSecret: { type: Resources.booleanSchemaType }
    }, [Resources.roleField, Resources.nameField, Resources.isSecretField])
  }, [Resources.pageField]);
  public static readonly stepDeadline: IToolDeadline = { default: Resources.stepDeadlineMilliseconds, maximum: Resources.maximumDeadlineMilliseconds };
  public static readonly waitDeadline: IToolDeadline = {
    default: BrowserLimits.maximumWaitMilliseconds + Resources.waitAnswerMarginMilliseconds,
    maximum: Resources.maximumDeadlineMilliseconds
  };

  public static objectSchema(properties: JsonObject, required: readonly string[]): JsonObject {
    return { type: Resources.objectSchemaType, properties, required: [...required], additionalProperties: false };
  }
}
