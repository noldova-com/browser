/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class Resources {
  public static readonly ipv4Pattern: RegExp = /^\d{1,3}(?:\.\d{1,3}){3}$/u;
  public static readonly ipv4PartSeparator: string = ".";
  public static readonly ipv4PartMaximum: number = 255;
  public static readonly ipv4LoopbackNetwork: number = 127;
  public static readonly ipv4PrivateRanges: readonly (readonly [number, number, number])[] = [[10, 0, 255], [172, 16, 31], [192, 168, 168], [100, 64, 127]];
  public static readonly ipv4LinkLocalRange: readonly [number, number, number] = [169, 254, 254];
  public static readonly ipv6Opening: string = "[";
  public static readonly ipv6ZeroRun: string = "::";
  public static readonly ipv6PieceSeparator: string = ":";
  public static readonly loopbackName: string = "localhost";
  public static readonly loopbackSuffix: string = ".localhost";
  public static readonly trailingDotsPattern: RegExp = /\.+$/u;
  public static readonly ipv4Bits: bigint = 32n;
  public static readonly ipv4Mask: bigint = 0xffff_ffffn;
  public static readonly mappedPrefix: bigint = 0xffffn;
  public static readonly nat64Prefix: bigint = 0x0064_ff9b_0000_0000_0000_0000n;
  public static readonly uniqueLocalPrefix: bigint = 0xfc00n >> 9n;
  public static readonly uniqueLocalShift: bigint = 121n;
  public static readonly linkLocalPrefix: bigint = 0xfe80n >> 6n;
  public static readonly linkLocalShift: bigint = 118n;
  public static readonly localSitesSeparator: string = ",";
  public static readonly webSchemes: readonly string[] = ["http:", "https:"];
  public static readonly wildcardPattern: RegExp = /[*%]/u;
  public static readonly emptyLabelPattern: RegExp = /^\.|\.\./u;
  public static readonly siteJoiner: string = ", ";
  public static readonly leadingWildcardPattern: RegExp = /^([^:/?#]+:\/\/)?\*\./u;
  public static readonly wildcardReplacement: string = "$1";
  public static readonly trailingDotPattern: RegExp = /\.$/u;
  public static readonly schemeSeparator: string = "://";
  public static readonly hostTextPattern: RegExp = /^[^\s/\\:@?#[\]%*]+$/u;
  public static readonly emptyLabel: string = "..";
  public static readonly defaultScheme: string = "https://";
  public static readonly minimumSuggestedLength: number = 2;
  public static readonly maximumSuggestedLength: number = 120;
  public static readonly suggestedTextPattern: RegExp = /^[\p{L}\p{M}\p{N} '\-,&]+$/u;
  public static readonly letterPattern: RegExp = /\p{L}/u;
  public static readonly digitPattern: RegExp = /\p{N}/u;
  public static readonly wordSeparator: string = " ";
  public static readonly wordSignsPattern: RegExp = /['\-,&]/gu;
  public static readonly minimumKeyLength: number = 8;
  public static readonly addressBeginnings: readonly string[] = ["localhost", "http", "https", "www"];
  public static readonly hostLabelSeparator: string = ".";
  public static readonly spacePattern: RegExp = /\s+/u;
  public static readonly wwwPrefix: string = "www.";
  public static readonly actionField: string = "action";
  public static readonly activityField: string = "activity";
  public static readonly agentNameField: string = "agentName";
  public static readonly agentsField: string = "agents";
  public static readonly hasArrivedField: string = "hasArrived";
  public static readonly beforeField: string = "before";
  public static readonly bookmarksField: string = "bookmarks";
  public static readonly maximumBookmarks: number = 5_000;
  public static readonly maximumFolderDepth: number = 8;
  public static readonly boxField: string = "box";
  public static readonly countField: string = "count";
  public static readonly hasMoreField: string = "hasMore";
  public static readonly hasFailedField: string = "hasFailed";
  public static readonly lacksScriptletsField: string = "lacksScriptlets";
  public static readonly heightField: string = "height";
  public static readonly hostField: string = "host";
  public static readonly hostsField: string = "hosts";
  public static readonly settingField: string = "setting";
  public static readonly isListedField: string = "isListed";
  public static readonly iconsField: string = "icons";
  public static readonly idField: string = "id";
  public static readonly folderField: string = "folder";
  public static readonly insideField: string = "inside";
  public static readonly knownField: string = "known";
  public static readonly nameField: string = "name";
  public static readonly isFavoriteField: string = "isFavorite";
  public static readonly colorField: string = "color";
  public static readonly keptAtField: string = "keptAt";
  public static readonly groupsField: string = "groups";
  public static readonly restorableField: string = "restorable";
  public static readonly pagesField: string = "pages";
  public static readonly instanceField: string = "instance";
  public static readonly instancesField: string = "instances";
  public static readonly isClaimedField: string = "isClaimed";
  public static readonly isHandedOverField: string = "isHandedOver";
  public static readonly isHereField: string = "isHere";
  public static readonly isPressedField: string = "isPressed";
  public static readonly isByPageField: string = "isByPage";
  public static readonly opensLocalField: string = "opensLocal";
  public static readonly isStartField: string = "isStart";
  public static readonly isTakingOverField: string = "isTakingOver";
  public static readonly isUpdatingField: string = "isUpdating";
  public static readonly askingField: string = "asking";
  public static readonly heldField: string = "held";
  public static readonly kindField: string = "kind";
  public static readonly openedField: string = "opened";
  public static readonly opensTabField: string = "opensTab";
  public static readonly openerField: string = "opener";
  public static readonly originField: string = "origin";
  public static readonly partField: string = "part";
  public static readonly phrasesField: string = "phrases";
  public static readonly placeField: string = "place";
  public static readonly pointField: string = "point";
  public static readonly profileKeyField: string = "profileKey";
  public static readonly zoomField: string = "zoom";
  public static readonly reasonField: string = "reason";
  public static readonly recordField: string = "record";
  public static readonly sinceField: string = "since";
  public static readonly refusalField: string = "refusal";
  public static readonly causeField: string = "cause";
  public static readonly refusedField: string = "refused";
  public static readonly sessionField: string = "session";
  public static readonly sharesField: string = "shares";
  public static readonly sitesField: string = "sites";
  public static readonly stateField: string = "state";
  public static readonly trackingField: string = "tracking";
  public static readonly isTrackingPendingField: string = "isTrackingPending";
  // What Noldova Desktop takes as a site to leave out, and how many.
  public static readonly trackingSitePattern: RegExp = /^(?=.{1,253}$)[a-z0-9-]+(?:\.[a-z0-9-]+)*$/u;
  public static readonly maximumTrackingSites: number = 1_000;
  public static readonly imageField: string = "image";
  public static readonly imageLimit: number = 21_870;
  public static readonly imagePattern: RegExp = /^data:image\/png;base64,iVBORw0KGgo(?:=|[A-Za-z0-9+/](?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/u;
  public static readonly textField: string = "text";
  public static readonly titleField: string = "title";
  public static readonly isLedField: string = "isLed";
  public static readonly titlesField: string = "titles";
  public static readonly updatedAtField: string = "updatedAt";
  public static readonly urlField: string = "url";
  public static readonly visitedAtField: string = "visitedAt";
  public static readonly visitsField: string = "visits";
  public static readonly widthField: string = "width";
  public static readonly xField: string = "x";
  public static readonly yField: string = "y";
  public static readonly fieldPathSeparator: string = ".";
  public static readonly timeOnlyForHistory: string = "Only the history is cleared by time.";
  public static readonly unknownField: string = "The field isn't part of the message.";
  public static readonly coordinateNotFinite: string = "The coordinate isn't a finite number.";
  public static readonly sizeNegative: string = "The size isn't a finite number of zero or more.";
  public static readonly refusalUrlNotWeb: string = "The address isn't an http or https address.";
  public static readonly refusalOriginDiffers: string = "The origin isn't the address's origin.";

  public static formatFieldPath(parent: string, name: string): string {
    return `${parent}${Resources.fieldPathSeparator}${name}`;
  }

  public static formatDefaultSchemeAddress(entry: string): string {
    return `${Resources.defaultScheme}${entry}`;
  }

  public static formatHostAddress(host: string): string {
    return `${Resources.defaultScheme}${host}/`;
  }

  public static formatSubdomainSuffix(host: string): string {
    return `${Resources.ipv4PartSeparator}${host}`;
  }

  public static formatHexPiece(piece: string): string {
    return `0x${piece}`;
  }

  public static formatOriginRoot(origin: string): string {
    return `${origin}/`;
  }
}
