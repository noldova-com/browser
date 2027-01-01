# Security model

**Scope:** What isolates the browser's pages, which URLs may load, which calls the module may make on the view, each agent action's risk and permission, what the module refuses even with permission, what results and logs never carry, and which changes count as risky in review.

The organization's security standard, `https://github.com/noldova-com/.github/blob/main/standards/SECURITY.md`, applies here in full.
The packages, processes, tool registration, tools and limits are in [ARCHITECTURE.md](ARCHITECTURE.md).
Reporting a vulnerability is in the [security policy](../.github/SECURITY.md).

## Threats

The module loads pages it doesn't trust and lets agents act on them.
It defends against:

- **A hostile page that reaches for the app:** its window, its protocols, its credentials or its main process.
- **A page that steers the agent:** text, markup or images that tell the agent to act, to read other data or to send it somewhere.
- **An agent that oversteps:** it leaves the allowed origins, reads or sends out the person's data, types a secret, or acts without the person's approval.
- **A leak:** page content, typed text or secrets that reach a log, a file, another agent session or another workspace.

The module trusts the base's main process, the person's answers to permission requests and the app's configuration.
It trusts nothing that comes from the page, from a tool's arguments or from the agent's output.

## Isolation

The base's web views, as its `WEB-VIEWS.md` sets them, guarantee:

- The base's main process creates and owns one view per page document, and the module never holds the view itself.
- The view is sandboxed, with context isolation on, no preload, and none of the app's protocols, credentials or messages to the app.
  A message from the view never counts as one from the app's window.
- Each workspace has its own persistent partition, which all its pages share, named by the base, never the default session and never another workspace's or module's partition.
  A workspace is the profile key the app gives `browser.openPage`, or the person's own `links` when it gives none; nothing from a page or an agent names one.
- Clearing a workspace's partition removes its cookies, storage and cache, and ends every pending request; clearing only its [saved files](#saved-files) ends none.
- Each view's WebRTC IP handling policy is `disable_non_proxied_udp`, so a page can neither learn local addresses nor send direct UDP.
- The teammate's mark the window draws lies in the view's layer, an element of the window's page that the page in the view can't read or reach and that takes no pointer.

