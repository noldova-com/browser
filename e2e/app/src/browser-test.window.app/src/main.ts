/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WindowApplication } from "@noldova/desktop.window/build";

import { gallery } from "../../../_build/generated/gallery";
import { productName } from "../../../_build/generated/product";
import { moduleMenus, windowPartSources } from "../../../_build/generated/window-parts";
import { ViewOpenFailures } from "./view-open-failures";

await WindowApplication.startAsync({ productName, windowParts: windowPartSources.map(t => ViewOpenFailures.wrap(t)), menus: moduleMenus, gallery });
