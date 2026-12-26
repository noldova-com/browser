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

// Electron keeps one listener for each of these events, the last one set.
type RequestEvent = "onCompleted" | "onErrorOccurred";

type RequestListener = (details: unknown) => void;

interface IRequestProfile {
  readonly webRequest: Record<RequestEvent, (listener: RequestListener) => void>;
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

export class ViewRequests {
  private readonly application: ElectronApplication;
  private readonly carried: ViewRequest[];

  private constructor(application: ElectronApplication, carried: readonly ViewRequest[]) {
    this.application = application;
    this.carried = [...carried];
  }

  public static async watchAsync(application: ElectronApplication, carried: readonly ViewRequest[] = []): Promise<ViewRequests> {
    await application.evaluate(({ app, session }) => {
      // The app hears how each request ends too, which its cache needs, so the listener below comes beside the app's own and not in its place.
      const openProfile: (...rest: unknown[]) => IRequestProfile = session.fromPartition.bind(session);
      const joined = new WeakSet<object>();
      session.fromPartition = (...rest: unknown[]): IRequestProfile => {
        const profile = openProfile(...rest);
        if (joined.has(profile))
          return profile;
        joined.add(profile);
        for (const name of ["onCompleted", "onErrorOccurred"] as const) {
          const listeners: RequestListener[] = [];
          const listen = profile.webRequest[name].bind(profile.webRequest);
          profile.webRequest[name] = (listener: RequestListener): void => {
            listeners.push(listener);
            listen(details => listeners.forEach(t => t(details)));
          };
        }
        return profile;
      };
      const records: { url: string; error: string | null; address: string | null }[] = [];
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
          records.push({ url: details.url, error: null, address: details.ip ?? null });
          completed?.(details);
        });
        webRequest.onErrorOccurred(details => {
          inFlight.delete(details.id);
          records.push({ url: details.url, error: details.error, address: null });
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
    const records = await this.application.evaluate(() => [...globalThis.noldovaViewRequests ?? []]);
    return [...this.carried, ...records.map(t => new ViewRequest(t.url, t.error))];
  }

  public async addressesAsync(url: string): Promise<readonly (string | null)[]> {
    return this.application.evaluate((_electron, href) => (globalThis.noldovaViewRequests ?? []).filter(t => t.url === href && t.error === null).map(t => t.address), url);
  }

  public async takeAsync(): Promise<readonly ViewRequest[]> {
    const records = await this.application.evaluate(() => globalThis.noldovaViewRequests?.splice(0) ?? []);
    return [...this.carried.splice(0), ...records.map(t => new ViewRequest(t.url, t.error))];
  }
}