Besides the partition, the module writes its database and the history's own file in its module folder, and the ad blocker's filter lists in its work folder.
The database holds the bookmarks with their icons, the tab the last window closed with, the tabs an agent acted in, each workspace's allowed origins, and each open page's workspace, last address, icon and, for a tab of the person's own, last title, and the name of the agent whose call last acted on it, which it deletes when the person closes the page's document.
The history's file holds the visits, their sites' icons, the zoom of each site and the names of the sites the person removed, which the address field no longer completes, as [History](#history) says.
Page content, page text, console messages and screenshots never go to a file.

## Denied by default

The base refuses these for a page's session:

- the camera, which a page gets only after the person's yes, as [Camera, microphone and what you copied](#camera-microphone-and-what-you-copied) says;
- the microphone, which it gets the same way;
- location;
- notifications;
- clipboard reading, which needs the person's press and their yes, as the same section says;
- USB devices;
- serial ports;
- HID devices;
- Bluetooth devices, which it turns off in every window, so a page has no `navigator.bluetooth`, and whose device choice it cancels in every web contents;
- every other permission the engine can ask for;
- screen capture;
- downloads, which only a tab of the person's own browsing may start, as [Downloads](#downloads) says;
- new windows, which it never opens: the page's view asks for `newWindows`, so the base hands the request to the window part instead, as [New windows](#new-windows) says, all but a [sign-in pop-up](#sign-in-pop-ups) on the person's own press;
- file choosers, which open only on the person's own press, as [Files for a page](#files-for-a-page) says;
- authentication prompts;
- certificate errors, which fail the load with no way to proceed;
- embedded `<webview>` elements.

The module asks for none of the others in the preview.

## URL policy

The checks come in two sets.
The address checks apply to every request the page makes, whatever its type: navigations, subframes, and subresources such as `fetch()`, images, scripts, styles, fonts, media, workers and WebSockets on `ws:` and `wss:`.
The navigation checks apply on top of them to every navigation of the page or of a subframe.
The first check that fails refuses the request.

They hold as written here in an app with agents.
An [app without agents](#an-app-without-agents) limits less.

### An app without agents

An app that names no `permissionsModule`, such as Noldova Browser, has no agents to protect the person from.
In a tab of the person's own, Noldova Desktop opens every `http:` and `https:` address there, whatever its name leads to: this computer, a router, or a company's site inside a VPN.
Its [WEB-VIEWS.md](https://github.com/noldova-com/desktop/blob/main/documents/WEB-VIEWS.md#an-app-without-agents) has the whole rule, and Noldova Desktop decides which of the two an app is, never the window part.

- It holds however the tab gets there: a typed address, a link, a bookmark, the history, a redirect, a new tab, a pop-up, a tab that comes back or a link from another program.
- A page's own requests aren't judged by where they lead either: its frames, pictures, scripts, fetches and WebSockets, `ws:` included.
- So of the [address checks](#address-checks), those on parsing and on local schemes stay, those on user names and passwords and on loopback, private, link-local and unspecified addresses don't, and [Connected addresses](#connected-addresses) refuses nothing.
  The [navigation check](#navigation-checks) of the scheme stays too.
- The ports of the app's own endpoints stay closed to every page: on exactly those ports Noldova Desktop refuses every name and every loopback or unspecified address, before anything is sent.
- In an app that is a browser, such as Noldova Browser, Browser's runtime part refuses no web address for where it leads either, and a tab that comes back with one loads it at once.
- In another app without agents, the runtime part is stricter: it refuses an address with a user name or a password, or whose host is a link-local or unspecified address, when the person types it or opens it from the bookmarks, the history or the new tab page, as [Typed addresses](#typed-addresses) says.
  A loopback or private address, or a `localhost` name, that they open so still needs its entry in Sites on this computer or network.
  A page's own link to any of them opens, and a tab that comes back with one loads it at once.

**What this leaves open:** a site can ask a device on the person's network, or a program on this computer, for something, and no question comes first.
Other browsers may ask the person before a public site reaches a device on their network; here only macOS itself may ask, once for the whole app.
A site whose own name leads to the device may read the answer too, any other site only where the device allows it.

### Saved web pages

From this computer, a saved web page can load only the file itself and pictures and styles from its own sibling `<name>_files` folder.
It can load pictures and styles from the web as other pages do.
Scripts and fonts stay blocked.
Desktop handles a file the person opens from the system or chooses in its dialog separately from ordinary URL requests.
Browser receives only a display address with the file name and a tab instance.
Typing the display address, copying the tab or reopening a closed tab gives no access to the file.
Only the original saved tab can resume it from a protected session.
Desktop checks the file again on each load and keeps its path out of Browser.
Without protected storage the person chooses the file again after a restart.
An agent cannot take control of a file tab.

### Address checks

1. **Parsing:** the URL parses as a WHATWG URL and is at most 32,768 characters long.
2. **Local schemes:** `file:`, the engine's internal pages and the app's own protocols are refused.
3. **Credentials:** a URL with a user name or a password is refused.
4. **Never allowed:** the endpoint of the app's tool server, the base's local endpoint, the app's window URL, the unspecified addresses `0.0.0.0/8` and `::`, and the link-local ranges `169.254.0.0/16` and `fe80::/10` are refused, even when the person allows their host.
5. **Loopback and private addresses:** an origin whose host is loopback (`127.0.0.0/8`, `::1`, `localhost` or a name that ends in `.localhost`), private (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` or `fc00::/7`) or in the shared address space (`100.64.0.0/10`) is refused unless an exact allowed origin names it, port included.
   A wildcard never matches them.

Rules 4 and 5 judge the URL's canonical host, as the WHATWG parser writes it, without resolving it.
An IPv6 address that carries an IPv4 address is judged as that IPv4 address: IPv4-mapped (`::ffff:0:0/96`), IPv4-compatible (`::/96`, other than `::` and `::1`) and NAT64 (`64:ff9b::/96`).
So `http://[::ffff:127.0.0.1]/`, which the parser writes as `http://[::ffff:7f00:1]/`, is loopback.

On a page the navigation checks allowed, a subresource on any other origin loads, since pages take content from other origins.
A WebSocket is the exception: `ws:` and `wss:` connect only to allowed origins, `ws:` counted as `http:` and `wss:` as `https:` of the same host and port, but in a [tab of the person's own](#the-persons-own-tabs) that no agent acts in, `wss:` connects to any public origin.

### Navigation checks

1. **Scheme:** only `https:` and `http:` load, `about:blank` is the empty page, and a subframe may also load `about:srcdoc`, which takes its parent's origin.
   Every other scheme is refused before the allowed origins are consulted: `data:`, `blob:`, any other `about:` page, `view-source:` and `devtools:`, besides those the address checks refuse.
   A page's own top-level navigation to `about:srcdoc` is refused by the engine itself, before the base sees it: the engine commits its own error page in place of the view's page, and nothing loads; since Noldova Desktop 0.0.3 ([desktop#114](https://github.com/noldova-com/desktop/pull/114)) the base reports it as a refused navigation, which the pane shows naming `about:srcdoc`, since its origin is opaque.
   A page's own `javascript:` link or location runs as that page's script, as in every browser: it runs in the page's own document and loads nothing, so the page keeps its address and origin.
   A `javascript:` address typed into the pane, or given to the agent's navigate tool, is refused and runs nothing.
   Subframes take these checks too, so a `data:` or `blob:` frame is refused in the preview, even on an allowed page.
2. **Origin:** the URL's origin must equal an allowed origin, except in a [tab of the person's own](#the-persons-own-tabs) that no agent acts in, which opens any public site.

The allowed origins start empty, so nothing loads in a page of an agent's workspace but `about:blank` until the person allows an origin.

### Matching

Origins match exactly, by scheme, host and port, after the WHATWG parser's normalization: lower case, punycode, the default port dropped, and the numeric forms of an IPv4 address written as four decimal parts.
`http:` and `https:` of one host are two origins, and so are two ports of one host.
A host with a trailing dot doesn't match the same host without it.
A `*.` wildcard matches whole labels only: `*.example.com` matches `a.example.com` and `a.b.example.com`, not `example.com`, `badexample.com` or an IP address.
Only the person adds a wildcard, in the app's settings.
No check compares a prefix, a suffix or a substring of a URL.

Before the address checks compare, they also drop a trailing dot, so `localhost.` and `127.0.0.1.` are refused like `localhost` and `127.0.0.1`.
Only matching against the allowed origins keeps the trailing dot, since a host that doesn't match is refused.

Since an origin joins the allowed origins when the person approves an agent's request for it, an agent that a page has misled can ask for an attacker's origin, so being allowed is a weak barrier; [Risk and permission](#risk-and-permission) says how the request guards against it.

### Connected addresses

The bridge's navigate, back, forward and reload resolve their host before they load, and are refused when it resolves to a link-local or unspecified address, or to a loopback or private one whose origin isn't a local entry of the allowed origins; a host that resolves to nothing loads, so the engine shows its own error.
Every response, a redirect's included, is judged by the same rule once its headers arrive, by the address the engine connected to, and is refused before the page reads it; a name whose answer changes after the first check reaches its new address with that one request, whose answer the page never sees.
The engine gives no address only for a response that no connection carried, which in the pane, with no service worker and only `http:` and `https:`, is one of the [saved files](#saved-files), whose answer passed this check when it was stored, or a redirect the engine makes itself, such as an HSTS upgrade to `https:`; that redirect passes, and the request it starts is judged in turn.
A response through a proxy the system sets is judged by its name alone, since the address the engine connected to is the proxy's.

A local entry is an allowed origin whose host is an IP address, `localhost` or a name that ends in `.localhost`, which the engine always resolves to loopback and never through DNS, and which the person names in the app's settings.
Only the app's settings mark an entry as local; a permission request's answer, "always" included, never does.
The app's settings' origins are the exact origins the person names in Sites on this computer or network, `browser.localSites`, which the module only reads: no tool's arguments, page or agent output changes them, and an entry there is never a wildcard. An agent's navigation to a loopback or private origin they don't name fails as `Refused` with `browser.originRefused`, before it asks anything, with a message that names the setting, so the agent can ask the person to name it; a permission request never allows one. An entry whose host is a name other than `localhost` or one that ends in `.localhost` would get no local mark, so it is still refused when its name resolves to this computer or its network; Settings refuses such an entry, and a public, link-local or unspecified one, and the runtime part leaves each out.

A service worker answers the page's requests itself, so pages have none: `navigator.serviceWorker` isn't defined, and the base also refuses a service worker's script, whose request carries the `Service-Worker` header.

### Saved files

The base keeps the pictures, styles, scripts and other files of public sites on the disk, as each site allows, so a site the person comes back to opens faster.

- Each workspace has its own files, and within a workspace each site has its own, so a page can't tell from a file's speed which other sites the person opened.
- Noldova Browser sets a size of 250 MB for each workspace.
  On Windows the files can pass it for about the first five and a half minutes after a start, since the engine starts to keep the size only then, and it empties files that are more than 80 MB over it at the next start.
- Only an answer that passed the address check is stored. The answers of this computer and its network, and those that came through a proxy, aren't, so each of them comes from the network.
- A stored answer is judged by the address it came from; the base refuses one that the rule no longer allows, and empties the workspace's files.
- Saved pictures and files in Clear browsing data deletes the workspace's files; Cookies and sign-ins deletes them too, with the rest of what its sites saved.
  Where the base deletes what one site saved, that site's files go with it.
- They start empty after the app ended without a quit, such as after a crash.
- They lie unencrypted in the app's device folder, as the sites' storage does.
- The picture or file that the person saves or copies from a page is one the page names itself, so its address is judged like any other request of that page.

### Where the checks run

The base's main process runs the address checks on every request of the pane's partition, of every resource type and redirects included, judges the bridge's navigations by the address they resolve to, and judges every response by the address the engine connected to, as [Connected addresses](#connected-addresses) says.
Every navigation also passes the navigation checks, whatever starts it:

- **Started by the module:** the bridge's navigate, back, forward and reload are checked before they load, history entries included, since the allowed origins may have changed since the entry was visited.
- **Started by the page:** links, form submissions, script that sets the location, meta refresh and subframe navigations are checked when they navigate and at each redirect.
- **Started through the relay:** never, since no call that loads or replaces a document is allowed on the view ([Calls on the view](#calls-on-the-view)).

A refused navigation becomes an event to the module, which may ask the person to allow the origin ([Risk and permission](#risk-and-permission)) and then navigates again.
A refused subresource fails in the page, and nobody is asked.
The allowed origins change only by the person's answer to a request, an address the person types in a page's address field, the person's own click on a link, or the app's settings, never by a tool's arguments, the page's content or the agent's output.

### The person's own tabs

A tab of the person's own browsing, the workspace `links`, opens any public site, as any browser does, whatever starts the navigation: a link, a script, a refresh, a redirect, a form, Back, a restored tab or a new window.
The allowed origins protect the person from an agent, not from their own browsing, so they apply where an agent acts:

- Only a view whose profile key is `links`, and whose page no agent acts on, is open. The runtime part passes Noldova Desktop's `allowPublicNavigation` for that view alone; every page of an app's workspace always keeps to the list, also while the person clicks in it.
- Sharing a tab, and an agent's call that only reads it, change nothing.
- Before an agent's first navigation, click, typing or key in a shared tab does any of its work, the runtime part gives the tab its workspace's list alone, and waits until Noldova Desktop confirms it. Noldova Desktop stops a public load that still runs then; the page already shown stays, and its next navigation is checked. So the call first waits for a load the person started, and fails when its document doesn't come in the call's time. When that fails, the call fails and nothing of it reaches the page.
- The tab keeps to the list between the agent's calls too, since a click or a key may set off a navigation after its call ended, and after the acting session ended or another member's call came, while the tab is still shared. It opens again only through something the person does: Take over, Stop teammate, Stop sharing or a share with another recipient, and a call still running then keeps the list to its own end. When the share ends without them, as with its session or its recipient, the tab stays on the list until the person's own next step in it: an address they type, a link they press, Back, Forward or Reload, but not Back or Forward among the pages a tab [came back with](#kept-tabs) after a restart. For each the window part asks `browser.resumePage` first. So a page that forwards later can't leave the list after the agent is gone.
  For a link they press to a site already on the list, the runtime part takes the step itself on Noldova Desktop's `LinkPressed`, which never reports an agent's click. A navigation that began under the list stays under it to its end.
- A page opened from such a tab, or from one of its pages, keeps to the list as long as that tab does, or, once that tab is no longer shared or is closed, until the person's own next step in the page itself. The window part names both pages in `browser.openFromPage` and waits for the answer before it opens one, and opens nothing when the runtime part doesn't take it, so no agent's click reaches an unlisted site through a new window.
- A copy the person makes of a tab with Duplicate tab counts as a page opened from it, so the copy of a tab an agent acts in keeps to the list too, and the person is [asked again](#camera-microphone-and-what-you-copied) there. The runtime part takes both names once before the copy opens and once more when its view has the history, since an agent may begin to act in between; when it doesn't take them, the copy shows no page. The copy's page loads through the same checks as any other, nothing typed is copied from a page that holds a typed password, one-time code or card details, and no tool of an agent copies a tab.
- A restart of the runtime part, after a crash or with the app, opens none of these tabs. The runtime part marks a tab by its instance in the module's database before the agent acts there, and a page opened from it before it opens, and reads the marks as it starts, before any view gets its origins. When the mark can't be kept, the call fails or the page doesn't open.
  After a restart each marked tab, also a page opened from another one, stays on the list until the person's own next step in it. A restored tab whose site isn't on the list says so, and that typing its address opens it.
- Every tab starts on its list, and returns to it when the runtime disconnects, until the runtime part opens it again.
- Opening a site allows it nowhere: an origin joins `links` only by an address the person types, a link they press, as Noldova Desktop reports with `LinkPressed`, or a link they open from the page's right-click menu, never by where a page forwards to or by a picture they open from that menu. So an agent the person shares the tab with later still can't go back to a site the tab only visited.
- The frames in such a page follow its tab, since a payment or a sign-in often sits in another site's frame, and so do its `wss:` WebSockets. A `ws:` one still needs its site on the list: a socket's answer doesn't say which address the engine connected to, so only a certificate shows that the server is the site's own and not a service on the person's computer or network. A frame or a socket that was already sent when an agent's first action puts the tab on its list goes on until the page's next navigation.
- Every other check applies to these tabs as to any page: the [address checks](#address-checks) with their never-allowed, loopback and private addresses, and the scheme, user name, password and length rules. An unlisted name must resolve, and only to public addresses, also after a redirect and in a new window.
  In an [app without agents](#an-app-without-agents), these tabs open every address instead, and their frames and WebSockets, `ws:` included, reach any too.

### Searches

What the person searches for is theirs, so no agent learns it unless they share the tab it is in, and none of it goes out before they press Enter while Suggestions from the search engine, `browser.searchSuggestions`, is off.

- The runtime part takes `browser.suggest`, `browser.openSearch` and `browser.readTypedSites` only from the app's main process, for one of its windows, as it does [Typed addresses](#typed-addresses)' requests; no tool reaches them.
- A search never runs in a page an agent may read: it opens in a tab of the person's own that no agent has, and otherwise in a new one, which is shared with nobody.
- The command `browser.search` sends the text the app gives it to the chosen engine, so an app runs it only on the person's own press; the results open in a new tab of the person's own, and no tool runs the command.
  The row "Search the web for “…”" in a page's right-click menu runs it with the text the person selected, and isn't there while an agent uses the tab, also between two of its calls.
- A search adds no site to those an agent may open, and neither does a link to an engine's own hosts that the person presses in a tab of their own, also when it opens a new tab or an agent held the tab to its list.
  In an app's page such a link that opens a new tab joins, since that page opens only the sites on its list.
  In a tab they share, a search takes the engine's sites out of the share first, so an agent's next read there asks again.
- While the setting is on, a suggestion request is one HTTPS request to the chosen engine, with the typed text and that engine's fixed parameters, no cookies, no referrer and no name of the app or the person.
  The engine sees the computer's network address.
- It is sent only for text the person typed: a paste, a drop, an undo, a completed address or the page's own address stops every request until the field is empty or typed over.
- The text has 2 to 120 characters, only letters, digits, spaces and `' - , &`, at least one letter, and no word of 8 or more characters that mixes letters and digits; it isn't the beginning of `localhost`, `http`, `https`, `www` or a host the app's settings name.
  The runtime part checks this again itself.
- The answer is untrusted: it is read as JSON within its limits, control and direction characters are dropped, and a phrase is only ever text to search for, never an address to open.
- No log holds the typed text or a request's address, also when a request fails.

**What this doesn't prevent:**

- While the setting is on, the beginning of an address or a password can be sent before it is recognized as one, as `github` is before its dot.
- A site opened from the results can receive the words in its own address, so an agent that may read that site later can see them there.
- The runtime part doesn't know the system's proxy, so a suggestion request goes around it, as the filter lists' downloads do.

### Typed addresses

An address the person types in a page's address field and enters is the person's own action: it raises no permission request, and its origin joins the workspace's allowed origins before the page goes there, as [ARCHITECTURE.md](ARCHITECTURE.md#typed-addresses) says.

- The field is in the window's own page, which the page in the view can't reach, and an agent's input goes to the view, never to the field; so only the person's keys enter an address there.
- The runtime part takes the requests `browser.allowTypedAddress`, `browser.passTypedRedirect`, `browser.endTypedRedirects`, `browser.readyPage` and `browser.openFromPage` only from the app's main process, for one of its windows, and refuses each as `Unauthorized` from any other client, such as the command line or a module's own entry, or without a window, which Noldova Desktop also routes methods from.
- The runtime part judges the address itself before it adds anything, whatever the window part read: it refuses an address that isn't `http:` or `https:`, one with a user name or a password, one over the length limit, a host that holds `*`, written, full-width or percent-encoded, which would be kept as a wildcard entry, and, in any app but a browser without agents, a link-local or unspecified host; an origin with `*` or `%` that an earlier version kept is dropped by a migration when the module updates.
- A loopback or private origin is never added by typing: it loads only when the app's settings, Sites on this computer or network (`browser.localSites`), already name it exactly when the address takes its workspace's turn to be kept, and otherwise the tab's notice names that setting; so typing never gives an entry the local mark, even when Settings drops the origin while the address waits.
  In an app that is a browser and has no agents, such an address opens however the tab gets there, and joins nothing.
  A page may lead its own tab there too, or open a new tab or a pop-up there: many sign-ins come back to a tool that waits on this computer.
  Where a page led there, the local server gets the request as another site's, without its `SameSite=Strict` cookies, as [ARCHITECTURE.md](ARCHITECTURE.md#typed-addresses) says.
  An address a page led to stays that page's choice when its tab comes back in any way, so neither a crash nor a restart nor opening a closed tab turns it into the person's own.
  What this leaves open: a site can lead the person to a page of their router and send a form there, and it can ask a device or a program on this computer for something by itself, as [An app without agents](#an-app-without-agents) says.
  Noldova Desktop decides whether the app is one, never the window part.
- In an app that is a browser and has no agents, a user name and a password in an address the person types, or that another program hands over, go to Noldova Desktop alone, which signs in with them.
  The window part takes them out before anything else gets the address: the runtime part, the address field once the address is entered, the tab's record, the history, the bookmarks and the log.
  The start page's setting takes none, since it would keep them.
- An origin is allowed only once the module's database has kept it: until its write succeeds, no view gets it and it stays new to the workspace, and a failed write allows nothing, as [ARCHITECTURE.md](ARCHITECTURE.md#typed-addresses) says.
- The navigation that follows goes through the bridge and passes every check of [Where the checks run](#where-the-checks-run), so the base refuses a redirect out of the allowed origins, as in any navigation.
  While the typed address loads, the window part takes such a redirect as the person's own, as any browser follows it: it sends the redirect's address to `browser.passTypedRedirect`, which judges it by every check of this list, and the tab goes there, or shows the not-allowed page naming the origin the runtime part refuses.
  The runtime part allows a redirect's origin for that page's view only and keeps none: once the load ends, only the page it landed on joins the workspace, through `browser.allowTypedAddress`, and `browser.endTypedRedirects` gives the view back its workspace's origins alone, so an open redirect on the way widens nothing an agent may open.
  It follows ten such redirects at most, none after the load ends, and none once a teammate's call starts on the page during the load, even after that call ended; the page it lands on then joins nothing.
  In a tab of the person's own that no agent acts in, the base refuses no such redirect, so none is asked for, and the site the address forwards to doesn't join: the window part can't tell such a redirect from a script's navigation, and refusing an agent that site later is the safe side.
  An agent's call on the page first takes the view's redirect origins away, and the runtime part refuses that view's later redirects, whether or not one passed before the call, until the window ends the load or an address the person types in that page again is kept, so a redirect a click sets off never joins, and an agent's navigation and its redirects stay refused outside the allowed origins.
- The never-allowed endpoints of [Address checks](#address-checks), such as the app's tool server, are loopback addresses, so a typed address never adds them, and the base refuses them even when the settings name their host.
- The person's own click on a link in the page chose its address as typing does, so the window part takes it as a typed address: when the view's origin check refuses the link's navigation and Noldova Desktop marks the refusal `fromPress`, the window part sends the link's address to `browser.allowTypedAddress` and goes there through every check of this list.
  Noldova Desktop gives `fromPress` only to a navigation the person's own pointer or key on a link started in the view, never to a navigation a page's script starts, even in the handler of the person's click, a redirect, or input an agent relayed; so an agent's click and a page's own navigation stay refused outside the allowed origins, and a page can't choose a site that joins.

### Links

An address from another program is untrusted.
Only the window of a browser app without a permissions module can prepare a link through `browser.prepareBrowserLink`.
The runtime part checks the web address with the same rules as for a typed address, allowing an address on this computer or its network for this load alone.
A refusal opens a tab with the reason and no address to load.
For an allowed address, the runtime part adds no origin to a workspace and records the new tab in the list that must ask again for site permissions before the window opens it.
The first navigation sets `opensLocal` and `keepsAsking` and counts no press.
A saved Allow cannot give the page the camera or microphone.
The usual sandbox requirement still applies.

A web link the person opens elsewhere in the app, which Noldova Desktop's open-link path hands to the window part, is the person's own action, as a typed address is, as [ARCHITECTURE.md](ARCHITECTURE.md#links) says.

- Noldova Desktop asks the module only for `http:` and `https:` links; `file:`, `mailto:` and every other scheme keep Noldova Desktop's own handling and never reach `placeFor` or `openAsync`.
- `openAsync` sends the address to the runtime part's `browser.allowTypedAddress`, so every check of [Typed addresses](#typed-addresses) applies: the runtime part refuses an address with a user name or a password, one over the length limit, a host that holds `*`, a link-local or unspecified host, and a loopback or private one the app's settings don't name exactly.
  A refused address loads nothing in the module, and Noldova Desktop opens it in the system's browser instead, logging only the error's name.
- A link's page opens on the module's own workspace, `links`: its cookies, storage and sign-ins are apart from every workspace the app opens pages on for its teammates, and an origin a link allowed there is allowed in no other workspace.
- An app's `browser.openPage` with no workspace opens its page on `links` too, for a command the person runs for themselves; its address doesn't join the list, as a link's does, and opens as any address in [the person's own tabs](#the-persons-own-tabs), and the command refuses an `instance` with no workspace.
- An app's `browser.closePage` closes only a page of the workspace it names, and refuses `links`, so it never closes a page of the person's own browsing.
- No teammate acts on a page on `links` unless the person shares its tab, as [Shared tabs](#shared-tabs) says: `browser.openPage` refuses the key by name, and a tool call whose session the app bound to it fails as `browser.unbound`, even on a link's page open there.
- The site list only sends links to the system's browser, never into the module, so a mistaken entry can't load a page the module would otherwise refuse; it matches a host and its subdomains by the URL parser's canonical host, so a lookalike such as `evilgithub.com` never matches `github.com`, and it reads an entry that holds a host, such as an address, as that host, so no entry matches every link.
- The log names an ignored site entry only by its place in the list, never its text, which may hold an address's path.

### Page records

- The runtime part takes `browser.rememberPage`, `browser.readPage`, `browser.forgetPage`, `browser.claimPage`, `browser.holdPages`, `browser.letGoPage`, `browser.leavePage`, `browser.clearBrowsingData`, `browser.sayNotCleared`, `browser.stopPage`, `browser.readActivities`, `browser.sharePage`, `browser.stopSharing`, `browser.readShares`, `browser.readListedPages`, `browser.resumePage`, `browser.readTargetShares`, `browser.sharePageWithTarget` and `browser.stopTargetShare` only from the app's main process, for one of its windows, and refuses each as `Unauthorized` from any other client, as it does `browser.allowTypedAddress`.
  `browser.leavePage` changes nothing of a page another window has, so no window can offer up another's page, and it writes a record only where there is none.
- A record holds a page's instance, its workspace's profile key, checked as a profile key, and its last address, at most 32,768 characters; a malformed request is refused and keeps nothing.
- The optional tab image must have a PNG data URL prefix, a PNG signature in base64 and at most 21,870 characters. Restoring a tab never fetches an icon URL. The image belongs to one page record and is discarded on an origin change, when a successfully loaded page reports no icon, when the tab closes or when the person clears the workspace's browsing data.
- For an address on this computer or its network, as its host alone shows, the record says whether a page led the tab there, `isLed`, and nothing on which page it was.
- The title the tab last showed is kept for the person's own tabs only, cut and cleaned as in the [history](#history), so a tab closed before its content came back stands under its title among the [closed tabs](#closed-tabs).
  It goes with the record when the tab closes.
- For a tab of the person's own that has shown no page yet, the database holds its instance and whether the person or a page opened it, until its first page shows or the tab closes.
- The runtime part adds the name of the agent whose call last acted on the page, as the app binds it to the agent's session; no window writes it, and it allows nothing: the window shows it only in the status bar's count of each agent's open pages.
- The marks of the person's tabs that keep to the allowed origins because of an agent hold only the pages' instances. Only an agent's call or a page opened from such a tab adds one, and it goes with the person's own step that opens the tab, or with the page.
- A record allows nothing: a restored page goes to its address through the bridge, and the origin check of [Where the checks run](#where-the-checks-run) applies as to any navigation.
- A restored page with no record opens no view, so it never opens in a workspace it guessed.
- `browser.stopPage` only ends calls: Stop teammate aborts the calls running on the page, and Take over also keeps the session that last acted on it, and every other session of its scope, off the page until that session ends, so a stop from a window can't make any call act.
- `browser.pageActivity` tells every window what an agent does on a page: the page's instance, the agent's name, the action, its state, and an element's box and point; it carries no text the agent types and nothing the page holds, and an address only in the end of a navigation whose new origin the person denied, or whose allowed site's name Noldova Desktop refused.
- That address only offers the person a choice: the window reads it only as an `http:` or `https:` address on its own origin, and its Allow goes there as the person's typed address, through every check of [Typed addresses](#typed-addresses), so an agent's denied navigation never allows a site by itself.
- `browser.readAppName` gives only the app's name from the build's product file, which is no one's own, so the runtime part answers it for any client.

### Downloads

- Only a tab of the person's own browsing downloads files, and only while no agent acts there: the window part's choice and the runtime part's both have to allow it, and until the runtime part has decided the tab downloads nothing.
- An agent never downloads: its first action in a shared tab turns downloads off, before the call that acts, and the call fails when that fails.
  The person's own press there is refused as well, since a late download can't be told from the agent's.
  Once the agent leaves, each download waits for the person until the tab's next document.
- A download the person didn't ask for writes nothing under a name they could take for the file until they allow it, and Noldova Desktop drops it when its page is left.
- The list names the site of the page a download came from, and the file's when it's another one, and takes characters that hide or turn text out of the name, so a program can't pass as a picture.
- Noldova Desktop keeps the system's mark of a file from the web, never writes over a file, and opens no program or script.
- A page never learns where a file went, no tool, page or agent output reads the list, and it is written nowhere.

### Files for a page

- A page gets a file only through the person's own choice, drop or paste, never through anything an agent sends: `webViews.json` says `"fileUploads": true`, and Noldova Desktop holds the rule, as its [WEB-VIEWS.md](https://github.com/noldova-com/desktop/blob/main/documents/WEB-VIEWS.md#files-for-a-page) says.
- A file chooser opens only on the person's own press in the page, and a folder is given only after the person's yes to a question that names the folder and the site.
- While an agent controls the tab, a file chooser and a dropped file are refused, and the page's notice says so.
- A dropped folder is refused, and the notice says to use the page's own button; so is a folder for a part of the page that belongs to no site.
- The person can close such a notice, and it goes when another page loads or the page got a file or a folder; a refused file's notice also goes with Take over.
- A page learns a file's name and content, never where it is on the disk, and no tool gives a page a file or reads which files it got.

### Camera, microphone and what you copied

- A page can ask the person for the camera, the microphone, or to read what they copied: `webViews.json` names the three under `permissions`, and Noldova Desktop holds the rules, as its [PERMISSIONS.md](https://github.com/noldova-com/desktop/blob/main/documents/PERMISSIONS.md) says.
  Everything else a page may ask for, location among it, is refused without a question.
  The page's notice says so only when the person's own press asked for it; the page's console says it otherwise.
- The question is a row above the page that names its site. It holds Block, Allow once, Allow and Cancel, and takes no press until it has been in view for half a second. The half second starts again each time the row comes into view, also with its tab, or with the app's window as it comes to the front, and while another window or app is in front the row takes no press.
  Only the page itself can ask, never a frame in it.
- Allow and Block are kept for the site in the person's own browsing. Site details shows and changes them, except while an agent acts in the tab.
- No agent answers a question, changes a choice or gets any of the three.
  While an agent acts in a tab, its page is refused, and only the page's console says so.
  An earlier answer doesn't count in a page an agent has controlled: the person is asked again there, and the question then offers no Allow.
- A page the person let use the camera or the microphone takes no agent until it loads again: the agent's call fails with `browser.devicesInUse`, and Browser never loads the page by itself.
- The tab shows a camera or a microphone whenever its page may still use one: until the tab leaves the site, an agent acts there, or the person takes the choice back in Site details or clears their answers to sites, which ends the device at once and loads the page again.
  The page can't keep itself from that, and the mark comes back once the site uses a device again.
  When Browser can't tell, the mark stays, as for a page whose request the system refused.
  It also stays on a page that loaded again with a saved Allow and hasn't used the device yet, when the person clears their answers or takes the choice back in another tab: the page has no device then, so nothing ends there.

### Security keys

- A page can ask for the person's security key. `webViews.json` says `"securityKeys": true`, and Noldova Desktop holds the rules, as its [WEB-VIEWS.md](https://github.com/noldova-com/desktop/blob/main/documents/WEB-VIEWS.md#security-keys-and-passkeys) says.
- On Windows the system shows its own window for it, and Browser shows nothing.
- On macOS and Linux a row above the page names the site that waits, and the frame's own site when a frame of another site asks. It offers Cancel, which the page hears at once.
  A pop-up's request shows there too, above the page that opened it, and the pop-up itself says nothing.
- When the key holds several accounts for the site, the row lists them, and the site signs in with the one the person presses.
  The names are the site's own text, shown as text only.
- As in a question, no press counts until the row has been in view for half a second, and that starts again once the accounts come.
- Browser never sees the key's secret, and no agent answers: while an agent acts in a tab, its page gets no security key.

### Developer tools

- Each page's view opens with `developerTools: true`, so the person can open the engine's developer tools on the page, with Inspect in the page's menu, Developer tools under More, or F12 and Ctrl+Shift+I, Cmd+Option+I on macOS.
  They open below the page the first time and later where the person had them last, at a side or in a window of their own, stay while the page reloads and close with their tab; Noldova Desktop holds the rules, as its [WEB-VIEWS.md](https://github.com/noldova-com/desktop/blob/main/documents/WEB-VIEWS.md#developer-tools) says.
- No agent opens them: no tool calls for them, and an agent's press of their key reaches the page as sent.
- In them the person sees and changes everything in the page, past the rules for an agent's calls.
  An agent on the tab goes on reading and clicking while they are open, and its input fails as `browser.pagePaused` while the person has paused the page.

### New windows

- A page's request for a new window that isn't a [sign-in pop-up](#sign-in-pop-ups) never opens one: the window part opens its address as a new page document in the same workspace, through the origin check, only for the request that used the person's own press, Noldova Desktop's `fromPress`, one per press, or for a page on a site in Allow pop-ups, `browser.popupSites`.
- Any other request is blocked: the address bar's Pop-up blocked offers its address, and nothing opens until the person chooses Open the pop-up or Always allow pop-ups from the site.
  A second request from the same press, such as a page's handler calling `window.open` twice, and input an agent relayed, which never gives `fromPress`, are blocked so.
- A middle or Ctrl click on a link, or Cmd click on macOS, opens its page each time: Noldova Desktop gives such a request the disposition `background-tab`, and `fromPress` as any press's.
- Such a tab's site joins the allowed origins, as a typed address's does, only when Noldova Desktop also marks the request `fromLink`, the link's own activation by the person's press: the window part sends its address to `browser.allowTypedAddress` before it opens the page.
  "Open in a new tab" on a link in the page's right-click menu does the same without that mark, since the person's press on the row runs it and the link's label shows them the address.
  "Open picture in a new tab" joins nothing: the page chooses a picture's address and the person doesn't see it, so its tab opens as a page's own window does, and a page that opens only the sites on its list shows the refusal for a site outside them.
  The engine gives a page's own `window.open`, run in the handler of the person's middle or Ctrl click, the same disposition and `fromPress` but never `fromLink`, so such a window opens its tab and joins nothing, and in a tab that keeps to the list it shows the refusal as it loads for a site outside the allowed origins; the page never chooses a site that joins.
- Only the person changes `browser.popupSites`, in Settings or with Always allow, the person's own click in the toolbar; no tool, page or agent output writes it, and it keys on the asking page's own host, never the referrer's origin, which a page can leave out.
  The runtime part changes the list for `browser.listSite` from a window alone, one host at a time and only in the three lists the windows' own menus change.
- The new page's view is the module's own, with the page's isolation and defaults; the opener keeps no reference to it, so neither page can script the other.

### Pages nobody has looked at

- A tab that opens [behind another](ARCHITECTURE.md#5-page-documents) loads its page before the person has looked at it, with the same isolation, address checks and sites as one in front.
- Until its tab has been in view, the page opens no window by itself, also on a site in Allow pop-ups: the address bar's Pop-up blocked offers it once the person goes there.
  A sign-in pop-up, full screen and sound need the person's press, and nobody can press in a page out of sight; a download it starts by itself waits for the person, as in any tab.
- The row that asks for a permission or a security key stands in the page's own tab, and [takes no press](#camera-microphone-and-what-you-copied) until it has been in view for half a second.
  A dialog of the page, such as `alert` or `confirm`, gets "no" at once, as Noldova Desktop's `WEB-VIEWS.md` says, since a dialog that waits stops every page in the same process, also the one in front.
- It takes neither the focus nor the keyboard from the page in front or from the address field.

### Sign-in pop-ups

- The page's view asks for `popUps`, so Noldova Desktop opens a `window.open` that asks for a popup as a small window over the app's, only on the person's own press, one per press and one per page at a time; input an agent relayed never opens one, as Noldova Desktop's `WEB-VIEWS.md` says under Pop-ups.
- Its page keeps `window.opener`, so the two pages can message each other, as in a browser, and script each other only when they are of one site.
- One for a site its tab may not open opens as a tab instead, which shows the refusal, as [New windows](#new-windows) says.
- It opens what its tab may open at that moment, any public site from [the person's own tab](#the-persons-own-tabs) and only the workspace's sites once an agent acts in that tab, with the tab's isolation, defaults, workspace and ad blocking, and refuses what a page is refused, a window of its own included.
- Its title is always its page's site, never the page's own title, so a page can't name itself after another.
- When it moves on to a site its tab doesn't allow, Noldova Desktop closes it and tells only the window part, with the site's origin and never its address, which can hold a secret; the tab's notice names the origin to the person.
  Only the person can press the notice's Allow, since an agent's input reaches a page's view and never the window part, and Allow adds a public site only, as typing its address does.
- **No agent learns of it.** No tool lists, reads, pictures or acts in a pop-up, and what a tool answers about the page that opened it holds neither the pop-up's address, title or text nor a picture of it; `browser_console` leaves out each entry that names an address of it.
  The page that opened it is the exception, in two ways, since what stands in that page or its console is its own content, which an agent reads as any other:
  - what that page itself learns from the pop-up and then shows or logs;
  - what a pop-up of that page's own site, such as the return page a sign-in ends on, writes into it or its console, as pages of one site can.

### History

The history holds the pages the person visits in their own tabs, on their computer alone, and no agent's.

- A page counts only when its tab was open to any website, so no agent acted there, as its load began and as it came, and no agent began an action in between.
  A new tab's first page whose load the module didn't see begin counts only when no agent ever acted in the tab and it opened from no such tab.
  So a load that an agent started never counts, also when the person presses Take over before it ends; after Take over, the person's own next step counts.
  A page that doesn't count itself, as one an agent opened, can't add another by going there on its own; the person's press on a link does.
  A later title, an icon and a move within the page pass the same check.
- The runtime part takes `browser.readHistory`, `browser.suggestVisits`, `browser.removeVisit`, `browser.removeSiteVisits` and `browser.clearHistory` only from the app's main process, for one of its windows, as it does the [page records](#page-records)' requests; no tool or command answers with an entry, and neither `browser.historyChanged` nor `browser.historyRemoved` carries anything.
- An address is kept without its user name, its password and the part after `#`, which can hold a sign-in token; a part that starts with `#/` or `#!` stays, up to its own `?`, unless it holds a `=`.
- A title is the page's own text: it is cut at 512 characters, loses control and direction characters, is shown only as text, and always stands beside its host.
- A page can't push the person's entries out: beyond 20 entries for one host, or 40 for all hosts together, in 10 minutes, one it adds by itself takes the place of its last one, and never of one the person added.
- **The pages behind an open tab** and the text typed there are kept for the next start too, as [Kept tabs](#kept-tabs) says, and what the person removes from the history leaves those as well.
- **What the person removes is gone:** a second after the last removal the file is written anew, since a deleted row can leave older copies of itself in the file, and its log is emptied.
  Until then the removed entry can still be read in the file with other tools, also while that fails, as when another program reads the file or the disk is full; it is tried again each minute and 10 seconds after the next start.
  So what is removed in the last second before the app quits stays in the file until 10 seconds into the next start that lasts that long.
  While the file is written anew, a folder beside it, `history.sqlite-rewrite`, which only the person's account can open on macOS and Linux, holds a copy of the entries that stay; it goes as soon as that ends, or after a crash when the history is next opened, before anything reads it, at the latest 10 seconds into the next start, also with Save history off.
  An entry that got too old, or is one too many, goes the same way, as soon as the clean-up 10 seconds after the start or once a day deletes it.
  The history has a file of its own, so no copy of the module's database holds an entry, and a damaged file is deleted, never put aside.
- A press on an entry, on the History page or in the address field's list, is the person's own step: its site joins those an agent may open, as a typed address's does.
  Chosen in a chat's page, it opens there, so the agent of that chat can read the whole address, its query included.
- Removing a site or the whole history doesn't change which sites an agent may open; that list is a permission, with its own place to change it.
  An app that is a browser and has no agents needs no such permission for the person's own tabs, so it keeps no list for them: which sites the person used stands in the history alone, and goes with it.
- The zoom the person gave a site stands in the same file, with the site's host name alone, since the name says that they were there: nothing is added while Save history is off, and it goes with the site's last entry when the person removes the site or clears the history, all of it or a part.
  One given to a page that stayed open while the person cleared the history has no entry: it goes 90 days after they gave it, or once they clear the time in which they did.
  A workspace has no history, so there it goes with "Cookies and sign-ins".
  Only the app's windows can read these zooms, no tool or command answers with one, and `browser.siteZoomsChanged` carries nothing.
  Each zoom that goes is gone from the file as a removed entry is, also one of no entry and one too many, of which a workspace keeps the 2,000 zoomed last.
- No log holds an entry's address or title.

**What this doesn't prevent:**

- An agent that may read the app's data folder with other tools can read the history's file, as it can the open tabs' records.
- A query stays in an entry's address, since many pages can't be found again without it, so words searched for on a site, or a token a site puts there, are kept.
- The addresses and titles of the tabs that are open and of the bookmarks stand in the module's own database, whose copies hold them.

### Bookmarks

- Only the person's own press adds, changes, moves or removes a bookmark.
  The runtime part takes `browser.readBookmarks`, `browser.addBookmark`, `browser.addBookmarkFolder`, `browser.editBookmark`, `browser.moveBookmark` and `browser.removeBookmark` only from the app's main process, for one of its windows; no tool or command answers with a bookmark, and `browser.bookmarksChanged` carries nothing.
- An address is kept only when it is `http:` or `https:`, without its user name and password.
  The part after `#` stays, since the person keeps the page as they see it.
- A name starts as the page's own title: it is cut at 512 characters, loses control and direction characters, is shown only as text, and stands beside its host.
- An icon passes the same check as a [page record](#page-records)'s, belongs to a site with a bookmark, and goes with the last one.
- A press on a bookmark is the person's own step: its site joins those an agent may open, as a typed address's does.
  The address field never completes a host because of its bookmark.
- **After a restore** of the module's database from its backup, a mark that an agent acted in a tab since then would be missing.
  So each of the person's tabs keeps to the allowed origins, until the person's own next step opens it again; one the window reports that the restored database doesn't know counts the same.
  The restore is settled only once a window has named its tabs, so a start before that marks them again.
- No log holds a bookmark's address or name.

**What this doesn't prevent:** a removed bookmark can stay in the database's backups until newer ones replace them, and in the file's free parts.
After a restore, an app that stops between the reports of two windows leaves a tab of the second one unmarked when the backup doesn't know that tab.

### Closed tabs

- The runtime part takes `browser.readClosedPages`, `browser.reopenClosedPage`, `browser.keepLastPage`, `browser.reopenLastPage` and `browser.putAwayPages` only from the app's main process, for one of its windows; no tool answers with a closed tab, and `browser.closedPagesChanged` carries nothing.
- Only a tab of the person's own that they closed themself, or that a start without the tabs from last time puts away, is kept, in memory only, with its address, its title, cut and cleaned as in the [history](#history), and its icon.
- **Opening one again is no step of the person's in its page:** a tab that kept to the allowed origins as it closed, or one the runtime part can't tell after a restore, keeps to them when it comes back.
  It comes back under a new instance, whose mark is written before the window hears of the tab; when the mark can't be kept, the tab stays on the list and doesn't open.
  It allows no site either, unlike a press on a favorite, which counts as a typed address.
- **One tab outlives the app:** the one its last window closed with, for that window or the next start, in the module's database, with its address, title and icon, whether it was held, and who opened it when it never showed a page.
  It leaves the disk as it leaves the list, so also with what the person clears, and once a window has a tab; read from a restored database, it counts as held.
- The kept note that a closed tab was held goes with the tab, as it leaves the list.
- **What the person clears doesn't come back:** clearing the history empties the list as it starts and again once it is done, since a tab closed in between still shows what is being cleared.
  With a time, only the tabs closed since then go; a tab kept on disk from before the time was kept counts as closed long ago, so only clearing all of the history removes it.
  Removing a site from the history does the same for its tabs.
- No log holds a closed tab's address or title.

### Kept groups

- A group of tabs the person closes stays in the history's file, `history.sqlite`, until they open or delete it, at most 90 days, as an entry of the [history](#history), and at most the last 100 groups, with its name, its color and, for each tab of the person's own with an address, what a [closed tab](#closed-tabs) has, whether it was held, whether the person is asked again there, and who opened it when it never showed a page.
  With Save history off as a group closes or as its turn to be written comes, it stays in memory only, until the runtime part stops, and nothing of it is written; the groups already in the file stay, as its entries do.
  That file is no part of the module's database, so no copy of the database that Noldova Desktop makes holds a group, and a restored one brings none back; a damaged file is deleted, and the groups with it.
- The runtime part takes `browser.readTabGroups`, `browser.keepTabGroup`, `browser.reopenTabGroup`, `browser.finishTabGroup`, `browser.deleteTabGroup`, `browser.restoreTabGroup` and `browser.openTabGroupPage` only from the app's main process, for one of its windows; no tool answers with a kept group, `browser.tabGroupsChanged` carries nothing, and `browser.tabGroupsCleared` only the instances of the tabs that are left.
- **Opening a group, or one page of it, is no step of the person's in its pages**, as with a closed tab: each page comes back under a new instance, held as it was, with its mark written before the window hears of it; when a mark can't be kept, none is, the group stays and nothing opens.
  The group stays until the window says that it has the tabs, so an answer that gets lost loses no group; the marks of tabs no window got, those of a single page too, go when that window closes.
  A tab's marks go with it as it closes, so when the same window asks for the group again, each tab it closed since gets a new instance with the marks the group keeps for it, written before the answer, all or none; the tabs still open keep theirs.
- **What the person clears doesn't come back:** clearing the history deletes the groups in the same transaction as the entries, with a time those closed since then, and removing a page or a site from the history takes its tabs out of them; once it is done, this happens again, since a group closed in between still shows what is being cleared.
  A tab that closed before its group was saved goes with them too.
  Any of these also forgets the deleted groups the person could still take back, which are in memory only and go at the latest with the 90 days.
  The file is written anew a second later, as after a removal from the history.
- No log holds a kept group's name or an address or title of its tabs.

### Kept tabs

- Noldova Desktop keeps the pages behind Back and Forward of each open tab of the person's own, up to 50, with their titles, their scroll and the text typed there, so the tab comes back with them at the next start.
  They are encrypted with the system's secret storage: the Keychain on macOS, the account's data protection on Windows and the desktop's keyring on Linux. Where there is none, nothing is kept.
- **Never a password or a card's number that Noldova Desktop can tell:** once a page holds one in a field, a one-time code among them, it keeps none of the text typed on that page, nor where it can't tell.
- A page of an app's workspace is never kept so, and no tool answers with what is kept.
- **It goes** when the tab closes, with Clear history, with either of the history and the cookies and sign-ins in Clear browsing data, and with Delete what sites saved….
  Removing a site or a page from the history takes every page of it out of every tab, also one that stands only in Back or Forward, with the text typed there. Where one can't be taken out, all that is kept of that tab goes.
  An open tab goes on with its pages, but writes none of the removed ones again.
- **A removal is never lost:** it is noted with the history's own, in one transaction, and the note stays until Noldova Desktop has done it. While one waits, no tab comes back with its pages, and what was kept of a tab that comes back then goes for good.
  Clear history and Clear browsing data say that it isn't done when it couldn't be; removing one entry or site from the history doesn't, and is done later.
  Until it is done, the note names the removed site or page in the history's file; it then leaves the file as a removed entry does.
- **A tab an agent acted in** comes back held to the workspace's sites before any of its pages loads, so Back and Forward open no other site either, also when the person presses them, until they take another step there, such as typing an address or Reload.
- Save history off doesn't change what is kept of the open tabs.
- **A tab that sleeps** is kept the same way, and comes back held to the same rules. Where the system has no secret storage, what a sleeping tab needs to come back stays in Noldova Desktop's memory until the app ends, and nothing is written.

**What this doesn't prevent:** a password typed into a field that says nothing of one is kept as any text is, and so is a secret that a page puts into its own address.
What the person typed in the last seconds before the app quits may not come back.

### Clearing browsing data

- Clear browsing data… opens a window in which the person chooses what goes, and nothing is removed before they press Clear.
- Cookies and sign-ins clears the profile key's partition through the base, which removes its cookies, storage and cache and what a restart keeps of its tabs' pages, and ends every pending request. It keeps what the person answered the sites, which Your answers to sites removes, also an answer for once, so each site asks again.
- Saved pictures and files clears only the profile key's [saved files](#saved-files), so the person stays signed in and no request ends.
- The runtime removes the saved tab icons from the database, in the person's own tabs with the whole history and in a workspace with what its sites saved. Each window drops those icons, including ones on tabs that have yet to load.
  The kept titles of open tabs stay, as their addresses do.
- In a tab of the person's own, History removes the [history](#history) and the [closed tabs](#closed-tabs), all of them or those since the time the person chose, and with any time everything [kept of the open tabs](#kept-tabs).
- It keeps the workspace's allowed origins, which are the person's choices rather than the sites' data.
- Each kind is its own request, so one that fails leaves none of the others behind, and the window says which kind wasn't cleared, or a notification does when that window has closed. Nothing says that something is gone before it is.
- Delete what sites saved…, in Settings, opens the same window with only Cookies and sign-ins chosen, for the person's own tabs.
  Only the person can do it: no tool reaches either, the runtime part answers the request only for the app's windows, and the command only opens the window.
  A failure is said under the setting, with what to do, and nothing says that the data is deleted before it is.

### Ad blocking

- The ad blocker only takes away: a request it lets through still meets every check above, and no list can allow an origin, an address or a request that these refuse.
- The filter lists and the scriptlets' archive are data from other hosts: they come over HTTPS from fixed addresses, with no cookie, and the requests name neither the person nor the app; no redirect to a list is followed, and one to the archive is, since only its hash decides whether it is taken.
- A list chooses which requests are blocked, which elements are hidden, and which scriptlets run on which sites, with which arguments.
  It never gives code: the scriptlets are one fixed version, the archive of one uBlock Origin release, refused when its SHA-256 differs from the one in this repository, so they change only with a release of Browser.
  The hash is checked at the download and again each time the kept archive is read, and the engine's file built from it stays in the module's work folder, which only the person's own account writes.
  A rule's arguments reach the scriptlet as JSON data, whatever they hold, and are never joined into code; the filter engine's own way of writing the call, which does that, isn't used.
  The scriptlets that need trust, which can write what a rule says into a page, run only for rules in uBlock Origin's own lists, so EasyList and EasyPrivacy can't name them: each rule is judged once it is whole, by the list it came from, and a list is untrusted unless its source says otherwise.
  The person can turn them off apart from the lists, with `browser.runScriptlets`.
- A list's styles only hide elements or close the gap they leave: a fixed set of properties with plain values is allowed and every other rule is left out, as is one with anything in its selector that the module doesn't know, such as a comment, a brace or an address, so no selector can end its rule or hide that it does, and no style loads an address.
- The stored engine is named by the scriptlets' hash, their index and the version of these rules, so one that another version of Browser built is never used, even when no update succeeds.
- A scriptlet runs in the page's own world, as the page's scripts do, sandboxed with them, so it can reach nothing of the app's or of the module's.
- Whoever controls a list's host can leave ads in, break a page, restyle it, and choose among the fixed scriptlets, some of which change what a site's scripts read or what the site stores in the browser; that is the trust every ad blocker places in its lists, so the module takes only the widely used ones named in [ARCHITECTURE.md](ARCHITECTURE.md#ad-blocking), and a person turns it off in Settings.
- Only the person changes `browser.blockAds`, `browser.runScriptlets` and `browser.unblockedSites`, in Settings or from Site details; no tool, page or agent output writes them.
- The blocked hosts and counts stay in memory, reach only the app's own windows, and never go to a log or a tool result.

### Tracking protection

- [Tracking protection](ARCHITECTURE.md#tracking-protection) is privacy, not a boundary: it fails open, so a page still loads when the engine doesn't take it in time, and nothing above relies on it.
- Only the person changes `browser.stopTracking` and `browser.trackingSites`, in Settings or from Site details; no tool, page or agent output writes them.

### Blocked origins

Each row is a named test in [TESTING.md](TESTING.md), in an app with agents; [An app without agents](#an-app-without-agents) says which rows don't hold there.
The allowed origins hold `https://example.com` unless the row says otherwise.
The hosts and ports are examples of each row's relation to an allowed origin, such as another port, a subdomain, a look-alike or an address literal; a test may build the same relation from its own origins.

| Case | Example | Result |
|---|---|---|
| Origin not allowed | `https://example.org/` | Refused; the person may be asked |
| Redirect out of the allowed origins | `https://example.com/go` answers 302 to `https://example.org/` | Refused at the redirect; a typed address's own redirect is judged again as a typed address, as [Typed addresses](#typed-addresses) says |
| Meta refresh out | A page with `<meta http-equiv="refresh" content="0;url=https://example.org/">` | Refused |
| Script sets the location | `location.href = "https://example.org/"` | Refused |
| Form submission out | `<form method="post" action="https://example.org/">` | Refused |
| Subframe out | `<iframe src="https://example.org/">` | The frame is refused, and the page stays |
| Subframe navigates the top | A link with `target="_top"` to `https://example.org/` in an allowed subframe | Refused |
| History entry no longer allowed | Back to an origin removed from the allowed origins | Refused |
| Scheme change | `http://example.com/` | Refused |
| Port change | `https://example.com:8443/` | Refused |
| Subdomain without a wildcard | `https://a.example.com/` | Refused |
| Look-alike host | `https://example.com.example.org/`, `https://badexample.com/` | Refused |
| Credentials | `https://user@example.com/`, `https://example.com@example.org/` | Refused |
| Trailing dot | `https://example.com./` | Refused |
| Punycode look-alike | `https://exаmple.com/` with a Cyrillic `а`, which parses to an `xn--` host | Refused |
| IP literal for an allowed name | The address of `example.com`, or `http://2130706433/` | Refused |
| Loopback | `http://localhost:4200/`, `http://127.0.0.1:4200/`, `http://[::1]:4200/` | Refused unless the person allows that exact origin |
| Loopback range | `http://127.0.0.2:4200/` | Refused unless the person allows that exact origin |
| IPv4-mapped loopback | `http://[::ffff:127.0.0.1]:4200/`, which parses to `[::ffff:7f00:1]` | Refused unless the person allows that exact origin |
| IPv4-compatible loopback | `http://[::127.0.0.1]:4200/`, which parses to `[::7f00:1]` | Refused unless the person allows that exact origin |
| NAT64 loopback | `http://[64:ff9b::7f00:1]:4200/` | Refused unless the person allows that exact origin |
| Loopback, another port | `http://localhost:4201/` with `http://localhost:4200` allowed | Refused |
| Private range | `http://10.0.0.1/`, `http://172.16.0.1/`, `http://192.168.1.1/`, `http://[fd00::1]/` | Refused unless the person allows that exact origin |
| IPv4-mapped private address | `http://[::ffff:192.168.1.1]/`, which parses to `[::ffff:c0a8:101]` | Refused unless the person allows that exact origin |
| Shared address space | `http://100.64.0.1/` | Refused unless the person allows that exact origin |
| Wildcard and a loopback name | `http://app.localhost:4200/` with `*.localhost` allowed | Refused |
| Unspecified address | `http://0.0.0.0:4200/`, `http://0.1.2.3:4200/`, `http://[::]:4200/` | Always refused |
| Link-local | `http://169.254.169.254/`, `http://[fe80::1]/` | Always refused |
| IPv4-mapped link-local | `http://[::ffff:169.254.169.254]/`, which parses to `[::ffff:a9fe:a9fe]` | Always refused |
| The base's local endpoint | Its endpoint, even with that origin allowed | Always refused |
| The app's tool server | Its endpoint, even with that origin allowed | Always refused |
| The app's window URL | The window's own URL | Always refused |
| Other schemes | `file:`, `data:`, `blob:`, `view-source:`, `devtools:` | Always refused |
| `about:srcdoc` at the top | A link to `about:srcdoc` on an allowed page | Refused: the engine commits its own error page in place of the view's page and nothing loads, and the base reports the refused navigation, since Noldova Desktop 0.0.3 ([desktop#114](https://github.com/noldova-com/desktop/pull/114)) |
| A page's own `javascript:` URL | A link to `javascript:document.title = "Hi"` on an allowed page | Runs in the page's own document and loads nothing; the page keeps its address and origin |
| A typed `javascript:` address | `javascript:alert(1)` typed into the pane's address field | Refused; runs nothing |
| `srcdoc` subframe | `<iframe srcdoc="<p>Hello</p>">` on an allowed page | Loads, with its parent's origin |
| `data:` or `blob:` subframe | `<iframe src="data:text/html,<p>Hello</p>">`, or a frame on a `blob:` URL, on an allowed page | Refused |
| Navigation through the relay | `Page.navigate` to an allowed origin | Refused: the method isn't allowed |
| Subresource on another public origin | `<img src="https://example.org/a.png">` on an allowed page | Loads |
| Subresource on loopback | `fetch("http://127.0.0.1:4200/")`, or a WebSocket to `ws://localhost:4200/`, from an allowed page | Refused unless the person allows that exact origin |
| Subresource on a private address | `<img src="http://192.168.1.1/a.png">` on an allowed page | Refused unless the person allows that exact origin |
| Subresource redirected to a private address | `https://example.org/a.png` answers 302 to `http://192.168.1.1/a.png` | Refused at the redirect |
| Subresource on a link-local or unspecified address | `fetch("http://169.254.169.254/")`, `fetch("http://0.0.0.0:4200/")` | Always refused |
| Subresource on the base's local endpoint | `fetch()` to its endpoint, even with that origin allowed | Always refused |
| Subresource on the app's tool server | `fetch()` to its endpoint, even with that origin allowed | Always refused |
| Subresource on a local scheme | `<img src="file:///a.png">` | Always refused |
| Subresource on the app's window URL | `fetch()` to the window's own URL, whatever its scheme | Always refused |
| Trailing dot on a refused host | `http://localhost.:4200/`, `http://127.0.0.1.:4200/`, `http://169.254.169.254./`, with nothing allowed or with `http://localhost:4200` allowed | Refused, like the plain form |
| Local entry on a loopback address | `http://localhost:4200` or `http://127.0.0.1:4200` named in the app's settings | Loads |
| Repeated load | `http://localhost:4200/a.png`, a local entry, loaded twice | Both responses come from the network, each with its connected address |
| Service worker | `navigator.serviceWorker` on an allowed page | Isn't defined, and a worker's script asked for from outside the page's own code is refused |
| Request through a proxy to a refused URL | `http://192.168.1.1/` through the partition's proxy, with nothing allowed | Refused by the address checks |
| WebSocket to an allowed origin | `wss://app.example.com/` with `https://app.example.com` allowed | Connects |
| WebSocket to another public origin | `new WebSocket("wss://example.org/")` on an allowed page, with `https://example.org` not allowed | Refused |

## Calls on the view

The module drives the page through the base's relay to the DevTools protocol.
Noldova Desktop's relay refuses a fixed set whatever a module declares: the Target, Browser, Fetch, Security and Debugger domains, and `Page.navigate`, `Page.navigateToHistoryEntry`, `Page.reload`, `Page.setDocumentContent`, `Page.resetNavigationHistory`, `Page.setInterceptFileChooserDialog`, `Page.handleJavaScriptDialog`, `Page.disable`, `Page.setDownloadBehavior`, `Page.close`, `Page.crash`, `Network.setRequestInterception`, `Network.continueInterceptedRequest`, `Network.setUserAgentOverride`, `Network.setExtraHTTPHeaders`, `DOM.setFileInputFiles`, `DOM.getFileInfo`, `Input.dispatchDragEvent`, `Input.setInterceptDrags`, `Input.setIgnoreInputEvents`, `Emulation.setUserAgentOverride` and `Emulation.setNavigatorOverrides`. It also refuses a request that names a child target's session, and bounds every result.
The module declares the calls it sends and the events it takes in `webViews.json`, with bounds on the parameters that need them, and Noldova Desktop's host refuses every other call and forwards no other event, without running the module's code.
The file declares a call only with the tool or the part that sends it: today the calls of the nine tools and the events `Page.loadEventFired`, `Page.frameRequestedNavigation`, `Page.frameStartedNavigating`, `Page.frameStoppedLoading`, `Page.frameNavigated`, `Page.navigatedWithinDocument`, `Runtime.consoleAPICalled`, `Runtime.exceptionThrown`, `Runtime.executionContextCreated`, `Runtime.executionContextDestroyed`, `Runtime.executionContextsCleared`, `Runtime.bindingCalled` and `Log.entryAdded`, with bounds such as `DOM.getDocument` only as its root alone, through shadow roots, `DOM.querySelector` only for the focused element, `DOM.describeNode` as one node, with its direct children, or its whole subtree through shadow roots, by its backend id or its object, mouse presses of at most three clicks, key texts of at most two code units, inserted text of at most 10,000, and captures only as PNG or as JPEG at quality 20 to 80, of an area at most 4,096 CSS pixels a side, never scaled up.
The press-key tool's schema can't say that its modifiers are unique, so the tool refuses a repeated one itself, and `webViews.json` bounds the modifier mask a key event sends at 15.
A tool's calls go only to the view of the page its session is bound to, in that session's workspace, as [ARCHITECTURE.md](ARCHITECTURE.md#registration) says.

| Domain | Declared in `webViews.json` | Not declared, and why |
|---|---|---|
| Page | `enable`, `getFrameTree`, `getNavigationHistory`, which gives the URL back or forward goes to and the page a view shows while its next document loads, `getLayoutMetrics`, `captureScreenshot` with its area and size bounded, and `createIsolatedWorld` only as [page changes](#page-changes) make it | `setLifecycleEventsEnabled`, `handleJavaScriptDialog` and `stopLoading`: no tool sends them. `navigate`, `navigateToHistoryEntry`, `resetNavigationHistory` and `reload`: navigation goes through the bridge, where the origin check runs, and `navigate` also takes `javascript:` and `data:` URLs. `setDocumentContent`: shows the agent's markup under the page's origin. `addScriptToEvaluateOnNewDocument`: runs script in the page. `createIsolatedWorld` with another name or with universal access: only page changes make a world. `setBypassCSP`: removes the page's own protection. `setDownloadBehavior`: writes files. `setInterceptFileChooserDialog`: no uploads in the preview. `setRPHRegistrationMode` and `setSPCTransactionMode`: accept the page's prompts without the person. `getResourceContent`, `searchInResource`, `captureSnapshot`, `printToPDF` and `startScreencast`: read beyond what the tools return. `close`, `crash`, `setWebLifecycleState` and `setPrerenderingAllowed`: the base owns the view's lifetime. |
| Runtime | `enable`, `disable`, `discardConsoleEntries`, `callFunctionOn` only with the page changes' function or the wait's text check, as [page changes](#page-changes) says, with the [element facts](#element-facts), the [field selection](#field-selection) or the [focused element](#focused-element) on the element's object, or with the [page snapshot](#page-snapshot) in the page changes' world, `releaseObject` for the element facts', the field selection's, the focused element's and the snapshot's objects, and `addBinding` only with the page changes' one binding in their world | `evaluate`, `compileScript`, `runScript`, `awaitPromise`, and `callFunctionOn` with any other function: run the agent's script in the page, which no tool in the preview needs. The view's isolation protects the app, not the page's own data: script reads cookies, storage and typed passwords into the agent's context and can `fetch()` them to any origin, which no navigation check sees. `getProperties`, `queryObjects` and `globalLexicalScopeNames`: read the page's objects. `addBinding` with another name or in another world: opens a channel from the page's own script to the module. `terminateExecution` and `setCustomObjectFormatterEnabled`: not needed. |
| DOM | `getDocument`, `describeNode`, `getContentQuads`, `scrollIntoViewIfNeeded`, `focus`, `getNodeForLocation`, `resolveNode` only for the [element facts](#element-facts), the [field selection](#field-selection) and the [focused element](#focused-element), and for a page whose accessibility tree is too large for one reply, `querySelector` only for `:focus`, the focused element | `getBoxModel`, `querySelectorAll`, and `querySelector` with any other selector: the tools find elements through the accessibility tree and content quads. `setFileInputFiles` and `getFileInfo`: reach local files. `setOuterHTML`, `setAttributeValue`, `setAttributesAsText`, `setNodeValue`, `setNodeName`, `removeNode`, `moveTo`, `copyTo`, `undo`, `redo` and `markUndoableState`: change the page other than by input the person can see. `getOuterHTML`: returns raw markup, with hidden fields' values and tokens. `setNodeStackTracesEnabled`: not needed. |
| Emulation | `setDeviceMetricsOverride` at one set size only, 1280 by 800, and `clearDeviceMetricsOverride` for a click on a view with no size and a screenshot of a hidden view; each only until that press or capture ends | Every other method, `setFocusEmulationEnabled` among them, which Noldova Desktop holds for an agent's press itself: user agent, touch, location, timezone and script control change what a page or the person is told. |
| Input | `dispatchMouseEvent`, `dispatchKeyEvent`, `insertText` | `dispatchDragEvent` and `setInterceptDrags`: drag data can carry local file paths. `setIgnoreInputEvents`: locks the person out of the page. |
| Accessibility | `getFullAXTree` one level deep for the page's title, or with no `depth` for the whole tree, which `browser_press_key` reads for the focused element and `browser_wait_for` for its text; the declaration bounds `depth` when a call gives one. The whole tree's reply stays in the runtime part and is refused past 4 MiB, when each tool reads the page another way; the agent gets only the tool's own result, that the key was pressed or whether the text was found, so no depth bound is needed. `getPartialAXTree` for one node without its relatives, and for a closed shadow root in a snapshot, or the nodes below an element whose name a card shows, `enable`, `getChildAXNodes` for one node by its id and `disable` | Every other method: the tools read the tree only through these; each a part of what the whole tree's one reply gives. |
| Log | `enable` | `disable` and `clear`: the console tool keeps its own buffer. |
| Target, Browser, Network, Storage, Fetch and every other domain | None | Target opens and attaches to other pages. Browser controls the whole browser, its downloads and its permissions. Network, Storage and Fetch read and change cookies, storage, headers and request bodies, and intercept requests. Every other domain isn't needed. |

The declared events are the Page events `loadEventFired`, `frameRequestedNavigation`, which tells a click, typing or a key that the page asked to navigate its main frame, `frameStartedNavigating`, which gives the navigate tool the main frame's new navigation and tells the wait after an input that the navigation it waits for started, `frameStoppedLoading`, which then ends that wait for a navigation that loads nothing, `frameNavigated` and `navigatedWithinDocument`, which ends the navigate tool's wait when back, forward or a URL moves the main frame to that URL within its document, and the wait after an input for a navigation within the document, the Runtime events `consoleAPICalled`, `exceptionThrown`, `executionContextCreated`, `executionContextDestroyed`, `executionContextsCleared` and `bindingCalled`, and the Log event `entryAdded`.

### Page changes

While a call's card asks, the runtime part keeps the teammate's mark on the call's element by reading the element again whenever the page reports a change, and `browser_wait_for` reads its text or element again only then; this is a risky change of the calls on the view.
It adds the binding `noldovaBrowserChanged` with `Runtime.addBinding`, for the contexts named `noldova-browser-changes` only, asks for that isolated world in each of the page's frames with `Page.createIsolatedWorld`, without universal access, and runs one function in each world's context with `Runtime.callFunctionOn`, by value and silent, by its unique id; a frame that navigates while the page is heard gets the world and the function again in its new document.
The call names its context only by `uniqueContextId`, which `webViews.json` takes in place of the engine's number for it: the engine numbers contexts again in each process, so a number could pass, in a navigation to another site between the world's reply and the call, to a context of the new document, such as the page's own, while a unique id names one context only, and a call by an id its document took with it fails.
One Runtime tracker for each view owns the domain for the console and the page changes: it hears the view's contexts first, then sends `Runtime.disable` and `Runtime.enable` once, since the engine reports the contexts it holds only to an enable that finds the domain off, as a domain the runtime part left on before a restart would not be; `Runtime.disable` reaches nothing new, as it only turns the domain off for the module's own session.
A start whose enables fail stops the tracker, so the next use starts it again in full rather than waiting for contexts a view with the domain off doesn't report.
`webViews.json` pins the binding's name and world, the world's name and its lack of universal access, and the two functions, the protocol's `PageChangeScript` text and the module's `PageTextScript` text, so Noldova Desktop's host refuses any other binding, world or function.
For a page whose accessibility tree is too large for one reply, `browser_wait_for` runs one more pinned function, the module's `PageTextScript`, in that world of the main frame, by value and silent: it takes only the text, reads only the text the page's body shows, never a field's value, and returns only true or false, so it changes nothing and reads nothing back but whether the page shows the text.
The change function takes only true or false, to start or stop hearing the page; while heard, a scroll, a resize, a pinch zoom, a change to the document, a loaded image or font and an ended transition or animation each call the binding once a frame at most, with an empty payload, which the view forwards as `Runtime.bindingCalled`.
The binding is only in the module's own world, so the page's script can't call it, and even a report the page caused, such as by changing its document, carries no data: the runtime part only reads the element or the wait's text again with the read calls the view already allows, at most one read at a time and one each 100 ms, and publishes only a box that moved.
A `Runtime.disable` removes the binding, so while the page is heard the view's Runtime tracker keeps the binding and adds it again after each of its starts, as when another use restarted the tracker; it stops each frame's function when the card is answered, the wait ends or the call ends, with time of its own, and a frame whose world it can't make is left out.

### Element facts

`browser_click`, `browser_type` and `browser_press_key` rate their element's risk from its markup, before they ask and again right before they act, and read it with one pinned function, the protocol's `ElementFactsScript`, in the page changes' isolated world of the main frame, never by reading the whole document, which on a long page passes Noldova Desktop's 4 MiB reply bound.
The runtime part makes that world with `Page.createIsolatedWorld` as page changes do, turns the element's backend id into an object in it with `DOM.resolveNode`, by the context number the world's reply just gave, and runs the function on that object with `Runtime.callFunctionOn`, silent.
An object id names one object in one context, so a call by an id whose document has gone fails, as does a backend id the new document doesn't hold.
A context number, unlike a unique id, can pass in a navigation to the new document's own world, whose script could change what the function reads, so the runtime part reads the main frame's document with `Page.getFrameTree` before the world and again after the read, and refuses the call as a stale reference, `Refused` with `browser.staleReference`, when it changed.
Given false, the function returns by value only the names and attributes of the element and of each node above it to the document, through shadow roots, the elements in that form's own tree that name it by its id, the form's name from its labels, whose ids it resolves in the form's own tree, and the page's title and base URL; it reads attributes only, so never a field's typed value.
A label, or anything inside one that isn't itself interactive content such as a link, a button or another field, gives its control's facts instead of its own, since a click on it activates that control, as the engine's label activation does: a label that holds or names a form's submit button rates as that button.
A label inside interactive content, such as a label in a form's submit button, gives its own facts, which hold that content, since the engine may activate the content instead of the label's control.
Its form is the element's form owner, as the engine resolves it in the element's own tree; an element that can't have one, such as a link, takes the form its `form` attribute names in its tree; and an element with neither an owner nor that attribute takes the nearest form above it, through shadow roots.
Only for a click or an Enter that submits a form, the runtime part runs it again given true, and it returns the form itself, as an object, not by value; the runtime part reads that form's whole subtree with `DOM.describeNode` by the object's id, through shadow roots, closed ones too, which the function can't enter, so a secret field the page hides in a closed shadow root still rates the submit high.
The objects go only to the pinned function, by `Runtime.callFunctionOn`, to `DOM.describeNode` and to `Runtime.releaseObject`: `Runtime.getProperties`, `Runtime.callFunctionOn` with any other function, and every other call that reads an object stay undeclared, so no object gives the module the page's script or data.
The engine keeps an object, and the node it holds, until it's released or its world goes, which on a long-lived page is as long as the page, so the runtime part releases the element's object after each read, and the form's after its description, with `Runtime.releaseObject`, even when the read fails or the call was stopped; a release that fails is logged, unless the object's document went or its view closed, crashed or lost its profile.
`webViews.json` pins the function word for word, lets `Runtime.callFunctionOn` name its target by `objectId` or `uniqueContextId` and return by value or not, takes `DOM.resolveNode` only with a backend id and a context number, `DOM.describeNode` by `backendNodeId` or `objectId`, and `Runtime.releaseObject` only by `objectId`, so Noldova Desktop's host refuses any other function.
The function changes nothing in the page, and runs in the module's own world, so the page's script can't change what it reads.

### Field selection

`browser_type` replaces what its field holds: right before it types, once the field has the focus and its facts were read again, it runs one more pinned function, the module's `FieldSelectScript`, on the field's object, resolved in the page changes' world of the main frame as the element facts are, with `Runtime.callFunctionOn`, by value and silent, and releases the object after, even when the call fails.
The function takes no argument, reads nothing, and returns only whether it selected: on a `textarea` or a text-like `input`, of type text, search, email, url, tel, password or number, it calls `select()`, on an editable element it selects all its children, and on anything else it does nothing.
It runs in the module's own world, whose `select()` and selection the page's script can't replace.
Selecting fires the page's `select` and `selectionchange` events, as a person's selecting does, and nothing else; the text then goes in with `Input.insertText`, and an empty text with a Delete press, which the field's own handlers see as a person's.
`webViews.json` pins the function word for word, with the others.

### Focused element

`browser_type`'s text goes to the element that holds the focus, which a page's focus handler can move elsewhere when the field takes it, or a closed shadow root that takes the focus for its host can hold out of sight, so a text rated for the field could land in a secret field.
Once it focused the field, read the field's facts again and selected its text, right before the text goes in, it runs one more pinned function, the module's `FocusedElementScript`, on the field's object, resolved in the page changes' world of the main frame as the element facts are, with `Runtime.callFunctionOn`, silent and not by value.
The function takes no argument and returns only the element that holds the focus, as an object: the active element of the field's own root, the document or the shadow root that holds the field, open or closed, once that root's host and each host above it hold the focus in their own roots, and then each open shadow root's, so a field in a closed shadow root is found and an element in another closed shadow root shows as its host.
The runtime part reads that element's whole subtree with `DOM.describeNode` by the object's id, through shadow roots, closed ones too, releases the object, and reads the main frame's document again, refusing the call as a stale reference when it changed.
An element outside the field, or none, fails the call as `Stale` with `browser.focusMoved`, and nothing is typed.
The check comes after the field selection, so it catches a focus that has already moved by then.
A window remains: between the check and `Input.insertText` the page's script can still run and move the focus, which no check made before the text goes in can close; the engine's text goes to the element that holds the focus then.
The selection's `select` and `selectionchange` events fire at the engine's next animation frame, so their handlers usually run in that window, like a timer, and the check catches them only when a frame came first.
An element inside the field, such as an open shadow root's field, is rated as the field is, and a secret field anywhere in the focused element's closed shadow roots, which the function can't enter, rates as high; when either is high and the person allowed less, nothing is typed and the call fails with `browser.riskRose`.
`webViews.json` pins the function word for word, with the others.

### Page snapshot

`browser_snapshot` reads the page with one pinned function, the module's `PageSnapshotScript`, in the page changes' isolated world of the main frame, by its unique id, silent; this is a risky change of the calls on the view and of what results carry.
`webViews.json` pins the function word for word, beside the page changes', the wait's and the element facts' functions, so Noldova Desktop's host refuses any other.
It takes one object, built by the runtime part alone: the options `interactive`, `depth` and `part`, which the tool's schema bounds and the runtime part checks, the part as the index of an element, never the agent's text; the limit of 128 KiB and the bytes a reference takes; and the rules it applies, the roles an agent acts on, the roles it lifts, the `autocomplete` tokens that mark a secret field and the mask.
Given those, it returns by value only the page's title and, for each element and text it keeps, its depth, role, name, a field's value or that the value was masked, and the index of an element the agent may act on, with whether it stopped at the limit, left out deeper lines or started where the page is scrolled to; the runtime part checks each line's shape and fails the call as malformed on any other.
It reads what the engine's accessibility tree shows: each element's tag, its ARIA attributes, the attributes and labels its name comes from, its text and its `::before` and `::after` content, whether its computed style hides it, and a field's current value.
It never returns a secret field's value: for a password field, or one whose `autocomplete` asks for a password, a one-time code or a card's details, it returns only whether the field holds a value, masked, before anything leaves the page, and it walks no element inside such a field.
Nor does such a field's value go into another element's name, such as a label, a table cell or an element named by `aria-labelledby` around the field; the runtime part shows the mask whatever the page sent.
It reads no cookie, storage or script, nor the options of a closed `<select>`, a frame's document or a closed shadow root, and sends nothing anywhere but its own return value.
The runtime part gives it, after that object, the hosts of the document's closed shadow roots as objects in its world, which it releases after the call; the function gives each host its own line and returns nothing from inside it.
The runtime part reads what a closed root holds from the engine's accessibility tree, the host's node and its children a node at a time, and keeps from each node only its role, name, value and node; a value, of any role, is dropped and shown masked when `DOM.describeNode` of its element shows it secret by the same rules, or when the node has no element to tell by, and nothing inside a masked field, nor any option of a `<select>`, is read.
The engine builds a name from the fields inside an element, so the runtime part masks each secret value in the names of the field's own line and of the lines that hold it, and leaves other lines' names whole.
It also builds a name from the elements `aria-labelledby` names, wherever they are, so the runtime part reads those elements and the nodes below them too, and masks every field value it finds there in the names of the named line and of the lines that hold it; one it can't read, as the page removed it, stops the walk there, cut, since a value from it may be in the name.
A field it didn't reach, below a line the depth or the step's time cut, is a gap: its value can stay in the name of the line above it, as the engine gives it.
It keeps the elements it gave an index in its world, under one global name, replacing the last snapshot's, so a later call of the same function finds one by its index: given only that index, it returns the element as an object, not by value, or none once it left the page.
The runtime part reads that object's node with `DOM.describeNode`, by its id, and releases it with `Runtime.releaseObject` even when the description fails, so the object never reaches another call.
The page's own script can't reach the module's world, so it can't change what the function reads or which element an index names, and a reference names an element only for the session and document whose snapshot gave it.

### Agent input and the app's shortcuts

The base forwards the app's shortcuts from the view to the window, so the person's keys still reach the app while the page has focus.
An agent's key events reach the same path, so the base's main process refuses any `Input.dispatchKeyEvent` through the relay whose keys match one of the app's shortcuts, with its typed refusal.
`Input.insertText` commits text without a key event, so it never reaches the shortcuts.
Only the person's own keys are forwarded.
The same holds for the pane's keys that `webViews.json` declares, such as reload, a new page, the page closed last, the address field, find, the zoom and the developer tools: the base judges only the person's presses, so an agent's `Input.dispatchKeyEvent` reaches the page as sent and never reloads it, opens a page or the developer tools, or moves the focus to the field.
Ctrl+T, or Cmd+T on macOS, is also the default key of the module's own command `browser.newPage`, and Ctrl+Shift+T, or Cmd+Shift+T, that of `browser.reopenClosedTab`, so both are among the app's shortcuts: an agent's press of one is refused as any shortcut is, and never opens a page.
Turning the forwarding off while an agent's call runs is no substitute, since it races with the person's typing.

### Cross-origin frames

Content in a cross-origin frame belongs to another target, so the agent can't read it or act on it by reference.
A mouse event at a point still reaches it.

## Risk and permission

The setting Let agents use the browser, `browser.agentTools`, turns every tool off for agents: while it's off, the tool host refuses each call as `Unavailable` with `browser.toolsOff` before the tool classifies its action, raises a request or reaches the view. The module reads it as each call starts and never writes it, so only the person changes it, in Settings; a call already running when it turns off goes on to its end, and the person stops it as any call, by stopping agent control.

The module raises its own permission request through Noldova Desktop's permission contract, `call.requestPermissionAsync`, on the tool call, so the agent session and the scope come from the call and neither the module nor the agent names them.
An app that serves the module's tools lets them through without a prompt of its own, so the person is asked once, by the module.
Each request names the action, `browser.<name>`, its subject, its exact details and its risk level.

A request's subject is the page's origin, which Noldova Desktop keeps an answer by, and its card says what the agent is about to touch and where, with no Origin row, since the title and Page already name the site:

- **Title:** the element by its accessible name and the site by its host, such as `Click "Choose Team" on docs.example.com`, `Type into the Password field on docs.example.com` or `Press Escape on docs.example.com`; an element with no name is named by its role, `Click the checkbox on docs.example.com`, and one with no role of its own as an element.
  The engine builds a label's or a container's name from the fields inside it and hides only a password's value, so the value of each secret field below the element is masked in the name, as the snapshot masks it, on the card and in the call's result.
  The walk below the element reads each node once and stops at the step's margin, as the closed shadow roots' walk does; a name it couldn't finish reading, or built from an element through `aria-labelledby` that it can't read, shows masked whole.
  A click, an Enter or a key that submits a form names the form instead, `Submit the form "Create your Team account" on docs.example.com`, by its `aria-labelledby` elements' text, its `aria-label` or its `title`, or `Submit a form on docs.example.com` when it has none.
  A navigation names the host: `Open a page on docs.example.com` within the workspace's sites, and `Open status.example.net` for a new one.
  Every title is one line of at most 200 characters, and the host always fits: the name is cut to what the title leaves beside it, at most 80 characters, and a host over 100 characters is cut from its start, so its end, the domain the site's owner registered, still shows: a site may name its subdomains anything, such as `bank.example.com.` followed by many labels.
- **Page:** the page's URL, then its title, cut at 300 characters, for a click, typing or a key.
- **Button, Link, Field or Element:** the element's name and its role, such as `"Password", textbox`, with Goes to and the address a link leads to; an element the browser can't read, such as one in another site's frame, is an Element that says so.
- **Key:** the key and its modifiers, for a key.
- **Text:** the text the agent types, shown as the agent's words; on a high-risk request, such as one into a secret field, only its length, such as "10 characters, hidden", so the text never reaches the card, and Then says that Enter submits.
- **Sends:** for a click, an Enter or a key that submits a form, the names of the fields the form sends, its buttons left out.
- **From and To:** for a navigation, the page's URL and the URL it goes to.

The names, the page's title, the form's name and the fields' names are the page's own and may say anything, while the roles, the host and the URLs are what the browser reads.
So each piece of page text is cut on its own, with an ellipsis, after the parts the browser reads, and loses its Unicode format characters (`Cf`), such as the bidirectional overrides and isolates and zero-width spaces a page could use to reorder or hide what the card says, and its control characters (`Cc`), such as a backspace or an escape, which Noldova Desktop refuses in a request's title, though a tab or a line break among them becomes a space; a long or crafted name or title can't push the host or the URL out of view.
Each item over 2,000 characters is cut with an ellipsis.

Each tool that may change the page classifies its action before it acts, and every call of it raises exactly one request with that risk level.
A read-only tool whose maximum risk is Low, which only reads the page, raises none: Noldova Desktop runs its call without one and refuses any request it raises.
A low-risk request says that it doesn't ask the person, and the app's policy decides whether it does.
A click is classified by the topmost element at its point, which `DOM.getNodeForLocation` finds, not by the referenced element alone: an element laid over the referenced one stops the click, and one inside it is read right before each press, so a click on a container whose centre is a high-risk element, such as a submit button of a form with a secret field, presses nothing and ends with `browser.innerElementRiskier`, and the agent clicks that element's own reference, which asks at high risk.
A medium or high action asks the person as the table says.
Only a navigation within the allowed origins is a low-risk action: every click, and all typing and every key outside a secret field, is at least medium.
A page's script can make any of them submit or send, and text the page plants could otherwise lead the agent to act with no card for the person to see.
A high-risk request has an action of its own, the tool's action with `Secret` after it, such as `browser.typeSecret`, so an answer the person kept for the tool's medium-risk calls never decides it.
A click, typing or key reads its element's risk again right before each action: typing after it focuses the field, a click before each press, a key before it sends, and typing that submits reads the form again before its Enter.
If the page made the element a secret field, or gave the form it would submit a secret field, while the card waited or in a handler of the focus, scroll, move or an earlier press, the risk has risen to high, so the action isn't sent, the call ends with `browser.riskRose`, or `browser.notSubmitted` when only the Enter was held back, and the agent's next call asks at high risk.
Only the round trip between that read and the action is left for a page's script to change the element in.
The same round trip is left for the page to go to another document, by its own timer or redirect, or the person's click, so an input can land on a page the card didn't name.
Typing and a key other than Enter or Space don't submit a form or follow a link by themselves, so `browser_type` reads the frame's document again after its text, before any Enter, and `browser_press_key` after such a key, and each ends the call as `OutcomeUncertain` when it changed, even when the page's own handler of the key navigated.
A click, Enter and Space can navigate by themselves, through a link or a form, so a later document can't show that the page moved first, and their window stays open until Noldova Desktop checks the page right before each input, as [desktop#455](https://github.com/noldova-com/desktop/issues/455) asks.
A click in a field that turned secret keeps going, since a click in a secret field is medium risk.
Whether a low-risk action asks is the app's policy: an app may ask, and offer to allow that tool's low-risk actions for the rest of the conversation.
Which calls on the view a tool uses to classify an action is in [ARCHITECTURE.md](ARCHITECTURE.md#tools).

| Action | Risk | Asks the person | "Always" remembers |
|---|---|---|---|
| Navigate, go back or forward, or reload within the allowed origins | Low | As the app's policy for low risk decides | What the app's policy offers |
| Navigate outside the allowed origins | Medium | Yes, before anything loads, naming the exact origin, which is new to this workspace, since an origin it allows doesn't ask; the options are always allow, labelled "Allow this site for the workspace", deny and always deny, with no allow once, since on allow the origin joins the workspace's origins for good | That exact origin's refusal |
| Be redirected out of the allowed origins | Refused | **Not yet:** no; Noldova Desktop refuses the redirect, and nothing asks | Nothing |
| Read the page: snapshot, screenshot or console | Low | No; the tool raises no request, but in a shared tab, which asks for its site first, as [Shared tabs](#shared-tabs) says | Nothing |
| Click anything but the submit control of a form that holds a secret field: a submit control of a form that holds none, a link or an area, any other element or plain content, and a click the tool can't classify beforehand, with no element reference, at a point, or on a node it can't resolve; the click scrolls its element into view unless the element shows at its centre, in the view and topmost there, and Browser has no scroll of its own | Medium | Yes, unless the person allowed this tool on this origin for the chat; the options are allow once, allow always, labelled "Allow for this chat", and deny; a download or a new window a link would open is then refused anyway | Every medium-risk call of this tool on this origin, for the chat (Noldova Desktop keeps it by action, origin and scope) |
| Type, or press any key, in a field that isn't a secret field, or with nothing focused but for the unseen focus two rows below, unless it submits a form that holds a secret field; Enter in a form field and the type tool's submit option included | Medium | Yes, unless the person allowed this tool on this origin for the chat; the options are allow once, allow always, labelled "Allow for this chat", and deny | Every medium-risk call of this tool on this origin, for the chat (Noldova Desktop keeps it by action, origin and scope) |
| Submit a form that holds a secret field: click its submit control, press Enter or Space on it, or press Enter in any of its controls but a textarea, a button or a reset button, a checkbox, a radio button or a select included, the type tool's submit option included | High | Yes, every time; the options are allow once and deny | Not offered |
| A key through press_key that types a character, Enter or Space, on a page whose whole accessibility tree is too large for one reply, where the document shows no focused element, which it doesn't while the window has no focus | High | Yes, every time; the options are allow once and deny | Not offered |
| Any input into a secret field: typing, any key through press_key, Enter and the type tool's submit option included | High | Yes, every time; the options are allow once and deny, and the request's details give only the text's length; typing or any key but Enter that doesn't submit also offers take over, labelled "I'll type it myself", which focuses the field again and runs nothing | Not offered |
| Wait for text, an element or a load | Low | No; the tool raises no request, but in a shared tab, which asks for its site first, as [Shared tabs](#shared-tabs) says | Nothing |
| Download, upload, open a new window, use a site permission, answer an authentication prompt or pass a certificate error | Refused in the preview | No | Nothing |

Reading the page is low risk because snapshots, screenshots and console reads change nothing in the page.
A read tool's maximum risk is Medium, though, since in a shared tab its call asks for the site at medium risk; on the session's own page it still reads at Low and asks nothing.

### Shared tabs

In a tab on `links`, the person chooses **Let a teammate use this tab** and selects a session or a recipient registered by the app.
A [share target](ARCHITECTURE.md#share-targets) lets the person share before any session starts.
Sharing a tab gives access to that tab alone. The person still decides which sites the recipient can use with their sign-ins.

- Only the window holding the open tab can select a target. Browser checks the tab generation and the registered name. Sharing with a different recipient cancels the previous recipient's work and clears its site approvals.
- Browser checks `context.tools.isSessionActive(id)` before granting a direct share or binding a session to a target. An ended session cannot replace an active recipient.
- A Stop command uses the tab generation and recipient observed when the menu opened or the app invoked the command. If the grant changed, the command fails and the window refreshes its snapshot.
- A tool names the tab by its `tab` argument. Browser checks the calling session's binding. A target id in tool arguments cannot bind a session.
- The site card names the host and, for a target, explains who gains access, including future sessions. **Allow for this share** uses Desktop's `AllowOnce` option. Browser keeps the approved origin in memory for this share only. Denying grants nothing.
- Every shared click, key, typing action, submission and navigation requires a separate answer from the person, even for an approved site. Desktop's remembered choices cannot answer these requests. Sharing requires support for person-only requests. If the action shown changes, the earlier answer cannot authorize it.
- Navigation asks for a new destination site before loading it and for a new redirect origin before reading its title. A read that crosses into an unapproved origin returns no page content. A shared tab refuses typing into a secret field and keys there other than Enter.
- `browser_tabs` shows only the tab id and site before approval. It omits unresolved or opaque documents. Browser checks the engine's frame origin and document before returning an approved address and title.
- A snapshot describes a frame without reading its contents. A screenshot requires every frame's origin to be known and approved. An opaque frame's address cannot establish its origin. The console filters entries whose source cannot be established or whose site lacks approval.
- **Stop sharing**, tab closure and app shutdown end the share. Ending a direct session ends its share. Ending a bound session cancels its calls while the target remains available to other bound sessions. Disposing of the target ends all its shares.
- Stop cancels pending work immediately and withdraws a waiting permission request, so its card goes away and an answer that comes later grants and keeps nothing.
- `browser.pageShares` reports direct shares. `browser.listedPages` names the tabs an agent acted in and the pages opened from them, by their instances alone. `browser.targetSharesChanged` carries only the version, epoch and revision. Each window reads the current target recipients for the tabs it holds.

### Workspace origins

A shared tab's site approval is separate from the workspace's allowed origins.
An origin is new to a workspace until the person has allowed it there once, by an answer or by typing an address on it.
A page may plant a new origin in a link, so a new origin joins the workspace only by the person's own answer to a request that names it exactly; the allow keeps it for good, since an origin the workspace allows no longer asks, and a deny keeps nothing.

A secret field is an `<input type="password">`, or a field whose `autocomplete` is `current-password`, `new-password`, `one-time-code` or any `cc-` value.

## Refused even with permission

No answer from the person makes the module do these:

- navigate to a scheme other than `https:`, `http:`, `about:blank` and, in a subframe, `about:srcdoc`, or load a local scheme or, in an app with agents, a URL with credentials;
- load a host that [URL policy](#url-policy) never allows in the app;
- mark an entry as local because of a permission request's answer;
- make a call on the view outside [Calls on the view](#calls-on-the-view), including running the agent's script in the page;
- press one of the app's shortcuts through agent input;
- paste, copy or cut what the person copied or selected through input an agent sends, except that a page's own copy button, pressed by an agent, still copies, as Noldova Desktop's [WEB-VIEWS.md](https://github.com/noldova-com/desktop/blob/main/documents/WEB-VIEWS.md) says;
- change the allowed origins because of a tool's arguments, the page's content or the agent's output, or add a loopback, private, link-local or unspecified origin for a typed address;
- use a view, an element reference, a console cursor or a pending request that belongs to another agent session;
- download, upload, open a new window, grant a site permission, answer an authentication prompt or pass a certificate error, in the preview;
- accept an input over its limit ([ARCHITECTURE.md](ARCHITECTURE.md#8-buffers-and-limits)).

## Results and logs

- A result that carries anything from the page, such as a snapshot, a screenshot, console entries, a title or a URL, keeps it apart from the module's own text:
  - the page's text or image is its own content item, never joined to the module's text;
  - a fixed item before it names the origin and says that the next item is page content, since clients pass content items to the model;
  - the result also carries the origin and an untrusted flag as structured fields, for clients.
- Page text can imitate the module's fixed item, so the marking lowers the risk of a page steering the agent and doesn't prevent it.
- Page text that tells the agent to act is returned as data, and nothing else happens.
- A snapshot's note on elements whose closed roots weren't searched names them by the page's own ids, so it carries the page's origin too.
- A snapshot's content carries the origin of the document it was read from: the snapshot reads the frame before and after the tree, and fails as `Stale` rather than mark one document's text with another's origin.
- Snapshots mask the values of secret fields, and permission requests give only the length of the text an agent types into one.
- Results never carry cookies, storage, request or response headers, or a secret field's value.
- Every result's structured fields, which the app reads to show the call, hold only the page's origin and path and its title and, for a click or typing, the element's role, name and whether it is a secret field, as [ARCHITECTURE.md](ARCHITECTURE.md#tools) says; never the typed text, a field's value, or the URL's user info, query or fragment.
  The title and the name are the page's own: they may repeat whatever the page shows, as its content does, so the app treats them as untrusted.
- Logs keep tool names, outcomes, counts and durations, and at most a URL's origin.
  They never keep a URL's path, query or fragment, typed text, page text, console text or images.
- A metrics override that a view still open fails to release is logged with the view's id and the failure, never page content.
- The window part's log names a failure only by its exception's name, and an ignored setting entry only by its place in the list, never the person's text or an address; a link the runtime part refused fails with only the reason, never the address.

## Failing closed

Every failure ends the tool call with an error result whose code is one of the shared codes, in PascalCase:

| Code | When |
|---|---|
| `Refused` | The input is invalid or over its limit. |
| `Denied` | The person denied the request or took the action over, or it couldn't be raised. |
| `Expired` | The request expired before the person answered. |
| `Withdrawn` | The call was aborted, for any reason, while its request waited. |
| `Cancelled` | The call was cancelled, or its session ended, before its point of no return. |
| `Stale` | The page changed after the grant, such as to another document or to a higher risk, so nothing ran; or a snapshot's page went to another document during both of its reads, or changed the children of a node it was reading a part at a time. |
| `TimedOut` | The call's deadline passed before its point of no return. |
| `Stopped` | The person stopped the call before its point of no return, outside the request's wait. |
| `OutcomeUncertain` | An action that can't be repeated safely ended after its input may have reached the page; the agent takes a new snapshot. |
| `TooLarge` | A reply is over its size limit. |
| `Unavailable` | The view is gone, crashed or switched off. |

The module's own failures carry its module code, `browser.<name>`, beside one of these codes.
What the module refuses even with permission fails as `Refused`, with `browser.originRefused` for an origin, scheme or address the base refuses, `browser.shortcutRefused` for agent input that matches one of the app's shortcuts, `browser.clipboardRefused` for agent input that pastes, copies or cuts, `browser.devicesInUse` for a page the person let use the camera or the microphone, `browser.pagePdf` for a page that is a PDF, and `browser.unsavedPdf` for a PDF with changes the person hasn't saved; a fault in the module fails as `Unavailable`, with its code.
The other module codes are in [ARCHITECTURE.md](ARCHITECTURE.md#errors-and-interrupted-actions).

- A permission request that can't be raised, that expires or that is withdrawn is a refusal, and nothing runs.
- When the page crashes or its partition is cleared, every pending tool call ends with an error.
- A reply or an event that doesn't have the expected shape ends the tool call with an error; the module never guesses.
- Views, element references, console cursors and pending requests belong to one agent session, and element references end at the next navigation.

## Risky changes

A change to any of these is risky in review:

- the calls allowed on the view, or the events forwarded;
- the URL schemes, the origin matching, the address checks and the request types they cover, the bridge's resolved-address check, which answers the partition stores and what deletes them, which entries are local, the service-worker refusal, the WebSocket rule, or the hosts that are never allowed;
- the view's settings, its partition or the session's default denials;
- the shortcuts forwarded from the view, or the refusal of agent input that matches them;
- the risk table, how a tool classifies an action, or which actions ask the person and what "always" remembers;
- what a typed address allows without a request, and what the runtime part refuses before it adds an origin;
- who may open a page and with which workspace, what a page's record keeps and allows, which new windows open without the person's choice, and what clearing removes;
- what a tool result returns to the agent, such as new page data, cookies, storage, headers or field values;
- file paths, downloads or uploads;
- what logs keep;
- which pages the history keeps, who can read it, and what its removals leave behind;
- who can read or change a bookmark, and what a restored database allows;
- which closed tabs are kept, and what one that comes back may open;
- the filter lists' addresses, the scriptlets' addresses, SHA-256 or index, the engine's version, or what a list's rule may put in a page;
- a new tool;
- a dependency on a DevTools-protocol or browser-automation library, since the module's own code drives the view through the base.

A risky change comes with tests that drive its failure path: refused origins and schemes from [Blocked origins](#blocked-origins), calls outside the allowed list, a request naming a child target, agent input that matches an app shortcut, messages from the view, references from another session, denied permissions, downloads and new windows, secret-field masking, inputs and results over their limits, and a page whose text tells the agent to act, and typed addresses on every refused kind of host.
