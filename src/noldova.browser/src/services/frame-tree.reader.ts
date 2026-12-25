/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MalformedReplyException } from "../exceptions/malformed-reply.exception.ts";
import { ChildDocument } from "../models/child-document.ts";
import { FrameFacts } from "../models/frame-facts.ts";
import { Resources } from "../resources.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";
import { JsonShapes } from "./json-shapes.ts";
import { PageOrigin } from "./page-origin.ts";

export class FrameTreeReader {
  public static read(reply: JsonObject): FrameFacts {
    const tree: JsonValue | undefined = reply[Resources.frameTreeField];
    if (!JsonShapes.isObject(tree))
      throw new MalformedReplyException();
    const frame: JsonValue | undefined = tree[Resources.frameField];
    if (!JsonShapes.isObject(frame))
      throw new MalformedReplyException();
    const url: JsonValue | undefined = FrameTreeReader.urlOf(frame);
    const origin: JsonValue | undefined = frame[Resources.securityOriginField];
    const documentId: JsonValue | undefined = frame[Resources.loaderIdField];
    const frameId: JsonValue | undefined = frame[Resources.idField];
    const failed: JsonValue | undefined = frame[Resources.unreachableUrlField];
    if (typeof url !== "string" || typeof origin !== "string" || typeof documentId !== "string" || typeof frameId !== "string")
      throw new MalformedReplyException();
    const documents: ChildDocument[] = [];
    return new FrameFacts(url, PageOrigin.of(origin), documentId, frameId, typeof failed === "string" ? failed : null,
      FrameTreeReader.readChildOrigins(tree, frameId, documents), documents, frame[Resources.mimeTypeField] === Resources.pdfType);
  }

  private static readChildOrigins(tree: JsonObject, parentId: string, documents: ChildDocument[]): readonly string[] {
    const children: JsonValue | undefined = tree[Resources.childFramesField];
    if (Object.isUndefined(children))
      return [];
    if (!JsonShapes.isArray(children))
      return [Resources.opaquePageOrigin];
    return children.flatMap(child => {
      if (!JsonShapes.isObject(child))
        return [Resources.opaquePageOrigin];
      const frame: JsonValue | undefined = child[Resources.frameField];
      if (!JsonShapes.isObject(frame))
        return [Resources.opaquePageOrigin];
      const { id, loaderId, securityOrigin, url, unreachableUrl } = frame;
      if (!Object.isString(id) || !id || !Object.isString(loaderId) || !loaderId
        || !Object.isString(url) || !Object.isString(securityOrigin) || !Object.isUndefined(unreachableUrl))
        return [Resources.opaquePageOrigin];
      documents.push(new ChildDocument(parentId, id, loaderId));
      const origins = FrameTreeReader.readChildOrigins(child, id, documents);
      return [PageOrigin.of(securityOrigin), ...origins];
    });
  }

  // A frame's whole URL: the protocol gives its fragment apart, in `urlFragment`, with its "#".
  public static urlOf(frame: JsonObject): JsonValue | undefined {
    const url: JsonValue | undefined = frame[Resources.urlField];
    const fragment: JsonValue | undefined = frame[Resources.urlFragmentField];
    return typeof url === "string" && typeof fragment === "string" ? `${url}${fragment}` : url;
  }
}
