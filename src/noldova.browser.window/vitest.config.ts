/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

import { ClassMetadataCoverage } from "../../scripts/angular/class-metadata-coverage.ts";
import { KeptConnections } from "../../scripts/angular/kept-connections.ts";

const cacheDir = fileURLToPath(new URL("../../_build/window/vite", import.meta.url));

export default defineConfig({
  plugins: [new ClassMetadataCoverage(), new KeptConnections(), { name: "noldova:cache-dir", config: { order: "pre", handler: () => ({ cacheDir }) } }],
  optimizeDeps: {
    include: ["@noldova/context.core", "@noldova/context.exceptions", "@noldova/context.json"]
  },
  server: {
    fs: {
      allow: [fileURLToPath(new URL(".", import.meta.url)), fileURLToPath(new URL("../../node_modules", import.meta.url)), fileURLToPath(new URL("../../_build/window", import.meta.url))]
    }
  },
  test: {
    attachmentsDir: fileURLToPath(new URL("../../_build/window/attachments", import.meta.url)),
    coverage: {
      reportsDirectory: fileURLToPath(new URL("../../_build/window-coverage", import.meta.url))
    }
  }
});
