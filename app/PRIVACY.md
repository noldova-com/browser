# Privacy

Noldova Browser keeps your history, bookmarks and tabs on your computer.
It sends Noldova nothing but its requests for updates.

## What stays on your computer

- **History:** the addresses and titles of the pages you visit, when you visited them and their sites' icons.
  Shortly after the app starts and then once a day, it deletes visits older than 90 days and, beyond 50,000 visits, the oldest ones.
  While **Save history** is on, the zoom you gave a site is kept too, for at most 2,000 sites in each workspace.
  In your own tabs, the same clean-up deletes one you gave more than 90 days ago when the history has no page of that site.
  Turn off **Save history** in Settings to add no new pages.
  **Clear history** deletes it, and **Clear browsing data** does when you choose it there.
  The names of sites you removed can stay, so the address field stops completing them.
- **Bookmarks and open tabs:** their addresses, names and icons, so they are there after a restart.
- **The pages behind each open tab:** up to 50 for its Back and Forward, with the text you typed there, until you close the tab.
  They are encrypted with your system's secret storage; without one, they aren't kept on the disk. Those of a sleeping tab stay in memory until the app ends. A page on which you filled in a password, a card's number or a code keeps no text, as far as the app can tell such a field.
  Removing a site or a page from the history removes it here too.
  **Clear history** removes these pages too. So does **Clear browsing data**: with the history, those of the time you choose there, and with the cookies and sign-ins, all of them.
  **What sites saved** in Settings removes all of them as well. These pages aren't the list of pages you visited, which stays when you clear only the cookies and sign-ins.
  **Save history** doesn't change them.
- **Closed tabs:** the last 25, and after a start with a single tab also the tabs that were open the last time.
  They are in memory only, so the list is gone once the app ends.
  One tab is the exception: when closing the last tab closes the last window, that tab's address, title and icon are kept on the disk, so you can open it again after the next start.
  They go once a tab opens again or that tab leaves the list of closed tabs, such as when you clear the history.
- **Closed tab groups:** with the addresses, titles and icons of their tabs.
  While **Save history** is on, up to 100 are kept with the history for up to 90 days, fewer when they are large.
  Those you close while it's off are in memory only, in a list of their own with the same limits, until the app ends.
  A group leaves its list when you open or delete it or clear the history. One you deleted stays in memory for a while, so you can undo that.
- **Site data:** the cookies, sign-ins and storage of the sites you visit, and about 250 MB of their pictures, scripts and other files for each workspace, so a site opens faster the next time.
  On Windows these files can take more for the first minutes after the app starts, and if they take much more, they are deleted at the next start.
  All of it stays on the disk after the app ends.
  The cookies are encrypted; the rest isn't.
  **Delete what sites saved** in Settings deletes it and keeps your history.
- **Your answers to sites:** whether a site may use the camera or the microphone, or read what you copied.
  In **Clear browsing data** you choose what goes: your history, the site data, only the saved pictures and files, and your answers to sites.
- **Settings.**

All of it is in the folder `.noldova/browser` in your home folder and in the app's device folder: `Noldova/Browser` in your system's local application data on Windows and macOS, `noldova/browser` on Linux.
Once a day while the app runs, it makes a backup of the bookmarks and open tabs there.
A new daily backup normally replaces the one before.
The app makes another copy before an update and keeps it until the next update, and one before it changes how they are stored, which it keeps until a later one replaces it.
The history is in none of these.
There can be a copy of it for a short time, though.
When something is removed from the history, the app writes its file anew and meanwhile keeps a copy of what stays; after a crash, that copy goes when the history is next opened.
Before the app changes how the history is stored, it copies the whole file; that copy goes once the change is done, and stays while the change fails or was cut off.
A bookmark or tab you removed can stay in these copies as long as they are kept, and in a database's free space until it's written over.

## What goes to Noldova

Update checks and the requests for an update's files.
They name the app's version, your system and your processor.
The first check of each day says that it's the first, so Noldova can count about how many copies are in use.
They carry no cookie, account, install number or address of a page.
Like every request on the internet, each one shows your internet address.
Noldova's own update service doesn't store it.
The requests go through a network provider, and the update's files come from a file host: both see your internet address and handle it under their own privacy policies.
The network provider keeps a log of these requests for a while, and Noldova can see it there.
**Check for updates** in Settings decides when the app checks: automatically, which is shortly after the start and then every 10 minutes, only at start, or only when you ask.

There are no crash reports, and nothing else is counted.

## What goes elsewhere

| When | The app connects to |
|---|---|
| You open a page | that site, and the sites the page loads from |
| You search from the address field, or for text you selected on a page | the search engine chosen in Settings |
| You type in the address field while **Suggestions from the search engine** is on; it's off until you turn it on | the same search engine, with what you typed so far and no cookies |
| **Block ads and trackers** is on, as it is by default: at the first start, then once a day, and again each hour while a list or the scriptlets didn't come. Also when you choose **Update now** in **Filter lists**, even while it's off | the sites that publish the filter lists |
| **Run scriptlets on pages** is on, as it is by default, and the app doesn't have the scriptlets it uses yet: each time it asks for the filter lists, as above | the sites that publish the scriptlets |
| An update downloads | Noldova's update service, which leads on to the file host |

Every site you open gets the browser's name and version and your kind of system, such as Windows, as it does from other browsers.
A site that asks for it also gets your processor and the version of your system, as from many other browsers.
The filter lists are compared with a page's requests on your computer.
While suggestions are on, the beginning of an address or a password can be sent before it's recognized.
