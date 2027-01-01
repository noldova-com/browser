/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const RefusedRequest = {
  Download: "Download",
  NewWindow: "NewWindow",
  Permission: "Permission",
  FileChooser: "FileChooser",
  DroppedFolder: "DroppedFolder",
  FolderWithoutSite: "FolderWithoutSite",
  Authentication: "Authentication",
  Certificate: "Certificate",
  NestedView: "NestedView",
  PopupSite: "PopupSite",
  PopupSites: "PopupSites",
  UnblockedSites: "UnblockedSites",
  TrackingSites: "TrackingSites",
  SitePermissions: "SitePermissions",
  SystemPermission: "SystemPermission",
  AppMissing: "AppMissing"
} as const;

export type RefusedRequest = (typeof RefusedRequest)[keyof typeof RefusedRequest];
