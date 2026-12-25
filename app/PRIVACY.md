# Privacy

Noldova Browser keeps what you do on your computer.
All it sends to Noldova is its update checks.

## What stays on your computer

- **History:** the addresses and titles of the pages you visit, for 90 days.
  Turn off **Save history** in Settings to add no new pages.
- **Bookmarks and open tabs:** their addresses, names and icons, so they are there after a restart.
- **Closed tabs:** the last 25, in memory only, so the list is gone once the app ends.
- **Site data:** the cookies, sign-ins and storage of the sites you visit.
  **Clear browsing data** deletes them.
- **Settings.**

All of it is in the folder `.noldova/browser` in your home folder and in the app's device folder: `Noldova/Browser` in your system's local application data on Windows and macOS, `noldova/browser` on Linux.
A backup of the bookmarks and open tabs is made there once a day and replaces the one before; the history is in no backup.
Something you removed can stay in that backup until the next one, and in a database's free space until it's written over.

## What goes to Noldova

Update checks, to `updates.browser.noldova.com`.
A check names the app's version, your system and your processor, such as `noldova-browser/0.0.1 (win32; x64)`.
The first check of each day adds `daily`, so Noldova can count how many copies are in use.
It carries no cookie, account, install number or address of a page.
**Check for updates** in Settings decides when the app checks: automatically, only at start, or only when you ask.

There are no crash reports and no usage statistics.

## What goes elsewhere

| When | The app connects to |
|---|---|
| You open a page | that site, and the sites the page loads from |
| You search from the address field | the search engine chosen in Settings: DuckDuckGo unless you change it |
| You type in the address field while **Suggestions from the search engine** is on; it's off until you turn it on | the same search engine, with what you typed so far and no cookies |
| **Block ads and trackers** is on, as it is by default: at the first start, then once a day | `easylist.to`, `ublockorigin.github.io` and `raw.githubusercontent.com`, for the filter lists |
| **Run scriptlets on pages** is on, as it is by default: once, with the first lists | `addons.mozilla.org`, or GitHub if that fails |
| An update downloads | GitHub's release file hosts |

Every site you open gets the browser's name and version and your kind of system, such as Windows, as it does from other browsers.
The filter lists are compared with a page's requests on your computer, so those hosts don't learn which pages you open.
While suggestions are on, the beginning of an address or a password can be sent before it's recognized.
