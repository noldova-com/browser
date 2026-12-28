/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication } from "playwright/test";

interface ICompletedRequest {
  readonly id: number;
  readonly url: string;
  readonly ip?: string;
}

interface IFailedRequest {
  readonly id: number;
  readonly url: string;
  readonly error: string;
}

interface IViewWebRequest {
  onSendHeaders(listener: (details: { id: number; url: string }) => void): void;
  onCompleted(listener: (details: ICompletedRequest) => void): void;
  onErrorOccurred(listener: (details: IFailedRequest) => void): void;
}

interface IRequestSession {
  readonly webRequest: IViewWebRequest;
}

interface IViewContents {
  getType(): string;
  readonly session: IRequestSession;
}

export class ViewRequest {
  public readonly url: string;
  public readonly error: string | null;

  public constructor(url: string, error: string | null) {
    this.url = url;
    this.error = error;
  }
}

// A request's end, with the time the view's session reported it, in milliseconds since 1970.
export class ViewRequestEnd {
  public readonly request: ViewRequest;
  public readonly time: number;

  public constructor(request: ViewRequest, time: number) {
    this.request = request;
    this.time = time;
  }
}

export class ViewRequests {
  private readonly application: ElectronApplication;
  private readonly carried: ViewRequestEnd[];

  private constructor(application: ElectronApplication, carried: readonly ViewRequestEnd[]) {
    this.application = application;
    this.carried = [...carried];
  }

  public static async watchAsync(application: ElectronApplication, carried: readonly ViewRequestEnd[] = []): Promise<ViewRequests> {
    await application.evaluate(({ app }) => {
      const records: { url: string; error: string | null; address: string | null; time: number }[] = [];
      const inFlight = new Map<number, string>();
      globalThis.noldovaViewRequests = records;
      globalThis.noldovaViewRequestsInFlight = inFlight;
      const watched = new WeakSet<object>();
      // Electron keeps one listener for each of a session's events, and Noldova Desktop follows its requests' ends too, so its listeners are
      // kept as it sets them, and the record's own call them.
      const completions = new WeakMap<object, (details: ICompletedRequest) => void>();
      const failures = new WeakMap<object, (details: IFailedRequest) => void>();
      app.on("session-created", ({ webRequest }: IRequestSession) => {
        const complete = webRequest.onCompleted.bind(webRequest);
        const fail = webRequest.onErrorOccurred.bind(webRequest);
        webRequest.onCompleted = listener => {
          completions.set(webRequest, listener);
          complete(listener);
        };
        webRequest.onErrorOccurred = listener => {
          failures.set(webRequest, listener);
          fail(listener);
        };
      });
      app.on("web-contents-created", (_event: unknown, contents: IViewContents) => {
        if (contents.getType() !== "webview" || watched.has(contents.session))
          return;
        watched.add(contents.session);
        const { webRequest } = contents.session;
        const completed = completions.get(webRequest);
        const failed = failures.get(webRequest);
        webRequest.onSendHeaders(details => {
          inFlight.set(details.id, details.url);
        });
        webRequest.onCompleted(details => {
          inFlight.delete(details.id);
          records.push({ url: details.url, error: null, address: details.ip ?? null, time: Date.now() });
          completed?.(details);
        });
        webRequest.onErrorOccurred(details => {
          inFlight.delete(details.id);
          records.push({ url: details.url, error: details.error, address: null, time: Date.now() });
          failed?.(details);
        });
      });
    });
    return new ViewRequests(application, carried);
  }

  public async inFlightAsync(): Promise<readonly string[]> {
    return this.application.evaluate(() => [...globalThis.noldovaViewRequestsInFlight?.values() ?? []]);
  }

  public async peekAsync(): Promise<readonly ViewRequest[]> {
    return (await this.peekEndsAsync()).map(t => t.request);
  }

  public async peekEndsAsync(): Promise<readonly ViewRequestEnd[]> {
    const records = await this.application.evaluate(() => [...globalThis.noldovaViewRequests ?? []]);
    return [...this.carried, ...records.map(t => new ViewRequestEnd(new ViewRequest(t.url, t.error), t.time))];
  }

  public async addressesAsync(url: string): Promise<readonly (string | null)[]> {
    return this.application.evaluate((_electron, href) => (globalThis.noldovaViewRequests ?? []).filter(t => t.url === href && t.error === null).map(t => t.address), url);
  }

  public async takeAsync(): Promise<readonly ViewRequestEnd[]> {
    const records = await this.application.evaluate(() => globalThis.noldovaViewRequests?.splice(0) ?? []);
    return [...this.carried.splice(0), ...records.map(t => new ViewRequestEnd(new ViewRequest(t.url, t.error), t.time))];
  }
}
