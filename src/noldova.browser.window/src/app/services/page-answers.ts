/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkListing, ClosedPage, ClosedPageListing, FilterLists, HeldPages, HistoryListing, KeptGroupPages, KeptTabGroup, KeptTabGroupListing, ListedPages, PageActivity, PageBlocking, PageClaim, PageRecord, type PageShare, PageShares, PutAwayPages, SearchOpening,
  SiteZooms, SuggestedPhrases, type TypedAddressAnswer, TypedAddressAnswerReader, TypedSites } from "@noldova/browser.protocol";
import { ExceptionOptions } from "@noldova/context.exceptions";
import { JsonException, type JsonObject, type JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.ts";
import { AppNameAnswerMalformedException } from "../exceptions/app-name-answer-malformed.exception.ts";
import { BookmarksMalformedException } from "../exceptions/bookmarks-malformed.exception.ts";
import { ClosedPagesMalformedException } from "../exceptions/closed-pages-malformed.exception.ts";
import { FilterListsMalformedException } from "../exceptions/filter-lists-malformed.exception.ts";
import { HeldPagesAnswerMalformedException } from "../exceptions/held-pages-answer-malformed.exception.ts";
import { HistoryListingMalformedException } from "../exceptions/history-listing-malformed.exception.ts";
import { ListedPagesMalformedException } from "../exceptions/listed-pages-malformed.exception.ts";
import { PageActivitiesAnswerMalformedException } from "../exceptions/page-activities-answer-malformed.exception.ts";
import { PageActivityEventMalformedException } from "../exceptions/page-activity-event-malformed.exception.ts";
import { PageBlockingMalformedException } from "../exceptions/page-blocking-malformed.exception.ts";
import { PageClaimAnswerMalformedException } from "../exceptions/page-claim-answer-malformed.exception.ts";
import { PageRecordAnswerMalformedException } from "../exceptions/page-record-answer-malformed.exception.ts";
import { PageSharesMalformedException } from "../exceptions/page-shares-malformed.exception.ts";
import type { RuntimeAnswerMalformedException } from "../exceptions/runtime-answer-malformed.exception.ts";
import { SearchOpeningMalformedException } from "../exceptions/search-opening-malformed.exception.ts";
import { PutAwayPagesAnswerMalformedException } from "../exceptions/put-away-pages-answer-malformed.exception.ts";
import { SiteZoomsMalformedException } from "../exceptions/site-zooms-malformed.exception.ts";
import { SuggestedPhrasesMalformedException } from "../exceptions/suggested-phrases-malformed.exception.ts";
import { TypedAddressAnswerMalformedException } from "../exceptions/typed-address-answer-malformed.exception.ts";
import { TypedSitesMalformedException } from "../exceptions/typed-sites-malformed.exception.ts";

export class PageAnswers {
  public static readTypedAddress(answer: JsonValue): TypedAddressAnswer {
    return PageAnswers.read(() => TypedAddressAnswerReader.read(answer), (path, options) => new TypedAddressAnswerMalformedException(path, options));
  }

  public static readRecord(answer: JsonValue): PageRecord | null {
    return answer === null ? null : PageAnswers.read(() => PageRecord.fromJson(answer), (path, options) => new PageRecordAnswerMalformedException(path, options));
  }

  public static readClaim(answer: JsonValue): PageClaim {
    return PageAnswers.read(() => PageClaim.fromJson(answer), (path, options) => new PageClaimAnswerMalformedException(path, options));
  }

  public static readHeldPages(answer: JsonValue): HeldPages {
    return PageAnswers.read(() => HeldPages.fromJson(answer), (path, options) => new HeldPagesAnswerMalformedException(path, options));
  }

  public static readPutAwayPages(answer: JsonValue): PutAwayPages {
    return PageAnswers.read(() => PutAwayPages.fromJson(answer), (path, options) => new PutAwayPagesAnswerMalformedException(path, options));
  }

  public static readActivity(payload: JsonValue): PageActivity {
    return PageAnswers.read(() => PageActivity.fromJson(payload), (path, options) => new PageActivityEventMalformedException(path, options));
  }

  public static readActivities(answer: JsonValue): readonly PageActivity[] {
    if (!Array.isArray(answer))
      throw new PageActivitiesAnswerMalformedException(Resources.answerRootPath);
    return answer.map((t, index) => PageAnswers.read(() => PageActivity.fromJson(t, Resources.formatAnswerItemPath(index)),
      (path, options) => new PageActivitiesAnswerMalformedException(path, options)));
  }

  public static readShares(value: JsonValue): readonly PageShare[] {
    return PageAnswers.read(() => PageShares.fromJson(value).shares, (path, options) => new PageSharesMalformedException(path, options));
  }

  public static readListedPages(value: JsonValue): ListedPages {
    return PageAnswers.read(() => ListedPages.fromJson(value), (path, options) => new ListedPagesMalformedException(path, options));
  }

  public static readBlocking(value: JsonValue): PageBlocking {
    return PageAnswers.read(() => PageBlocking.fromJson(value), (path, options) => new PageBlockingMalformedException(path, options));
  }

  public static readFilterLists(value: JsonValue): FilterLists {
    return PageAnswers.read(() => FilterLists.fromJson(value), (path, options) => new FilterListsMalformedException(path, options));
  }

  public static readSearchOpening(value: JsonValue): SearchOpening {
    return PageAnswers.read(() => SearchOpening.fromJson(value), (path, options) => new SearchOpeningMalformedException(path, options));
  }

  public static readSiteZooms(value: JsonValue): SiteZooms {
    return PageAnswers.read(() => SiteZooms.fromJson(value), (path, options) => new SiteZoomsMalformedException(path, options));
  }

  public static readPhrases(value: JsonValue): SuggestedPhrases {
    return PageAnswers.read(() => SuggestedPhrases.fromJson(value), (path, options) => new SuggestedPhrasesMalformedException(path, options));
  }

  public static readTypedSites(value: JsonValue): TypedSites {
    return PageAnswers.read(() => TypedSites.fromJson(value), (path, options) => new TypedSitesMalformedException(path, options));
  }

  public static readHistoryListing(value: JsonValue): HistoryListing {
    return PageAnswers.read(() => HistoryListing.fromJson(value), (path, options) => new HistoryListingMalformedException(path, options));
  }

  public static readBookmarkListing(value: JsonValue): BookmarkListing {
    return PageAnswers.read(() => BookmarkListing.fromJson(value), (path, options) => new BookmarksMalformedException(path, options));
  }

  public static readBookmark(value: JsonValue): Bookmark | null {
    return Object.isNull(value) ? null : PageAnswers.read(() => Bookmark.fromJson(value), (path, options) => new BookmarksMalformedException(path, options));
  }

  public static readClosedPages(value: JsonValue): ClosedPageListing {
    return PageAnswers.read(() => ClosedPageListing.fromJson(value), (path, options) => new ClosedPagesMalformedException(path, options));
  }

  public static readClosedPage(value: JsonValue): ClosedPage | null {
    return Object.isNull(value) ? null : PageAnswers.read(() => ClosedPage.fromJson(value), (path, options) => new ClosedPagesMalformedException(path, options));
  }

  public static readTabGroups(value: JsonValue): KeptTabGroupListing {
    return PageAnswers.read(() => KeptTabGroupListing.fromJson(value), (path, options) => new ClosedPagesMalformedException(path, options));
  }

  public static readKeptGroupPages(value: JsonValue): KeptGroupPages {
    return PageAnswers.read(() => KeptGroupPages.fromJson(value), (path, options) => new ClosedPagesMalformedException(path, options));
  }

  public static readTabGroup(value: JsonValue): KeptTabGroup | null {
    return Object.isNull(value) ? null : PageAnswers.read(() => KeptTabGroup.fromJson(value), (path, options) => new ClosedPagesMalformedException(path, options));
  }

  public static readAppName(answer: JsonValue): string {
    if (typeof answer !== "string" || answer.trim() === "")
      throw new AppNameAnswerMalformedException(Resources.answerRootPath);
    return answer;
  }

  public static isObject(value: JsonValue): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private static read<T>(parse: () => T, malformed: (path: string, options: ExceptionOptions) => RuntimeAnswerMalformedException): T {
    try {
      return parse();
    }
    catch (error) {
      if (!(error instanceof JsonException))
        throw error;
      throw malformed(error.path, new ExceptionOptions(error));
    }
  }
}
