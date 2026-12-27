/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewDownload, WebViewDownloadFailure, WebViewDownloadState } from "@noldova/desktop.protocol";

import { Resources } from "../../resources.ts";

// One download as the list shows it. It keeps the page it came from, since that page's tab may go on to another one or close.
export class DownloadRow {
  // Characters that show nothing and may turn the text around them, so a program's name could end like a picture's.
  private static readonly HIDDEN: RegExp = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
  private static readonly SEGMENTER: Intl.Segmenter = new Intl.Segmenter();

  public readonly download: WebViewDownload;
  public readonly page: string | null;
  public readonly isOpenRefused: boolean;
  // Whether the last try to show the file in its folder failed, as for one that was moved or deleted.
  public readonly isNotShown: boolean;

  public constructor(download: WebViewDownload, page: string | null, isOpenRefused: boolean = false, isNotShown: boolean = false) {
    this.download = download;
    this.page = page;
    this.isOpenRefused = isOpenRefused;
    this.isNotShown = isNotShown;
  }

  public get id(): string {
    return this.download.id;
  }

  public get state(): WebViewDownloadState {
    return this.download.state;
  }

  public get name(): string {
    const name: string = this.download.name.replace(DownloadRow.HIDDEN, "").trim();
    return String.isNullOrEmpty(name) ? Resources.unnamedDownload : name;
  }

  // The name in two parts, so that a long one is cut between them and its ending always shows.
  public get nameStart(): string {
    return this.name.slice(0, this.name.length - this.nameEnd.length);
  }

  public get nameEnd(): string {
    return [...DownloadRow.SEGMENTER.segment(this.name)].slice(-Resources.shownNameEnd).map(t => t.segment).join("");
  }

  public get isWaiting(): boolean {
    return this.state === WebViewDownloadState.Waiting;
  }

  public get isMoving(): boolean {
    return this.state === WebViewDownloadState.Progressing || this.state === WebViewDownloadState.Paused;
  }

  public get isPaused(): boolean {
    return this.state === WebViewDownloadState.Paused;
  }

  // Paused by itself, such as when the connection broke, and not by the person.
  public get isInterrupted(): boolean {
    return this.isPaused && !Object.isNull(this.download.failure);
  }

  public get isEnded(): boolean {
    return !this.download.isActive;
  }

  public get canOpen(): boolean {
    return this.state === WebViewDownloadState.Completed && !this.isOpenRefused;
  }

  public get canShowInFolder(): boolean {
    return this.state === WebViewDownloadState.Completed || this.download.failure === WebViewDownloadFailure.Kept;
  }

  public get canOpenPage(): boolean {
    return this.state === WebViewDownloadState.Failed && !Object.isNull(this.page);
  }

  // Null while the size isn't known.
  public get fraction(): number | null {
    return this.download.total > 0 ? Math.min(this.download.received / this.download.total, 1) : null;
  }

  public get pageSite(): string | null {
    return Object.isNull(this.page) ? null : DownloadRow.siteOf(this.page);
  }

  public get fileSite(): string | null {
    return DownloadRow.siteOf(this.download.address);
  }

  public with(download: WebViewDownload): DownloadRow {
    return new DownloadRow(download, this.page, this.isOpenRefused, this.isNotShown);
  }

  public refuseOpen(): DownloadRow {
    return new DownloadRow(this.download, this.page, true, this.isNotShown);
  }

  public noteShown(isShown: boolean): DownloadRow {
    return new DownloadRow(this.download, this.page, this.isOpenRefused, !isShown);
  }

  // A page's own blob names the site that made it in its origin alone.
  private static siteOf(address: string): string | null {
    return URL.parse(URL.parse(address)?.origin ?? "")?.host ?? null;
  }
}
