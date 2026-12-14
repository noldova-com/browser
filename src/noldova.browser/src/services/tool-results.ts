/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolContent, ToolResult } from "@noldova/desktop.runtime";

import { BrowserLimits } from "../models/browser-limits.ts";
import type { ShownElement } from "../models/shown-element.ts";
import { ShownPage } from "../models/shown-page.ts";
import { Resources } from "../resources.ts";
import type { JsonObject } from "../types/json-value.ts";

export class ToolResults {
  public static text(text: string, page: ShownPage): ToolResult {
    return new ToolResult([ToolContent.fromText(text, null)], ToolResults.shown(page, null));
  }

  // `isLoaded` is false when a navigation the call started was still loading as the call ended.
  public static status(message: string): ToolResult {
    return new ToolResult([ToolContent.fromText(message, null)]);
  }

  public static done(message: string, origin: string, page: ShownPage, element: ShownElement | null, isLoaded: boolean): ToolResult {
    const loading: readonly ToolContent[] = isLoaded ? [] : [ToolContent.fromText(Resources.stillLoading, null)];
    return new ToolResult([ToolContent.fromText(message, null), ...ToolResults.untrusted(origin, [ToolContent.fromText(Resources.formatUrl(page.url), origin)]),
      ...loading], ToolResults.shown(page, element));
  }

  // A shared tab's page on a site the person hasn't allowed there, named by its host alone, since its address and title may hold what the
  // person's sign-ins show there.
  public static doneOnUnallowedSite(message: string, origin: string, element: ShownElement | null): ToolResult {
    return new ToolResult([ToolContent.fromText(message, null), ...ToolResults.untrusted(origin,
      [ToolContent.fromText(Resources.formatUnallowedSite(origin), origin)])], ToolResults.shown(new ShownPage(origin, ""), element));
  }

  public static page(origin: string, content: readonly ToolContent[], page: ShownPage): ToolResult {
    return new ToolResult(ToolResults.untrusted(origin, content), ToolResults.shown(page, null));
  }

  public static untrusted(origin: string, content: readonly ToolContent[]): readonly ToolContent[] {
    return [ToolContent.fromText(Resources.formatPageContent(origin), null), ...content];
  }

  public static shown(page: ShownPage, element: ShownElement | null): JsonObject {
    const text: number = BrowserLimits.maximumShownTextLength;
    const shownPage: JsonObject = { url: ToolResults.cut(ToolResults.shownUrl(page.url), BrowserLimits.maximumShownUrlLength), title: ToolResults.cut(page.title, text) };
    return Object.isNull(element)
      ? { page: shownPage }
      : { page: shownPage, element: { role: ToolResults.cut(element.role, text), name: ToolResults.cut(element.name, text), isSecret: element.isSecret } };
  }

  private static shownUrl(url: string): string {
    const parsed: URL | null = URL.parse(url);
    if (Object.isNull(parsed))
      return "";
    if (parsed.origin !== Resources.opaqueOrigin)
      return `${parsed.origin}${parsed.pathname}`;
    return parsed.protocol === Resources.aboutProtocol ? `${parsed.protocol}${parsed.pathname}` : parsed.protocol;
  }

  private static cut(text: string, limit: number): string {
    const points: readonly string[] = [...text];
    return points.length <= limit ? text : `${points.slice(0, limit - 1).join("")}${Resources.shownCut}`;
  }
}
