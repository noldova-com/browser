/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { Resources } from "./resources.ts";
import { ScriptletIndexer } from "./services/scriptlet-indexer.ts";

// Reads a downloaded archive of uBlock Origin and writes where each scriptlet is in it; the hash it prints goes in the module's resources.
const bytes = await readFile(String(process.argv[2]));
await writeFile(path.join(path.dirname(import.meta.dirname), Resources.scriptletIndexFile), new ScriptletIndexer(bytes).index());
console.error(createHash("sha256").update(bytes).digest("hex"));
