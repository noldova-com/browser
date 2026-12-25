# Privacy

What you do in Noldova Browser stays on your computer.
The app sends Noldova nothing but its requests for updates.

## What stays on your computer

- **History:** the addresses and titles of the pages you visit, for 90 days.
  Turn off **Save history** in Settings to add no new pages.
  **Clear history** and **Clear browsing data** delete it.
- **Bookmarks and open tabs:** their addresses, names and icons, so they are there after a restart.
- **Closed tabs:** the last 25, and after a start with a single tab also the tabs that were open the last time.
  They are in memory only, so the list is gone once the app ends.
- **Site data:** the cookies, sign-ins and storage of the sites you visit.
  **Clear browsing data** deletes them.
- **Settings.**

All of it is in the folder `.noldova/browser` in your home folder and in the app's device folder: `Noldova/Browser` in your system's local application data on Windows and macOS, `noldova/browser` on Linux.
A backup of the bookmarks and open tabs is made there once a day and replaces the one before; the history is in no backup.
The app makes another copy before an update and keeps it until the next update.
A bookmark or tab you removed can stay in these copies as long as they are kept, and in a database's free space until it's written over.

## What goes to Noldova

Update checks and the requests for an update's files, to `updates.browser.noldova.com`.
They name the app's version, your system and your processor, such as `noldova-browser/0.0.1 (win32; x64)`.
The first check of each day adds `daily`, so Noldova can count how many copies are in use.
They carry no cookie, account, install number or address of a page.
Like every request on the internet, each one shows your internet address.
Noldova's own update service doesn't store it.
The requests go through Cloudflare, and the update's files come from GitHub: both see your internet address and handle it under their own privacy policies.
**Check for updates** in Settings decides when the app checks: automatically, only at start, or only when you ask.

There are no crash reports, and nothing else is counted.

## What goes elsewhere

| When | The app connects to |
|---|---|
| You open a page | that site, and the sites the page loads from |
| You search from the address field | the search engine chosen in Settings: DuckDuckGo unless you change it |
| You type in the address field while **Suggestions from the search engine** is on; it's off until you turn it on | the same search engine, with what you typed so far and no cookies |
| **Block ads and trackers** is on, as it is by default: at the first start, then once a day | `easylist.to`, `ublockorigin.github.io` and `raw.githubusercontent.com`, for the filter lists |
| **Run scriptlets on pages** is on, as it is by default: with the first lists, again each hour until they came, and when a new version of the app uses newer ones | `addons.mozilla.org`, or GitHub if that fails |
| An update downloads | `updates.browser.noldova.com`, which leads on to GitHub's file hosts |

Every site you open gets the browser's name and version and your kind of system, such as Windows, as it does from other browsers.
A site that asks for it also gets your processor and the version of your system, as from other Chromium browsers.
The filter lists are compared with a page's requests on your computer, so those hosts don't learn which pages you open.
While suggestions are on, the beginning of an address or a password can be sent before it's recognized.
