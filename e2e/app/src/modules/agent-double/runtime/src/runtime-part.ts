/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IncomingMessage, ServerResponse } from "node:http";

import type { IShareTarget, IShareTargets } from "@noldova/browser/runtime";
import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import type { IRuntimePart, IRuntimePartContext, IToolEndpoint, IToolsContext, Registration, RequestContext, ToolSession } from "@noldova/desktop.runtime";

import { HeldEvent } from "./held-event.js";
import { PlannedAnswers } from "./planned-answers.js";
import { Resources } from "./resources.js";

export class RuntimePart implements IRuntimePart {
  private readonly answers: PlannedAnswers = new PlannedAnswers();
  private answerer: Registration | null = null;
  private target: IShareTarget | null = null;
  private session: ToolSession | null = null;
  private bindings: string = "";
  private opening: HeldEvent | null = null;
  private closing: HeldEvent | null = null;
  private sharing: HeldEvent | null = null;
  private showing: HeldEvent | null = null;
  private endpoint: IToolEndpoint | null = null;

  public async activateAsync(context: IRuntimePartContext): Promise<void> {
    this.answerer = context.permissions.registerAnswerer(this.answers);
    context.registerMethod(Resources.callToolMethod, { handleAsync: t => this.callToolAsync(context.tools, t) });
    context.registerMethod(Resources.listToolsMethod, { handleAsync: async () => this.openSession(context.tools, null).listTools().map(t => t.name) });
    context.registerMethod(Resources.planAnswerMethod, { handleAsync: async t => this.planAnswer(t) });
    context.registerMethod(Resources.takeQuestionsMethod, { handleAsync: async () => this.answers.takeAsked().map(t => t.toJson()) });
    context.registerMethod(Resources.endSessionMethod, { handleAsync: async () => this.endSession() });
    const opening = new HeldEvent(context.declareEvent(Resources.pageOpeningEvent));
    this.opening = opening;
    context.registerMethod(Resources.openPageMethod, { handleAsync: async t => RuntimePart.publish(opening, t) });
    const closing = new HeldEvent(context.declareEvent(Resources.pageClosingEvent));
    this.closing = closing;
    context.registerMethod(Resources.closePageMethod, { handleAsync: async t => RuntimePart.publish(closing, t) });
    const sharing = new HeldEvent(context.declareEvent(Resources.tabSharingEvent));
    this.sharing = sharing;
    context.registerMethod(Resources.shareTabMethod, { handleAsync: async t => this.shareTab(context, sharing, t) });
    context.registerMethod(Resources.joinTargetMethod, { handleAsync: async () => this.joinTarget(context.tools) });
    const showing = new HeldEvent(context.declareEvent(Resources.cardShowingEvent));
    this.showing = showing;
    context.registerMethod(Resources.showCardMethod, { handleAsync: async t => RuntimePart.publish(showing, t) });
    context.registerMethod(Resources.listenMethod, { handleAsync: async () => RuntimePart.listen(opening, closing, sharing, showing) });
    context.registerMethod(Resources.openToolEndpointMethod, { handleAsync: () => this.openEndpointAsync(context.tools) });
  }

  public async deactivateAsync(): Promise<void> {
    this.endSession();
    this.target?.dispose();
    this.target = null;
    this.answerer?.[Symbol.dispose]();
    this.answerer = null;
    this.opening?.[Symbol.dispose]();
    this.opening = null;
    this.closing?.[Symbol.dispose]();
    this.closing = null;
    this.sharing?.[Symbol.dispose]();
    this.sharing = null;
    this.showing?.[Symbol.dispose]();
    this.showing = null;
    this.endpoint?.[Symbol.dispose]();
    this.endpoint = null;
  }

  private async callToolAsync(tools: IToolsContext, request: RequestContext): Promise<JsonValue> {
    const payload = JsonReader.fromValue(request.payload);
    const bindings: JsonObject | null = payload.hasField(Resources.bindingsField) ? payload.readObject(Resources.bindingsField).toJson() : null;
    const result = await this.openSession(tools, bindings).callAsync(payload.readString(Resources.nameField), payload.readObject(Resources.inputField).toJson(), { signal: request.signal });
    return result.toJson();
  }

  // A tool endpoint on loopback, as an app opens one for its agents, so a test can name its port; it answers every request
  // that passes the endpoint's checks with no content.
  private async openEndpointAsync(tools: IToolsContext): Promise<string> {
    this.endpoint ??= await tools.openEndpointAsync({ handleAsync: RuntimePart.answerEmptyAsync });
    return this.endpoint.url;
  }

  private static async answerEmptyAsync(request: IncomingMessage, response: ServerResponse): Promise<void> {
    request.resume();
    response.writeHead(204).end();
  }

  private static publish(event: HeldEvent, request: RequestContext): null {
    event.publish(request.payload);
    return null;
  }

  private static listen(...events: readonly HeldEvent[]): null {
    for (const event of events)
      event.listen();
    return null;
  }

  private shareTab(context: IRuntimePartContext, sharing: HeldEvent, request: RequestContext): null {
    const payload = JsonReader.fromValue(request.payload);
    const url = payload.readString(Resources.urlField);
    if (payload.hasField(Resources.targetLabelField)) {
      const service = context.findService(Resources.shareTargetsService, (value): value is IShareTargets =>
        "version" in value && value.version === 1 && "register" in value && Object.isFunction(value.register));
      if (Object.isNull(service))
        throw new Error("Browser did not publish its share target service.");
      const targetLabel = payload.readString(Resources.targetLabelField);
      this.target?.dispose();
      this.target = service.register({ targetLabel, audienceNotice: "All current and future members can use this site." });
      sharing.publish({ url, targetId: this.target.targetId, targetLabel });
    }
    else
      sharing.publish({ url, session: this.openSession(context.tools, null).id, agentName: payload.readString(Resources.agentNameField) });
    return null;
  }

  private joinTarget(tools: IToolsContext): null {
    if (Object.isNull(this.target))
      throw new Error("Register a recipient before joining it.");
    this.endSession();
    this.target.bind(this.openSession(tools, { shareTargetId: this.target.targetId }));
    return null;
  }

  private planAnswer(request: RequestContext): null {
    const payload = JsonReader.fromValue(request.payload);
    this.answers.plan(payload.readString(Resources.actionField), payload.readString(Resources.answerField));
    return null;
  }

  private endSession(): null {
    this.session?.end();
    this.session = null;
    return null;
  }

  private openSession(tools: IToolsContext, bindings: JsonObject | null): ToolSession {
    if (!Object.isNull(bindings) && JSON.stringify(bindings) !== this.bindings)
      this.endSession();
    if (Object.isNull(this.session)) {
      this.session = tools.openSession(Resources.sessionScope, bindings ?? {});
      this.bindings = JSON.stringify(bindings ?? {});
    }
    return this.session;
  }
}
