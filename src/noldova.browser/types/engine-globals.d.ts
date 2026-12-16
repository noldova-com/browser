/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The ad blocker engine's declarations name these of a page's types, which this part, with no page, never meets.
interface Document {}
interface Element {}
interface Window { readonly document: Document }
declare class MutationObserver {}
