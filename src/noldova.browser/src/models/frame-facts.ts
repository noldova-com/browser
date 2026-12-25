/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChildDocument } from "./child-document.ts";

export class FrameFacts {
  public readonly url: string;
  public readonly origin: string;
  public readonly documentId: string;
  public readonly frameId: string;
  // The address a failed load couldn't reach, while the frame shows the engine's error page for it.
  public readonly failedUrl: string | null;
  // The origins of the frames inside the main frame, at every depth, each as often as a frame has it.
  public readonly childOrigins: readonly string[];
  // Whether the frame shows a PDF, which has nothing an agent can read.
  public readonly isPdf: boolean;

  private readonly childDocuments: readonly ChildDocument[];

  public constructor(url: string, origin: string, documentId: string, frameId: string, failedUrl: string | null, childOrigins: readonly string[] = [],
    childDocuments: readonly ChildDocument[] = [], isPdf: boolean = false) {
    this.url = url;
    this.origin = origin;
    this.documentId = documentId;
    this.frameId = frameId;
    this.failedUrl = failedUrl;
    this.childOrigins = childOrigins;
    this.childDocuments = childDocuments;
    this.isPdf = isPdf;
  }

  public matchesTree(other: FrameFacts): boolean {
    return this.matchesDocument(other) && this.childDocuments.length === other.childDocuments.length
      && this.childDocuments.every((document, index) => document.matches(other.childDocuments[index]))
      && this.childOrigins.length === other.childOrigins.length && this.childOrigins.every((value, index) => value === other.childOrigins[index]);
  }

  public matchesDocument(other: FrameFacts): boolean {
    return this.frameId === other.frameId && this.documentId === other.documentId && this.origin === other.origin
      && this.url === other.url && this.failedUrl === other.failedUrl;
  }

  // The address the frame is at for the person: the one that failed to load, rather than the error page's own.
  public get address(): string {
    return this.failedUrl ?? this.url;
  }
}
