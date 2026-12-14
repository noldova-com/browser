/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewInfo } from "@noldova/desktop.protocol";
import type { IRuntimeWebViews, ToolCall } from "@noldova/desktop.runtime";

import { PageNotOpenException } from "../exceptions/page-not-open.exception.ts";
import { PageUnboundException } from "../exceptions/page-unbound.exception.ts";
import { TabNotSharedException } from "../exceptions/tab-not-shared.exception.ts";
import { BrowserLimits } from "../models/browser-limits.ts";
import { SessionPage } from "../models/session-page.ts";
import type { TabShare } from "../models/tab-share.ts";
import type { TabShares } from "../models/tab-shares.ts";
import { Resources } from "../resources.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";
import { InputValidator } from "./input.validator.ts";

export class SessionPages {
  private readonly webViews: IRuntimeWebViews;
  private readonly shares: TabShares;

  public constructor(webViews: IRuntimeWebViews, shares: TabShares) {
    this.webViews = webViews;
    this.shares = shares;
  }

  // The page a call acts on: the tab it names, or the session's own page without one. Only the session's own page, or a tab the person
  // shared with the session, can be named.
  public find(call: ToolCall): SessionPage {
    const input: JsonObject = InputValidator.readObject(call.arguments);
    if (Object.isUndefined(input[Resources.tabField]))
      return this.findOwn(call);
    const tab: string = InputValidator.readText(input, Resources.tabField, BrowserLimits.maximumReferenceLength);
    const share: TabShare | null = this.shares.find(tab);
    if (!Object.isNull(share) && !Object.isNull(this.shares.access(call, share)))
      return this.findShared(share);
    if (call.bindings[Resources.pageBinding] === tab)
      return this.findOwn(call);
    throw new TabNotSharedException();
  }

  // The session's own page, the one the app bound to it, which the person's own tabs never are.
  public findOwn(call: ToolCall): SessionPage {
    const instance: JsonValue | undefined = call.bindings[Resources.pageBinding];
    const profileKey: JsonValue | undefined = call.bindings[Resources.profileKeyBinding];
    if (!Object.isString(instance) || !Object.isString(profileKey) || profileKey === Resources.linkProfile)
      throw new PageUnboundException();
    const view: WebViewInfo = this.findView(instance);
    if (view.profileKey !== profileKey)
      throw new PageUnboundException();
    const agentName: JsonValue | undefined = call.bindings[Resources.agentNameBinding];
    return new SessionPage(view.id, instance, profileKey, Object.isString(agentName) ? agentName : "");
  }

  // A tab the person shared, which shows in their own workspace.
  public findShared(share: TabShare): SessionPage {
    const view: WebViewInfo = this.findView(share.instance);
    if (view.profileKey !== Resources.linkProfile)
      throw new TabNotSharedException();
    return new SessionPage(view.id, share.instance, view.profileKey, share.agentName, true);
  }

  private findView(instance: string): WebViewInfo {
    const views: readonly WebViewInfo[] = this.webViews.list().filter(t => t.pane.name.text === Resources.pageDocument && t.pane.instance === instance);
    const view: WebViewInfo | undefined = views[0];
    if (Object.isUndefined(view))
      throw new PageNotOpenException(instance);
    if (views.length > 1)
      throw new PageUnboundException();
    return view;
  }
}
