/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { FixtureServer, FixtureServers } from "./fixture-servers.ts";
import type { TestApp } from "./test-app.ts";

interface IResolvedHost {
  readonly endpoints: readonly object[];
}

interface IRequestDetails {
  readonly url: string;
  readonly fromCache?: boolean;
}

type DetailsListener = (details: IRequestDetails, ...rest: unknown[]) => void;

interface IPublicProfile {
  resolveHost(host: string, ...rest: unknown[]): Promise<IResolvedHost>;
  readonly webRequest: Record<"onHeadersReceived" | "onResponseStarted", (listener: DetailsListener) => void>;
}

interface IPublicHost {
  readonly name: string;
  readonly address: string;
}

// A site that the app reaches without the recording proxy and takes for a public one, though its fixture server is on this computer, so the app keeps its files as it
// keeps a real site's. The app is told the address of a documentation network (203.0.113.7, RFC 5737) for it.
export class InternetSite {
  private static readonly NAME: string = "loopback.example";
  private static readonly ADDRESS: string = "203.0.113.7";

  // A name the launch settings map to this computer and let past the proxy.
  public static startAsync(servers: FixtureServers, pages: Readonly<Record<string, string>>): Promise<FixtureServer> {
    return servers.startAsync(InternetSite.NAME, pages);
  }

  // Each start of the app needs it anew, before the first view of the profile that opens the site.
  public static async countAsPublicAsync(app: TestApp): Promise<void> {
    await app.application.evaluate(({ session }, known: IPublicHost): void => {
      const openProfile: (...rest: unknown[]) => IPublicProfile = session.fromPartition.bind(session);
      const told = new WeakSet<object>();
      session.fromPartition = (...rest: unknown[]): IPublicProfile => {
        const profile = openProfile(...rest);
        if (told.has(profile))
          return profile;
        told.add(profile);
        const resolveAsync = profile.resolveHost.bind(profile);
        profile.resolveHost = async (host: string, ...how: unknown[]): Promise<IResolvedHost> =>
          host === known.name ? { endpoints: [{ address: known.address, family: "ipv4" }] } : resolveAsync(host, ...how);
        for (const name of ["onHeadersReceived", "onResponseStarted"] as const) {
          const listen = profile.webRequest[name].bind(profile.webRequest);
          profile.webRequest[name] = (listener: DetailsListener): void => listen((details, ...others) => {
            if (Reflect.has(details, "ip") && new URL(details.url).hostname === known.name)
              Reflect.set(details, "ip", known.address);
            listener(details, ...others);
          });
        }
        return profile;
      };
    }, { name: InternetSite.NAME, address: InternetSite.ADDRESS });
  }
}
