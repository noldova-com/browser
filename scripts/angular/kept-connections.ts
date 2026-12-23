/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Server } from "node:http";

import { Resources } from "../resources.ts";
import type { IViteDevServer } from "./interfaces/i-vite-dev-server.ts";

export class KeptConnections {
  public readonly name: string = Resources.keptConnectionsPluginName;
  public readonly configureServer: (server: IViteDevServer) => void = server => {
    if (server.httpServer instanceof Server)
      server.httpServer.keepAliveTimeout = Resources.keptConnectionsMilliseconds;
  };
}
