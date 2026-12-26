# Privacy

Noldova Browser keeps your history, bookmarks and tabs on your computer.
It sends Noldova nothing but its requests for updates.

## What stays on your computer

- **History:** the addresses and titles of the pages you visit, for 90 days, and the zoom you gave a site.
  Turn off **Save history** in Settings to add no new pages.
  **Clear history** deletes it, and **Clear browsing data** does when you choose it there.
- **Bookmarks and open tabs:** their addresses, names and icons, so they are there after a restart.
- **The pages behind each open tab:** up to 50 for its Back and Forward, with the text you typed there, until you close the tab.
  They are encrypted with your system's secret storage; without one, they aren't kept on the disk. Those of a sleeping tab stay in memory until the app ends. A page on which you filled in a password, a card's number or a code keeps no text, as far as the app can tell such a field.
  Removing a site or a page from the history removes it here too, and so do **Clear history** and **Clear browsing data**. **Save history** doesn't change them.
- **Closed tabs:** the last 25, and after a start with a single tab also the tabs that were open the last time.
  They are in memory only, so the list is gone once the app ends.
- **Site data:** the cookies, sign-ins and storage of the sites you visit, and their pictures, scripts and other files, so a site opens faster the next time.
  These files stay on the disk after the app ends, and they aren't encrypted.
  **Delete what sites saved** in Settings deletes them and keeps your history.
  In **Clear browsing data** you choose what goes: your history, the site data and your answers to sites.
- **Settings.**

All of it is in the folder `.noldova/browser` in your home folder and in the app's device folder: `Noldova/Browser` in your system's local application data on Windows and macOS, `noldova/browser` on Linux.
A backup of the bookmarks and open tabs is made there once a day and replaces the one before; the history is in no backup.
The app makes another copy before an update and keeps it until the next update.
A bookmark or tab you removed can stay in these copies as long as they are kept, and in a database's free space until it's written over.

## What goes to Noldova

Update checks and the requests for an update's files.
They name the app's version, your system and your processor.
The first check of each day says that it's the first, so Noldova can count how many copies are in use.
They carry no cookie, account, install number or address of a page.
Like every request on the internet, each one shows your internet address.
Noldova's own update service doesn't store it.
The requests go through a network provider, and the update's files come from a file host: both see your internet address and handle it under their own privacy policies.
The network provider keeps a log of these requests for a while, and Noldova can see it there.
**Check for updates** in Settings decides when the app checks: automatically, only at start, or only when you ask.

There are no crash reports, and nothing else is counted.

## What goes elsewhere

| When | The app connects to |
|---|---|
| You open a page | that site, and the sites the page loads from |
| You search from the address field | the search engine chosen in Settings |
| You type in the address field while **Suggestions from the search engine** is on; it's off until you turn it on | the same search engine, with what you typed so far and no cookies |
| **Block ads and trackers** is on, as it is by default: at the first start, then once a day | the sites that publish the filter lists |
| **Run scriptlets on pages** is on, as it is by default: with the first lists, again each hour until they came, and when a new version of the app uses newer ones | the sites that publish the scriptlets |
| An update downloads | Noldova's update service, which leads on to the file host |

Every site you open gets the browser's name and version and your kind of system, such as Windows, as it does from other browsers.
A site that asks for it also gets your processor and the version of your system, as from many other browsers.
The filter lists are compared with a page's requests on your computer, so the sites that publish them don't learn which pages you open.
While suggestions are on, the beginning of an address or a password can be sent before it's recognized.
