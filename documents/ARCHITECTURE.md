# Architecture

**Scope:** Browser's two forms, its packages and the process each part runs in, the page documents' layout and layering, profile isolation, the agent tools and how they reach agents, and what Browser needs from Noldova Desktop.
Risk levels, permission requests, the URL policy and the threat model are in [SECURITY-MODEL.md](SECURITY-MODEL.md).

This document gives the design.
**Not yet** marks what isn't built, which mostly waits for Noldova Desktop, as [section 9](#9-what-browser-needs-from-noldova-desktop) lists, or for a decision, as [section 10](#10-open-boundaries) lists.

## 1. Browser

Browser shows web pages as documents in the window of an app built on Noldova Desktop, and lets the app's agents drive them.
It has three parts:

- **The pages:** documents in the app's window, where a person browses and watches what an agent does.
- **The agent tools:** navigate, read, click, type, press a key, take a screenshot, read the console, wait and list the tabs, which the module registers with Noldova Desktop's tool registry and the app serves to its agents.
- **The permission requests:** each action that needs the person's approval raises a request through Noldova Desktop's permission contract.

The runtime part registers the nine tools with Noldova Desktop's tool registry, and each that may change the page raises its requests through Noldova Desktop's permission contract, as [section 7](#7-agent-tools) says.

The module owns its actions and their risk levels.
The app owns the permission card, its policy, the agents and how they reach the tools.

The module is product-neutral: an app configures it through its published API, and the module holds no app's names, text or behavior.
Where a text names the app, the module reads the name at run time from the build's product file, through Noldova Desktop.

## 2. Two forms

Browser is one module, `browser`, delivered in two forms from this repository.

| Form | What it is | Who gives the identity and the agents |
|---|---|---|
| The module | The packages of section 3 and the module's declaration, which an app on Noldova Desktop lists among its modules | The app that includes it |
| The Browser app | An app on Noldova Desktop whose only module is `browser`, built, packaged and released from this repository | `app/package.json`, under `desktop` |

- Both forms run the same packages; the app form adds no code to the module and the module never knows which form it runs in.
- The module declares itself in `src/noldova.browser/module.json` with the fields Noldova Desktop's module contract sets: `id` is `browser`, its `parts` are `runtime` and `window`, and it has no module dependencies, an empty `dependencies` object.
- The app form's `app/package.json` gives the app's identity and lists `browser` as its one module, as Noldova Desktop's build reads them, and it has a version of its own.
  It runs the module of its own commit: `npm run app:prepare` adds the module's packages from the build, as the fixture host app's preparation does, and [its README](../app/README.md) says how to build it.
  "Build and test" packages and starts it on Linux x64.
- An app includes the module by listing it in `desktop.modules` as `{ "id": "browser", "package": "@noldova/browser" }` and pinning that package to an exact version, as Noldova Desktop's MODULES.md says under "Modules from packages"; the package exports its parts as `@noldova/browser/runtime` and `@noldova/browser/window`.

## 3. Packages

The module ships its own npm package, which holds the runtime part and re-exports the window part, one package for the window part, and one for the messages between them.
The module package keeps its sources in `src/noldova.browser/src` and its tests in `src/noldova.browser/tests`, as the other two do; its entries are in `src/api`: `index.ts`, the runtime part, and `window.ts`, which passes the window package on.

| Package | Holds | Depends on today |
|---|---|---|
| `@noldova/browser.protocol` | The tool names, a model class for each message the two parts exchange, the requests, the answers, the activity and the shapes in them, each written by its `toJson` and read by its `fromJson`, which refuses a malformed one with a `JsonException` naming the field's path, and the rules both parts read alike: what kind of address a URL's host is, and which sites Sites on this computer or network names | as peers context's `@noldova/context.json`, which reads the messages, and `@noldova/context.exceptions`, whose `ArgumentException` its models throw, at the versions its `package.json` names |
| `@noldova/browser` | The runtime part, `RuntimePart`, and what it runs each call through: the tool descriptors, the input checks, the permission gate, the risk classifier, the pane's queue, the allowlist of calls on the view, the results and failures, and each workspace's allowed origins, which it keeps in its database | `@noldova/browser.protocol` and `@noldova/browser.window` at its own version, `@ghostery/adblocker`, which matches requests against the filter lists, at an exact version, and as peers Noldova Desktop's protocol and runtime packages, at `module.json`'s `noldovaDesktop`, and context's `@noldova/context.core`, whose type and absence checks on `Object` and `String` its runtime entry loads, and `@noldova/context.exceptions`, whose `Exception` its exceptions extend, and `@noldova/context.json`, whose `JsonException` it turns into a refused window request, at the versions its `package.json` names |
| `@noldova/browser.window` | The window part, `windowPart`, with its page documents and the commands that open one, Noldova Desktop's in-app browser for links, the page's states, its controller, the reader of its views' events and the tracker of the place the page shows in | `@noldova/browser.protocol`, which the build adds at its own version from the part's imports, and, at the exact versions its `package.json` names, Noldova Desktop's protocol and window packages, Angular with its CDK, the UI kit, rxjs and tslib, and as peers context's `@noldova/context.core`, whose type and absence checks on `Object` and `String` its entry loads, and `@noldova/context.exceptions`, whose `Exception` its exceptions extend, and `@noldova/context.json`, which reads the protocol's messages |

- The module accepts a range of Noldova Desktop versions, `module.json`'s `noldovaDesktop`, as Noldova Desktop's MODULES.md says under "Noldova Desktop versions": from the version it builds and tests against, the root `package.json`'s exact pin, to the next minor below 1.0, or the next major from 1.0.
  Its package's peers on Noldova Desktop's packages take that range, and the window and protocol packages' are written at packing from the packages they import: Noldova Desktop's packages take `noldovaDesktop`, a peer the manifest already gives as a range keeps it, and an exact pin becomes, for context and the kit, the range from the pin to the next minor, and for Angular the range from the pin to the next major.
- The root's install holds Angular, the UI kit `@noldova/ui.components.angular` and the context packages it takes as peers, `@noldova/context.core`, `@noldova/context.exceptions` and `@noldova/context.json` from npmjs, for the pages' controls, and the Angular project in `src/noldova.browser.window/` builds and tests the window package against them, as [TESTING.md](TESTING.md#the-angular-project) says.
  Every package comes from npmjs; the root's `.npmrc` only sets `save-exact`.
- The runtime and window packages never import each other; they exchange only the protocol package's messages.
- The module uses only Noldova Desktop's published APIs and imports no app's package.
- The module's own elements, such as a page's menu, stay within its own documents, except its dialog, which the kit centres in the window.
- None of the module's code runs in Noldova Desktop's main process.

## 4. Processes

```mermaid
flowchart LR
  Pane[Window part: the page documents] <-->|Bridge: open, bounds, navigate, events| Main[Noldova Desktop's main process: the page's view]
  Pane -->|Requests: a typed address, a page's record, clearing, a stop| RuntimePart[Runtime part: tool handlers]
  RuntimePart -->|Event: what an agent does on a page| Pane
  Main <-->|Relay: allowed calls per view, events| RuntimePart[Runtime part: tool handlers]
  RuntimePart -->|Tool descriptors and handlers| Registry[Noldova Desktop's tool registry]
  App[The app's agent server] <-->|Calls with the session's identity| Registry
  RuntimePart -->|Permission requests| Contract[Noldova Desktop's permission contract]
```

| Process | Runs | Owner |
|---|---|---|
| The window's renderer | The window part: the address field, where the person types where to go, back, forward, reload and stop, the loading and error states, and an empty element that marks where the page shows | This module |
| The main process | One view per page with its own session, the navigation guards, the origin check, the bridge to the window part and the relay to the runtime part | Noldova Desktop |
| The runtime | The runtime part: the tool handlers, the console buffer, the origin list it gives the main process and the permission requests; and Noldova Desktop's tool registry | This module, and Noldova Desktop for the registry |
| The app's processes | The one server that serves every module's tools to the agents, and the agents themselves | The app |

The page itself runs in the view's own renderer, isolated as [SECURITY-MODEL.md](SECURITY-MODEL.md#isolation) requires.

## 5. Page documents

Each page is a document of the window part, `browser.page`: a tab in Noldova Desktop's document groups, which the person moves, splits and closes like any other document.
Its look follows the app's design, whose rules this section writes out.

- **Opening:** the app opens a page with the window part's command `browser.openPage`, whose arguments are `{ profileKey?, url?, instance? }`: the workspace the page belongs to, never `links` by name, which the module keeps for the person's links, when given the address it goes to first, through the origin check, and when given the page document's instance, which the app picks to bind an agent session to the page.
  Without a `profileKey`, the page opens in the person's own browsing, the workspace `links`, as a link's page does, for a command the person runs for themselves, such as an app's Open browser; its address, when given, opens as any address does [there](#typed-addresses), and unlike a link's, doesn't join the workspace's origins.
  A key that isn't 1 to 64 lowercase letters, digits and hyphens, starting with a letter or a digit, or is `links`, a `url` that isn't a string, an `instance` that isn't a lowercase UUID, or an `instance` without a `profileKey`, so that no agent session binds to the person's own browsing, makes the command unavailable and fails its run.
  An `instance` already open on the same workspace brings that page forward as it is, without going to the address; one open on another workspace fails the run.
  Noldova Desktop keeps a document's instances to each window, so an `instance` this window doesn't hold is claimed first, with `browser.claimPage`, which checks and holds in one step: of two windows that claim a page at once only one has it, and one that another window has, shown or not, fails the run.
  The runtime part keeps, in memory, the window and connection that has each page: the one that claimed it, kept its record or reported it open, until that window forgets it, closes for good, or its connection goes; a window that shows or closes a page another window has changes neither its record nor who has it.
  Each window reports the page tabs it has open, shown or not, or that it has none, with `browser.holdPages`, once its part activates and again when the runtime starts again, and the person's close of a tab, shown or not, forgets its page, through `onDocumentClosed`.
  Noldova Desktop's `onDocumentClosed` reports only the person's closes, never a deactivation, so only a tab the person closes forgets its record, and the window restores the others.
  A new runtime knows no window's pages until each reports them, so another window may claim one first: `browser.holdPages` answers the ones another window has, and this window closes their views and their tabs say so.
  An `instance` this window has open on another workspace, such as a tab it restored but hasn't shown, fails the run as one it shows does.
  An `instance` whose record outlived its tab, such as a page open at quit that no window restored, is no window's, so it opens here, at the address its record keeps when the run asks for the same workspace and no address, as a new tab when the page never went anywhere; a page Noldova Desktop refuses to open lets go of the claim, with `browser.letGoPage`, and keeps its record.
  A part that closed while its claim was on its way opens nothing, and lets go of the page when the claim made it the window's.
  A restored tab claims its page as it first shows, since another window may claim it before this window reports its tabs: a page another window has opens no view, and its tab says "This page moved to another window", with what to do and Close, which stays true once that window lets the page go.
  A run here that claims the page while its record is read keeps the tab here, so the tab doesn't say so.
  A shown page that another window takes while the focus is inside it, such as in its address field, hands the focus to that Close.
  Such a tab holds nothing here, so a later run that opens its `instance` claims it again, and once this window has the page the tab opens its view, at the address the record keeps.
  The module opens no page by itself.
- **Moving to another window:** the person drags a page's tab, or a whole group of tabs, out of its window or onto another one, or picks Move to window in the tab's menu, as Noldova Desktop's MODULES.md says under "Moving a document to another window"; the window part lets every page go, with `onDocumentLeaving`.
  Before a tab goes, its window sends `browser.leavePage` with the page's record, which the runtime part keeps only for a page it has none of, such as one whose address hasn't opened yet; a request that fails keeps the tab in its window.
  From then on another window may claim the page, and until one does it stays its window's, since the tab may stay after all.
  The other window opens the page as a restored tab, from its record, and Noldova Desktop brings its history, its scroll position and its form texts as after a restart, so the page loads again: its address, title, icon, workspace and the agent last on it come along, the site's zoom is every window's, and the group's name and color are Noldova Desktop's to move.
  Of a group that moves to an open window, only one tab shows there, so that window then reports each of its tabs it doesn't know yet with `browser.holdPages`, and knows their pages as those of restored tabs.
  An agent's share of the tab ends with the move, as when its page closes.
  The first window drops what it knew of the tab once the tab is gone, and neither forgets its record nor lists it among the closed tabs.
  A window that opened for a moved tab begins with that tab alone: the runtime part knows it by the page it reports first, and answers `browser.holdPages` with `hasArrived`, so the setting for the start's tabs doesn't apply to it.
- **Closing by the app:** the app closes a page with the window part's command `browser.closePage`, whose arguments are `{ profileKey, instance }`, both required, since Noldova Desktop lets a module close only its own documents.
  It does what the person's close of the tab does, forgetting the page's record, and `browser.openPage` with the same `instance` opens the page again as a new one, also right after the close, while the old view still opens or its tab isn't gone yet.
  An `instance` this window doesn't have open changes nothing, and one on another workspace than `profileKey` fails the run and stays open; `links` is refused by name, so no app closes a page of the person's own browsing this way.
  The command doesn't ask whether the person is using the page: the app decides when to run it.
- **Title:** each page's instance is a new UUID unless the app picked one, and its tab is titled with its address, or "New tab" without one, until the page has a title; then the page's title, or its address while it has none.
  Noldova Desktop starts each new view at `about:blank`, titled with that address, and the window part may hear that start or not, so the pane's status counts `about:blank` as no address and that title as no title: the tab reads "New tab", the address field stays empty and the page's record keeps no address either way ([#61](https://github.com/noldova-com/browser/issues/61)).
  When a tab's first load ends without a page, as after Stop, for a download or an answer without content, the tab is empty again, with its [new tab page](#new-tab-page).
  While the tab goes on to an address its load led to, it still loads for the person: it isn't empty in between, its toolbar keeps Stop, and nothing is said until the load ends.
  Noldova Desktop's working mark, its spinner, shows on the tab while the page loads, and leaves when the load ends, fails, is refused or is stopped, so a failed or refused page shows its glyph alone.
  A page that can't be reached shows the `error` glyph before its title in the failure tone, and a refused page its `block` glyph in the tab's own colour, each with the state's heading as its description, such as "Can't reach docs.example.com"; the tab loses it once the page loads again, and a page that stopped working shows none.
  Otherwise Desktop draws the page's favicon rounded and 0.875rem square. The `public` glyph stands in for a missing icon and in forced colours.
  The window reads each restored tab's saved image through `browser.readPage` without loading the site. Attaching the view preserves the image. When a load fails on the same origin, the tab ignores the error page’s null `Favicon` and keeps the saved icon, including at offline startup. A successful load can replace or clear it.
  Changing origin clears the old image immediately.
  A command that brings a restored tab forward keeps its saved image, too. On a change of origin the tab drops the previous image immediately. Desktop reports the first icon of each document even when it matches the previous one, or sends null if there is none.
- **Records:** the window part has the runtime part keep each open page's workspace, last address, optional PNG icon and, for a tab of the person's own, last title in the module's database, under its instance, with the request `browser.rememberPage`, as its tab opens, already before the tab is drawn and its page loads, so it comes back also when the app ends before that, again when the page opens, and each time its address, icon or kept title changes; `browser.forgetPage` deletes the record when the person closes the page's document, and a page closed while its tab still awaits its claim or its view opens no view and isn't remembered or counted for its agent again.
  A failed request is logged and changes nothing on the page.
  The record also keeps the agent whose call last acted on the page, by the session's `agentName`, which the runtime part writes as each of an agent's calls starts acting; `browser.rememberPage` keeps it, an agent that acts before the page's record is written is written with the record, and a failed write is logged and the call goes on.
  A tab of the person's own that has shown no page yet stands in `UnseenTabs`, with whether a page opened it by itself, until its first page shows; a [closed tab](#new-tab-page) keeps that too.
  `browser.claimPage` answers it with the record, and `browser.holdPages` with each page it holds for the window.
- **Restore:** when Noldova Desktop restores a page's document after a restart, the window part claims it with `browser.claimPage`, which gives its record, and opens the page in its workspace at its last address once `browser.readyPage` answers, as **Typed addresses** says; for a page another window has, it reads the record with `browser.readPage` only to tell a kept page from a forgotten one.
  A page with no record, or whose record can't be read, opens no view and says "This page can't open again", with Close, which closes its document; opening a page under its instance again, which brings the same document forward, shows that page there.
- <a id="kept-tabs"></a>**What comes back with a tab of the person's own:** its Back and Forward, up to 50 pages, each with its scroll and the text typed there, which Noldova Desktop keeps on the disk, encrypted with the system's secret storage, until the tab closes.
  The window part asks for it with a `sessionKey` as it opens the view, only for a tab on the workspace `links`; a page of an app's workspace comes back at its address alone.
  Its first navigation to the kept address says `isOpening`, with which Noldova Desktop brings the pages back in place of a plain load; so do a Reload or Enter in a tab that was refused first, until its view shows a page.
  When the person goes to another address first, the window part goes to the kept one with `isOpening` just before, so the kept pages are behind the new one; in an app with agents a kept address on this computer or its network is refused then, and its pages still come back.
  In an app without agents nothing refuses it: the address the person goes to takes its place right after, so the kept one's server usually gets no request, but it may get one.
  In a tab an agent acted in, an earlier answer to what a site may use doesn't count in the pages that come back, whichever of these brought them.
  Where the system has no secret storage, nothing is kept, and the tab comes back at its address alone.
- **Taking out what the person removed:** each removal from the history also notes the page, the site or everything in `history.sqlite`, in the same transaction, and `KeptTabs` then has Noldova Desktop take it out of what it keeps, with `removeKeptEntriesAsync`, at most 100 sites and pages in a call.
  The note goes only once every call has answered, and the file is written anew after it, as after a removal, since the note names what was removed.
  So a removal that failed or that the app's end cut off is done again with the next removal, as a window reports its tabs, and before a tab comes back: the window part asks `browser.settleRemovals` first, and without a yes within 5 seconds the tab opens with `startsFresh`, at its address alone, and Noldova Desktop drops what it kept of it, so that never comes back at a later start.
  A damaged history file that starts over may have held such a note, so everything kept goes then.
- **New windows:** the page's view asks for `newWindows` in `webViews.json`, so a page that opens a new window reaches the window part as an event instead of a refusal.
  For a request that used the person's own press, Noldova Desktop's `fromPress`, or one from a page on a site the person allowed pop-ups, the window part opens the address as a new page document in the same workspace, with `openDocument`'s `after`: right after the last page the asking page opened, while that one is open, or else right after the asking page, so the pages one page opens in a row keep their order, as in a browser.
  In the person's own browsing the window part first sends the new page's instance and the asking page's to `browser.openFromPage`, so a page opened from a tab an agent acts in keeps to the allowed sites as that tab does; when the request fails, nothing opens and the asking page's notice says so.
  The answer says whether the new page keeps to them; when its first load is then refused, its state says the workspace doesn't allow the site and that typing the address opens it.
  When the asking page is no longer open, the new page opens at the end of the active document group.
  Its tab carries a gray marker, `subdirectory_arrow_right`, whose tooltip names the asking page by its title then, such as "Opened from Plans and pricing", as the link was pressed, also when the asking tab goes on while the runtime part answers, and a download the new tab starts names that page too; the marker doesn't come back when Noldova Desktop restores the tab after a restart.
  The new page has its own view, controller and history, and goes to its address once `browser.readyPage` answers, as **Typed addresses** says; nothing else links it to the asking page, which keeps its own page and history.
  When Noldova Desktop doesn't open it, the asking page's notice says the app's browser didn't open the new window, with Open in external browser, which opens the new window's address, not the asking page's.
  Noldova Desktop gives `fromPress` to one request per press, as a browser's popup rule allows, and never to input an agent relayed, so a page's handler that asks twice within one click gets its first request opened and the second blocked.
  Every other request is blocked, as a browser blocks a pop-up: nothing opens and the page isn't interrupted; the toolbar shows Pop-up blocked, `open_in_new_off`, at the address field's end, its glyph 0.5rem in from the field's edge as the lock is at its start, or beside More on the narrow row, and says politely that the page's host "tried to open a pop-up, which was blocked."
  Its menu, under the heading Pop-up blocked, offers Open the pop-up, with the blocked address under it, which opens it as above, and, for an `http:` or `https:` page whose host the setting can hold, so not an IPv6 address, "Always allow pop-ups from <host>", which adds the page's host to `browser.popupSites` and opens it too; either moves the focus to Reload.
  A window never writes such a list itself, since its own copy may be older than another window's change: it names the one site with `browser.listSite`, for `browser.popupSites`, `browser.unblockedSites` and `browser.trackingSites`, and the runtime part, the only one of the app, reads the list, changes it and writes it in one go.
  When Settings refuses the write, as its check does for a list that already holds an entry that isn't a host, the pop-up still opens, the window part logs the refusal, and the tab's notice says "Settings didn't add this site to Allow pop-ups, so <app>'s browser still blocks its pop-ups.", with no action.
  The sign keeps only the latest blocked request, and goes once the person opens it or a load starts, as a notice does; it is apart from the notice, so a refused request's or address's notice and the sign show together.
  The person's middle or Ctrl click on a link, or Cmd click on macOS, which Noldova Desktop gives the disposition `background-tab`, opens its page each time, as its press's request.
  Noldova Desktop also marks such a request `fromLink`, as the link's own activation, never a page handler's `window.open`, so the person chose the address: the window part first sends it with the asking page's profile key to `browser.allowTypedAddress`, so its origin joins the workspace as a typed address's does, then opens the page; it takes the clicks one at a time, so their tabs keep the clicks' order, and when allowing fails it logs the failure's kind and opens the page all the same, whose view may then refuse it.
  A handler's new window, even on the person's press, joins nothing.
  Its page opens behind the asking page, with `openDocument`'s `activate: false`, as a browser opens such a link, so the asking page keeps the focus and the person's next click.
  The tab loads its page there, as **Behind** says.
- **Behind:** a tab that opens behind another, from a link, a row of a menu, a favorite, a bookmark, the history or the address field's list, loads its page before the person goes to it, so its title and icon stand in the tab row and going to it loads nothing.
  `BehindTabs` has Noldova Desktop show the tab's document out of sight, with `prepareDocument`, for three tabs at a time in the order they opened.
  The next one's turn comes once a page has loaded, can't load or was a file, once its tab closes, or after 10 seconds, when the page loads on without counting, so one that never ends holds up no other.
  A waiting tab the person goes to loads at once, whatever loads or waits.
  The page behind takes neither the focus nor the keyboard, makes no sound and opens no window by itself, as [SECURITY-MODEL.md](SECURITY-MODEL.md#pages-nobody-has-looked-at) says; what it asks for waits in its tab.
  It counts as unused from the time it opened, so it [sleeps](#sleeping-tabs) as any other tab does.
  The tabs from last time and those asleep load only once the person goes to them.
- **Sign-in pop-ups:** the page's view also asks for `popUps`, so a window a page opens with a popup's features on the person's own press, as sites do for a provider's sign-in, is a small window Noldova Desktop opens over the app's, in the page's workspace and with its tab's allowed sites, which can answer the page that opened it.
  Its title is its page's site, it closes itself, when the person closes it, or with its tab, and a page has at most one at a time.
  Neither the window part nor the runtime part hears that it opened, though the window part hears when one is closed for a site the tab doesn't allow, as **Notices** says; it has no tab, toolbar, shield or record, and no agent acts in it or reads it; every other new window takes the path above, an agent's click on the same button included.
- **Placement:** the window part mounts the page's view as it opens, hidden until its document shows, since a view loads its page only once it is mounted; it mounts it once in the view's place, under the toolbar and any notice and 0.25rem in from the document's sides and bottom, or up to them with no rounded corners in an app that is a browser itself, where Noldova Desktop's `<webview>` element fills it as the window lays it out.
  The view follows each resize and each move of the document between groups and windows, as its place does, with no call.
- **Visibility:** Noldova Desktop hides the view while its document is inactive or out of place.
- **Layering:** the page's view is an element of the window's page, so Noldova Desktop's menus, dialogs, cards and notifications, and the module's own menu and dialog, lie over the live page like over any other element, and the page under them stays live.
- **Keys:** keys pressed in the page don't reach the window's key handling, so Noldova Desktop forwards the app's own shortcuts from the view.
  The pane's own keys are declared in `webViews.json`'s `keys`, and Noldova Desktop sends the window part a `Key` event for each one pressed in the page: `reload` on Ctrl+R and F5, Cmd+R on macOS, `newPage` on Ctrl+T, `reopen` on Ctrl+Shift+T, `focusAddress` on Ctrl+L, `find` on Ctrl+F and `resetZoom` on Ctrl+0, Cmd on macOS, and `developerTools` on F12 and Ctrl+Shift+I, Cmd+Option+I on macOS.
  A declared key goes to the pane ahead of an app's shortcut on the same key while the page has the focus, since Noldova Desktop 0.0.3 ([desktop#44](https://github.com/noldova-com/desktop/issues/44)), so an app that binds Ctrl+L to a command keeps it outside the pane, and in the page Ctrl+L focuses the address field.
  `loadingKeys` declares `stop` on Escape, which Noldova Desktop sends only while the page loads, from the engine's start of a load to its end, and the window part stops the page as the toolbar's Stop does; the rest of the time Escape reaches the page, so a page's own use of it, such as closing its dialog, keeps working, except the first key pressed soon after the view takes the focus or right after Escape stopped a load, which Noldova Desktop 0.0.11 loses ([desktop#514](https://github.com/noldova-com/desktop/issues/514)).
  The limit: while anything in the view loads, an iframe included, Escape stops the load and never reaches the page, so a page's own dialog doesn't close on Escape until every frame has loaded, as Noldova Desktop sends a loading key whenever the view loads, before the page can take it ([desktop#516](https://github.com/noldova-com/desktop/issues/516)).
  F6 and Shift+F6 are Noldova Desktop's: they move the focus through the window's regions, the page's view and the rest of its group, such as the toolbar, as two stops, so Shift+F6 in the page moves to the toolbar and F6 there moves back; Browser declares neither.
  The page document takes the same keys pressed in its own elements, such as the toolbar, ahead of the app's commands, as a field keeps its own keys, and there Escape stops a loading page, except in the address field, where it puts back the page's address.
  Reload reloads the page as the toolbar's Reload does, a new page opens empty on the same workspace at the end of the row, its address field focused, reopen brings back the person's tab [closed last](#new-tab-page), the address field takes the focus with its whole address selected, and find opens the find bar, or focuses its field with its text selected.
  Ctrl+T, or Cmd+T on macOS, is also the default key of the window part's command `browser.newPage`, so it is one of the app's shortcuts, which a person may rebind; in the page it goes first, ahead of the declared `newPage`, and Noldova Desktop runs the command with no arguments, as for a press in the window.
  With no arguments the command opens a new page beside the page whose document holds the focus, in its toolbar or its view, which the window part reads from the page element under the window's focused element, by its `data-instance`; anywhere else it is disabled.
  In the window's own elements, such as a terminal, a disabled command leaves the press to the part that has the focus; in another module's web view, Noldova Desktop takes the press before the page sees it and doesn't hand a disabled command's press back, so neither part gets it until [desktop#177](https://github.com/noldova-com/desktop/issues/177) is fixed, and a person who needs Ctrl+T in that module's pages can rebind `browser.newPage`.
  `browser.reopenClosedTab`, on Ctrl+Shift+T or Cmd+Shift+T, works the same way, and is disabled too while no closed tab is kept.
- **Back and forward:** `webViews.json` declares `"history": true`, so Noldova Desktop sends the window part a `History` event, with the action `Back` or `Forward`, each time the person asks for one over the page or its toolbar: with the mouse's side buttons, with Alt+Left and Alt+Right, or Cmd+[ and Cmd+] on macOS, with Windows' own back and forward commands or with macOS's swipe between pages.
  The window part then goes one page back or forward as the toolbar's Back and Forward do, so in a tab an agent uses the same rule holds, and does nothing where those are unavailable.
  The page under the mouse moves, and for a key the one that holds the focus; a page that handles the press itself keeps it.
  In the address field the keys do nothing to the page on Windows and Linux, and on macOS, where they mean nothing for text, they move it.
  An agent's press never counts as the person's.
- **Duplicate tab:** `browser.duplicateTab`, first in the menu of a page's tab and in the command list, opens a copy of the tab right beside it and chooses it.
  The copy has the first tab's Back and Forward pages, its place among them, its scroll position and the text typed in its forms.
  Nothing typed goes along from a page that holds a typed password, one-time code or card details.
  Text typed in the last second or so may be missing, since the engine notes it that much later.
  The copy has at most 50 pages around the current one, and only the current one when they are over 1 MiB, as Noldova Desktop's [A copy of another view's history](https://github.com/noldova-com/desktop/blob/main/documents/WEB-VIEWS.md#a-copy-of-another-views-history) says.
  It loads the page itself, and the first tab stays as it is.
  Its view opens with the history of the first tab's view, as `historyOf`, so each view opens with `keepsFormText`; a tab that sleeps, or that the window hasn't shown since it started, has no view, so its copy opens the kept address without a history.
  From then on Noldova Desktop keeps the copy's pages for the next start as those of [any tab of the person's own](#kept-tabs), under the copy's own name, so closing one of the two leaves the other's.
  The command is unavailable for an empty tab, also one from last time that hasn't shown yet, and for a new tab that opened behind until its page has opened.
  A page that came from a sent form is loaded by its address alone, so the form isn't sent again.
  A copy of a tab an agent acts in, or acted in, counts as one an agent acted in, as [SECURITY-MODEL.md](SECURITY-MODEL.md#the-persons-own-tabs) says.
  With no arguments, as from the command list, the command copies the page that has the focus, or else the only page that shows.
  The command is disabled for a tab without a page, and for one whose page shows in another window.
- **New tab:** the page document declares its tab row's menu place, `browser.pageTabRow` in `menus.json`, so the tab row of each group that holds a page shows `browser.newPage` as Noldova Desktop's icon button before the group's own buttons, at their size and with no gap, with the `add` glyph and the tooltip "New tab (Ctrl+T)", or "New tab (⌘T)" on macOS, from its key.
  Noldova Desktop gives the row's command the group, and, while the group's active tab is a page, its document and instance; the command opens an empty page on that page's workspace at the end of the group, which a click in its tab row has made the active one, with its address field focused, as Ctrl+T does.
  While the group's active tab is another module's document, or a page with no view, such as one that can't open again, the button shows but is disabled.
- **Zoom:** the person zooms a page by Noldova Desktop's keys and wheel: Ctrl, or Cmd on macOS, with `=`, `-` or `0`, and the wheel.
  A page opens at the zoom of the setting Zoom, `browser.pageZoom` on the Browser page's Pages group, 100% by default, and a change of it reaches the open pages of the sites the person didn't zoom, or whose zoom they reset.
  The zoom the person gives a page is its site's, by the page's host name: every open tab of the site in the workspace follows at once, and the site's pages open at it from their first frame, also after a restart.
  Reset goes back to the setting's zoom in each of them, and the site is forgotten.
  Each workspace remembers its own sites, in the [history's](SECURITY-MODEL.md#history) file, only while Save history is on.
  While that is off, or the file can't be opened or written, no site's zoom is remembered, and each page keeps the one the person gives it.
  Every window hears of that and of its end, which comes with the next change that is saved; the runtime part tries one each minute in a file that opened before.
  A site's zoom goes with the site's last history entry, and with the whole history.
  One the person gives a page that stayed open while they cleared the history has no entry, so it goes after the 90 days an entry is kept for.
  A workspace has no history, so there the zooms go with what its sites saved.
  A tab an agent acted in keeps a zoom of its own until the person takes it over, as it adds nothing to the history: it follows no site's, and a zoom the person gives it isn't remembered.
  The runtime part keeps the zooms, tells every window of a change with `browser.siteZoomsChanged`, which carries nothing, and answers a window's `browser.readSiteZooms`; the window part hands each view the list, so Noldova Desktop sets a page's zoom before it is drawn.
  More's Zoom shows the page's zoom in percent at its end, with no submenu chevron, and opens Zoom in, Zoom out and Reset, which names the setting's zoom, such as Reset to 100%, each with its key, which call the view's zoom; Zoom in is unavailable at 500%, Zoom out at 25%, and Reset at the setting's zoom unless the site has that one as its own.
  So the person can still reset such a site, after which it follows the setting again.
  The toolbar follows the view's `Zoom` event, so the percent follows the keys and the wheel too, and each tab shows its own page's zoom.
- **Zoom panel:** each step the person zooms the page by, with the keys, the wheel or the browser's own controls, shows a small panel at the page's top right corner, `nol-browser-zoom-panel`: Zoom out, the zoom in percent, Zoom in, and Reset, each unavailable where More's Zoom has it unavailable.
  One more step at 25% or 500%, by a key or the wheel, shows it too, so the person sees that the end is reached.
  It stays open from step to step, goes 2 seconds after the last one, and stays while the pointer or the keyboard's focus is on it; a pointer that rests where the panel comes is on it only once it moves.
  The wheel over it, with Ctrl, or Cmd on macOS, zooms the page as beside it: `ZoomWheel` steps at once for a turn after 55 ms of quiet or the other way, and for each further 100 pixels.
  Escape and a click in the page close it at once, as the view's `watchDismissal` tells; so do another page, a reload, the tab going behind and full screen.
  Escape on one of its buttons closes it alone: it stops no load, which the next Escape does.
  It is a manual popover, so it lies over the page and never takes the focus: a press on its buttons leaves the focus where it is, and the Tab key still reaches them.
  The engine takes the focus off a page's view for a press outside it, before the press ends or soon after, so the panel gives it back.
  When it closes with the focus in it, the page gets the focus, or Reload while no page shows.
  It lies in the page's own area, so Find on page, whose bar is above that area, and the panel don't cover each other, and each pane of a split view has its own.
  `PaneController.onPersonZoom` tells it of the person's steps alone: a site's remembered zoom, another tab's, a new one in Settings and a tab's from before it slept show nothing.
  It says the person's zoom politely half a second after their last step, not each one of a row, those from the keys and the wheel too, and nothing of a page that went meanwhile.
  Its number is as wide as the widest zoom, so nothing moves from step to step, and it has no animation; in a pane too narrow for one row, Reset wraps under the rest.
- **Toolbar:** a 2.5rem row, 0.375rem in from the document's sides, its controls 0.125rem apart: the UI kit's toolbar with Back, Forward and Reload, one tab stop with the arrow keys moving inside it, then the address field, then More.
  While the person has the tabs in a panel, the page document draws the window's row (`drawsWindowRow`): the toolbar stands at the window's top, level with the window's own buttons and clear of them by the lengths Noldova Desktop gives, and its empty parts drag the window.
  Where the window's buttons leave it less than 16rem, as in a narrow split, it stands below them instead and has the pane's whole width.
  A tab that opens with an address shows it there from the start, without a word on its security, until its page says its own.
  The address field shrinks beside the buttons down to a row 16rem wide, and below that, as at 200% zoom, it hides behind More, an `http:` page keeping "Not secure"'s glyph beside More.
  The toolbar measures its width before its first paint and again as its width or the panel text size changes; a hidden element 1rem wide, which its `ResizeObserver` watches beside the toolbar, tells it the text size changed.
  Back, Forward and Reload are `max(0.125rem, 24.5px - 1.5rem)` apart, so at a small text size the gap keeps their targets the 24px apart that WCAG 2.5.8 asks.
  The buttons keep the kit's toolbar button colours, and the toolbar's own styles give the accent only to the address field while it has the focus.
  More's first item, Edit address, or the address key, shows the field across the row in place of the buttons.
  It stays until it loses the focus or Enter or Escape ends the edit; Enter and Escape move the focus back to More.
  Where the narrow row has no room for all its buttons, as with Downloads and the shield there at 10rem, Forward goes into More, and Back too if that isn't enough, each as its own row after Edit address; Reload, Downloads, the shield, Pop-up blocked and More always stay, and a button that goes while it has the focus leaves it to Reload.
  The toolbar takes the controls' own sizes for that, so it holds at each text size, and brings the buttons back once there is room.
  So the toolbar keeps one 2.5rem line down to the document's smallest width, 10rem, at any panel text size.
  Back and Forward stay focusable but unavailable without history there, Reload becomes Stop in the same place while the page loads, the page area is marked busy, and the page says politely, once each, that it is loading and that it has loaded, by its title or else its address, or that it stopped when the person pressed Stop; loads that follow each other quickly say only the last.
  The page creates the kit's live region when it first draws, so the first thing it says is spoken into a region a screen reader already follows.
  Its tooltips open below it.
- **Address field:** a field with a quiet fill and no line, a little stronger under the pointer, 0.25rem from the buttons and More, with a lock before an `https:` page's address and "Not secure" before an `http:` page's, shown only while the field shows the address of the page the pane holds, and never beside typed text, an entered address or an address the pane shows in its place, such as a refused one; where those words would leave the address under 2.5rem, the glyph shows alone, the words staying the field's description and the glyph's tooltip.
  While the person isn't editing, the field draws the page's host stronger and at the emphasis weight and the rest of the address grayer, each at least 4.5:1 on both fills, without the scheme; a long address is cut with an ellipsis, and is whole in the field's accessible name and its tooltip.
  Focusing the field, by the keyboard or a click, selects the whole address and draws it whole, in the input's colours with the field's border in the accent, one line as thick as that of the kit's text fields.
  A refused address keeps the input's fill and its border in the error colour, and while it is edited its line is twice as thick, inwards, as in the kit's text field, so nothing moves.
  With the list open it has neither, since one line goes around both.
  Under forced colours the field keeps its line in every state.
  The person types an address in it and goes there with Enter, as their own action, once however long Enter is held, as [Typed addresses](#typed-addresses) says; the field keeps the person's edit while the page changes, until Enter or Escape, which puts back the page's address.
  Text without a scheme reads with the scheme of the single site Sites on this computer or network names at its host and port, or else as `https:`, or as `http:` for a host browsers don't upgrade to https: on this computer (`localhost`, a name under `.localhost`, `127.0.0.0/8` or `[::1]`), at a private address, or with a name in `.local`, where local servers answer, so `example.com` and `localhost:3000` are addresses, while Enter searches for words with spaces and for a single word without a dot, as [Searches](#searches) says; Enter and Escape while an input method composes belong to the composition.
  An entered address stays in the field until its own answer: once the page goes there, the field follows the page again, and the page's events while the runtime part answers change nothing; only the latest entered address acts, so an earlier answer that comes later is dropped, and an entered address still waiting for its answer is left, goes nowhere and puts back the page's address, once Escape or Stop ends it, the pane's controller starts another navigation, such as Back, Forward, Reload or the page area's Try again, the person presses a link in the page's main frame that loads another document in the pane, as Noldova Desktop's `LinkPressed` tells, or the runtime part answers that an agent's call started on the page while it waited; a loading page's own news, even a redirect to another address, doesn't leave it, and neither does any other load that starts meanwhile: it may be one the pane asked for before the entry, such as the address entered just before, or one the page starts by itself, or a link pressed in a child frame that opens in the whole tab, and Noldova Desktop doesn't tell which.
  A link `LinkPressed` tells of also ends an entered address's redirect that still waits for the runtime part's answer, so a late answer neither goes there nor shows a refusal.
  An address the page doesn't go to keeps its text in the field, marked invalid with the notice as its description; one that Noldova Desktop refuses is described by the refused page's heading instead, until the person edits the field or the pane leaves the refusal.
  Only the answer to what the person entered last changes the field and the page: as they enter something else, the window part stops an address of theirs that Noldova Desktop hasn't answered yet, also when the newer one is refused before it goes anywhere.
  That is Noldova Desktop's Stop, so a page that still loads then stops too.
  A refusal of an address, a Reload, a Back or Forward or a tab's first page that comes after the person asked for something newer isn't shown, and an address it refused after they pressed a link leaves the field to the page.
  The page's notice says why, such as "Type a web address, such as example.com.", until a load starts or the person presses Escape.
  A runtime request that failed goes to the error handler, and the notice says that the app's browser couldn't open the address and to try again; one that fails after the person left its entry is logged instead.
  A page opened without an address starts with the focus in the field, and one a search opened in a new tab starts with the focus in the page.
- **Suggestions:** while the person types, the kit's completion list stands 0.25rem under the field, as wide as its box, with small corners and the active row filled, as [Searches](#searches) says.
  The field is a combobox that names its list and its active row to a screen reader.
  A press chooses the row as the list showed it, also when an answer changed the rows at that moment, but not one that typing replaced.
  Up and Down move through the rows and around, Enter and a press choose one, the first Escape closes the list and leaves what was typed, and the next puts back the page's address; losing the focus closes it too.
  A completed address shows its untyped rest selected: typing goes on over it, Tab and Right take it, and Backspace and Delete drop it.
- **Menu:** More, the kit's toolbar button after the address field and its own tab stop, opens the kit's menu, each row with its glyph, in three groups parted by the kit's menu separator.
  A group's rows keep one order in every app and at every width; a row that doesn't apply is left out, and no group is ever without rows.
  1. **This page:** Edit address, only in a narrow pane; Back and Forward, each only while the toolbar has no room for its button; Copy address, which copies the page's URL and says so politely; Open in external browser, left out in a [browser app](#links), which opens an `http:` or `https:` page in the system's default browser through Noldova Desktop's `openLinkAsync`; Find on page, which shows the find key; Zoom; Add to bookmarks or Remove from bookmarks, only in a narrow pane; and Developer tools, which shows their key.
  2. **What the person saved:** Bookmarks, which opens the [Bookmarks page](#bookmarks), and History, which opens the [History page](#history).
  3. **The browser:** Clear browsing data…, and Settings, which opens Settings on the Browser page.
  Settings is there because an app can leave it out of its title bar, as the [browser app](../app/README.md) does.
  Developer tools, or their key, opens the page's developer tools, below the page the first time, or closes them, as [the security model](SECURITY-MODEL.md#developer-tools) says.
  Copy address and Developer tools are unavailable while there is no page, Find on page unless a page loads or shows, Open in external browser also for another scheme, and Clear browsing data… while the page has no view; the menu lies over the live page.
  Find on page, or the find key, opens the find bar, or moves the focus to its field once the menu has closed, so the menu doesn't take the focus back to More.
  Clear browsing data… opens the window [Clear browsing data](#clearing-browsing-data) over the live page.
- **Find bar:** a 2.5rem row under the toolbar, 0.375rem in from the document's sides, with the kit's text field, 20rem wide with a search glyph, then the count, then Previous match, Next match and Close find, the kit's toolbar buttons 0.125rem apart, each part 0.25rem after the last; it is a search region named Find on page, and it opens with the focus in its field.
  In a narrow pane the count gives way first, ending in an ellipsis, then the field shrinks, while the buttons stay whole inside the bar and nothing scrolls sideways, down to the pane's smallest width, 10rem, and at 200% zoom; the count keeps its whole text, which describes the field and is said.
  Each edit searches the page through the view's `findAsync`, and the count after the field shows the active match and the matches, such as "2 of 5", or "No matches", which describes the field and is said politely, a later count replacing an earlier one; an emptied field ends the search with `endFind`, and only the latest search's answer shows.
  Enter and Next match go to the next match, Shift+Enter and Previous match to the previous one, both unavailable without a match; Escape and Close find end the search, close the bar and move the focus to Reload; on a button whose tooltip shows, the first Escape hides the tooltip, as the kit does.
  A search that takes the engine longer than its limit says "The search took too long", and one a navigation, a crash or a newer search ended says "The search stopped", rather than no matches; a load, even one that commits nothing such as a download, a new address with no load, such as a `#part` or `pushState`, or a crash ends the search with `endFind`, clears the count and keeps the text, and the next Enter searches again.
- **Link's address:** while the person points at a link, or reached one with the keyboard, a label 1.5rem high shows its address 0.375rem from the page's bottom left corner, on a solid surface of its own with a soft shadow and no line; under forced colours it has a line and the system's colours.
  The website's name is stronger than the rest, `https://` is left out while every other scheme shows, a user name in the address is left out, and the name is written as the address field writes it, so one with look-alike letters doesn't pass for another.
  An address too long for the page is cut in the middle, right beside whole characters, so the dots leave no space: the path gives way first, then the address's end from its left, so its last characters, such as a file's ending, stay longest, and the website's name last.
  The label finds its place and its cut again when the page, the window or the text changes its size.
  On its right the label leaves 1rem of the page free, so it never lies over the page's scrollbar.
  The label comes 100 ms after the mouse reaches a link, so moving over many links shows none, goes at once, and changes at once from one link to the next.
  While the mouse is within 1rem of it, the label stands in the right corner, and where it would still reach the mouse it is no wider than the space beside it.
  It is a popover, so it shows over the view and over a page in full screen, in the screen's corner then, and nothing in the window moves; it takes no press, no wheel and no pointer's shape, and is hidden from assistive technology, since the page's own link says where it goes.
  Noldova Desktop's `watchLink` gives the address, also of a link in a frame and never for an agent's mouse or keys; the window part doesn't log it, save it or send it to the runtime part.
- **States:** a loading or loaded page shows in its view; every other state hides the view and shows, in the middle of the view's place, a large glyph, a heading, what happened and what the person can do, the first action the main one, and announces the heading politely.
  Its sides come in from 2rem to 0.75rem on a narrow page, and its column never grows past its width, so at the pane's 10rem, and at 200% zoom, its text and buttons stay inside it, as does its actions row, which would otherwise take its widest button's width.
  An empty page says "Search or type an address", unless it shows the [new tab page](#new-tab-page); a failed load says "Can't reach" and the host, why, with Try again and Copy address (on macOS, for a device on the person's network whose address can't be reached, also that macOS may not let the app open it, and where System Settings allows it); a refused navigation names the origin the app's browser doesn't open, or the address when its origin is opaque, such as `about:srcdoc`'s, with Back while the page has history; a crashed page says "This page stopped working", with Reload.
  A failed load that sent a form loads again only by sending the form again, which Noldova Desktop asks the person about in a box over the page, and never over a hidden one: a question it couldn't show comes as a `RequestRefused` event with `box`.
  So Try again and Reload then show the page's view and ask once more, and the form is sent only after **Send again**; after **Cancel**, the page takes the focus back from the box, and "Can't reach" shows again, with the focus on Reload ([#551](https://github.com/noldova-com/browser/issues/551)).
  A frame's refused navigation stays in the page: Noldova Desktop shows its own refused page in that frame, naming the view by the name the pane gives `webViews.openAsync`, "<app>'s browser", or "This browser" for a view opened before the app's name is known; in a browser app it is the app's name alone.
  Noldova Desktop brings a crashed view back only by a navigation and answers its reload with no history, even under a refused navigation that left it crashed, so a reload, from the state's Reload or the toolbar's, that the view answers with no history loads the page's address again ([#104](https://github.com/noldova-com/browser/issues/104)).
  The page's own refused navigation to a public site over http or https, which Noldova Desktop reports as an event, to an address with no username or password and within `AddressLimits.maximumUrlLength`, says the workspace doesn't allow it, that its address isn't among the workspace's sites, and that typing it in the address field opens it, since typing it adds its site.
  In a tab the person shares, once the teammate has acted in it, the text says instead that the tab is shared with the teammate, so it opens only the allowed sites, and that Take over opens any site.
  When the workspace allows the site, but its name wasn't found or leads to this computer or its network, which Noldova Desktop says with the refusal, the text says that instead, also for a redirect whose response came from a private address and for a page's link that opens a new tab ([#537](https://github.com/noldova-com/browser/issues/537)).
  In a tab of the person's own that opens any public site, a refused public address says that the site's name wasn't found, or that it leads to this computer or its network, since no list applies there.
  In an app without agents no name is refused for where it leads, so there a name that wasn't found shows "Can't reach".
  A refusal of a port the app itself uses says that in every tab.
  Any other refusal says the address isn't one the app's browser opens: an address on this computer or its network, one never allowed, or with an opaque origin, and, in a tab that keeps to the allowed sites, a refusal in the answer to navigate, back, forward or reload, when the answer doesn't say that the site's name was the reason.
  A refused navigation's state stays through the load the view may still report for it at the page's address, before or after the refusal, and that load's stop; any other state of the view ends that hold, and a later load, a load at another address, or a navigation the person or a teammate starts takes the state away.
  The host cancels a refused navigation's request, so the load failure the view then reports at the refused origin is the refusal's own, and the page keeps the refused state.
  Each action that starts a load takes the state away, so the focus moves first to the toolbar's Reload, or Stop in its place, as it does when the page loads another way.
  When Noldova Desktop gives the page no view, or closes its view, the page says "<app>'s browser can't show pages here", its controls are unavailable and it refuses to navigate.
- **Notices:** when the host refuses something the page asked for, a one-line notice on the raised surface, its glyph in the warning colour, shows at the top of the page area, 0.25rem in from the document's sides, and the page's view sits 0.25rem under it, so nothing covers the page; it is announced politely, without taking focus.
  It says the app's browser doesn't have what the page asked for yet, such as "Sign-in dialogs aren't available in TeamRun's browser yet.", that the page can't [download files](#downloads) here, or why it didn't get a file or a folder, as [SECURITY-MODEL.md](SECURITY-MODEL.md#files-for-a-page) says, with Open in external browser; a refused address's notice has no action; a blocked pop-up shows no notice, only the toolbar's sign, as **New windows** says.
  When Noldova Desktop closes a [sign-in pop-up](SECURITY-MODEL.md#sign-in-pop-ups) that moved on to a site its tab doesn't allow, the notice of the tab that opened it names that site, by its origin only.
  For a public site it offers Allow, which adds the site to the workspace as typing its address does and leaves the tab where it is, so the person's next press opens the pop-up again; for any other address it says why the browser doesn't open it, with no action.
  The person can close this notice, and it has the same height with Allow and without it.
  Each notice has buttons of its own, so a press that began on one never counts on the notice that takes its place.
  An action opens the address its notice stood for as the press began, so a page that changes its address without a load gets a new notice too.
  At the pane's 10rem, and at 200% zoom, its glyph stays beside the text, its action wraps under it, whole, and nothing scrolls sideways.
  The window part asks the runtime part once for the app's name, with `browser.readAppName`, which answers from the build's product file; while it has none, the notice says "this browser".
  The latest notice replaces the one before, and the page's next load removes it, moving the focus it held to the toolbar's Reload, or Stop in its place.
  A notice that comes while a page loads, a refused request's, such as a refused sign-in or certificate, or a refused address's, and the toolbar's Pop-up blocked, stay through that load's states, such as its commit, a same-document move and its title, its stop and its failure, and only a load that starts after it removes it.
  A navigation the person or an agent starts removes it too; one the page starts itself before its load ends reaches the pane only as more loading states, so the notice stays until that navigation's load ends and a later one starts.
- **PDF files:** a PDF shows in the engine's own viewer, but Noldova Desktop gives a view an agent uses no viewer, since a PDF can open the system's print dialog by itself, so the page stays empty and Desktop's state says `isPdfHidden`.
  While an agent uses the tab, a notice above the page says "This page is a PDF. You can see it once the agent stops using this tab."
  Take over, Stop teammate and Stop sharing load the PDF again, now with its viewer; an agent's call that already runs on the page again keeps it hidden.
  When the agent stops by itself, the page doesn't change without the person, so the notice says "This page is a PDF." with the button Show it, which loads the PDF.
  A PDF that a form's `POST` brought stays empty through each of these, since Noldova Desktop reloads no such page ([desktop#1345](https://github.com/noldova-com/desktop/issues/1345)); the person goes back and sends the form themselves.
  A refused request's or address's notice shows in its place until it goes.
  A PDF the person had open goes as the agent's first call comes, with the same notice.
  With changes the person hasn't saved it stays, and the call is refused with `browser.unsavedPdf` and Desktop's reason.
- **Teammate's bar:** while an agent controls the page, a row between the toolbar and the page area names the agent, by the session's `agentName` or else "A teammate", and says it "is using this page", or "is waiting for your answer" while its permission card asks; the page's view sits under it, and the page says politely each change of what it says.
  The bar sits on the kit's hover-widget surface under an edge in the accent, its glyph in the accent, and keeps an edge and its glyph in forced colours; it stays while the module's own menu or dialog lies over the page, and goes when the control ends.
  In a shared tab it stays until the person stops sharing: between calls it says "Shared with", the name and the site, with **Stop sharing**.
  The agent's control starts with its first call on the page and goes on between its calls, until it closes the page, the person takes over or stops it, or its session ends, so the page area moves only as control starts and ends, never as a call ends.
  The bar alone says who is using the page: the page's tab shows no sign of the control, so the tab keeps its look, its opener marker and its status while the control comes and goes.
  When the runtime starts again, the window part reads the controls again with `browser.readActivities`, since the events sent meanwhile are lost, and applies the events that arrive while it waits over the answer, so no bar stays up for a control of the run that ended.
  While the agent controls the page and no card asks, Take over and Stop teammate end the control, with the request `browser.stopPage`, as [Agent tools](#7-agent-tools) says; while the card asks, the card is the person's answer, so the bar offers neither.
  In a shared tab the bar keeps Take over for as long as the tab keeps to the allowed sites because a teammate acted there, between its calls and once its session ended while the tab is still shared, as `browser.listedPages` tells the window.
  Its buttons take the Tab key after the toolbar, one stop each; when they go, because the card asks or the control ends, the focus they held moves first to the toolbar's Reload, or Stop in its place.
  At the pane's 10rem, and at 200% zoom, the glyph stays beside the text, the buttons wrap under it, whole, and nothing scrolls sideways.
- **Teammate's mark:** while a click or typing aims at an element with a box, acting or asking, the window part draws over the live page, in the view's layer, a ring in the kit's primary button colour 0.25rem outside the element, a tag under it in the same colour with the action's glyph, such as "Scout · clicking" or "Scout · waiting for your answer", and for a click a pointer, white with a dark edge, with its tip where the click lands; under forced colours they take the system's highlight.
  The element's box and the click's point are the page's CSS pixels, which the mark scales by the view's zoom to the layer's, and follows each new zoom while it shows; the mark takes no input and is hidden from assistive technology, since the bar says the same in words, and like the bar it stays while the module's own menu or dialog lies over the page, under them.
  While a card asks, and only then, the runtime part reads the element again whenever the page reports a change, since the view sends no event for a scroll, a resize, a zoom or a reflow: the protocol's `PageChangeScript` function, in the module's own isolated world of each of the page's frames, reports each, once a frame at most, through that world's binding, and a navigation of any frame counts as one, as [SECURITY-MODEL.md](SECURITY-MODEL.md#page-changes) says.
  It reads once as it starts hearing the page, then once for all the changes heard during a read and the 100 ms gap after it, never two reads at once and never on a timer, so a page that changes every frame, such as a carousel, is read about ten times a second at most, and a page that can't report its changes leaves the mark where the call aimed it.
  Child frames are heard as well as the main frame, since a reference can name an element in a same-origin child frame, which the snapshot reads with `pierce`, and that frame's own scroll moves it.
  A child frame whose world can't be heard is left out, and a main frame whose world can't be heard leaves the page unable to report its changes.
  Each read has a time limit of its own, and a read that fails, as when the page removed the element, hides the mark until a later read finds the element.
  The page's events stand in for observers on the element, so a change that moves the element with no change to the document and no ended event isn't heard until the next one: a `:hover` style, a media query that changes without a resize, a transition or animation still running, or a video that takes its size.
  The reads use only read calls the view already allows: `Page.getFrameTree`, `DOM.getContentQuads`, `Page.getLayoutMetrics`, `DOM.getNodeForLocation`, and `DOM.describeNode` for the element's own subtree when the hit is another node, so a page whose whole tree is slow to read still shows the mark.
  It publishes the activity again only when the box moved, with no box, which hides the mark, while the element has none, lies wholly outside the viewport, or isn't the topmost element at its visible part's centre, nor holds it, as under a cover or in an inner pane that scrolled it away.
  Once the page shows another document, it hides the mark and reads no more, since the element's id holds only in its own document; it also stops when the card is answered or the call ends.
  The action itself still reads the element again and fails as `Stale` if it moved.
  The button colour is the accent in Light; Dark's lighter accent fell under 3:1 over a white page and under 4.5:1 behind the tag's white text, so the mark takes the button colour in both.
  The tag's text keeps 4.5:1 on its fill, the ring 3:1 over a white page and over a black one, and the pointer's edge 3:1 over a white page, in Light and Dark; at the pane's 10rem, and at 200% zoom, the tag stays inside the page, cut with an ellipsis.
  The layer is Noldova Desktop's `openLayerAsync`: an element of the window's page laid over the view, which draws the mark component in the window's own styles and takes no pointer, so the page keeps every click, key and scroll and can't read or reach the mark; the page component opens it once a call marks the page, sets the mark's activity at each change, and closes it when the mark goes or the page leaves its place.
  A view that closes while the layer loads has no mark to show, so its refusal is no failure; a layer that fails otherwise goes to the window's error handler, and the bar still shows.
  A longer call, such as a navigation or a wait, shows the bar alone.
- **An agent's open pages:** the status bar's item `browser.agentPages`, at its end before the shell's own items, says each agent's pages open in this window: "Scout · 1 page open", or "Scout · 2 pages open", several agents in one item in their names' order, "Helper · 1 page open, Scout · 1 page open", and none while no agent has a page open here.
  A page counts for the agent whose call last acted on it, from the activity events, the controls read again after a restart and the record's agent that the claims and the reported tabs give, while its tab is open here, shown or not; a tab whose page another window has counts for that window.
  The item takes Noldova Desktop's muted tone, which draws it in the design's muted text colour, and in the system's text colour under forced colours.
- **A site the person denied a teammate:** when the person denies a navigation's new origin on its card, the page stays where it was, and a state takes the view's place: "Scout can't open docs.example.com", that the site isn't among the sites the workspace allows, with Allow this site for the workspace and Not now, and the address field shows the refused address until the person edits it.
  Allow goes to the address as the person's own, as typing it does, so the runtime part keeps its origin for the workspace before the page loads; Not now gives the page back as it was; either moves the focus to the toolbar, the page's next load also takes the state away, and so does closing its tab, so the page opened again under the same instance shows none, even for a refusal that comes after the tab closed.

**Not yet:**
- Stop teammate and Take over end the agent's calls on the page, not its turn: ending one session's turn waits for Noldova Desktop to offer it.
  Until then the bar offers neither while the call's permission card asks, since Noldova Desktop withdraws a card only when the call itself is aborted.

### Geometry tokens

The page's components take their sizes from the UI kit's tokens, and define on their `:host` the module's own tokens for what the kit has none for:

| Component | Token | Value | Sizes |
|---|---|---|---|
| Toolbar | `--nol-browser-rem-probe` | `1rem` | The hidden element whose resize tells the toolbar the text size changed |
| Toolbar | `--nol-browser-toolbar-height` | `2.5rem` | The toolbar's row |
| Toolbar | `--nol-browser-toolbar-gap` | `0.125rem` | The space between the row's controls, and after "Not secure"'s glyph beside More |
| Toolbar | `--nol-browser-toolbar-button-gap` | `max(var(--nol-browser-toolbar-gap), calc(24.5px - 1.5rem))` | The space between Back, Forward and Reload, which keeps their targets 24px apart |
| Toolbar | `--nol-browser-address-fill` | `var(--nol-hover)` | The address field's fill while nobody edits it |
| Toolbar | `--nol-browser-address-fill-hover` | `var(--nol-selected)` | That fill under the pointer |
| Toolbar | `--nol-browser-address-host` | `light-dark(#111111, #F2F2F2)` | The page's host on both fills |
| Toolbar | `--nol-browser-address-path` | `light-dark(#676767, #939393)` | The rest of the address, and an empty field's hint, at least 4.5:1 on the fill |
| Toolbar | `--nol-browser-address-path-hover` | `light-dark(#676767, #A1A1A1)` | The same under the pointer, at least 4.5:1 on the stronger fill |
| Find bar | `--nol-browser-find-height` | `2.5rem` | The find bar's row |
| Find bar | `--nol-browser-find-width` | `20rem` | The find field's width, which shrinks in a narrower pane |
| Find bar | `--nol-browser-find-button-gap` | `max(0.125rem, calc(24.5px - 1.5rem))` | The space between Previous match, Next match and Close find, which keeps their targets 24px apart |
| Zoom panel | `--nol-browser-zoom-panel-edge` | `var(--nol-space-2)` | The panel's distance from the page's top and right edges |
| Zoom panel | `--nol-browser-zoom-panel-percent-width` | `3.25em` | The number's place, wider than 500% at any text size, so the buttons stay in place |
| Link's address | `--nol-browser-link-label-height` | `1.5rem` | The label |
| Link's address | `--nol-browser-link-label-edge` | `0.375rem` | The label's distance from the page's left and bottom edges |
| Link's address | `--nol-browser-link-label-end-edge` | `1rem` | The room the label leaves on the page's right side, where its scrollbar is |
| Link's address | `--nol-browser-link-label-fill` | `light-dark(#F8F8F8, #2C2C2C)` | The label's solid surface, `Canvas` under forced colours |
| Link's address | `--nol-browser-link-label-shadow` | `0 0.0625rem 0.375rem rgb(0 0 0 / 28%)` | The label's soft shadow |
| State | `--nol-browser-state-inset` | `2rem` | The state's inset from the view's place, its sides down to the kit's `--nol-space-3` on a narrow page |
| State | `--nol-browser-state-glyph-size` | `2.5rem` | The state's large glyph |
| State | `--nol-browser-state-text-width` | `28rem` | The widest the state's text grows |
| Teammate's bar | `--nol-browser-agent-message-basis` | `6rem` | The text's width before the buttons wrap under it |
| Notice | `--nol-browser-notice-message-basis` | `5rem` | The text's width before the action wraps under it |
| Teammate's mark | `--nol-browser-mark-ring-width` | `0.125rem` | The ring's line |
| Teammate's mark | `--nol-browser-mark-ring-radius` | `0.625rem` | The ring's corners |
| Teammate's mark | `--nol-browser-mark-tag-height` | `1.25rem` | The tag |
| Teammate's mark | `--nol-browser-mark-tag-padding` | `0.375rem` | The tag's space before and after its content |
| Teammate's mark | `--nol-browser-mark-glyph-size` | `0.875rem` | The tag's glyph |
| Teammate's mark | `--nol-browser-pointer-size` | `1.125rem` | The pointer |
| Teammate's mark | `--nol-browser-mark-ring-offset` | `0.25rem` | How far the ring stands outside the element |
| Teammate's mark | `--nol-browser-mark-tag-offset` | `0.125rem` | The tag's start inside the ring |
| Teammate's mark | `--nol-browser-mark-tag-gap` | `0.375rem` | The tag's top below the point |
| Teammate's mark | `--nol-browser-pointer-offset` | `0.125rem` | The pointer's tip from the point |
| Teammate's mark | `--nol-browser-pointer-edge-width` | `1.2` | The pointer's edge line, in the pointer's SVG units |
| Teammate's mark | `--nol-browser-pointer-edge` | `#1F2328`, `Canvas` under forced colours | The pointer's edge, a fixed dark colour in Light and Dark, not a theme colour, so its contrast over the page doesn't change with the theme |

## 6. Profiles and origins

### Profiles

- **The profile key** is opaque and comes from the app, for example the identity of the folder or the conversation the pane serves.
  The module invents only one, `links`, the person's own browsing, for the pages that links open and those `browser.openPage` opens with no key, as [Links](#links) says.
- **One partition per key:** Noldova Desktop builds the persistent partition's name from the module's id and the key; the module never names a partition itself.
- <a id="clearing-browsing-data"></a>**Clearing browsing data:** Clear browsing data… in a page's More menu opens a small window with a check box for each kind of data, and only Clear removes anything; the focus starts on Cancel, and without a choice Clear is unavailable.
  In a tab of the person's own the kinds are History with a time, which is the last hour, day or week or all of it, Cookies and sign-ins, Saved pictures and files, and Your answers to sites, of which the first two are chosen.
  A workspace has no history of its own, so its window has only the other three, and its texts say whose data goes.
  Cookies and sign-ins takes the saved pictures and files too, which its text says, so with both chosen one request clears both, and only when it fails a second one clears the files by themselves.
  When only what goes after them failed, such as a workspace's zoom levels, the answer is a `BrowsingDataLeft`: the files are gone, so the window asks for no second clearing and names only Cookies and sign-ins.
  Otherwise each kind is cleared by itself, so one that fails keeps none of the others; the window closes once all are gone, and otherwise stays, says which weren't cleared and leaves only those chosen.
  Each kind sends the runtime part a request `browser.clearBrowsingData` with the profile key, the part and, for the history, the time from which it goes.
  When the tab or the app's window it was chosen in closes meanwhile, a part that fails is an error notification of the kind `browser.siteDataNotDeleted`, which stays until the person closes it or a later try clears that part at least as far back.
  For the saved pictures and files a later try of Cookies and sign-ins counts too once it has deleted them, also when what goes after them, such as a workspace's zoom levels, fails.
  Clear history… on the History page says it the same way once its tab or window has closed.
  The runtime part posts it: by itself for a closed window, whose requests Noldova Desktop ends, and with `browser.sayNotCleared` from a window whose tab closed.
  A window says what failed only once all it asked for has ended, so when it closes before that, the runtime part also says what had failed for it until then.
  Your answers to sites are the kept answers and an answer for once that still counts; a question that is open ends without an answer.
  Cookies and sign-ins is all that sites saved: Noldova Desktop clears the key's partition, with what a restart keeps of its tabs' pages, and keeps the answers.
  The time counts for the history and the closed tabs. What a restart keeps of the tabs' pages has no time, so any of the history's choices removes all of it.
  The saved icons and the ended downloads have no time, so in the person's own tabs they go only with the whole history; in a workspace they go with what the sites saved.
  The runtime part sends the profile key in `browser.iconsCleared`, so every window removes the icons, including those on unloaded tabs.
- **Deleting what sites saved:** the button Delete what sites saved… of the setting `browser.siteData`, on the Browser page's Site data group, runs the command `browser.deleteSiteData`, which opens the same window for the person's own tabs with only Cookies and sign-ins chosen.
  Then the history, the bookmarks, the closed tabs, the ended downloads, the open tabs with their icons and the person's answers stay.
  An open page stays as it is, and shows the person signed out the next time it loads.
  The line under the setting says Deleting… until the answer comes, then when it was deleted, or that not everything was and what to do, also when the clearing started from a page's menu.
  In a start in which the saved sign-ins can't be opened, Noldova Desktop clears both the session that start uses and the saved one, so the next start opens the sites as usual.
- What the isolation guarantees, and what Noldova Desktop refuses for the page by default, are in [SECURITY-MODEL.md](SECURITY-MODEL.md#isolation) and [its defaults](SECURITY-MODEL.md#denied-by-default).

### Origins

- The runtime part gives the main process the pane's allowed origins, as the [URL policy](SECURITY-MODEL.md#url-policy) says.
- The main process decides at once on each navigation, redirect and frame navigation, and Noldova Desktop's own navigate, back, forward and reload apply the same check.
- As a backstop, Noldova Desktop also checks every request on the pane's partition before it is sent, whatever its resource type, so a navigation no event reports is still refused.
- A page's own requests, such as fetches, images and scripts, follow the same check for the addresses that are always refused or need an exact entry, as [the blocked origins](SECURITY-MODEL.md#blocked-origins) list them; in an [app without agents](SECURITY-MODEL.md#an-app-without-agents) only the ports of the app's own endpoints are.
- A refused URL becomes an event to the runtime part.
  An agent's navigation then ends with the refusal: the module asks the person for a new site before the load, never after a refusal.

### Searches

- `EntryReader` in the window part decides what Enter does, by the first rule that fits:

  | The person types | Enter | Offered to search for |
  |---|---|---|
  | A scheme other than `http:` or `https:` | The notice | No |
  | A user name or password, such as `name:password@router.example` | Opens it in an app that is a browser and has no agents, or the notice | No |
  | A host on this computer or its network, such as `localhost:3000`, also with spaces after its port or path | Opens it, by the rules of [Typed addresses](#typed-addresses), or the notice when it holds spaces | No |
  | Text with spaces that starts with `http:` or `https:` | The notice | No |
  | Other text with spaces, a single word without a dot, or a number of up to three parts, such as `3.14` | Searches | First |
  | Any other address, such as `node.js` | Opens it | Second |
  | A name without a dot, with a port or a path, such as `nas:8080` | The notice | Yes, for the person to choose |

- **The engine** is the setting Search engine, `browser.searchEngine`: DuckDuckGo, Bing, Google or Brave Search.
- **Where it opens:** the window part sends the words and the page's instance in `browser.openSearch`, and the runtime part answers with the engine's address and whether it needs a new tab, or with no address for one longer than 32,768 characters.
  A search opens in the tab only when that is one of the person's own, `links`, which no agent has; from an app's page, or a tab an agent acts in, it opens in a new tab of the person's own right beside it, in front, and the tab it came from keeps its page.
  It opens there too when an agent's call starts in the tab before the search does, or when Noldova Desktop refuses the search in the tab.
  The list says so before the person chooses: "Search for “…” in a new tab", with the engine's name at the row's end; the engine's phrases below show neither again, and a screen reader hears both for each of them.
- **From the app:** the window part's command `browser.search`, whose arguments are `{ text }`, searches for a text the person chose elsewhere, such as one selected in the app, for a command they run themselves.
  It always opens a new tab of the person's own, in front, and answers its instance; line breaks and repeated spaces in the text become one space.
  The text is always a search, also when it looks like an address.
  A text that is missing, blank or longer than 500 characters makes the command unavailable, fails its run and opens no tab.
- **The sites agents may open** stay as they are: a search sends no address to `browser.allowTypedAddress`, and a link the person presses to an engine's own hosts joins nothing in a tab of their own, also when it opens a new tab or an agent held the tab to its list.
  The window part marks such a request `isPressed`, and the runtime part, which knows the engines' hosts, keeps the address off the list.
  In an app's page, which opens only the sites on its list, a link that opens a new tab joins as any other does.
  A search in a tab the person shares, while no agent acts there, first takes the engine's sites out of what the share allows.
- **The rows:** what Enter does, the search when that isn't it, up to four pages open in the window, among the [bookmarks](#bookmarks) or in the [history](#history), and up to four of the engine's phrases.
  A page fits by its address, a part of its host, or a word of its title, in this order; the row of an open one brings it forward, one of the bookmarks or the history opens as its typed address would, and an address stands once, as its open page first and then as its bookmark; the row starts with the host, since a page chooses its own title.
  Pages of the history with the same host and title, as a search's have, stand once, as the latest, and none stands there for the address that the first row opens.
  An open tab or a bookmark hides a page of the history only when it has the same address, whatever place in the page it's at, since the person can't reach the other page from the list otherwise.
  A page is open also in a tab nobody looked at since the app started, in one that waits to load behind another and in one asleep: the list knows it by the address and the title the tab keeps, and choosing it brings the tab forward, which then loads its page.
  The open list takes in a tab whose page the window reads only after the last edit, until the person chooses among the rows, and loses an icon as soon as it is cleared.
  `ISiteSource` is the shape of a source of sites, for others beside the open pages.
- **What a row shows:** the site's icon in front, from what the window has already: the open tab's, the bookmark's or the history's.
  No request goes out for one, and a row of a site without one keeps its symbol: a globe, a star or a clock.
  The letters that fit are bold, once in the address and once in the title, at the start of a word when one starts with them.
- **One piece:** while the list is open, it and the address bar are one surface, with one background, one thin line and one shadow around both, and no line or gap between them.
  A contrast theme of Windows has no shadows, so there the line is thicker, in the color of a selection.
  The list opens above the address bar when it has no room below, and the piece is then the same the other way up.
- **Completing:** the field completes a host only at the end of what the person types, and only one on the `links` workspace's list, which `browser.readTypedSites` answers, so one they typed or pressed before.
  No page needs to be open or kept for it.
  The window keeps the list for all its tabs and reads it as it starts, when the history changes and as a field takes the focus.
  So a new tab's field has it before the first letter, but for a moment after the app starts and after a visit or a removal, until the runtime part has answered.
  Letters typed in that moment complete with the next one, since the field never changes on its own: a completion that came late could change what Enter does as the person presses it.
  When entries of the history are removed, the window drops the list at once, and any answer to a read from before, so a removed site doesn't complete again.
  It completes the first site of the list that goes on from the text, with or without its `www.`, and Enter opens that site's front page at the address on the list: "goo" becomes `google.com` and opens `https://www.google.com/`.
  A completion the person takes with Tab or the right arrow opens that address too, until they edit it.
  The field writes a name alone, so the list leaves out a site with a port of its own and one without `https:`.
- **Which comes first:** the site the person went to most, and lately.
  Each entry of the history counts one, two when it is of the last 30 days and four when it is of the last 7, and of two equal sites the one visited later is first.
  Sites the history doesn't hold come last.
  An app that is a browser and has no agents keeps no such list for `links`, which would only tell where the person went: there `browser.readTypedSites` answers the sites in the history, but for those that only a page went on to by itself, so none once the history is cleared.
  As in the history, one that a server's redirect ended at counts as the person's own there and completes too.
  A site counts as the person's own only when something says that they chose the address: they typed it, picked its row, pressed its link, searched, or opened the tab at it.
  Any other doesn't complete, until the person goes there themself: a page chose the address, and could name one that looks like a site they know.
  A tab from a link the person pressed is their own.
- **Suggestions from the engine,** `browser.searchSuggestions`, are off until the person turns them on; the setting's default is the one place that says so.
  While it is on, the window part asks `browser.suggest` 0.2 seconds after the person's last key, and drops an answer for older text.
  [SECURITY-MODEL.md](SECURITY-MODEL.md#searches) says what is sent.
  After an answer of 429 or 500 and above, the runtime part leaves that engine alone for 5 minutes.

### Typed addresses

- A pane's workspace is its profile key: each workspace's allowed origins are the app's settings' origins and those the person allowed there, and the runtime part gives them to every view of that workspace, and to a view that opens before anything loads in it.
  A view gets them on Noldova Desktop's `Opened` event, which reaches the runtime part in its own time, so before a new view goes to its first address, as a page another page opened or a restored page does, the window part asks `browser.readyPage` and waits for its answer; without it, the view would refuse that address.
  The answer comes once the view has them and its frame tree is read or refused.
  A read tree names the view's main frame, so the module follows that first load as [While a navigation is pending](#while-a-navigation-is-pending) says; with a refused or malformed one, it follows the view only once a commit or a later read names that frame.
  Noldova Desktop sends a view's `Opened` event before it answers the window's open, on the same connection, so the runtime part knows the view by then, and logs a page it finds no view for.
  The window part waits at most 5 seconds: with no answer by then, or a failed one, it logs that and sends the view to its address anyway, which the view may refuse, rather than leave the tab blank.
  Back, Forward and Reload in a tab an agent acted in, which wait for the runtime part's answer, give way to an address the person enters or a link they press after them, even an address that was refused, and to Stop, and take the place of one entered before them at once.
  The reload that brings a site's changed setting into its page starts nothing once the person asked for another page since the change, by a step, a Reload, a link or an address: that page gets the setting at its next load.
  Another setting's reload is no such page, so each of two settings changed together loads the page again once it is saved.
  It never reaches another site, also when the page left its site while the reload waited.
  When the choice takes back a camera or a microphone the page has, Noldova Desktop ends it and loads the page again before it answers, and raises `DevicesEnded`, so Browser loads nothing itself.
  It does the same in the workspace's other open pages of the site that have that camera or microphone; any other setting loads only the tab's own page again.
  Site details ends by saying that a change there can reload the site's open pages, and that unsaved text in them is lost.
  Only for a device Noldova Desktop doesn't know the page to have, while the tab still shows its mark, Browser asks for the reload, which then wins, also over a link pressed at that moment: taking a device back must hold, and a lost press is only pressed again.
  For everything else the person's press wins.
  A new tab's first page, asked for before any address entered in it, takes no such address's place, and the address then takes the page's.
  A site's setting that changes loads the page again once it is saved, unless another site shows by then or the person asked for another page since the change.
  Another page of the same site loads again too, since it may have loaded without the setting.
- A tab of the person's own browsing, `links`, opens any public site, allowed or not, until an agent acts in it, as [SECURITY-MODEL.md](SECURITY-MODEL.md#the-persons-own-tabs) says: `WorkspaceOrigins` gives each view its origins together with whether it is open to any site.
  The tool kit closes a shared tab with `holdAsync` before an agent's call that can move it, and opens it with `releaseAsync` when `PageStops` frees it: at Take over, Stop teammate, Stop sharing or a share with another recipient. A share that ends without the person leaves the tab closed until `resumeAsync` hears their own next step there.
  `browser.listedPages` takes the tab off only once its view is open, so the bar shows Take over until then, and the person's own step in that moment waits for it.
  `DatabaseHoldStore` keeps the instance of each tab that may open only the allowed sites, in a table of its own since an agent may act in a tab before its record is written, so the tab keeps to them after a restart of the runtime part or of the app too.
  A link the person presses there needs no leave to load; the runtime part adds its site to the workspace on Noldova Desktop's `LinkPressed` event, as below for a refused one.
  The press is the person's own next step there too, so the runtime part also calls `resumeAsync` for its tab.
- The app's settings' origins are those of the setting Sites on this computer or network, `browser.localSites`, on the Browser page's Sites group: exact `http:` or `https:` origins separated by commas, such as `http://127.0.0.1:4173`, whose host is `localhost`, a name that ends in `.localhost`, or a loopback or private IP address. The protocol package's `LocalSites` reads them: the runtime part leaves out any other entry and logs its place, and Settings refuses it by name, with the same rule. They are the only way a loopback or private origin loads, whether the person types it or an agent navigates to it, except in an app that is a browser, as the next item says. Every page of a workspace may open and use a site named there.
  Blanks, spaces, a trailing slash, case and a default port don't count. An entry with a path, query, fragment, user or password, another scheme, or a host that holds a `*` or an empty label is left out as well: the runtime part's log gives its place in the list, never its text, and the window part's check of the setting gives Settings a message that names it.
  A change reaches every open view at once. An origin the setting names isn't kept in the workspace, so taking it out of the setting takes it from every view, and an agent's navigation to it is low risk, as to any allowed origin.
- In an app that is a browser and has no agents, `isBrowserApp`, every address opens in a tab of the person's own, whatever its name leads to, as [SECURITY-MODEL.md](SECURITY-MODEL.md#an-app-without-agents) says: Noldova Desktop limits none there but the ports of the app's own endpoints.
  For a number or a `localhost` name on this computer or its network that the person opened themself, typed, a bookmark, a visit of the history, a site of the new tab page or the start page, the window part says so with `opensLocal`, in `browser.allowTypedAddress` and then in Noldova Desktop's navigation.
  The runtime part allows the address and keeps it nowhere.
  A page may lead its own tab there, or open a new tab or a pop-up there, so a sign-in in the browser comes back to the tool that waits for it on this computer.
  The window part gives Noldova Desktop the page's origin with a new tab's first address, `pageOrigin`, and the form the page sent, `form`, never `opensLocal`, so the request goes as another site's page's.
  **A tab keeps who chose such an address, the person or a page**, however it comes back: after a crash, after a restart, from the closed tabs, in another window or as a copy.
  It is the person's only while the tab stays on the origin they opened there themself, and an address there that a page chose stays the page's through Back, Forward and Stop, until the person opens that very address. An address from before a restart that Back or Forward leads to counts as a page's choice too. Once it went on to another site, the way back there counts as a page's choice, also by the person's Back.
  One way back still counts as the person's: an address they entered only redirected to another site, whose page leads back there before its own load ends ([#750](https://github.com/noldova-com/browser/issues/750)).
  The tab's record, the closed tabs and the last window's tab hold a page's choice as `isLed`, and Reload then gives Noldova Desktop a `pageOrigin`: after a crash with the page and the form that led there while it is still that address, otherwise with none.
  The ports of the app's own endpoints stay closed to every page.
  When the person presses a link to a port the app itself uses, the tab's notice names the address's origin and says so; the person can close the notice, and it goes when another page loads.
  Any other way there shows that in the page's place.
  `AddressLogins` takes a user name and a password out of an address before the window part sends, shows or keeps it, and only Noldova Desktop's navigation gets them; a new tab's wait in memory until its first load, or until another address takes that load's place.
- An address the person types and enters is their own action: it raises no permission request, and its origin joins the workspace's allowed origins before the pane goes there.
  Until its page arrives the address field shows the entered address, also while its site leads on to another one, and says nothing on its security: the lock and "Not secure" speak only of the page that shows.
  When the load ends without a page, as after Stop or for a download, the field goes back to the page's own address; an address a page leads to doesn't show there before it arrives.
  Once its load started and its view shows, the page takes the keyboard's focus, unless the person typed on, went to the address field again by its key or a press in it, pressed Escape or moved to another control meanwhile; when the address can't open after all, the address field gets the focus back.
  A search that stays in its tab, and a tile of the new tab page, do the same; the page of a closed tab the person opens again, from its row or with its key, takes the focus too, as does the page of a tab they duplicate.
  A person who has gone elsewhere by then, such as to the address field or to a field beside the page, keeps the focus there.
  A click where the page will be, or in the empty area of a new tab, is not elsewhere: the page's place takes the focus, so the page's keys, such as Ctrl+L, go on working there.
- The person's own click on a link in the page is their own action too, as in a browser: the view's origin check refuses a link to an origin the workspace doesn't allow, and when Noldova Desktop marks that refusal `fromPress`, which it gives only to a navigation the person's own click on a link started, the window part shows no refusal and goes to the link's address as a typed address, with its redirects and its landing joining as below.
  A navigation a page's script starts, even in the person's click's handler, a redirect, and a click an agent's call makes carry no `fromPress`, so their refusal stands; [New windows](#5-page-documents) says how the person's middle or Ctrl click opens a link's tab.
- The window part reads the text as an address; with no scheme it takes the scheme of the single site Sites on this computer or network names at its host and port, or else `https:`, or `http:` for a host browsers don't upgrade to https: on this computer, at a private address, or with a name in `.local`; it sends it with the pane's profile key and its page's instance to the runtime part in the request `browser.allowTypedAddress`; once the runtime part answers that it allowed the origin, the tab goes there through the bridge, whose origin check still applies.
  The runtime part, which sees both the person's request and the agents' calls, answers `Left` instead when an agent's call that can move that page, a navigation, a click, typing or a key, started on it between the request and its answer, so the agent's navigation and the person's never race; a call that only reads the page, such as a snapshot or a wait, changes nothing.
  Such a call that starts before the runtime part keeps the origin leaves the workspace as it was; one that starts after it, or an entry the window part leaves itself, by Escape, Stop, another navigation or a load, leaves the typed origin in the workspace, so an agent's later navigation there asks at the risk of an origin the workspace allows.
- While that load goes on, a redirect to an origin the workspace doesn't allow is the person's own too: the base refuses it and cancels its request, and the window part sends the redirect's address with the page's instance to `browser.passTypedRedirect` and, once allowed, goes there, up to ten redirects; one the runtime part refuses shows the not-allowed page naming its origin.
  The runtime part gives that view alone the redirect's origin, without keeping it; once the load ends, the window part sends the landed page's address to `browser.allowTypedAddress`, so only that origin joins the workspace, and then `browser.endTypedRedirects`, which gives the view its workspace's origins alone again, as an agent's call on the page and the view's closing do too.
  It follows none once the load ends or a teammate's call starts on the page during it, even after the call ended, and then joins nothing; after an agent's call, the runtime part refuses the view's redirects until the window ends the load.
  The tab never shows the cancelled request's failure, `ERR_BLOCKED_BY_CLIENT`, over a refusal.
- The runtime part refuses an address longer than 32,768 characters, one that isn't `http:` or `https:`, and one with a user name or a password; it refuses a link-local or unspecified address, and a loopback or private one whose origin the app's settings don't name exactly, unless the request has `opensLocal` for a tab of the person's own, so a typed address never gives the local mark.
  A refused address allows nothing, loads nothing, and the tab's notice says why.
  The field keeps the typed text, marked refused, and the page's place keeps what it showed, unless that is a failed load's or a refused navigation's state, whose heading names an address.
  Then an address the runtime part refuses, which always has an origin, puts the refused state in its place, so the page and its field name one address; text the window part refuses, which names no origin, keeps the state.
  The refused state names the origin for a local or never-allowed address; for one with a user name or password, or one too long, the app's browser would open the site, so its heading is "<app>'s browser doesn't open this address", with no origin.
  Every text in the pane that names the module calls it "<app>'s browser", or "this browser" while the app's name is unknown, from `Resources.formatBrowser` and `formatBrowserStart`; in a [browser app](#links) it is the app's name alone, such as "Noldova Browser doesn't open this address".
  Dismissing the notice, as Escape in the field does, puts back the state it replaced, Try again included, and so does a refused request's notice taking its place, and a pop-up's sign stays through both; the next load, failure, refused navigation or crash drops it.
- An origin the person allowed in a workspace is no longer new to it, so a later agent request for it may offer to allow it always, as [Risk and permission](SECURITY-MODEL.md#risk-and-permission) says.
- The runtime part keeps each workspace's origins in the module's storage, so they outlive the runtime.
  It takes one request at a time per workspace, each from the origins kept before it, and an origin counts as kept, in every view and as no longer new, only once its write succeeds; a failed write allows nothing, and the next request starts from what was kept.
  A workspace with no open view yet, such as `links` before a link's page opens on it, keeps the origin, and its first view gets it as it opens, since a link's origin is allowed before its page exists.

### Links

In an app that names this module as its browser, Noldova Desktop reports the HTTP and HTTPS defaults to `defaultBrowserChanged` on startup, on focus and after a choice.
The Links group in Settings shows the result beside `browser.defaultBrowser`.
The action `browser.makeDefault` asks the system only on a person's press.
The answer can differ between the two schemes or be unknown.

Noldova Desktop delivers links from other programs to `openBrowserLink` in the last used window.
The window part waits for startup to finish, then handles the links in order, each in a new foreground tab.
When Desktop marks the link that started the app, Browser closes the unused startup tab after opening that link.
It keeps the chosen start page, restored pages and any tab where the person has begun typing, opening a favorite or searching.
An earlier waiting link stays open behind the launch link.
Without the mark, the startup tab stays open.

When the person opens an HTML, HTM or XHTML file from the system, Desktop supplies the file name in a display address and a new tab instance.
The address field shows the name alone.
The same saved tab can reopen the file after a restart.
A copy or a tab opened from Recently closed asks the person to choose the file again.
“Choose file…” opens the system dialog.
Cancel leaves the notice in place.
After the chosen file loads, the new tab replaces the notice only if the original tab still shows that notice and has no other history.
Before opening a tab it sends the address and a fresh instance to `browser.prepareBrowserLink` for the [external link checks](SECURITY-MODEL.md#links).
If the address is refused, a new tab shows the same reason as the address field without loading the address.
If the check fails, the tab and the log say “Browser couldn’t open the link from another program.” without the address or the error text.

The window part is Noldova Desktop's in-app browser: a web link the person opens anywhere in the app, such as in a chat, a Markdown file or a terminal, reaches it through Noldova Desktop's open-link path.

- **Registration:** when it activates, the window part registers with `registerInAppBrowser`, with `placeFor` and `openAsync`; Noldova Desktop withdraws the registration when the part deactivates, and refuses a second one.
- **Where a link opens:** Noldova Desktop asks `placeFor` with the link's address and the kit's `LinkGesture`, only for `http:` and `https:` links, and the part answers `InApp` or `System` from the module's settings, which `settings.json` declares on the Browser page's Links group:
  - `browser.linkClick`, where a click opens a link: in the app's browser, the default, or in the person's;
  - Ctrl+click, Cmd+click on macOS, opens it in the other place;
  - `browser.linkMiddleClick`, whether a middle click opens it like Ctrl+click, the default, or like a click;
  - `browser.systemSites`, hosts separated by commas whose links always open in the person's browser, whatever the gesture: each host matches itself and its subdomains, never a lookalike, so `github.com` matches `api.github.com` but not `evilgithub.com` or `github.com.evil.example`; blanks, spaces and a leading `*.` are ignored, an entry that holds a host is read as that host, whether an address with any scheme, such as `https://example.com/a` or `ftp://example.com`, or a host with a path, port, user, query or fragment, such as `example.com/a` or `localhost:3000`, so `https://example.com` matches `example.com` and its subdomains only; an entry that holds no host, such as `git hub.com`, never matches a link: Settings refuses a list that holds one, with a message under the field that names those entries, through the window part's check of the setting, which `settings.json` declares `"checked": true`; a list stored before then, or while the window part isn't active, shows that message, and the part ignores such an entry and logs it by its place in the list, never its text.
  - `browser.popupSites`, on the Browser page's Sites group, Allow pop-ups: hosts separated by commas, read as `browser.systemSites` is and checked by the same check, whose pages may open new windows without the person's press, each with its subdomains; Pop-up blocked's Always allow adds the page's host to its end, after a comma, keeping the text that is there, and a list stored before the check that holds an entry that isn't a host is logged by its places, as `browser.systemSites` is.
  Until the settings load, a click opens in the app's browser and the rest in the person's.
  Shift and Alt don't change a gesture.
- **Browser app:** in an app that is a browser itself, which names a `browserModule` in its root `package.json`'s `desktop.product`, the person is in a browser already, so the three settings are hidden with `shownWith`, and `placeFor` answers `InApp` for every gesture, whatever they hold.
  Its person never meets a workspace either, so a refused site that isn't on the tab's list is said not to have opened, with the address field as the way there.
  The window part reads it as its context's `isBrowserApp`, and More and the notices then have no Open in external browser, since the person's pages stay in the browser they chose.
  An empty History page then doesn't speak of teammates.
- **Open in external browser:** the toolbar's menu item, a refused request's notice action and the notice action of a new window Noldova Desktop didn't open pass `LinkPlace.System` with the address, so Noldova Desktop opens it in the person's browser without asking `placeFor`, whatever the Links settings say; it is the person's own choice of place.
- **Opening:** `openAsync` treats the link as the person's own action, as a [typed address](#typed-addresses) is: the runtime part allows its origin first, through `browser.allowTypedAddress`, then the link opens in a new tab of the document area, as a page on the workspace `links`.
  An address the runtime part refuses, an answer that isn't one, a failed request or a part that deactivated meanwhile rejects, and Noldova Desktop then opens the link in the system's browser.
- **The links workspace:** every link's page shares one workspace, `links`, the person's own browsing, apart from the workspaces the app opens pages on for its teammates; so sign-ins there aren't shared with an app's workspace's pages, nor theirs with it.
  The module keeps the key for itself: `browser.openPage` refuses it by name as invalid arguments, and opens a page there only when it names no workspace and no instance, and a tool call whose session the app bound to it fails as `browser.unbound`, so no app's agents act in the person's link browsing.
  The module can't tell which of the app's workspaces a link came from, since Noldova Desktop's path carries none.

### Downloads

A page of the person's own browsing, on the workspace `links`, downloads files; a page of an app's workspace and a sign-in pop-up download none.

- **Who decides:** the window part opens such a tab's view with Noldova Desktop's `downloads`, `downloadsWait` and `downloadsNeedPermit`, so the runtime part decides too, and the stricter of the two holds.
  The runtime part sets its answer in the same place as the tab's sites: it refuses downloads from an agent's first click, typing, key press or navigation in a shared tab until the person takes the tab over or its share ends, and lets them only wait from then until the tab's next document, so a late answer to the agent's click never passes as the person's.
  A tab opened from one an agent acts in downloads nothing for as long as it keeps to the workspace's sites.
  A download the person started before goes on, and no tool starts, names or lists one.
- **What starts one:** the person's press in the page, for up to three files, and an address the person asked for: typed, chosen from the list, or behind a link they pressed that opens a tab.
  Any other waits for the person, in the list: one a page starts by itself, a fourth file after one press, and one behind a link pressed elsewhere in the app.
  Reload, back and a tab restored at the start never count as asked for.
- **Where files go:** the downloads folder, or where the person says for each file once Ask where to save each file, `browser.askWhereToSave` on the Browser page's Downloads group, is on; a change applies to open tabs too, from their next download.
- **The toolbar's Downloads button** comes with the window's first download, after the address field, also in a narrow pane, and stays while the list has a row; a bar under its icon shows how much of all that runs is here.
- **The list** shows the window's downloads, the newest first, whichever tab they came from: what each is doing, its size, the site of the page it came from, and the file's own site while one waits and the two differ.
  It leaves out of a name the characters that show nothing or turn the text around them, and cuts a long one before its ending, so its kind always shows.
  Its buttons allow, cancel, pause and resume a download, open a finished file or show it in its folder, and open a failed one's page again; the icon button Clear the list takes the ended ones out of the list and leaves their files.
  It opens by itself for a download that waits, and leaves the focus where the person is; a click or Escape in the page closes it, as either does elsewhere in the window, and a navigation doesn't.
  Noldova Desktop never opens a program or a script, so after such a try the row offers only its folder.
  When the file can't be shown in its folder, as after it was moved or deleted, the row says so in place of what it said before, such as its size and site, until showing it works.
  A file that is kept where it was saved, as it couldn't be moved to its folder, still has that place named.
  Of two tries at once, the later one's answer counts.
  A failure says the disk is full only when Noldova Desktop found it so, and "The download stopped." when nobody can say why.
  One that breaks off but can go on says "The download was interrupted.", or that the disk is full, with Resume beside it, and never "Paused", which only the person does.
- **A question** opens the list by itself, once, in the tab whose page asks; its Download button does nothing for its first half second, so a press meant for the page starts nothing.
- **A tab for a file:** a tab that opened for a link and got a file instead of a page closes again once the file is on its way, unless the person typed in its address field.
- **What is kept:** nothing after the window closes. Clearing the whole history empties the ended rows too, and in a workspace clearing what its sites saved does.
- **Closing:** a download goes on after its tab closes, and stops with its window.
  The runtime part reports running downloads as work, so quitting the app asks first; closing one window of several doesn't, since Noldova Desktop's close check can't tell a window's close from a tab's.
- **Screen readers** hear once that a download asks, starts, ends or fails, from whichever tab shows.

### History

A tab of the person's own browsing, on the workspace `links`, adds the pages the person visits to the history; a page of an app's workspace adds none.
Only `http:` and `https:` pages count, those on this computer or its network that the browser opened among them.

- **Whose pages count:** `VisitWatch` in the runtime part decides twice, as a load begins and as its page comes: the tab must be open to any website both times, and no agent may have begun an action in it in between, as [SECURITY-MODEL.md](SECURITY-MODEL.md#history) says.
  On a busy computer, a new tab's first page can load before its view tells of its loads, so `VisitWatch` then takes that page from the view's frame tree.
  Such a page counts only in a tab no agent ever acted in and that opened from no such tab.
- **What is one entry:** one address on one day; the same page again on that day gets the new time.

  | What happens | The history |
  |---|---|
  | A page loads, whatever led there | An entry |
  | A server redirects | An entry for the address it ends at |
  | The page moves to another address within itself, as sites do that change their pages by script | An entry, once the address has stood for 2 seconds |
  | A reload, Back, Forward or a restored tab | Nothing |
  | A restored tab, or a closed one opened again, that never showed a page before | An entry for its first page |
  | Only the part after `#` changes | Nothing, unless it starts with `#/` or `#!`, which some sites use as their path |
  | A load that fails or is refused, a download or an empty tab | Nothing |
  | The title changes later | The entry gets it |

  When the person removes an entry or a site during those 2 seconds, the move adds nothing if it went to that page or site, and its entry otherwise.

- **How it knows:** the engine says what kind each load is in `Page.frameStartedNavigating`, and that a page asked for one itself in `Page.frameRequestedNavigation`.
  It doesn't say so when a frame of another site sends the whole tab on, so a load that nothing says the person chose counts as a page's own.
  The person's choice is known from `browser.allowTypedAddress`, `browser.passTypedRedirect` and `browser.openSearch`, which name the tab, and from Noldova Desktop's event for a pressed link.
- **A tab a page opened by itself:** the window part says so in `browser.openFromPage`, and the entry of the tab's first page is the page's own, which the address field doesn't complete.
  A first page that fails to load changes nothing about that, nor does a restart before it shows.
- **A page's own entries:** pages it goes on to by itself and its moves within itself add at most 20 entries for one host and 40 for all together in 10 minutes.
  Beyond that, the tab's last entry goes on to the new address if a page added it; an entry the person added once stays theirs, and then nothing is added.
- **Where it is:** in `history.sqlite`, a database file of its own in the module's folder, beside the module's database, so no copy that Noldova Desktop makes of that database holds an entry.
  `History` opens it at its first use through Noldova Desktop's `MigratedDatabase`, and gives each call its turn.
  A damaged file is deleted and the history starts empty; a file that a newer version wrote stays as it is, and the history is off until that version runs again or the person clears it.
- **How long:** 90 days, and at most 50,000 entries, the oldest going first; the runtime part looks 10 seconds after its start and once a day.
- **The setting** Save history, `browser.saveHistory`, on the Browser page's History group, is on by default; off, it writes nothing new and keeps what is there.
  It doesn't change [what comes back with an open tab](#kept-tabs), as those pages belong to the tab.
- **The History page** is a document of its own, `browser.history`, one for the window, which More's History and the command `browser.showHistory` open.
  It groups the entries by day, reads them 200 at a time, and searches titles and addresses among all of them.
  A press opens an entry in a new tab of the person's own, and a middle, Ctrl or Cmd click opens it behind.
  The rows are one Tab stop, at which the arrow keys, Home and End move and Delete removes; the menu of a row opens it, copies its address, or removes everything from its site.
  The runtime part says in `browser.historyChanged`, which carries nothing, that the history changed, and each open page reads its entries again.
  Before it, `browser.historyRemoved`, which carries nothing either, says that entries were removed.
- **In the address field's list** the pages of the history that fit stand after open tabs and bookmarks that fit as well, with the note History, as [Searches](#searches) says.
  The window part asks `browser.suggestVisits` 0.05 seconds after the person's last key and drops an answer for older text or after the person moved in the list, and Enter never waits for it.
- **Removing** an entry, a site or all of it ends once no list shows what was removed.
  A second after the last of the person's removals, the runtime part has the file written anew and its log emptied, once for all of them, with Noldova Desktop's `eraseDeletedAsync`.
  That runs in a process of its own and waits up to a second for whoever else uses the file, Noldova Desktop's own background saves among them, so the runtime isn't held up; the history's next calls wait for it.
  When that fails, as while another program keeps reading the file or on a full disk, the log says so without the entry, and the runtime part tries again each minute.
  After a failure that nobody else's use of the file explains, it opens the file anew first, since Noldova Desktop's background saves can end and only a newly opened file has them again.
  While that opening fails, each later call and each minute's try opens it again, and the log says so once.
  The file itself notes that a removal waits until neither it nor its log holds one, so when the app quits before that, the next start tries too, 10 seconds in.
  A clean-up that deletes entries, as too old or too many, notes a removal too and has the file written anew right then.
  Clear history… on the History page does the same as [Clear browsing data](#clearing-browsing-data) with the whole history chosen, so the icons and the ended downloads of the person's own tabs go too, and a file they downloaded stays.
  Clear browsing data in a tab of the person's own clears it too, all of it or the last hour, day or week. A page visited twice on one day is one entry with its last time, and goes with that.
  Removing a site or all of it also ends the completing of those hosts in the address field, until the person types an address there or presses a link to it again.
  For that, the file keeps the names of the hosts the field completed until then, and nothing of any other.

### Bookmarks

A bookmark is a page the person keeps, by their own press on the star, in a tab of their own or a chat's page alike.
Only `http:` and `https:` pages have a star, and no agent can add, read or change a bookmark.

- **The star** stands at the end of the address field, before the shield, and is filled when the page is kept.
  A press on an empty one keeps the page under Bookmarks, with its title as the name, and opens a small box with its name, folder, Remove and Done.
  A press on a filled one opens the same box.
  The box saves the name as it closes and the folder at once, and stays with its bookmark when the tab goes to another page, or when an earlier press on the star is answered late.
  Where the toolbar is too narrow for the star, More has Add to bookmarks or Remove from bookmarks instead.
- **What is one bookmark:** one address, the part after `#` included, so the star always speaks of one.
  A user name and a password in the address are never kept.
- **The Bookmarks page** is a document of its own, `browser.bookmarks`, one for the window, which More's Bookmarks and the command `browser.showBookmarks` open.
  It shows the folders as a tree, closed at first, and searches names and addresses in all of them, with each page's folder beside it.
  A press opens a page in a new tab of the person's own, and a middle, Ctrl or Cmd click opens it behind; a press on a folder opens or closes it.
  Open all in new tabs opens the pages that lie in the folder itself, and asks first above 10.
  The rows are one Tab stop with a tree's keys; F2 edits, Delete removes, and Alt with the up or down arrow moves a bookmark within its folder.
  A drag puts a bookmark before, after or into another row, and a search has no drag, since it doesn't show the order.
  The page shows 500 rows at first, and more on Show more or when a bookmark that was saved or moved stands below them.
  Saving a bookmark that the search doesn't show, such as a new folder, ends the search, so the page can go to its row.
  Removing a folder that isn't empty asks first and says how much goes with it.
  When another window changed what lies in it before the answer, nothing goes, and the question comes again with what lies in it now.
- **Where they are:** in the module's own database, which `BookmarkStore` reads and writes, with the icons of the kept pages' sites in a table of their own.
  Every change reads the tree in its own transaction, so one that no longer fits, as when another window removed the bookmark, changes nothing, and the window says so.
  Edit saves the name, the address and the folder in one such step.
  It carries the bookmark as the window knew it when the person began, and a value they left alone keeps what another window gave it meanwhile.
  The runtime part says in `browser.bookmarksChanged`, which carries nothing, that they changed, and each window reads them again.
- **The daily backup** of Noldova Desktop is on for the module's database, since bookmarks can't be found again.
  The history has its own file and is in no backup.
  After a restore the runtime part counts each of the person's tabs as one an agent acted in, as [SECURITY-MODEL.md](SECURITY-MODEL.md#bookmarks) says.
- **In the address field's list** the bookmarks that fit stand after open tabs and before pages of the history that fit as well, with the note Bookmark.
- **A favorite** is a bookmark with the choice Show on the new tab page, in the star's box, in Edit bookmark and in a page's menu on the Bookmarks page; a folder has none.
- Clear browsing data keeps the bookmarks and their icons.

### Tabs at the start

The window's layout brings the tabs from last time back, and `StartTabs` adds a new tab of the person's own where a setting of the Browser page's Tabs group asks for one.

- **When the app starts**, `browser.startTabs`: the tabs from last time, by default, those and a new tab in front of them, or one tab alone: a new tab, an empty tab, or the page in `browser.startPage`.
  A new tab that never went anywhere comes back with the tabs from last time, and then it goes to the front instead of another one opening.
  It counts at each window's start alone, so another window the person opens begins with a new tab too, and not when the part activates again.
  In an app that is a browser itself, a window that starts without a tab opens a new one whatever the settings say, so also when `browser.lastTab` asks for none.
  The settings page shows the field for `browser.startPage` only while that choice is made, with `shownWhile`.
- **One tab alone:** `WindowStart` opens it and puts the person's own tabs from last time among the [closed tabs](#new-tab-page), first to last, however many there are.
  The tabs of an app's workspaces stay, as those of a chat or a teammate, and the history and the bookmarks close.
  With several windows from last time, each starts so by itself.
  - `browser.putAwayPages` names the window's open pages to the runtime part, which answers with the ones the window closes.
    Those are the pages of the person's own that `LastPages` read from the database as the runtime part started and no window has taken up since, so a window that loads again keeps its tabs and opens none, also when only the history or the bookmarks are open in it.
    It also says whether this is the window's start: the first time since the runtime part started that the window, known by its key, asks, reports its pages or takes one up.
  - A page that came back with the layout waits for that answer before it claims its record, so none loads only to be closed.
    When the answer fails, the tabs from last time stay beside the new one.
  - The tab opens before the others close, so the window always has one, whatever `browser.lastTab` says.
  - **An empty tab** never shows the [new tab page](#new-tab-page), and the address field has the focus.
  - **A page I choose** opens as a link does and holds nothing up; a site that doesn't answer shows the ordinary error page.
    `StartPage` reads the address as the address field does and checks it before it is saved, and while there is none, or the runtime part refuses it, a new tab opens.
- **When the last tab closes**, `browser.lastTab`: no tab, by default, or a new tab, however the last one closed, and then also when the window starts without one.
  An app that is a browser itself also offers, first in the list, to close the window, with the option's `shownWith`; where another app has that value stored, it counts as no tab.
  - `NoTabComponent` shows in such an app while no document is open in the window, another module's among them: that no tab is open, a button for a new one and its key.
    The tab row keeps the button for a new tab then, and beside the history or the bookmarks alone.
  - It is also what closes the window, so it doesn't matter how the last tab closed; a tab that moves and a window that starts never leave the window without one.
    A window the person keeps open, as when the app asks about a running download, shows it again.
  - **The app's end:** on Windows and Linux Noldova Browser ends with its last window, since its `settingDefaults` turn the tray icon, `desktop.trayIcon`, off; a person who turns it on keeps the app running behind the icon.
    While a file downloads, the app asks before it ends, and Cancel keeps the window, then without a tab, and the download.
  - **The last tab comes back:** before the window closes it names the page whose tab closed last with `browser.keepLastPage`, and `LastTab` keeps it in the database.
    At the next start, `browser.reopenLastPage` gives it to the first window that starts without a tab, which opens it instead of a new one; with one tab alone at the start it stands among the closed tabs.
    A window that opens again while the app runs, as with a click on the Dock icon on macOS, gets its own tab back the same way; `LastTab` knows it by its key.
    Only the last window's counts: `LastTab` drops the tab when its window closed while others stayed open, and once any window has a tab, as a new one from the Dock on macOS.
    A window whose last tab was the history, the bookmarks or a new tab that never went anywhere keeps none, and gives up a tab it had kept when the person cancelled an earlier close.
    When the tab can't be taken off the disk, it stays among the closed tabs and the removal fails as a whole, so clearing again removes it.
    A tab that opens while the window is about to close keeps the window open.
    A tab that opens while the start still asks for the last one takes the place of the new tab the start would add otherwise; a last tab that comes back opens beside it.
    Where the person chose a new tab with the tabs from last time, the start adds it in both cases.
  In an app that is a browser itself, the keys for a new tab and for the tab closed last work in a window without a tab too.
  A page, the history and the bookmarks count as tabs; another module's document doesn't.
  Noldova Browser closes the window by default, through its manifest's `settingDefaults`.
- Both wait until the window has read its layout, so a tab that comes back is counted, and they check one after another, so several tabs that close at once bring one new tab.

### Sleeping tabs

A tab of the person's own that nobody has looked at for a while gives back its page's memory, and opens the page again as the person selects it.

- **What it looks like:** the tab stays in its place, with its icon and title dimmed and ", asleep" after its name for a screen reader, through the document's `dimmed`.
  Selecting it opens the page as [a tab that comes back after a restart](#kept-tabs) does: at the same address, with its Back and Forward, its scroll and the zoom the person gave it.
  Where the system has no secret storage, Noldova Desktop holds these in memory only, so they last until the app ends.
  The window claims the page anew first, so the runtime part knows that it comes back, and the history gets no second visit.
- **When:** `SleepingTabs` looks once a minute at the tabs open in its window.
  The time starts when a tab was last in view, in any group or split, or when its page opened; `PageComponent` tells of it from Noldova Desktop's `WindowPartTokens.shown`.
  It starts again when the page is heard at one of these looks, so the silence between two songs ends nothing, when a video of it is in the small picture in picture window, and when the page refuses to close, so a page isn't asked that again each minute.
- **What keeps a tab awake,** checked right before it would sleep, and once more by Noldova Desktop as it ends the page:
  - Browser knows of: a tab in view, a page of an app's workspace, a page that loads, failed or was refused, a site on the person's list, text in the address field that wasn't entered, a tab shared with an agent or one an agent acts or acted in, a permission the site was given or asks for, and a download from it that hasn't ended.
  - Noldova Desktop knows of the rest, with `sleepAsync`: sound, a video in the small picture in picture window, an upload, a sign-in pop-up, a question that waits, developer tools, a PDF with changes, typed text, and a page that asks before it closes, which is asked without a word to the person.
    What isn't clear counts as a reason to stay awake.
- **While it sleeps** the tab has no view.
  The address field's list still offers it among the open tabs, and choosing it there wakes it.
  `Pages` holds it as a tab that hasn't shown its page yet, so closing it, moving it to another window and quitting the app work as for one, and a site the person removes from the history leaves it too.
- **The settings,** on the Browser page's Tabs group:
  - `browser.tabSleep`, Let unused tabs sleep, on by default;
  - `browser.sleepAfter`, Sleep after: 30 minutes, 1 hour, by default, 3 hours or 1 day;
  - `browser.awakeSites`, Sites that stay awake: hosts separated by commas, read and checked as `browser.popupSites` is, each with its subdomains.
- **By hand:** Put to sleep, `browser.putTabToSleep`, in the tab's menu puts a tab to sleep at once, also with the setting off.
  As the menu opens, the window part asks Noldova Desktop with `findAwakeReasonAsync`, which ends nothing, and the row is available once nothing speaks against it.
  It asks again each second while the menu shows, since a menu asks by itself only when a signal changes, and sound that ends or a field that empties is none.
  A page that asks before it closes shows only as it is asked, so such a tab stays awake although the row was available.

### New tab page

A new tab of the person's own shows their favorites, the groups of tabs they closed and the tabs they closed last, until it has an address.
It is `NewPageComponent`, a part of the app's window and not a page in a view, so no agent reads it, and it asks no site for anything.
The address field keeps the focus, as in any empty tab, and says "Search or type an address" itself, since the page has a list in that place.

- **When it shows:** in the person's own browsing only, while the setting Show favorites on a new tab, `browser.newTabPage` on the Browser page's New tab group, is on, as it is by default.
  Else the tab says "Search or type an address", as an empty page of a chat's workspace always does.
- **Favorites:** the first 12 marked bookmarks in the order of the Bookmarks page, each with its site's icon and its name.
  They stand as tiles, and in a tab too narrow for two tiles side by side as rows, like the closed tabs.
  A press opens one in the same tab as a typed address, and a middle, Ctrl or Cmd click opens it behind.
- **Closed groups:** the [kept groups](#kept-groups), each a row in its color with its name, up to five of its tabs' icons, how many tabs it has and the day it was closed; with none, the list says "No closed groups yet".
  A press on the name shows its tabs in the row's place, and a press on one of those opens that tab alone, while the group stays.
  Under the pointer, with the focus and while its tabs show, the row has Open all, which opens the group in the new tab's place, or beside it once the person typed there, entered an address or let an agent act in it, and Delete, in the date's place, so nothing moves.
  Delete asks nothing: the row says that the group is deleted, with Undo, which Ctrl+Z, or Cmd+Z on macOS, does too, until the person leaves the page or the group can't come back any more, as once they cleared any of the history.
  A deletion or an Undo that fails turns the row back, and after several of one group the last decides.
  When the window can't read the groups again, those it read last stay with their Undo, so only a read that worked takes one away; what the runtime part answered that it deleted or gave back shows then too, in the order of its answers.
  Clearing is the exception: once the person cleared any of the history, in whichever window, what went leaves the list at once, with its name and its tabs, without waiting for a read, and an earlier read that ends later doesn't bring it back.
  What the runtime part answers decides what the list shows: a deleted group has its row only while `browser.readTabGroups` names it as one that can come back.
  From ten groups on, a field finds groups by their names and by their tabs' titles, as `LabelMatches` finds letters in a word, and shows only the tabs that match; a deleted group counts neither among those found nor among all.
  The list stands beside Recently closed, and above it in a narrow tab, which leaves out the icons.
- **Recently closed:** the last 8 pages whose tabs the person closed, each with its icon, title and host.
  The title takes the room it needs and the address what is left; where that is less than 4rem, the row shows no address.
  An address stands there once, at the place of its tab closed last, while the key and the menu's row still open every closed tab.
  Rows with the same title and host also show the shortest part of their addresses that differs, as `AddressParts` finds it, such as `/home` and `/explore`, in every width that leaves room beside the title; what they all start with is "/…", and a long part is cut at its end.
  The host is left out where the title is missing or the same, and in a tab so narrow that the favorites stand as rows; the tooltip always has the address.
  A press opens one again in the new tab's place, also between two other tabs, or beside it once it is in use.
  Ctrl+Shift+T, or Cmd+Shift+T on macOS, opens the one closed last in a tab of its own.
- **Keys:** each section is one Tab stop, in which the arrow keys, Home and End move.
  In the closed groups, Right shows a group's tabs, Left hides them, Delete deletes the group, and Tab goes from a row to its buttons.
- **More's Recently closed,** in the person's own tabs, has the last three groups, which it opens whole, All closed groups, which opens a new tab, and the last 8 closed tabs.
  With the new tab page off there is no such page to open, so the menu has every kept group.
- **What is kept:** `ClosedTabs` holds the last 25 in the runtime part's memory, for all windows, and nothing on disk, so the list is empty after a restart, but for the tab the [last window closed with](#tabs-at-the-start).
  The tabs a start [puts away](#tabs-at-the-start) come on top of those.
  The window part sends the tab's title with `browser.forgetPage` only when the person closed the tab, so one that an app closes isn't on the list, nor is a tab without an address.
  Where the window has no title, since the tab's content was already gone or never came back after a restart, the title and icon of the page's record stand in.
  `browser.closedPagesChanged`, which carries nothing, has each window ask `browser.readClosedPages` again.
  A window asks again too when the runtime starts again, and when a tab it wants to open is gone from the list.
- **Opening again:** `browser.reopenClosedPage` answers the tab once, to the first window that asks, with a new instance, so nothing of the closed tab, such as a share, is taken for it.
  The tab goes to its last address; its Back and Forward, scroll position and typed text don't come back yet ([desktop#1226](https://github.com/noldova-com/desktop/issues/1226)).
  A tab that kept to the allowed origins because of an agent still does, as [SECURITY-MODEL.md](SECURITY-MODEL.md#closed-tabs) says.
  When the window can't open it, the window sends it back with `browser.rememberPage` and `browser.forgetPage`, which puts it on the list again.
- **Clearing:** clearing the history empties the list, clearing its last hour, day or week takes off the tabs closed in that time, and removing a page or a site from the history takes its tabs off it.
  A row whose address has an older closed tab left stays and stands for that one.
  A tab from the last time that a start puts away counts as closed at that start, so clearing the last hour soon after a start takes it off too.

### Kept groups

`KeptTabGroups` keeps the groups of tabs the person closes, for all windows and across restarts, the one closed last first.
`TabGroupStore` holds them in the [history's file](#history), `history.sqlite`, so what clears the history changes them in the same transaction.
Those closed while Save history is off, or while it changes, stay in memory only, in `TabGroupMemory`, until the runtime part stops, and `TabGroupStore` lists them with the others.
A change reaches the file and the memory both, or neither.
Without that file, as while it can't be opened, no group is kept or listed, and the tabs of a group that closes go to the closed tabs.

- **Keeping one:** a window names the group, its color and its tabs with `browser.keepTabGroup` before it closes them, and those tabs aren't among the [closed tabs](#new-tab-page) too, also while the group is still being saved.
  When it can't be saved, those the window closed meanwhile are closed tabs.
  Only the person's own tabs with an address are kept, and a group with none isn't.
  They stay as long as an entry of the history, and only the latest ones do, as [Buffers and limits](#8-buffers-and-limits) says; a group that is too large is kept without its icons.
  A tab stored twice in a group counts once, as the first of the two, wherever the group is listed or opened.
- **From the tab row:** Noldova Desktop tells the window part that the person closes a group with `onTabGroupClosing`, before its tabs close, and Delete the group in the group's card keeps nothing.
  The card's New tab in this group, `browser.newPageInGroup`, opens a tab of the person's own after the group's last one.
- **Reading them:** `browser.tabGroupsChanged`, which carries nothing, has each window ask `browser.readTabGroups` again, which answers the groups and the ids of the deleted ones that can still come back.
- **Opening one:** `browser.reopenTabGroup` answers the group to the first window that asks, and that window says with `browser.finishTabGroup` that it has the tabs, which takes the group off the disk.
  Until then the group stays, the same window gets the same instances when it asks again, and another gets nothing; when the window closes first, the group is there for the next one.
  A tab of it that the window closed, or could not open, comes back under another new instance with its marks written again, and the window leaves the tabs it still has as they are.
  A window asks once more when a tab in the answer closed there while the answer was on its way.
  A window that closes while the history is read gets nothing.
  `browser.openTabGroupPage` answers one of its pages, and the group stays; the same window gets the same instance until it shows the page, and the marks of one it never showed go when it closes.
  Each page comes with a new instance, as a closed tab does, and the marks of all pages of a group are written together or not at all.
- **Deleting one:** `browser.deleteTabGroup` deletes it, and `browser.restoreTabGroup` gives it back at its place, in the file or in memory as it was, until the runtime part stops; the first answers whether the group can come back, the second whether it is kept now.
  The groups that can come back have the limits of the kept ones, and none comes back once it is too old to be kept.
  One that comes back into full groups counts at its own place, so the oldest goes, which may be itself.
- **Clearing** the history, or removing a page or a site from it, does the same to the groups as to the closed tabs.
  Once it is done, the runtime part tells every window with `browser.tabGroupsCleared` which tabs the groups still have, by their instances alone.
  [SECURITY-MODEL.md](SECURITY-MODEL.md#kept-groups) says what is kept of a tab.

### Ad blocking

The module blocks ads and trackers on every page, the person's and the teammates', while Settings' Block ads and trackers, `browser.blockAds`, is on, as it is by default.

- **The engine** is `@ghostery/adblocker` at an exact version, under MPL-2.0, which the runtime part runs unchanged.
  The module's `package.json` names the engine's source, its repositories' commits and their archives, in `noldovaDesktop.sourcePages` and `sources`, so each app's licence notice links it; a new version of the engine changes them with the pin.
  Packaging an app that ships the module needs an entry in `desktop.packaging.acceptedLicenses` for each of the engine's packages under that license.
- **The lists** are EasyList, EasyPrivacy, uBlock Origin's filters, privacy, badware, unbreak and quick fixes, and AdGuard's [disguised trackers](https://github.com/AdguardTeam/cname-trackers), which is under the MIT License, at the addresses `Resources.filterSources` holds.
  The module ships none of them: the runtime part downloads them over HTTPS when blocking is first on, then once a day, and an hour after an update that failed or missed a list; it makes no request for them while blocking is off.
- **Disguised trackers** are trackers under a name of the site's own, such as `metrics.shop.example`, which its DNS record hands to a tracking company, so they get the site's own cookies and no rule for other sites stops them.
  AdGuard's list names about 300,000 of them, and most are blocked by the other lists already, so it is a supplement: `FilterCompiler` reads it last, and `BlockedHosts` leaves out each name another list's rule blocks on every site.
  That is worked out from the lists at hand at each update, so when one of them is missing, the names it covered come from this list.
  A rule with a condition, such as `$third-party`, covers no name, nor does one the engine wouldn't match: it looks for a rule's host only where that first stands in a name, so a name that holds it twice passes such a rule.
  Only names on the list are stopped; a new one loads until the list has it, since the module looks up no DNS records.
- **The scriptlets** the lists name are those of one fixed release of uBlock Origin, `Resources.scriptletSource`, which is under the GPL-3.0, so no package holds any of its code.
  The runtime part downloads that release's signed archive with the first update while Run scriptlets on pages is on, from Mozilla or else from the project's own releases, takes it only when its SHA-256 is the one in this repository, and keeps it as `filters/scriptlets.zip` in the module's work folder, checked again at each update.
  `scriptlets.json` holds only each scriptlet's names and where its text is in the archive; the runtime part cuts the texts out by it and hands them to the engine, and runs none of them itself.
  A new release changes the addresses and the hash in `Resources` and the index, which `node scripts/index-scriptlets.ts <archive>` writes from the syntax of the archive's files.
  A scriptlet that needs trust, which the archive marks or whose name starts with `trusted-`, runs only for a rule in uBlock Origin's own lists, as it does there; such a rule in another list is left out.
- **The rules taken:** `FilterCompiler` has the engine read each list apart, so a rule spread over lines is whole before it is judged and never runs on into the next list, and `CosmeticRules` judges each by the trust of its own list; a list is trusted only when its source says so.
  `FilterConditions` first keeps only what a list's `!#if` conditions give a desktop Chromium, by `Resources.filterEnvironment`.
  The module has no stand-in scripts yet, and a page that waits for a script breaks when that script is only blocked, so `StandInRules` turns a rule that asks for a stand-in, with `redirect=` or `redirect-rule=`, into an exception: the script the rule names loads on the sites it names, also when another rule blocks it, and only there.
  Such a rule is left out when it names no site, when it is for every script of one or nearly so, which would let that site's other ads load and which `StandInRules` finds by trying the rule on made-up addresses, and when it is for another kind of request than a script; then a request another rule blocks stays blocked, and one only such a rule names loads.
  A hiding rule is taken only when `SelectorReader` knows its selector whole, from the first character to the last: names, attributes with a quoted or plain value, what stands between elements, and the states, places and parts `Resources` lists, with a parenthesis only after one of those names; a comment, a brace, `url(`, however it is written, and everything else it doesn't know is refused, since the thread that reads the lists has no style sheet parser to ask.
  A rule with a style of its own is left out unless each declaration is one of `Resources.hidingDeclarationPattern`'s: a property that hides an element or sets its size, place or spacing, with a value of plain words and numbers.
  A change to what is taken raises `Resources.filterPolicyVersion`.
  A rule that names one of uBlock Origin's replacement scripts instead, such as `noeval`, does nothing here.
- **An update** downloads every list, and the scriptlets when none are kept; a list that can't be downloaded, or isn't a filter list, goes in as its last good text, which the module keeps for each list in the same folder, or is left out while it has none, so one host never holds the others back.
  When the scriptlets' archive can't be downloaded, the engine is built from the lists alone, and the next update, within the hour, asks for it again; while Run scriptlets on pages is off nothing asks for it, turning it off stops a download that runs and leaves the lists to go on, and turning it on brings an update at once.
  A worker thread builds the engine from them and collects the classes and ids its hiding rules go by, and their bytes go into a file of their own in the module's work folder, `filters`, put in place by a rename, before the engine in use is replaced.
  The file's name holds its time and a key made of the scriptlets' hash, their index and `filterPolicyVersion`, and `-partial` when a list was missed, so the next start tries again within the hour too; a file with another key is never read, so after a version that changes one of them pages load unblocked until the first update is done.
  An update that no list comes with, or that fails at another step, leaves the engine before it in use.
  A downloaded text is kept only once an engine was built from it, and an update whose missing list has a kept text that can't be read fails, so a list in use is never dropped by accident.
  Either way the log names each address that failed and the reason, and the Filter lists page says whether lists, the scriptlets or both are missing.
  No page waits for the lists: until the first download is done, pages load unblocked, and the shield says so.
- **Judging:** the runtime part registers one filter with Noldova Desktop's `webViews.registerFilter`, as `webViews.json`'s `filter` declares, and answers each request of the module's views from memory, with no wait.
  It judges a request by the address, the kind of request, and the frame that asked, or the page for a frame with no origin of its own; a page's own address is never blocked.
  Noldova Desktop asks for a page's styles and scriptlets before it knows whether the load shows a page, so the view's page changes only once the engine's `Page.frameNavigated` says that its main frame shows the new one; a link that downloads a file, an answer with no content or a load the person stops leaves the page its count, its shield and its blocking.
  A request whose page the engine can't name yet is blocked only where both the page shown and the one that loads would block it.
- **A sign-in pop-up** is asked about under its tab's view id with `isPopUp`, and is judged by its own page's site, apart from its tab's page.
  What it blocks counts nowhere, since the shield's number is about the page in the tab.
  The tab's shield is the person's only switch for it, so blocking is off in it when it is off for its own site or for the page in its tab; a request whose page the engine can't name goes through.
- **Hiding and scriptlets:** before a page's own scripts run, the filter gives the styles that hide the page's ad boxes and the scriptlets the lists name for its site.
  The styles hold every hiding rule that goes by a class or an id, since nothing of the module's reads the page to choose among them, so a rule with another selector that isn't for a site is in them too.
  Each scriptlet runs in a function of its own, and `ScriptletLibrary` writes its call from the archive's text, with the rule's arguments as JSON, so a list can name a scriptlet and never give code; the engine's own script, which puts arguments into code, is never used; Settings' Run scriptlets on pages, `browser.runScriptlets`, turns them off and leaves blocking and hiding on.
- **The sites it is off on** are `browser.unblockedSites`, hosts separated by commas, read and checked as `browser.popupSites` is, each with its subdomains.
- **The shield** stands in the address field's end on each page that has a site, named by the count of requests blocked since the page loaded; on the narrow row it is beside More.
  It opens Site details, which names the site, whether its address is HTTPS or HTTP, the count and the three hosts blocked most, and holds the switch Block ads and trackers, which changes `browser.unblockedSites` and loads the page again.
  It also holds the person's choices for Camera, Microphone and Read what you copied.
  The shield is crossed on a site blocking is off on, and says when there are no lists yet.
  While Settings turns both blocking and [tracking protection](#tracking-protection) off, it is named Site details on a page that can ask for the camera, the microphone or what the person copied, and hidden on any other.
  When Settings refuses the change, the page isn't loaded again and the tab's notice says nothing changed.
- **The counts** reach the windows as `browser.pageBlocking`, a page's at most four times a second, and live only in the runtime part's memory, each naming the page's 50 most blocked hosts at most.
- **The Filter lists page,** `browser.filterLists`, a page of its own in Settings, names the lists, says when they were updated and updates them at once.

### Tracking protection

The module keeps sites from following a person to other sites, on the person's pages and the teammates', while Settings' Stop cross-site tracking, `browser.stopTracking`, is on, as it is by default.

- **What it does** is Noldova Desktop's, which `webViews.json` declares under `privacy` and `TrackingProtection` sets for each workspace's profile with `webViews.setPrivacyAsync`: other sites' cookies are blocked in requests, frames, sockets and scripts; another origin gets only the page's origin as its referrer; a link's `ping` isn't sent; and each request and page carries Global Privacy Control.
  The declaration also keeps the connections that one site's pages use apart from another's, for the whole app and whatever the setting says, since the engine takes that only as the app starts.
- **When:** the runtime part sets a workspace's privacy as it starts, as a view opens and when either setting changes, and answers `browser.readyPage` only once the main process has it, so a page's first address loads under it.
  When Noldova Desktop doesn't take it, the log says so, the page loads anyway, and the module tries again as the workspace's next page loads.
- **What a page has** is what its view's workspace had as its load was asked for, since Noldova Desktop sets a page's cookies then, so a change reaches an open page only as it loads again.
  `TrackingProfile` keeps the choices that may be in force in a workspace, more than one while Noldova Desktop hasn't answered or after it refused, and the last 16 in all; a page whose load began before them counts as unknown.
  `AdBlocker` marks them as the engine says that a load starts, and goes by all of them until the page shows, so a page whose server answered slowly while the choice changed counts as unknown.
  For each view it keeps the mark of the main frame's latest load and that of the shown page, by which it goes for any other load.
  After a restart of the runtime part, Noldova Desktop reports each open view again, and the page its frame tree names counts as unknown too; a new tab has none.
  When a view's frame tree can't be read, the view counts as having such a page until its next one shows.
  `browser.pageBlocking` says in `isTrackingPending` that the page has to load again before it surely goes by the person's choice: it was loaded under another one, or nobody knows how, as after a restart of the runtime part or a choice Noldova Desktop refused.
  The shield and Site details say so in every tab, also after Settings turned the protection off, until the page loads again.
- **The sites it is off on** are `browser.trackingSites`, a list of hosts as `browser.unblockedSites` is; a page on one loads without the protection, with everything in it.
  `TrackingSites` takes the hosts Noldova Desktop does, up to 1,000 names of letters, digits, hyphens and dots, and Settings refuses any other, such as one with an underscore, by naming it.
  Noldova Desktop compares a page's host as it is written, so a host that ends in a dot, such as `shop.example.`, isn't left out with `shop.example`, and Site details says that the protection can't be turned off there.
- **Site details** has a switch of its own for it, Stop cross-site tracking, apart from Block ads and trackers, so a person whose sign-in needs another site's cookies can allow them and still have ads blocked there.
  Turning it changes `browser.trackingSites`, waits for `browser.readyPage` and loads the page again; when Settings refuses the change, the page isn't loaded again and the tab's notice says nothing changed.
  `browser.pageBlocking` carries its state as `tracking`, and while Settings turns blocking off, the shield speaks of tracking instead.
- **What stops working:** a sign-in, a comment box or a player in another site's frame that needs that site's own cookies shows as signed out, and a sign-in made in such a frame isn't kept.
  A sign-in that leads the page to the other site and back works, since each site is then the page's own.
  A sign-in in a [pop-up](#5-page-documents) that reports back to its page works too, since the other site is the pop-up's own; a new window that opens as a tab gives the page that opened it no window, with or without this protection.
- **What it can't stop:** a site the person signs in to knows them, and so does anyone who shares data with it, and the person's IP address stays visible.

### What sites see

Every page, the person's and the teammates', tells sites the same browser in every app that has the module:

`Mozilla/5.0 (<system>) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/<major>.0.0.0 Safari/537.36 NoldovaBrowser/<version>`

- **`<version>`** is the module's own, not the app's.
  `webViews.json` names it under `browser`, and a test fails when it isn't the package's, so each version's pull request moves both.
- **The rest** is Noldova Desktop's, whose `WEB-VIEWS.md` says what each part holds and what the client hints beside it say.
  Neither names the app or Electron.
- **Where:** in the request header and `navigator.userAgent` alike, in frames, workers, downloads and [sign-in pop-ups](#5-page-documents) too.
- **Not in the module's own requests:** those for [search suggestions](#searches) and [filter lists](#ad-blocking) say `node`, and nothing of the browser.

## 7. Agent tools

The runtime part registers nine tools by default, which `module.json` declares under `contributes.tools`: `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_press_key`, `browser_screenshot`, `browser_console`, `browser_wait_for` and `browser_tabs`.
Each tool but `browser_tabs` takes an optional `tab`, the id of a tab the person shared with the session, which `browser_tabs` lists with the session's own page; without it a call acts on the page the app bound to the session, as [SECURITY-MODEL.md](SECURITY-MODEL.md#shared-tabs) says.

### Share targets

The runtime publishes `browser.shareTargets` as `IShareTargets` version 1.
An app can keep offering individual sessions without registering targets.
For a recipient that lasts across sessions, call `register({ targetLabel, audienceNotice })` once and keep the returned `IShareTarget` in the trusted runtime.
The notice must tell the person who will gain access to an approved site, including future members.
Use `rename({ targetLabel })` for a name change and `dispose()` when the recipient goes away.

The app adds a `browser.shareTab` item under `browser.pageShare` with either `{ targetId, targetLabel }` or `{ session, agentName }`.
Desktop supplies the tab instance. The window reads `browser.readTargetShares` and uses the observed epoch and tab generation for `browser.sharePageWithTarget` and `browser.stopTargetShare`.
Stop checks the observed target share id or direct session id, including when the app runs the command without opening a menu.
A stale menu cannot replace or stop a newer target share.
The commands that need arguments, `browser.shareTab` and `browser.stopSharingTab` among them, say so with `needsArguments`, so Settings lists no key for them.
The window refreshes on `browser.targetSharesChanged`.

Set `shareTargetId` in the new Desktop tool session's bindings to the registered `targetId`.
Call `bind(session)` with that same session before serving calls and `unbind(session)` when the session leaves.
The session can use the target's current tabs, subject to [site and action approvals](SECURITY-MODEL.md#shared-tabs).
Unbinding leaves the target and its other sessions intact.

Use `subscribe(listener)` for changes and `read()` for a snapshot.
Compare revisions only within the same runtime epoch. Each share has an instance, a share id and a host, which can be null while the page is loading.
Call `stop({ instance, shareId })` with the pair from that snapshot. A stale pair returns `stale` and leaves the current share intact.
Call the function returned by `subscribe` to remove the listener.

### Registration

- The runtime part registers each tool's descriptor and handler with Noldova Desktop's tool registry when it activates, and withdraws them when it deactivates.
- The app serves the registered tools to its agents; the module runs no server of its own and opens no port.
- The setting Let agents use the browser, `browser.agentTools`, on the Browser page's Agents group and on by default, turns the tools off for agents: while it's off, each call fails as `Unavailable` with `browser.toolsOff` before its tool sees it, so it asks the person nothing and reaches no page.
  The tools stay registered, so an agent sees why its call failed.
  The setting shows only in an app that names a permissions module, with `shownWith`: Noldova Desktop denies every agent's request in any other, so no agent can act on a page there and the switch would do nothing.
  The runtime reads the setting as each call starts, so a call already running when it turns off goes on to its end.
  Noldova Desktop's own switch for one tool while its module stays on isn't built yet in Noldova Desktop.
- Each call reaches its handler with the identity of the agent session that made it, which the module passes on in its permission requests, so the app shows each card in the right place.
- The app binds each agent session to the page it drives, with session bindings the module reads; the module never guesses the page:

| Binding | Holds |
|---|---|
| `page` | The instance of the `browser.page` document the session drives |
| `profileKey` | That page's workspace; a page open in another workspace is refused |
| `agentName` | The agent's name, which the page shows while the agent acts; the presence on the page reads it, not the tools |

- A call whose session has no `page` or `profileKey`, whose `profileKey` is the module's own `links`, whose page is open in another workspace, or whose page two windows' views show, fails as `Unavailable` with `browser.unbound`; a page that isn't open fails as `Unavailable` with `browser.viewClosed`.
  Reopening a closed page for an agent is the app's job, on `browser.viewClosed`.
- A page that closes during a call, with its tab, its panel, the app's page around it or the window, ends the call at once as `Unavailable` with `browser.pageClosed`, also while the call waits for its turn, for a load or for a permission's answer.
  The code differs from `browser.viewClosed` so the app doesn't reopen a page that was closed under the agent.
  Past a non-resumable tool's point of no return the call's result is `OutcomeUncertain`, whose message says the page was closed.
- A tool error, such as a refused origin, a stale reference or a time limit, returns to the agent as an error result.
- When a session ends, the module drops its references, its console cursors and its pending permission requests, and cancels its running calls.
- Calls on one pane run one at a time, in the order they arrive.
- An agent's control of a page is an activity, which the runtime part publishes to every window with the event `browser.pageActivity`, declared in `module.json`: the page's instance, the activity's own id, the agent's name, the action of its running or last call (navigating, reading, clicking, typing, pressing a key or waiting), its state (acting while a call runs, asking while a call's permission card asks the person, idle between calls, or ended), and for a click or typing the element's box and the click's point, in the page's CSS pixels.
  A page has one control: the runtime part's `PageStops` starts it at an agent's first call on the page, and another session's call ends it and starts that session's.
  Each call moves it to acting and, at the call's end, to idle, which drops the box and the point; it ends when the window forgets the page as its tab closes, which ends the running call too, when the person takes over or stops the agent, or when the session ends, at once between calls or once the running call ends.
  Each change publishes the whole activity, and its end publishes it once more as ended; a window shows only the page's latest activity, and an end applies only to the activity it names.
  A typed address's redirects and landing treat a page as acted on only while a call runs, not while the agent only keeps control of it.
  A control the person took over in a call ends with `isHandedOver`, and the window that shows the page brings its document forward, so the person types where the call stopped.
  A navigation the person denied the new origin of rests, or ends, with the address it didn't open and its origin, for the page's state above; so does one to an allowed site that Noldova Desktop refused, with `cause` `Name`.
- The person's Stop teammate in a page's bar sends `browser.stopPage`, which aborts every call running on the page with the reason `Stopped`, so each fails as `Stopped`, or as `OutcomeUncertain` past its point of no return; a call that waits for the view's turn when the page is stopped ends as `Stopped` when its turn comes, and runs nothing.
  Take over does the same, and also refuses the later calls on the page as `Unavailable` with `browser.takenOver`: those of the session that last acted on it, and of every session the app opened for the same scope, such as one conversation's agent, until that first session ends.
  An app may hold several sessions in one turn, such as one more as its conversation moves to another workspace, so the refusal also holds for the page once it closed and opened again in that workspace.
  A session of another scope the app binds to the page acts on it, and so does the next turn, however the one before ended.
  When the person shares the page with a session again, that session acts on it, until they take it over once more.
  A stop that lands while the call's permission card asks withdraws the request, so the card goes away, and ends the call as `Stopped` at once; it runs nothing.
- The time the person takes to answer a request isn't the call's: each call to the page reads the tool call's deadline as it is sent, and Noldova Desktop moves that later by each such wait.
- A press and its release go out together: once a key or button press is handed to the page, its release is sent whatever the press's answer, with 2 seconds of its own, so neither a stop, a cancel, a failed press nor a deadline the press spent leaves anything held on the page; the press's failure stays the call's result.

### References to page elements

- The snapshot tool reads the page with one pinned function, `PageSnapshotScript`, which it runs with `Runtime.callFunctionOn` in the page changes' isolated world of the main frame, silent and by value, so the page's own script never sees the call.
  The function walks the page's flat tree, open shadow roots and slotted children included, and gives each element the line the engine's accessibility tree would: its role by WAI-ARIA 1.2 and HTML-AAM, in the engine's own spelling such as `RootWebArea` and `StaticText`, and its name by the accessible name computation, AccName 1.2, `::before` and `::after` text included.
  It leaves out what the engine leaves out: hidden elements, `aria-hidden` subtrees, and lines with a generic or no role, whose children take their place.
  Each element the agent may act on gets a short, opaque reference; the function keeps those elements in the isolated world, and the session's reference names one by its index there.
  It masks a field's value inside the page when the field is a password, or its `autocomplete` asks for a password, a one-time code or a card's details, the fields [the risk table](SECURITY-MODEL.md#risk-and-permission) treats as secret, so that value never leaves the page.
  It reads the frame before the call and again after it; when the two name different documents, it reads once more, and when they differ again it fails as `Stale`, so its content never carries another document's origin.
- A closed shadow root is one the page's own script keeps, so the function can't open it; the snapshot reads it from the engine's accessibility tree instead.
  Before the function runs, the runtime part finds every host of a closed root by describing the document through shadow roots with `DOM.describeNode` in one answer; when that answer passes the 4 MiB reply bound, it describes the node one level deep and each of its children and open roots whole, 64 at a time, and splits again any that still passes the bound, so only a very large page pays the extra calls; the only element child of a node too large to describe whole is described one level deep straight away, as its whole answer would be nearly as large.
  A node whose one level alone passes the bound can't be split: the page still walks it, but its closed roots aren't searched, and the snapshot carries a note naming each such element by its tag and id.
  The search has 2 s of the step's 15 (`closedRootSearchMilliseconds`), from its first split, within which a page of 800 rows that needs the split is searched whole with 30% to spare on the slowest system measured; past them the parts not yet described aren't searched either, and the note names their parent once with how many of its children were left, at most 20 names in all. A lone part is described even past them, so the note names the first node that splits into several, such as a list of rows, not the one child of the body above it.
  Listing such a node's children one at a time instead would take a call for each, about 12,000 on the 12,000-row page the tests measure.
  The hosts go to the function as objects in its world, resolved with `DOM.resolveNode` and released after it; the function gives each host its own line and walks nothing under it.
  For each host, in the page's order, the runtime part reads the host's node with `Accessibility.getPartialAXTree` and then its subtree a node's children at a time with `Accessibility.getChildAXNodes`, between `Accessibility.enable` and `Accessibility.disable`, and writes those lines after the host's with the function's rules: the same roles and lifting, `interactive` and `depth`, no text box lines, and a typed field masked when `DOM.describeNode` of its element shows it secret, or when it has no element; a masked field's subtree is never read.
  An element read this way gets a reference by its node, which an acting tool uses as it is, and a `part` by such a reference reads its subtree the same way, titled by the page.
  Hosts whose line comes past the 128 KiB are cut with it; a host met with less than a second of the step left keeps its line alone, and the snapshot says how many did.
  A closed root whose lines reach the 128 KiB, or the step's last second, cuts the snapshot there, so no later line leaves a hole before it.
- The function stops once its lines pass the snapshot's 128 KiB, counting each reference at the most it takes, and the runtime part cuts the text at the last whole line within the limit; the snapshot then carries the cut note, which says how to read more.
  On a page scrolled down whose snapshot is cut, it starts again at the element a quarter of the way down the view, below a header the page keeps at its top, and gives only the lines from the root down to it, then its own and whatever follows them; the snapshot carries a note that it starts where the page is scrolled to.
  When the walk stops on the way down, at an element it doesn't enter, such as an svg icon the view's point falls on or a hidden part around it, it starts at that element instead, so the lines still follow from there.
- The tool's three options are arguments of the same function:
  - `interactive` keeps only the elements the agent may act on and the headings, leaving out text and other lines.
  - `depth` keeps the lines fewer than that many levels below the root, from 1 to 100, and gives each element at the last level with lines below it a reference; the snapshot then says that deeper lines were left out.
  - `part` takes a reference from an earlier snapshot of the same document and reads that element's subtree alone; an element the page removed since fails as a stale reference.
  Each snapshot replaces every session's earlier references on that pane, a part's included.
- A reference belongs to one session and one document, and stays valid until that pane's next snapshot or navigation.
  A stale reference, one of another document or view or whose element left the page, fails as `Refused` with the module code `browser.staleReference` and a message that says to take a new snapshot.
  A reference no snapshot of the session gave fails as `Refused` with the module code `browser.unknownReference` and a message that says to take a snapshot and use a reference from it.
  An acting tool finds the element by the reference with the same function, as an object it describes with `DOM.describeNode` for the element's node and then releases.
- A click by reference checks that the element is the topmost one at its point before it presses, so a cover over it is reported rather than clicked.

### Tools

Every call of a tool that may change the page raises one permission request; a low-risk request asks nobody, and the app's policy decides.
`browser_tabs`, whose maximum risk is Low, raises none, since Noldova Desktop's permission checker refuses any request from such a tool; the read-only tools `browser_snapshot`, `browser_screenshot`, `browser_console` and `browser_wait_for` raise none on the session's own page, and in a shared tab only the medium-risk request for its site.
Each tool's risk level, and whether its request asks the person, are in [SECURITY-MODEL.md](SECURITY-MODEL.md#risk-and-permission).

| Tool | Inputs | Output | Calls on the view | Non-resumable |
|---|---|---|---|---|
| `browser_navigate` | A URL, or the action back, forward or reload | The final URL and title once the page loaded, or moved within its document, or a note that it is still loading; or the refusal | `Page.enable`, `Page.getFrameTree`, `Page.getNavigationHistory` for back and forward and for a page still loading, the bridge's navigate, back, forward and reload, the events `Page.loadEventFired` once `Page.frameNavigated` gave the main frame the document of the newest navigation `Page.frameStartedNavigating` started in it since the move, and, for back, forward or a URL, `Page.navigatedWithinDocument` of the main frame to the move's URL unless `Page.frameNavigated` gave that frame a new document first, and `Accessibility.getFullAXTree` at depth 1 for the title | Yes |
| `browser_snapshot` | Optionally `interactive`, a `depth` of 1 to 100, or a `part` by its reference | The page's lines as text with element references, the URL and the title, bounded at 128 KiB with the cut marked, and notes for left-out deeper lines, a start where the page is scrolled to, closed roots left unread and elements whose closed roots weren't searched | `Page.getFrameTree`, `DOM.getDocument` at depth 0 and `DOM.describeNode` whole or one level deep, through shadow roots, to find closed roots' hosts, `DOM.resolveNode`, `Page.createIsolatedWorld`, `Runtime.callFunctionOn` with the pinned [page snapshot](SECURITY-MODEL.md#page-snapshot) and `Runtime.releaseObject`; for each closed root, `Accessibility.enable`, `Accessibility.getPartialAXTree`, `Accessibility.getChildAXNodes`, `DOM.describeNode` for a typed field and `Accessibility.disable`; for a part inside one, `Accessibility.getFullAXTree` at depth 1 for the title | No |
| `browser_click` | A reference, and optionally the button and the click count | Done, and the URL after the click, or a note that the [navigation the input started](#after-an-input) is still loading | `Page.getFrameTree`, `Runtime.callFunctionOn`, `DOM.describeNode` by its object and `Runtime.releaseObject` with the [page snapshot](SECURITY-MODEL.md#page-snapshot) to find the referenced element, `Page.createIsolatedWorld`, `DOM.resolveNode`, `Runtime.callFunctionOn` and `Runtime.releaseObject` for the [element facts](SECURITY-MODEL.md#element-facts), `DOM.describeNode` for a submit's form and the element's own subtree, `Accessibility.getPartialAXTree` for the element's role and name, `Accessibility.enable`, `Accessibility.getChildAXNodes`, `DOM.describeNode` and `Accessibility.disable` for a secret field's value in that name, `Page.getLayoutMetrics`, `Emulation.setDeviceMetricsOverride` and `Emulation.clearDeviceMetricsOverride` for a [hidden page](#a-press-on-a-hidden-page), `DOM.scrollIntoViewIfNeeded`, `DOM.getContentQuads`, `DOM.getNodeForLocation`, `Input.dispatchMouseEvent`, and `Accessibility.getFullAXTree` at depth 1 for the title, `Page.enable` before and after the input, the events that end the [wait after it](#after-an-input) and `Page.getNavigationHistory` for a page still loading | Yes |
| `browser_type` | A reference, the text, which replaces what the field holds, an empty one clearing it, and optionally whether to submit | Done, and the URL after it, or a note that the [navigation the input started](#after-an-input) is still loading | `Page.getFrameTree`, `Runtime.callFunctionOn`, `DOM.describeNode` by its object and `Runtime.releaseObject` with the [page snapshot](SECURITY-MODEL.md#page-snapshot) to find the referenced element, `Page.createIsolatedWorld`, `DOM.resolveNode`, `Runtime.callFunctionOn` and `Runtime.releaseObject` for the [element facts](SECURITY-MODEL.md#element-facts), `DOM.describeNode` for a submit's form, `Accessibility.getPartialAXTree` for the field's role and name, `Accessibility.enable`, `Accessibility.getChildAXNodes`, `DOM.describeNode` and `Accessibility.disable` for a secret field's value in that name, `DOM.focus`, `Page.createIsolatedWorld`, `DOM.resolveNode`, `Runtime.callFunctionOn`, `DOM.describeNode` and `Runtime.releaseObject` for the [focused element](SECURITY-MODEL.md#focused-element), `Page.createIsolatedWorld`, `DOM.resolveNode`, `Runtime.callFunctionOn` and `Runtime.releaseObject` for the [field selection](SECURITY-MODEL.md#field-selection), `Input.insertText`, `Input.dispatchKeyEvent` for Delete and Enter, and `Accessibility.getFullAXTree` at depth 1 for the title, `Page.enable` before and after the input, the events that end the [wait after it](#after-an-input) and `Page.getNavigationHistory` for a page still loading | Yes |
| `browser_press_key` | A named key, or one character other than a control character such as a carriage return, a line or paragraph separator or a bidirectional control, and optionally its modifiers | Done, and the URL after it, or a note that the [navigation the input started](#after-an-input) is still loading | `Page.getFrameTree`, `Accessibility.getFullAXTree`, and for a tree too large for one reply `DOM.getDocument` at depth 0, `DOM.querySelector` for `:focus` and `Accessibility.getPartialAXTree`; `Page.createIsolatedWorld`, `DOM.resolveNode`, `Runtime.callFunctionOn` and `Runtime.releaseObject` for the [element facts](SECURITY-MODEL.md#element-facts), `DOM.describeNode` for a submit's form, `Input.dispatchKeyEvent`, `Page.enable` before and after the input, the events that end the [wait after it](#after-an-input) and `Page.getNavigationHistory` for a page still loading | Yes |
| `browser_screenshot` | Optionally a reference, or the full page | The image's size, then the image, bounded as section 8 says | `Page.getFrameTree`, `Runtime.callFunctionOn`, `DOM.describeNode` by its object and `Runtime.releaseObject` with the [page snapshot](SECURITY-MODEL.md#page-snapshot) to find the referenced element, `DOM.getContentQuads` for an element, `Page.getLayoutMetrics`, `Page.captureScreenshot`, `Emulation.setDeviceMetricsOverride` and `Emulation.clearDeviceMetricsOverride` for a [hidden page](#a-capture-of-a-hidden-page), and `Accessibility.getFullAXTree` at depth 1 for the title | No |
| `browser_console` | Optionally a cursor and a level | The count and the next cursor, then the entries with their time, level, source and text, bounded | `Page.getFrameTree`, `Accessibility.getFullAXTree` at depth 1 for the title, and on the pane's first read, unless page changes started its Runtime tracker first, `Page.enable`, `Runtime.disable`, `Runtime.enable`, `Log.enable` and `Runtime.discardConsoleEntries`; the events `Runtime.consoleAPICalled`, `Runtime.exceptionThrown`, `Log.entryAdded` and `Page.frameNavigated` | No |
| `browser_wait_for` | A text, a reference or the page's next load, and a time limit of at most 30 seconds | Done, or at the time limit a result that says the wait wasn't met and how long it waited, which the call's deadline can make shorter than the limit; never the `TimedOut` failure | `Page.getFrameTree`, `Runtime.callFunctionOn`, `DOM.describeNode` by its object and `Runtime.releaseObject` with the [page snapshot](SECURITY-MODEL.md#page-snapshot) to find the referenced element, `Accessibility.getFullAXTree` for a text, and for a tree too large for one reply `Page.createIsolatedWorld` and `Runtime.callFunctionOn` with the pinned text check, or `DOM.getContentQuads` for an element, at once and again only after the page reports a change, once each 100 ms at most, with the calls that [hear the page's changes](SECURITY-MODEL.md#page-changes), which start again in a frame's new document after it navigates, and once more at the limit; `Page.enable` and the event `Page.loadEventFired` for the next load, and at the end `Page.getFrameTree` and `Accessibility.getFullAXTree` at depth 1 for where the page is | No |
| `browser_tabs` | None | The session's open page and shared tabs. Unapproved sites show only the tab id and site. Opaque or unresolved shared documents, and a page that closes while the list reads it, are omitted. | `Page.getFrameTree` for shared tabs and `Page.getNavigationHistory` for the session's page and approved sites | No |

Every tool declares one output schema, so each result it returns also carries structured fields, which the app reads to show the call's step, such as the steps an app shows:

| Field | Holds |
|---|---|
| `page.url` | Where the page is when the result returns, as its origin and path only: never its user info, query or fragment, where a GET form puts the typed text and a sign-in its token; an opaque origin's address gives only its scheme, except `about:blank` |
| `page.title` | The page's title, the accessibility tree's root's name, read between two frame reads and given only when both name the same document, so a navigation in between gives none |
| `element.role`, `element.name` | For `browser_click` and `browser_type` only, the element the call acted on: its role and name in the accessibility tree, read before the permission request |
| `element.isSecret` | Whether the element is a secret field, as the risk classifier reads it; an element the document doesn't hold may be one, so it is `true` |

They never hold the text a call typed or a field's value, and Noldova Desktop marks every structured field untrusted, since the URL, title and name come from the page.
The URL is cut to 2,048 code points and each title, role and name to 1,024, the last one the cut mark `…`, which the output schema's `maxLength` states.

A non-resumable tool changes the page, and its interruption is reported as [Errors and interrupted actions](#errors-and-interrupted-actions) says.

- <a id="after-an-input"></a>**After an input:** a click, a typed Enter or a pressed key may make the page navigate its main frame in place, as a link or a form does, and the call then reports where that navigation took the page, not the page it left.
  The tool enables the Page domain before the input and listens for the main frame's `Page.frameRequestedNavigation` in the current tab; the page sends it while it handles the input and answers the next call only after, so a second `Page.enable` after the input lets the request arrive first.
  With no request the call ends at once; with one it waits, until 2 seconds before the call's deadline, for the main frame's load of the navigation's document, read as `browser_navigate` reads it, or for what ends that navigation without one: `Page.navigatedWithinDocument` of the main frame, its `Page.frameStoppedLoading` once its `Page.frameStartedNavigating` came, as the old document's stop may come before, or the view's `NavigationRefused`, `Crashed` or `Closed` event.
  A key's call can end before the page handled the key, as on a busy computer, so the request may come only while the call reads the page it reports: the tool listens until that read ends, and a navigation asked for or started during it is waited for in the same way before the page is read again.
  A navigation still loading at that time is reported with the page's address then and the note that it is still loading.
  Once the engine has started the navigation, every call the page answers, as `Page.enable`, `Page.getFrameTree` or `Accessibility.getFullAXTree`, waits until the next document's server answered, so the request also ends the second `Page.enable`'s wait, and a page still loading is read without asking it, as [While a navigation is pending](#while-a-navigation-is-pending) says; `browser_navigate` reads a page still loading the same way.
  `browser_navigate` ends its own wait for the load at the view's `NavigationRefused` event too, as for a server redirect off the allowed origins, which the base refuses after the load began, and throws that refusal at once; since the navigation was already sent, the module reports it as an uncertain outcome whose message names the refusal and the refused origin.
  This needs a Noldova Desktop whose relay answers a call once the engine does: one that answers only after a round trip to the page's renderer, as versions without the fix for noldova-com/desktop#523 do, holds the input's own call and the history read until the next document comes too, and the call ends at its deadline.
- <a id="while-a-navigation-is-pending"></a>**While a navigation is pending:** the module follows each view's main frame's navigations from the view's opening, or from the module's start for a view already open: from a `Page.frameStartedNavigating` to another document until the frame's `Page.frameNavigated`, its `Page.frameStoppedLoading`, or the view's `NavigationRefused`, `Crashed` or `Closed` event, the frame waits for the next document, and so does every call the page answers.
  A tool call that comes meanwhile waits for that document before it reads or acts, and a read that a navigation starting during it sends back waits again and reads the next document.
  <a id="page-still-shown"></a>The page the view still shows is read in one place, `HistoryPageReader`, for every tool that names it.
  Its address is the one the main frame's last commit or move gave, and its title is that address's in `Page.getNavigationHistory`, which the engine answers itself; the history's current entry alone doesn't tell the page, since during a Back or Forward it is already the one the view goes to.
  When the history can't tell which title is that page's, the title is empty.
  `browser_snapshot` and `browser_screenshot` wait until 2 seconds before the call's deadline, and a navigation still pending then is answered with the page the view still shows and the note that it is still loading.
  `browser_console` doesn't wait: the ring is the module's own, so it reads it at once and names the page the view still shows, and the console starts with its next read.
  `browser_wait_for` waits within its time limit, sends no `Page.enable` for a load, since a pending navigation says the page's events are on, and at the limit names the page the view still shows.
  `browser_click`, `browser_type` and `browser_press_key` wait until 2 seconds before the call's deadline, and a navigation still pending then fails the call as `Unavailable` with `browser.pageLoading` before any input.
  `browser_navigate` waits at most 3 seconds, as a page that is just slow should land first, and then takes the place of the pending navigation, so an agent can leave a page whose server never answers; it sends no `Page.enable` while one is pending.
  Its card names the page the view still shows as **From**, by its main frame's last commit or move, since the history's current entry is already the one a pending Back or Forward goes to, and the pending navigation's address as **Still loading**, and the new address is judged like any other.
  Each navigation that starts has its own mark, so when its document comes, or another navigation starts, between the question and the move, the call fails as `Stale` and goes nowhere.
  In one of the person's own tabs a navigate replaces only a load that a navigate under the same share started, which the module knows by the address the engine reports at that load's start; a load set off by a click counts as the person's.
  Any other load there, such as one the person started, stays theirs: a call that can move the tab waits for it before it holds the tab to its list, which would stop a public load, and one still pending 2 seconds before the deadline fails the call as `browser.pageLoading`.
  The main frame is the one the module's own `Page.getFrameTree` names as it starts following the view, since the view's first commit may come before the module hears of it, or a later `Page.frameNavigated` without a parent or a tool's read of the frame tree.
  A navigation that starts before that read answers, such as one under way as the module starts, isn't followed, and a call then waits for the next document as the page holds it.
- **Screenshots:** a screenshot captures the visible page where it is scrolled, the whole page from its top, or an element's box, without scrolling the page.
  It reads the frame before the capture and again after it; when the two name different documents, it fails as `Stale` and keeps no image, so an image never carries another document's origin.
  It is scaled so its longer side in device pixels is at most 1,600, and never scaled up.
  It goes as a PNG; a PNG over 1 MB, or one the engine's answer can't carry, goes as a JPEG at quality 80, then 50, then 20, and one still over fails as `TooLarge`.
  An element with no box, or an area with no size, is refused with `browser.notVisible`.
  An element the engine doesn't lay out, such as one under `display: none`, has no box: the engine refuses to read one, and a click or a screenshot treats that refusal as no box.
  `browser_type` refuses such a field with `browser.notVisible` before it asks, while a field the engine answers no box for still takes the text.

  <a id="a-capture-of-a-hidden-page"></a>The page may be hidden, behind the chat's tab, and a hidden view never draws, so a capture of it waits until it's shown, even one the view had a size for before.
  So a screenshot first takes a one-pixel capture with a wait of a second; a page that answers is captured as it is.
  A page that doesn't draw within that second, or that never had a size, is laid out at 1280 by 800 with the click's metrics override, which makes a hidden view draw, and captured with the call's remaining time; the result says it didn't draw within a second and was captured at that size.
  The override ends however the capture ends, and the page never shows; a page in front that was only slow to draw is captured the same way.
  A page that has no size even when laid out fails as `Refused` with `browser.pageHidden`, and one that still doesn't draw by the call's deadline as `TimedOut`.
  The page sees a resize while the capture runs, and another when it ends, as it does when the person resizes the window.
- **The console:** a pane's first console read, or the first hearing of its page changes, starts the pane's Runtime tracker, which the ring and the page changes share: the module hears the view's context events, then resets the Runtime domain, hears the console from that reset on, so an entry a domain left on reports live isn't kept again from the replay, and enables the domains once, so the engine replays what the page logged before and reports the contexts it holds, and drops the engine's own copy of the console.
  A view that crashed, a start whose enables failed, or a mark whose world the tracker didn't hear in time, stops that tracker, since the view may then have Runtime off, as Noldova Desktop's new debugging session does, and the next use starts it again; the ring keeps its entries meanwhile and hears again from that start's reset on, and a read of what it heard after the start says its entries may repeat, since the enable may replay what the ring holds.
  Each entry has a number in the pane's order, which a cursor names, and the origin of the page it came from; a navigation of the top frame is an entry of its own, with its address.
  A read gives the entries from the session's cursor at the level asked for or above, debug when left out, with every navigation, and the session's cursor moves past them.
  It may name an earlier cursor the session was given, to read again; a later one, such as another session's, is refused with `browser.staleCursor`.
  The result says how many entries it gives and the next cursor, when older entries left the ring before they were read, and when more wait past the result's limit; each page's entries come as that page's content, apart from the others.
  A time limit while the read enables the console returns what it heard, and the next read starts the tracker again, the ring keeping its entries and the pane's numbering, so a session's cursor still holds; that read says its entries may repeat ones an earlier read gave, since enabling replays what the engine kept.

- **Risk:** each tool that acts classifies its action from the page's markup before it acts, with the levels in [SECURITY-MODEL.md](SECURITY-MODEL.md#risk-and-permission).
  `browser_click` reads the referenced element's kind and attributes with `DOM.describeNode`: a button's `type` and `form`, an input's `type`, and a link's or area's `href`, `target` and `download`.
  It reads them with the pinned [element facts](SECURITY-MODEL.md#element-facts) function, never the whole document, which on a long page passes the 4 MiB reply bound: the base URL that gives a link's target origin, the ancestors that say whether a button belongs to a form, and, only for a submit, that form's nodes, which say whether it holds a secret field: the form's whole subtree, through closed shadow roots, and the elements that name it by its id with their `form` attribute.
  After the grant it presses an element that shows at its centre where it is, so the page doesn't scroll or move under the click, even when part of the element is outside the view.
  The element shows at its centre when the centre is in the visual viewport and the topmost element there, found with `DOM.getNodeForLocation`, is the element or inside it, which it reads from the element's own subtree with `DOM.describeNode`.
  `DOM.getNodeForLocation` takes the point in the document, so the page's scroll from `Page.getLayoutMetrics` is added to it.
  Any other element is scrolled into view with `DOM.scrollIntoViewIfNeeded`, such as one below the view, one out of an inner pane's or a frame's view, or one under a sticky header; that call on its own would also scroll an element that shows only in part.
  On a [hidden page](#a-press-on-a-hidden-page) laid out for the press, it decides once the page rests after the layout, and after a scroll the page may still move for a few frames; each time it reads the element's box and the page's scroll every `Resources.settleMilliseconds`, 50 ms, until two reads agree, `Resources.settleReads`, 5 reads, at most, and a page still moving then fails the check before the press.
  After a scroll it finds the topmost element at the element's centre again and presses only when that is the element or inside it; otherwise it fails with `browser.covered`, which past the scroll ends the call as `OutcomeUncertain` with that code in its message.

  <a id="a-press-on-a-hidden-page"></a>The page may be hidden while the click runs, since the person answers its request on the chat that covers it.
  A hidden view holds a mouse move until the page draws, 5 seconds or more, and on macOS a press after it never arrived; Noldova Desktop keeps the page drawing with focus emulation from an agent's first press or focus on the view, and refuses a module's own call to change it ([desktop#52](https://github.com/noldova-com/desktop/issues/52)), so the click asks for none.
  A document the view loads while hidden, after a GET or a POST navigation, is made hidden and never paints, and the engine drops every input but a move until a document's first paint.
  So before each of an agent's calls on a page, the runtime part marks the page's view as controlled with Noldova Desktop's `setControlledAsync` ([desktop#204](https://github.com/noldova-com/desktop/pull/204), in 0.0.3), and Noldova Desktop keeps a marked view drawing while it is hidden, under the shown tab and taking no pointer, so the click's press reaches the new document.
  The mark lasts as long as the agent's control: it ends when the person takes the page over or stops it, the page closes, the session ends, or another session acts on the page.
  A call that finds the page in another view than the control marked, as after the window opened the page again, ends the earlier view's mark before marking the new one, and the control's end ends the mark it holds then.
  A call whose view can't be marked does nothing and fails as `Unavailable` with `browser.notControlled`, since its press might never arrive, or as `Refused` with `browser.unsavedPdf` when the page is a PDF with changes the person hasn't saved; a mark that can't be ended is logged, unless its view had already closed.
  Noldova Desktop keeps a mark through a restart of the runtime part, whose controls end with it, so the runtime part ends the mark of each view it lists as it starts, or hears open, that no control holds.
  A view shown before keeps its size while hidden and takes the press at that size.
  A view never yet shown has no size, and setting its bounds while it is hidden gives it none, so the click lays the page out at 1280 by 800, `BrowserLimits.hiddenPageWidth` by `BrowserLimits.hiddenPageHeight`, with a metrics override until the press ends; the hit test still decides what is topmost, on that layout.
  Both end however the press ends, a stop included, and the page never shows.
  The override's release has time of its own; a view that closed, crashed or lost its profile needs no release, and any other failed release is logged and never changes how the press, or a screenshot's capture, ended.
  The press gives the page the focus, and Noldova Desktop gives the person's window its focus back after it.
  If the page still has no size, the click fails as `Refused` with `browser.pageNotShowing` before any scroll; a hit test that finds nothing fails with the same code, never as a stale reference.
  Right before each press it reads the element's box and the page's scroll again, and fails as `Stale` if either moved since that check, which past the scroll ends as `OutcomeUncertain`.
  `browser_type` reads its field the same way: its kind, `type` and `autocomplete` say whether it's a secret field, and its ancestors say whether it belongs to a form.
  After the focus, the second read and the field selection, it finds the element that holds the focus with the [focused element](SECURITY-MODEL.md#focused-element) function: one outside the field fails the call with `browser.focusMoved`, and one inside it is rated as the field is.
  Its text replaces what the field holds, as an agent setting a value expects: after the focus and the second read, it selects the field's contents with the [field selection](SECURITY-MODEL.md#field-selection), then inserts the text in their place, or for an empty text presses Delete, which clears them.
  An element that is neither a text-like field, a text area nor editable, such as a checkbox or a date field, gets the text at its caret, as before, and an empty text sends nothing.
  `browser_press_key` finds the focused element in the accessibility tree with `Accessibility.getFullAXTree`, then reads it the same way; after the grant it finds the focused element again, and fails as `Stale` when the focus moved.
  On a page whose whole tree is too large for one reply, it finds the focused element through the document instead, with `DOM.querySelector` for `:focus`, and reads that element's own node; a focus inside a shadow root or a frame shows as its host or frame, which isn't focused, so the key asks as with nothing focused.
  The document shows no focused element while the window doesn't have the focus, so finding none there doesn't show that nothing has it: a key that types a character, Enter or Space, could reach a secret field or submit a form, so it asks as high risk.
  An element the document doesn't hold, such as one in a cross-origin frame, and any other key with nothing focused, can't be classified, so they ask as medium risk.
  Input into a secret field, and submitting a form that holds one, is high, as [SECURITY-MODEL.md](SECURITY-MODEL.md#risk-and-permission) says.
  After the grant, once the document is the same, each of the three reads its element again the same way right before each action, after `browser_type`'s `DOM.focus`, before each press of a click and before a key, and `browser_type` reads the form again before its Enter; when the risk rose to high, the action isn't sent and the call fails with `browser.riskRose` or `browser.notSubmitted`.
  Before each press, a click also reads the topmost element at its point the same way when that element is inside the referenced one, such as a button inside a referenced container; when it rates high and the referenced element didn't, nothing is pressed and the call fails with `browser.innerElementRiskier`, so the agent clicks that element's own reference, which asks at high risk.
  An element the page removed fails as `Stale`, as any other change after the grant does.
  Between that last read and the input, the page can still go to another document, as [SECURITY-MODEL.md](SECURITY-MODEL.md#risk-and-permission) says: `browser_type` reads the frame again after its text, or the Delete that clears the field, and before its Enter, and `browser_press_key` reads it again after a key other than Enter or Space; when the document changed, either fails as `Stale`, past the point of no return, which ends the call as `OutcomeUncertain`.
  A click, Enter and Space, which can navigate by themselves, aren't checked afterwards.
  Every other click, typing and key is medium, so all three tools declare Medium as their default risk and High as their maximum; only `browser_navigate` asks as low risk, for an origin the workspace allows.
- **Waits:** `browser_wait_for` matches its text against the accessible names of the page's nodes, never a field's value, so a secret typed into a field can't meet a wait or show through one.
  The engine builds a label's or a container's name from the fields inside it and hides only a password's value, so before it matches, the wait masks every field's value in the names of the field's node and of each node above it in the tree, and in the names of the nodes built from the field through `aria-labelledby`, wherever the field is, and of each node above them.
  On a page whose whole tree is too large for one reply, it runs instead one function, `PageTextScript`, in the page changes' isolated world of the main frame, with `Runtime.callFunctionOn`, by value and silent.
  The function is fixed in the module and pinned word for word in `webViews.json`; it takes only the text as its argument, reads only the text the page's body shows, `innerText`, which holds no field's value, and returns only whether it holds the text.
  It runs in the module's own world, so it never touches the page's own world and the page's script can't change what it reads with; only the main frame's text counts.
  A page can't report its changes when the module's world isn't found or doesn't switch on, when the hearing doesn't start in time, or when the engine refuses one of its calls, as when a navigation destroys the world while it starts; the wait then reads the page once more at its limit, while a view that closes, crashes or loses its profile fails the wait at once.
- **Navigation:** Noldova Desktop checks every load against the view's allowed origins, but its refusal after the point of no return could only end the call as `OutcomeUncertain`, so `browser_navigate` judges its target first, with the typed-address policy.
  A refused address fails as `Refused` with `browser.originRefused` before anything asks; an origin the workspace allows asks as low risk; any other asks the person as medium risk, offering to allow it for good, deny or always deny, joins the workspace on their allow, and only then loads.
  A name is looked up only after the person allowed the site.
  When Noldova Desktop then refuses the site, its name wasn't found or leads to this computer or its network, so the call says that, and that the person's Allow can't change it, and the tab says it too, as after an address the person typed.
  Back and forward read the history's next entry for its origin; with none, the call fails as `Refused` with `browser.noHistory` before it asks.
  A reload targets the page's address; on the engine's error page after a failed load, that is the address that failed, the frame's `unreachableUrl`, judged and named on the card as that address, as the person's Reload reloads it.
  A reload of a page that came from a sent form would send the form again, so Noldova Desktop starts nothing for an agent, and the call fails as `Refused` with `browser.formNotSent` ([#551](https://github.com/noldova-com/browser/issues/551)).
  A page that crashed just before gets the same answer from Noldova Desktop, so the tool reads the page once more first, and the call then says that the page crashed, or that it changed.
  Either way the reload started nothing, so the call never ends as `OutcomeUncertain`.
  After the grant every navigation reads the page's frame again, and fails as `Stale` when its document or URL changed, since the card named the page it leaves; back and forward then read the history again, and fail as `Stale` when the entry's index or URL changed.
  Once the move has loaded, it checks where it landed: a reload at the address it targeted, which an error page that failed there again counts as, back or forward at its entry's address, and a URL with the history's entry before it at the address it read.
  A URL whose navigation replaced the entry it left, as the history's first entry or a navigation to the page's own address does, leaves no entry before it to compare, so it counts as landed when it has none or lands at the address it read.
  When it landed elsewhere, the page moved between that read and Noldova Desktop's act, so the call fails with `browser.landedElsewhere`, past the point of no return, which ends it as `OutcomeUncertain`.
  That window stays open: the bridge acts on whatever page the view shows, so the check only finds the move afterwards, and a move that hasn't loaded by the time to read it isn't checked.
  A navigation that starts in the main frame and stops loading without committing a document, as for a download or an answer with no content, opened nothing, so the call fails at once with `browser.notOpened`, rather than waiting until its deadline and naming the page it never left ([#199](https://github.com/noldova-com/browser/issues/199)).
  A move that lands on the engine's error page fails with `browser.loadFailed`, naming the engine's reason from Noldova Desktop's `LoadFailed` event, such as `ERR_CONNECTION_REFUSED`, only when it is the engine's own name for a failure, never a text a page could write.
  Both come past the point of no return, so the call's result is `OutcomeUncertain` with the failure's own message in its message, as for Noldova Desktop's refusal.
  A move whose load doesn't come by the time to read it while the view still shows the page it left says that its target is still loading, under that page's address, so the page it left never reads as the one it opened.
- **Dialogs:** a page's alert, confirmation or prompt waits in Noldova Desktop's box over that page, and only the person answers it: Noldova Desktop lets no module declare `Page.handleJavaScriptDialog`, so no tool can dismiss or accept one.
  A page that a teammate controls gets "no" at once, without a box.
  Noldova Desktop reports a box it didn't show as the refused request `box`, and Browser ignores it: a person who chose to see no more boxes of a page gets no notice in their place.
  **Not yet:** a tool's result doesn't say that a page asked.
- **No script:** no tool runs script in the page, so no tool needs `Runtime.evaluate`; `Runtime.callFunctionOn` runs only the six pinned functions the module ships, the page changes', the element facts, the page snapshot, the field selection, the focused element and the wait's text check, in the module's own isolated worlds.
- **Results:** what a result may carry, how secret values are masked and how page content is marked untrusted are in [SECURITY-MODEL.md](SECURITY-MODEL.md#results-and-logs).

### Errors and interrupted actions

A tool that fails rejects with Noldova Desktop's `ToolFailureException`, whose `ToolFailure` has a reason from the shared set and, for the module's own failures, its module code beside it.

| Reason | Means |
|---|---|
| `Refused` | The input is invalid or over its limit, or the module refuses the action, with a module code |
| `Denied` | The person or the app's policy didn't allow the action, or the permission request couldn't be raised |
| `Expired` | Nobody answered the permission request in time |
| `Withdrawn` | The call was aborted while its permission request waited, for any reason: cancelled, its session ended, stopped, timed out or switched off |
| `Cancelled` | The call was cancelled, or its session ended, before its point of no return and outside the permission wait |
| `Stopped` | The person stopped the call before its point of no return and outside the permission wait, with the app's stop or the page's Stop teammate, Take over or, in a shared tab, Stop sharing; a call in a shared tab also ends so when the tab goes to another recipient, or its session loses the share, while the call runs |
| `Stale` | The page changed after the grant, so nothing ran; a snapshot's page went to another document during each of its two reads; or a screenshot's page went to another document during its capture; take a new snapshot or screenshot |
| `TimedOut` | The call's time limit passed before its point of no return |
| `OutcomeUncertain` | A non-resumable tool ended after its point of no return, for any reason, since its input may have reached the page, except an element or page that changed when the only call sent was a focus, and a key refused as one of the app's shortcuts or because it pastes, copies or cuts, which the page never got, and a click refused for the same reason, which may have moved the pointer and scrolled the page but pressed nothing, and a reload Noldova Desktop answered with `NoHistory`, which started nothing; the message keeps the reason it ended with, and for a navigation Noldova Desktop refused, the refusal and the refused origin |
| `TooLarge` | The page's answer or the result is over its limit, even cut |
| `Unavailable` | The pane can't answer, or the module was switched off, with the module code `browser.viewClosed`, `browser.pageClosed`, `browser.pageCrashed` or `browser.profileCleared` when the pane is gone, or a fault in the module, with its module code |

The module's own codes, each `browser.<name>` as Noldova Desktop writes them, with the reason each goes with:

| Code | Reason | Means |
|---|---|---|
| `browser.originRefused` | `Refused` | The typed-address policy refused the navigation's address, such as a local or link-local one, before anything asked |
| `browser.covered` | `Refused` | Another element is topmost at the clicked element's centre, so nothing was pressed; a cover is found only after the scroll or the pointer's move, so the call's result is always `OutcomeUncertain` with this code in its message |
| `browser.innerElementRiskier` | `Refused` | The click would land on an element inside the referenced one that rates high, such as a submit button of a form with a secret field, while the referenced element didn't, so nothing was pressed; found after the pointer's move, so the call's result is always `OutcomeUncertain` with this code in its message |
| `browser.pageNotShowing` | `Refused` | The page has no layout at the point, or none at all, so nothing was pressed; never a stale reference |
| `browser.notVisible` | `Refused` | The clicked or captured element has no box on the page, a screenshot's area has no size, or the engine doesn't lay out the field `browser_type` types into |
| `browser.viewClosed` | `Unavailable` | The page isn't open |
| `browser.pageCrashed` | `Unavailable` | The page's process ended |
| `browser.profileCleared` | `Unavailable` | The workspace's browsing data was cleared |
| `browser.pageClosed` | `Unavailable` | The page's view closed while the call ran or waited; past the point of no return, the call's result is `OutcomeUncertain`, and its message says the page was closed |
| `browser.pageLoading` | `Unavailable` | The page still waited for its next document 2 seconds before the call's deadline, so nothing was done; wait for it with `browser_wait_for` |
| `browser.pagePdf` | `Refused` | The page is a PDF, which an agent can't read, capture, click or type in, so nothing was done; `browser_navigate` that lands on one succeeds and says so |
| `browser.notOpened` | `Unavailable` | The navigation stopped loading without a new page, as for a download or an answer with no content, so the view still shows the page it left; past the point of no return, the call's result is `OutcomeUncertain` with this code and its message in its message |
| `browser.loadFailed` | `Unavailable` | The navigation landed on the engine's error page, named with the engine's reason when Noldova Desktop gave it; past the point of no return, the call's result is `OutcomeUncertain` with this code and its message in its message |
| `browser.pageHidden` | `Refused` | The page has no size even when laid out for a screenshot, as when its tab is hidden, so nothing was captured |
| `browser.shortcutRefused` | `Refused` | An agent's key matched one of the app's shortcuts, as [SECURITY-MODEL.md](SECURITY-MODEL.md#agent-input-and-the-apps-shortcuts) says |
| `browser.clipboardRefused` | `Refused` | An agent's key or click would paste, copy or cut, which Noldova Desktop refuses; type the text with `browser_type` |
| `browser.devicesInUse` | `Refused` | The person let the page use the camera or the microphone, so no agent acts there until the person loads it again |
| `browser.unsavedPdf` | `Refused` | The page is a PDF with changes the person hasn't saved, or one that didn't say in time whether it has any, so Noldova Desktop kept the view from the agent; the message is Desktop's, and nothing was done |
| `browser.pagePaused` | `Unavailable` | The person paused the page in the developer tools, so it takes no input until they let it go on; the message is Desktop's; past the point of no return, the call's result is `OutcomeUncertain` with this code in its message |
| `browser.staleReference` | `Refused` | An element reference out of date, of another document or view, or whose element left the page, before any request; take a new snapshot |
| `browser.unknownReference` | `Refused` | An element reference no snapshot of the session gave, such as one from another session, before any request; take a snapshot and use a reference from it |
| `browser.staleCursor` | `Refused` | A console cursor later than any the session was given, such as another session's |
| `browser.noHistory` | `Refused` | Back or forward with no entry to go to |
| `browser.formNotSent` | `Refused` | A reload of a page that came from a sent form, also one that failed to load, which would send the form again; only the person can do that, so nothing was sent |
| `browser.notShared` | `Unavailable` | The `tab` isn't shared with the session, or the person stopped sharing it before the call began, so nothing was done; a share that ends while a call runs in the tab ends that call as `Stopped`, and as `browser.notShared` only when nothing stopped the call; list the session's pages with `browser_tabs` |
| `browser.siteNotShared` | `Unavailable` | A read's shared tab went to a site the person didn't let the session use while the call ran, so it gave nothing back |
| `browser.frameNotShared` | `Unavailable` | A screenshot's shared tab holds a frame from another site the person didn't let the session use there, which the image would show, so none was taken |
| `browser.secretInSharedTab` | `Refused` | Typing or a key into a secret field of a shared tab, which never takes one, so nothing was typed; the person fills it in |
| `browser.riskRose` | `Stale` | The page made the element secret, or gave its form a secret field, after the action was allowed, so it wasn't done; the tool fails as `Stale`, and past the point of no return the call's result is `OutcomeUncertain` with this code in its message |
| `browser.landedElsewhere` | `Stale` | The page moved between the check after the grant and the navigation, so the navigation left or reached a page its request didn't name; past the point of no return, the call's result is `OutcomeUncertain` with this code in its message |
| `browser.notSubmitted` | `Stale` | The text was typed, but the page then gave its form a secret field, so the Enter wasn't sent; the tool fails as `Stale`, and since the text was sent the call's result is `OutcomeUncertain` with this code in its message |
| `browser.focusMoved` | `Stale` | The page moved the focus out of the field `browser_type` focused, or no element holds it, so nothing was typed |
| `browser.unbound` | `Unavailable` | The app bound the session to no page, to the `links` workspace, to a page of another workspace, or to a page two views show |
| `browser.handedOver` | `Denied` | The person chose to do the action themself, so the call ran nothing and the page is theirs, focused on the field |
| `browser.takenOver` | `Unavailable` | The person took the page over from this session, or from another one of its scope, and that session hasn't ended |
| `browser.toolsOff` | `Unavailable` | The person turned the browser's tools off for agents in Settings |
| `browser.malformedReply` | `Unavailable` | A reply or an event doesn't have the expected shape |
| `browser.protocol` | `Unavailable` | The page engine refused a call |
| `browser.notControlled` | `Unavailable` | Noldova Desktop didn't mark the page's view as controlled, so a hidden page might not draw and the input might not reach it; nothing was done |
| `browser.viewsUnavailable` | `Unavailable` | Noldova Desktop couldn't reach the app's window for the call |
| `browser.internal` | `Unavailable` | Noldova Desktop refused a call the module made, with its reason as the message when it gives one, or another fault in the module; past the point of no return, the call's result is `OutcomeUncertain` with this code, and with the reason, in its message |

Each way a call fails is one of the runtime part's exception classes under `CallFailureException`, which carries its reason and module code into the `ToolFailure`.
A malformed request from the window part fails with a `WindowRequestMalformedException` class that names the part that was malformed, such as `PageInstanceInvalidException`.
`PageChangesContextMissingException` and `PageChangesNotSwitchedException` say what the module's isolated world came back without.

Just before it acts, a tool checks again what its permission request showed; when that changed, nothing runs and the call fails as `Stale`.

A non-resumable tool's point of no return is its first call that can run the page's handlers: `DOM.focus`, `DOM.scrollIntoViewIfNeeded`, `Input.dispatchMouseEvent`, `Input.dispatchKeyEvent` or `Input.insertText`, or for `browser_navigate` the bridge's navigate, back, forward or reload.
The emulation calls of a click aren't among them: they can fire only the window focus and blur, visibility and resize events a page also gets whenever the person changes tabs or windows, none of which acts for the person, so a retry after them repeats nothing, and `browser.pageNotShowing` before any scroll is a clean `Refused`.
The tool reports it to the registry just before that call.
Any failure after it ends the tool with `OutcomeUncertain`, since the action may have happened; the agent then reads the page again with `browser_snapshot`.
Two cases keep their own failure, and the tool tells the registry with `markNothingSent()` ([desktop#291](https://github.com/noldova-com/desktop/issues/291)), since the page got no key and no press from the tool.
A key that Noldova Desktop refuses as one of the app's shortcuts never reaches the page, so the call fails as `Refused` with `browser.shortcutRefused`.
A key that pastes, copies or cuts never reaches the page either, and fails as `Refused` with `browser.clipboardRefused`.
A click refused for the same reason may have moved the pointer and scrolled the page, but pressed nothing, so it fails the same way.
When the only call sent was `DOM.focus` and the element is then gone, or the page changed, as when a page replaces a search field as it takes the focus, the call fails as `Stale` after a grant, or `Refused` with `browser.staleReference` before one.
Before it, while the tool classifies, waits for permission or reads nodes, the call ends as any call would, with `TimedOut`, `Withdrawn`, `Cancelled`, `Stopped` or `Unavailable`, since nothing changed yet.
A read-only tool never reports `OutcomeUncertain`; at its time limit, `browser_console` and `browser_wait_for` return what they have so far.

The shared reasons and the point of no return follow Noldova Desktop's tool registry.
One place in the runtime part maps a call's progress onto its reason, so the codes follow the registry if it changes.

### Limitations

- Content in a cross-origin frame runs in another process the module can't reach, so an agent can't read its elements or click one by its reference.
  A screenshot of the page still shows the frame; in a tab the person shared, the tool takes none while the page holds a frame from a site the person hasn't allowed there.

## 8. Buffers and limits

All buffers live in the runtime part's memory and are dropped when the pane closes; the filter lists, the [history](#history), the [bookmarks](#bookmarks), the sites each workspace allows and the zoom of each site are the things kept on disk, with the pages open, the tabs an agent acted in, the tab the last window closed with and the kept groups; the closed tabs stay in memory until the runtime part stops.

| What | Limit |
|---|---|
| A URL a tool receives | At most 32,768 characters |
| Text to type | At most 10,000 characters |
| Pages that load behind | 3 at a time, each counted for at most 10 seconds |
| A wait | At most 30 seconds |
| Snapshot text | At most 128 KB, with the cut marked |
| Console messages and page errors | A ring of the last 500 entries or 256 KB per pane, each entry's text, address and source cut to 2 KB with the cut marked, so any entry fits a read; read with a cursor, at most 32 KB a read, with each navigation marked; dropped when the pane closes |
| A filter list | At most 16 MB, within 60 seconds, with no redirect followed |
| An engine's suggestions | At most 64 KB, within 3 seconds, with no redirect followed, and of them at most 4 phrases of at most 120 characters |
| An entry of the history | An address of at most 2,048 characters and the first 512 of its title; at most 50,000 entries, for 90 days |
| A bookmark | An address of at most 2,048 characters and a name of at most 512; at most 5,000 bookmarks and folders together, with folders at most 8 deep |
| The closed tabs | The last 25 the person closed and all that a start puts away, in memory until the runtime part stops, and on disk only the one the last window closed with |
| The kept groups | The last 100 the person closed, for 90 days, on disk until they open or delete one or clear the history; at most 3,670,016 characters for a group and 7,340,032 for all of them, and the oldest go first; those in memory only have the same limits of their own, and so do the deleted ones that can come back |
| The scriptlets' archive | At most 16 MB, within 5 minutes from each address, at most five redirects followed since its hash is checked, and none to another scheme; downloaded once for each version, and only while Run scriptlets on pages is on |
| The hosts blocked on a page | The 50 blocked most are told to the windows, with the count of every blocked request |
| Screenshots | Not kept; taken for each call, of an area at most 4,096 CSS pixels a side, with the cut said, and scaled so the longer side is at most 1,600 pixels; PNG, or JPEG when the PNG would pass 1 MB, and never more than 1 MB |
| Accessibility tree | Read in parts that each stay under Noldova Desktop's reply limit |

Every limit stays under Noldova Desktop's and the registry's own time and size limits, so a reply they would refuse is never asked for.

## 9. What Browser needs from Noldova Desktop

Noldova Desktop has each of these from the first version in `module.json`'s `noldovaDesktop` range, as its `WEB-VIEWS.md`, `TOOLS.md` and `PERMISSIONS.md` set; the module's tests run against Noldova Desktop's own tool registry and the doubles of its other contracts that the testing document lists.

### Web views

- one view per page document, each on its own persistent partition per profile key, with a call that clears it, and the page's new windows as events when `webViews.json` asks for `newWindows`, or as [sign-in pop-ups](#5-page-documents) when it asks for `popUps`;
- the [defaults](SECURITY-MODEL.md#denied-by-default) refused;
- the origin check that section 6 describes, with the request backstop on the partition;
- a bridge for the window part, its context's `webViews`, `IWindowWebViews`: open a view for its pane, mount it in the pane's element, show, hide and close it, lay a layer over it, and navigate, back, forward, reload and stop it, each answered as started, refused with the origin, or with no history to move to; with each view's `WebViewEvent`, a kind and its details, for the state (the address, the title, loading, and whether back and forward are possible), a failed load, a refused navigation, a crash, a cleared profile, a request the host refused and a close, which the window part's one reader turns into the pane's own events, one class per kind under the abstract `ViewEvent`; a rejected `openAsync` leaves the pane with no view;
- the app's shortcuts forwarded from the view;
- the runtime part's filter, `registerFilter`, which judges each request of the module's views and gives a page its first styles and script, as [Ad blocking](#ad-blocking) uses it;
- the runtime part's controls, its context's `webViews`, `IRuntimeWebViews`: the open views with their profile keys, navigation, each view's allowed origins, a profile's clearing and every view's events, from which the runtime part gives an opened view its workspace's origins and forgets a closed one;
- the relay, `webViews.relay`, `IWebViewRelay`, for each view the module owns, that sends the allowed debugging-protocol calls below, each waiting at most 10 seconds, and forwards their events; a failure arrives as a `WebViewFailureException` of one kind.

The calls the relay allows and refuses, each refusal with its reason, are in [SECURITY-MODEL.md](SECURITY-MODEL.md#calls-on-the-view).
The tools use only those allowed calls, as section 7 lists for each, and navigate only through the bridge.

### Failures

- The main process refuses a request for a view the module doesn't own, as `NotOwned`, and a method the module doesn't declare, as `NotAllowed`.
- Every request has a time limit, and every reply a size limit.
- A crash or a cleared partition ends every pending request with an error.

The module turns each of these into an error result for the agent's call, and a tool call never waits without a limit.

### The tool registry

`context.tools.register(descriptor, handler)`, which returns a `Registration` the runtime part disposes when it deactivates; each descriptor with its risk range, `isResumable`, `marksSending`, its deadline, its output schema and, for an acting tool, `browser_snapshot` as its `nextTool`; each call, a `ToolCall`, with the session, its bindings, its deadline and its signal; the end of a session; failures as `ToolFailureException`; and text and image results, `ToolContent`, each item from a page marked with the page's origin, which makes it untrusted, with the structured fields the output schema describes.
A page with an opaque origin, such as a blank tab, a `data:` URL or an error page, marks its items `browser:opaque`, the form Noldova Desktop's TOOLS.md gives an opaque origin.

### The permission contract

The module raises a request for every call through the call, `call.requestPermissionAsync(request)`, with the action, its subject, a title, its exact details, its risk level, whether it asks the person, the options it allows and the words of each Allow always and Take over it offers, `labels`, and waits for the `PermissionOutcome`; the session and the scope come from the call, and the request never rejects.
A medium-risk action offers allow once, Allow always labelled "Allow for this chat", and deny; in a shared tab it offers allow once and deny.
A navigation to a new origin offers Allow always labelled "Allow this site for the workspace", deny and always deny, with no allow once; in a shared tab it offers allow once and deny.
A high-risk action, which a kept answer never allows, raises the tool's action with `Secret` after it, such as `browser.typeSecret`, so no answer kept for a medium-risk call of the tool decides it.
It offers allow once and deny, and Take over labelled "I'll type it myself" when the person can do it themself: typing into a secret field, or pressing any key there but Enter, unless the action submits the form.
When the person takes the action over, the outcome is `TakenOver`: the call focuses the field again, since the page may have moved the focus while the person answered, ends its activity as handed over, and fails as `Denied` with `browser.handedOver`, so nothing it would have typed reaches the page.
The page is the person's even when that focus fails because the page changed or closed meanwhile; the call fails the same way.
Noldova Desktop gives a module no way to move the keyboard into a view, so the hand-over brings the page forward in the window, as the activity says, and focuses the field within the page.
Remembered answers belong to the contract, not to the module.
How an unanswered, expired or withdrawn request fails is in [SECURITY-MODEL.md](SECURITY-MODEL.md#failing-closed).

### The right-click menu

Noldova Desktop opens the menu on a page's right click and draws its own rows there, such as "Copy" and "Copy link address".
Browser adds its rows to that menu's place, `desktop.page`, with four groups that `menus.json` declares and `PageRows` fills:

| Group | Shown on | Rows |
| --- | --- | --- |
| `browser.pageLink` | A link | "Open in a new tab", and "Open in external browser" in an app that isn't a browser itself |
| `browser.pagePicture` | A picture | "Open picture in a new tab" |
| `browser.pageSearch` | Selected text | "Search the web for “…”", which runs `browser.search` |
| `browser.pageGo` | The page itself | "Back", "Forward", "Reload" and "Find on page" |

- A row that can't do anything there is left out, such as "Forward" with no page ahead.
- "Open in a new tab" opens the tab behind the page, as a Ctrl or Command click does, by the same rules as a link the person presses.
- "Open picture in a new tab" opens the tab behind the page too, but the picture's site doesn't join those an agent may open, since the page chose the address and the person doesn't see it.
- Only a web address, `http:` or `https:`, gets a row.
- Each group stands next to Noldova Desktop's rows for the same thing, so no line separates them.
- On a video, Noldova Desktop's own row "Picture in picture" moves it into the [small window](#picture-in-picture).
- The search's row shows the first 32 characters of a longer text, and there is none while an agent uses the tab, also between two of its calls, in a password field or for a text over 500 characters.

### Picture in picture

A video can play on in a small window that stays above other programs while the person does something else.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/picture-in-picture-dark.png">
  <img src="images/picture-in-picture-light.png" width="880" alt="A playing video on a page, with the button Picture in picture at its top middle, its icon beside its words.">
</picture>

- **How it opens:** by a small button on the video, by the row "Picture in picture" in the video's [right-click menu](#the-right-click-menu), or by the site's own button.
  `webViews.json` declares `"videoButton": true` for the button; Noldova Desktop draws it and the row.
- **The button** comes while the person points at a video that plays, as long as at least 300 by 170 CSS pixels of it are in view.
  It stands at the top middle of the part in view and shows an icon, with the words "Picture in picture" beside it once the person points at the button, and goes 3 seconds after the pointer rests.
- **The small window** is the browser engine's own: it can be moved and resized, and has Play and Pause, Close and "Back to tab", which brings Browser's window forward with that tab.
  There is one at a time.
- **It plays on** while the person looks at another tab, hides Browser's window or works in another program, and closes with its tab.
- **Closing it** pauses the video.
  Closing the small window of a paused video brings Browser forward, as "Back to tab" does, since the engine doesn't tell the two apart.
  Where the system's small window has a minimize button, that button closes it too, brings Browser forward, and the video plays on in its tab.
- **On a Mac** the small window doesn't stay above another program in full screen.
- **Where there is none:** a video whose site forbids it gets no button and no row, and neither does one that is in the small window already.
  While an agent uses the tab no button comes, and an agent never opens the small window.

### Hosting

Noldova Desktop's runtime and window host the module's parts and give them their contexts: the window part, `windowPart`, keeps its context's web views while it is active, and the runtime part, `RuntimePart`, activates and deactivates with the module.
The window part contributes the documents `browser.page`, `browser.history` and `browser.bookmarks`, the commands `browser.openPage`, `browser.closePage`, `browser.newPage`, `browser.reopenClosedTab`, `browser.duplicateTab`, `browser.search`, `browser.showHistory`, `browser.showBookmarks`, `browser.shareTab`, `browser.stopSharingTab`, `browser.deleteSiteData`, `browser.makeDefault` and those of the [right-click menu](#the-right-click-menu), and the status-bar item `browser.agentPages`, in the `Muted` tone, which `module.json` declares, the settings page `browser.filterLists`, and the settings, which `settings.json` declares and `module.json` lists.
It registers as the in-app browser of Noldova Desktop's open-link path, `registerInAppBrowser`, with `LinkPlace` from Noldova Desktop's window package and `LinkGesture` from the UI kit.
The window part sends the runtime part its requests through its context's `requestAsync`, and the runtime part takes each with `registerMethod`, which `module.json` contributes, only from the app's main process for one of its windows, as [SECURITY-MODEL.md](SECURITY-MODEL.md#typed-addresses) says.
The runtime part keeps each workspace's origins in its database, in the table `allowed_origins` that its migration `create-allowed-origins` makes, one row for each origin in the order the person allowed them; a write replaces a workspace's rows in one transaction.
In an app that is a browser and has no agents, which it reads from `ProductInfo`, it keeps none for `links`, and a restored database marks no tab as one an agent acted in.
It keeps each open page's record in the table `pages` that its migration `create-pages` makes, one row per page instance with its profile key and last address, and the migration `add-page-agent` adds the column `agent_name`, the agent whose call last acted on the page.
Three more migrations add the columns `image` and `title`, the page's icon and title, and `led`, whether a page led the tab to its address on this computer or its network.
The table `asking_pages`, which its migration `create-asking-pages` makes, keeps the instance of each tab where the person is asked again what a page may use, as [SECURITY-MODEL.md](SECURITY-MODEL.md#camera-microphone-and-what-you-copied) says.
When it activates, it gives each view already open its workspace's origins, as it gives a view that opens later.

## 10. Open boundaries

- What the Browser app gives a person beyond its pages, since it has no agents of its own.
