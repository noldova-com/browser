/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewDownload, WebViewDownloadFailure, WebViewDownloadState } from "@noldova/desktop.protocol";

// A download of report.pdf, 48 MB, as Noldova Desktop reports it.
export class DownloadValues {
  public static readonly page: string = "https://docs.example.com/reports";
  private static readonly TOTAL: number = 48_000_000;

  public static of(state: WebViewDownloadState, id: string = "download-1", name: string = "report.pdf", view: string = "view-1"): WebViewDownload {
    const isCompleted: boolean = state === WebViewDownloadState.Completed;
    return DownloadValues.sized(state, isCompleted ? DownloadValues.TOTAL : DownloadValues.TOTAL / 4, DownloadValues.TOTAL, id, name, view);
  }

  public static sized(state: WebViewDownloadState, received: number, total: number, id: string = "download-1", name: string = "report.pdf", view: string = "view-1"): WebViewDownload {
    return new WebViewDownload(id, view, "https://docs.example.com/report.pdf", name, state === WebViewDownloadState.Completed ? `/downloads/${name}` : null, "application/pdf", received, total,
      true, state, state === WebViewDownloadState.Failed ? "The download was interrupted." : null);
  }

  public static from(address: string, state: WebViewDownloadState = WebViewDownloadState.Waiting): WebViewDownload {
    return new WebViewDownload("download-1", "view-1", address, "report.pdf", state === WebViewDownloadState.Completed ? "/downloads/report.pdf" : null, "application/pdf", 0, 0, false, state);
  }

  public static failed(failure: WebViewDownloadFailure, path: string | null = null): WebViewDownload {
    return new WebViewDownload("download-1", "view-1", "https://docs.example.com/report.pdf", "report.pdf", path, "application/pdf", 0, 0, false, WebViewDownloadState.Failed, "Why.", failure);
  }

  public static interrupted(failure: WebViewDownloadFailure = WebViewDownloadFailure.Stopped): WebViewDownload {
    return new WebViewDownload("download-1", "view-1", "https://docs.example.com/report.pdf", "report.pdf", null, "application/pdf", 12_000_000, DownloadValues.TOTAL, true, WebViewDownloadState.Paused, null,
      failure);
  }

  public static unresumable(): WebViewDownload {
    return new WebViewDownload("download-1", "view-1", "https://docs.example.com/report.pdf", "report.pdf", null, "application/pdf", 1, 2, false, WebViewDownloadState.Paused);
  }
}
