# Changelog

**Scope:** What each published version of Browser's packages holds, newest first.

Each version's section is written by the pull request that changes the version, from the pull requests merged since the previous version; other pull requests don't edit this file.

## 0.0.34

Noldova Browser 0.0.9 has this version.

**Tabs**

- The keyboard follows a switch to another tab (noldova-com/desktop#2002).
- Move a tab, or a whole group of tabs, to another window (#830).
  Drag it out of its window or onto another window's tabs, or use Move to window in the tab's menu.
  The page loads again there with its history.
  Browser tries to bring back your place on the page and the text in its forms.
- The card that names a new group stays open while you type, also when the row of tabs is full (noldova-com/desktop#1938).

**Addresses**

- Addresses on this computer and in your own network open too, whether you type one or press a link to it (#496).
- A tab with such an address loads by itself when you start Browser again.
- An address can hold a user name and a password, such as a router's (#496).
  Browser signs in with them and keeps them in no history, bookmark or tab.

**Sites**

- Site details says that changing a setting can reload the site's open pages, and that unsaved text there is lost (#856).

**Settings**

- A text that can't be used, such as a wrong address for the page to start with, keeps its message when you enter it again (noldova-com/desktop#1986).
- Shortcuts that you change in two windows at the same time are both kept (noldova-com/desktop#1965).

**For an app that uses the module**

- Browser needs Desktop in the range `>=0.0.101 <0.1.0` (#878).
- These names are gone from `@noldova/browser.window` (#496):

  | Gone | Instead |
  |---|---|
  | `PaneController.waitForPerson` | Nothing: a tab that comes back loads by itself. |
  | `PaneStatus.wait`, `PaneStatus.isWaiting` | Nothing: no tab waits any more. |
  | `RefusalCause.Waiting` | Nothing: no refusal has this cause any more. |
  | `AddressRefusal.LocalFromPage` | `AddressRefusal.AppPort`, for the one address a press on a link still can't open. |

- `RefusalCause.AppPort` and `ViewRefusalEvent.isAppPort` say that the app itself uses the address's port (#496).
- `BrowserMethods.leavePage` and `HeldPages.hasArrived` in `@noldova/browser.protocol` move a page's tab to another window (#830).

## 0.0.33

Noldova Browser 0.0.8 has this version.

**Groups of tabs**

- Put tabs that belong together into a group with a name and a color (noldova-com/desktop#1787).
  Use Add to group in a tab's menu, or drop one tab on the middle of another.
- Click a group's name to fold it. Right-click the name to rename the group, change its color or close it.
- Groups come back when you start Browser again.
- When you close a group, Browser keeps it for you (#800, #819).
  A new tab lists your closed groups. Open all of a group's tabs, open just one, or delete the group.

**Tabs**

- Keep your tabs in a panel at the side of the window: Settings, Appearance, Layout, Tabs (noldova-com/desktop#1759).
  The address bar then moves up into the window's top row (#822).
- Turn on Auto-hide in that panel's menu to keep only the tabs' icons in view (noldova-com/desktop#1920).
  Rest the pointer on them, and the panel opens over the page.
- A tab you close while Browser starts stays closed (#847).
- A new tab no longer shows the page before it for a moment (noldova-com/desktop#1820).

**Addresses**

- Web addresses on your own network open too, also by name, such as `router.local` (noldova-com/desktop#1902).
- If you enter another address before the first one has loaded, Browser goes to the last one you entered (#816, #844).
- A page that starts to load no longer takes the keyboard while you are back in the address field (#816).
- A link from another app is no longer lost if Browser closes while it starts (#847).

**Sites**

- When you take back a site's camera or microphone, it ends at once (noldova-com/desktop#1904).
  The site's page loads again.
- When you change a site's setting and go on to another page right away, the change no longer brings you back (#821).
- Browser keeps every site you add to its lists, such as Always allow for pop-ups, also when you use two windows at the same time (#846).
- A security key with several accounts for a site always lets you choose one (noldova-com/desktop#1863).
  Before, the choice could be missing and the sign-in failed.

**Developer tools**

- A page's developer tools open below the page (noldova-com/desktop#1874).
  Their own menu moves them to the left, to the right or into a window of their own, and Browser remembers the place and the size.

**The window**

- At the smallest and the greatest zoom, one more step shows the zoom panel again, so you see that the end is reached (#805).
- The edge between two pages follows a quick drag over a page (noldova-com/desktop#1833).
- On a Mac, a video goes into full screen and out of it in one calm move (noldova-com/desktop#1877).
- On a Mac, a notification shows Browser's icon once, not twice (noldova-com/desktop#1880).

**For an app that uses the module**

- Browser needs Desktop in the range `>=0.0.100 <0.1.0` and pins `@noldova/ui.components.angular` to 0.0.146 (#849, #834).

## 0.0.32

Noldova Browser 0.0.7 has this version.

**Pop-up windows**

- Ctrl+W, or Cmd+W on a Mac, in a pop-up window closes only that window (noldova-com/desktop#1736).
  Before, it also closed the tab the pop-up came from.

**Videos**

- On a Mac, a video in full screen uses the system's own full screen (noldova-com/desktop#1731).
  Only the display with the video changes; your other displays keep their menu bar and Dock.
- On a Mac, pages keep reacting to the pointer during a full-screen video and after it (noldova-com/desktop#1730).
  Before, they could stop.
- On Windows, the button that moves a playing video into the small window stays for its usual 3 seconds when you enter or leave full screen (noldova-com/desktop#1742).

**Zoom**

- On a Mac, spread two fingers on the trackpad to look closer at a page, up to 4 times its size, and move them together to bring it back (noldova-com/desktop#1652).
  This is separate from the page's zoom, and Browser doesn't remember it for the site.
  A page that handles the gesture itself, such as a map, still does.

**The window**

- If the window stays blank because one of its files didn't load, it loads again by itself, once (noldova-com/desktop#1728).
- The arrow of a two-finger swipe and a page's own questions lie exactly over the page when a line shows above it (noldova-com/desktop#1726).
- Icons are softer than the words beside them, and all look the same size (#785).
- The Mode setting offers System first, then Light and Dark (noldova-com/desktop#1713).

**For an app that uses the module**

- Browser needs Desktop in the range `>=0.0.96 <0.1.0` and pins `@noldova/ui.components.angular` to 0.0.140 (#793, #790).

## 0.0.31

Noldova Browser 0.0.6 has this version.

**Pop-up windows**

- Pop-up windows now show their pages again (noldova-com/desktop#1670).
  For example, when a site opens a separate window for you to sign in, the sign-in page appears there.

**Saved web pages**

- Open an HTML, HTM or XHTML file from the file manager, whether Browser is open or closed (#775).
  The file opens in a new tab and the address field shows its name.
  The tab shows the file name while the page loads, if it has no title or if it can't open.
- A saved page can load pictures and styles from the web and from its own companion folder, such as `Trip_files` for `Trip.html`.
  Scripts stay off, and websites can't open files on your computer.
- When you restart Browser, the original tab can reopen the file.
  If the system can't save or unlock your session, for example because your keyring is locked, choose the file again.
  You'll also need to choose the file again in a copy of the tab or a tab from Recently closed.
- On Windows and Linux, a file you open from a terminal reaches the browser even when Browser is closed.
  On Windows the window now appears when you start Browser from a console.

**Tabs and navigation**

- If you click in the address field while a reopened or duplicated tab loads, you can keep typing there (#761).
  After a click in an empty tab, Ctrl+L and Ctrl+T work again, or Cmd+L and Cmd+T on macOS.
- When a restored tab waits for you to reload an address on your computer or network, Reload works even if you press it as soon as the tab opens (#767).
- On macOS a two-finger swipe goes back or forward when you lift your fingers.
  Hold Cmd and turn the mouse wheel to zoom one step per notch, even when you turn it slowly.
- Reload asks before sending a form again even after a failed load.
- If Browser is still looking up a site after Back, Forward or Reload, you can cancel the request by pressing Stop, entering another address or following a link (noldova-com/desktop#1650).
- A new or reopened tab now shows its page even if Browser refuses another address while the tab opens (noldova-com/desktop#1662).
- Content embedded from another site no longer stays blank if the browser engine takes too long to apply its settings (noldova-com/desktop#1656).

**For an app that uses the module**

- Browser needs Desktop in the range `>=0.0.95 <0.1.0` and pins `@noldova/ui.components.angular` to 0.0.138 (#775, #769).
- The module declares `links` as its `savedPageProfile` for files opened by the person in a browser app (#775).

## 0.0.30

Noldova Browser 0.0.5 has this version.

**Developer tools**

- You can open a page's developer tools, in a window of their own: with F12, with Ctrl+Shift+I or, on a Mac, Cmd+Option+I, or with "Developer tools" in the More menu (#744).
  "Inspect" in a page's right-click menu opens them at the place you clicked.
  They stay open when the page reloads and close with their tab.

**Signing in**

- A sign-in that ends at a tool on your computer now works, such as one that a command-line tool starts and that comes back to `127.0.0.1` or `localhost` (#747).
  It works in the same tab and in a new tab.
- For this, a site can now lead a tab to `localhost` or an IP address on your computer or network, as in other browsers.
  Everything else it asks for there stays blocked, unless you listed the address under "Sites on this computer or network", and a device's name, such as `nas`, still doesn't open (#747).
- When a site waits for your security key on macOS or Linux, a notice above the page says so and lets you cancel or choose an account (#721).

**Zoom**

- While you zoom a page, a small panel at its top right corner shows the zoom, with buttons to zoom out, zoom in and reset it (#749).
  It goes by itself two seconds after your last step, but stays while the mouse or the keyboard is on it.

**Videos**

- Point at a playing video and a button shows that moves it into the small window (#710).
  A small video, or one whose site doesn't allow it, has no button.

**Your tabs**

- "Recently closed" shows each address once, and pages of one site with the same name show where they differ (#736).
- In a very narrow window, your favorites on the new tab page are rows, so you can read their names (#731).
- The page no longer stays empty now and then when a tab opens (desktop#1620).

**The address bar and menus**

- Clicking a row of the address bar's list opens it, also when new suggestions for the same text come in at that moment (#729).
- Stop also ends an address you just entered whose site is still being looked for (desktop#1628).
- A click in the page or on the window's title row closes an open menu (desktop#1629, desktop#1634).
- The label with a link's address shows the right one after its link changed while the tab was in the background (#715).

**Clear browsing data**

- When something couldn't be cleared, the message names only what is really left (#716).

**For an app that uses the module**

- Browser needs Desktop in the range `>=0.0.92 <0.1.0`, and pins the UI kit, `@noldova/ui.components.angular`, to 0.0.137 (#747, #739).
- In an app that is a web browser, a page can lead its own tab, a new tab or a pop-up to `localhost` or an IP address on the computer or its network.
  In an app with agents nothing changes: such an address opens only where the setting "Sites on this computer or network" names it (#747).
- `PageRecord` and `ClosedPage` have `isLed`: whether a page led the tab to its address there, not the person (#747).
- `PaneController` has `isLed`, and takes the new `PageLead` where a page chose the address; `ViewNewWindowEvent` and `PopupOffer` have the `form` the page sends (#747).
- `browser.clearBrowsingData` can answer with the new `BrowsingDataLeft`, which names what is left (#716).
- `PaneController.toggleDeveloperToolsAsync()` opens and closes the page's developer tools (#744).
- `PaneController.onPersonZoom` tells each zoom step of the person's own; `PaneHearing` has the new `onZoomLimit` and `hearZoom` (#749).

## 0.0.29

Noldova Browser 0.0.4 has this version.

**Your tabs**

- "When the app starts" now holds for every window: with two windows open, the second one also starts with a new tab or your chosen page (#686).
- When you turn away from the new tab right after a start and quit, the next start uses that tab again instead of opening a second empty one (#698).
- When you close the window with a new tab that never went anywhere, the next start opens a new tab and no longer an older page (#702).
- A page from "Recently closed" opens in the place of the new tab you pressed it in, not after all other tabs (#683).
- When you stop a new tab's first page, or its address only starts a download, your favorites and recent tabs show again instead of an empty page (#685).
- After a sleep or a restart, a page is at the same text again, also when it adds something at its top while it loads (desktop#1592).
  If the page has that text more than once, it's about where it was.

**The address bar**

- Its list finds the tabs you haven't looked at since the start too, and choosing one brings that tab forward instead of opening the page twice (#689).
- A search from the address bar gives the keyboard to its results, so Space scrolls them, also when the page starts to load early (#690).
- In a narrow window, Forward and Back move into the More menu, so no button is cut off anymore (#699).

**Bookmarks, history and downloads**

- When two windows change the same bookmark, one its name and the other its folder, both changes are kept, and a folder that got new bookmarks meanwhile isn't removed before you are asked again (#681).
- "Show on the new tab page" in the star's box shows your choice from the click on, also after several quick clicks (#694).
- When saving a bookmark is slow, the star's box stays on the bookmark you opened it for (#709).
- On a long Bookmarks page, a bookmark you saved or moved comes into view, also below the first 500 (#701).
- Cancelling a paused download no longer ends another one that runs (desktop#1564).
- Removing one page from the history no longer also removes another page that a tab has just opened (#682).
- When "Show in folder" can't show a download because its file was moved or deleted, the download's row says so (#696).

**Videos**

- A video can play on in a small window over your other apps: choose "Picture in picture" in its menu, and "Back to tab" brings you back to it (desktop#1512, desktop#1585).
- A tab whose silent or paused video is in that small window doesn't go to sleep (desktop#1587).

**For an app that uses the module**

- Browser pins the UI kit, `@noldova/ui.components.angular`, to 0.0.135 (#676, #688).
- Browser needs Desktop in the range `>=0.0.90 <0.1.0` (#705).
- A `BookmarkRequest` that removes a folder now names all that lies in it, in `inside`; without it only a page or an empty folder goes (#681).
- `BookmarkEditRequest` takes the bookmark as the person saw it, in `known`, so another window's change to its other fields stays (#681).
- A pane is `Empty` again once its first load is stopped or ends without a page, such as a download (#685).

## 0.0.28

Noldova Browser 0.0.3 has this version.

**Your tabs**

- After a restart your tabs come back as you left them: with Back and Forward, about the place you had scrolled to and the text you had typed (#672).
  What is kept for this is encrypted on your computer, and text on a page with a password, a card number or a one-time code isn't kept.
  On a Linux computer without a keyring nothing is kept, so there your tabs come back at their addresses only.
- A tab you haven't looked at for an hour goes to sleep and gives its memory back, and wakes up about where you left it when you open it (#674).
  A tab that plays sound, downloads or uploads a file or holds text you typed stays awake. "Put to sleep" in a tab's menu does it at once, and Settings has the time, the sites that stay awake and a switch to turn it off.
- "Duplicate tab" in a tab's menu opens a copy beside it, with Back and Forward, the scroll position and the typed text (#665).
- A tab you opened in the background and never looked at comes back after a restart too, and "Reopen closed tab" brings it back once you closed it (#672).
- When you go to a tab, the keyboard is where you left it: in the page, so Space and the arrow keys scroll at once, or in the address bar if you were typing there (#664).
- A page goes on playing and keeps its text when you move its tab to another place in the window (#664).

**The address bar**

- It completes the sites you went to: type "goo" and press Enter to open google.com (#624, #656).
- Its list shows each page once, with the site's icon and the letters you typed in bold (#636).

**Links from other apps**

- You can make Noldova Browser your default browser, in Settings under Links (#598).
- A link from another app opens in a new tab, and when it starts the browser, no empty tab is left beside it (#598, #670).

**Web pages**

- The mouse's back and forward buttons go back and forward, and so do Alt+Left and Alt+Right, or Cmd+[ and Cmd+] on a Mac. On a Mac, a swipe sideways with two fingers does it too (#616).
- A right click on a page now also opens a link or a picture in a new tab, searches the web for the selected text, and has Back, Forward, Reload and Find on page (#618).
- The browser remembers the zoom you gave a site, in every tab and after a restart (#622).
- On a Mac, Cmd and the mouse wheel zoom the page (#664).
- Sites open faster when you come back to them, since their pictures and files stay on your computer, up to 250 MB (#616, #666).
- Saving works in web editors where it did nothing before (#664).
- A site that waited forever for its own background script now opens without it (#616).

**Clear browsing data**

- You choose what goes: the history of the last hour, day or week or all of it, cookies and sign-ins, saved pictures and files, and your answers to sites (#597, #666).
  When something couldn't be cleared, it says what.
- "Clear history…" on the History page clears the same things as "History" there (#657).

**Clearer words and small fixes**

- On a Mac, when a device on your network can't be reached, the page says how to allow it in System Settings (#609).
- When a site can't open because its name wasn't found or leads to your own network, the page says so (#667).
- When a pop-up closes because the browser doesn't open its address, the page that opened it says so (#612).
- A site's question for the camera, the microphone or what you copied can't be answered by a click that was meant for another window (#628).
- The address bar has one thin line while you type, and its buttons' background no longer touches its edges (#621, #631).
- A site can no longer put a number on the app's icon (#664).
- Back is no longer active on a new tab's first page, where it led to an empty page (#616).
- The label with a link's address no longer stays after the mouse left the link quickly (#664).

**For an app that uses the module**

- Browser requires Noldova Desktop 0.0.89 or later, in the range `>=0.0.89 <0.1.0`, and pins the UI kit, `@noldova/ui.components.angular`, to 0.0.133 (#664, #630).
  An app takes this version and that Desktop together.
- The request `browser.clearSiteData` is gone; `browser.clearBrowsingData` takes the part to clear, which `BrowsingDataRequest` now needs (#597).
- An agent is told at once when the person has paused the page in its developer tools (#616).
- For a page's pop-up at a site the workspace doesn't allow, the tab offers "Allow" (#612).

## 0.0.27

Noldova Browser 0.0.2 has this version, with everything 0.0.26 brought.

- Browser requires Noldova Desktop 0.0.87 or later, in the range `>=0.0.87 <0.1.0`, and pins the UI kit, `@noldova/ui.components.angular`, to 0.0.130 (#594, #596, #604).
  An app takes this version and that Desktop together.
- A small label shows where a link goes when the person points at it or reaches it with the keyboard (#584).
- When a sent form's page couldn't be reached, "Try again" and Reload ask "Send the form again?", and the form goes only after Send again (#590).
  An agent that reloads such a page is told that only the person can send the form again.
- "Delete what sites saved…" opens Settings at its own row before the deletion starts, and the notification of an earlier failure goes once a later deletion works (#588).
- The half second before a site's question can be answered starts again each time the question comes into view (#600).

## 0.0.26

- Browser requires Noldova Desktop 0.0.86 or later, in the range `>=0.0.86 <0.1.0`, and pins the UI kit, `@noldova/ui.components.angular`, to 0.0.127 (#578).
  An app takes this version and that Desktop together.
- "When the last tab closes" has a third choice, "Close the window", in an app that is a browser itself (#578).
  It closes only the window whose last tab the person closed, and asks first while a download runs. Noldova Browser starts with it, and the tab closed last comes back at the next start.
- With "Show no tab", a window of such an app says that no tab is open and has a button for a new one (#578).
- Every window of such an app starts with a tab, whatever that setting says, and the keys for a new tab and for the tab closed last work in a window without one (#555).
- In such an app the page fills its panel up to the window's sides and bottom, without a margin or rounded corners (#565).
- Such an app no longer offers to open a page in another browser, in More or on a notice (#578).
- The address field has no line at rest, only a quiet fill, and the website's name is stronger than the rest of the address (#559).
- After Enter, the address stays in the address field until its page arrives, also for a search or a row of the list, and an address that leads on to another site opens reliably (#591).
- After an address and Enter, a search or a tile of the new tab page, the keyboard goes to the page, so Space and the arrow keys scroll it (#546).
  When the address can't open, the focus goes back to the address field.
- More has three groups: the page's own rows, Bookmarks and History, and Clear browsing data and Settings (#575).
- The arrow in a tab that another tab opened is gray instead of blue (#565).
- An address opens again while another tab's page has crashed and that tab is still open, with Noldova Desktop 0.0.86 (#587).
- After a click, typing or a key, an agent is told the address of the page that opened, also on a busy computer (#562, #578).
- The notice for something a page may not use shows only after the person's own press (#578).

## 0.0.25

- Browser requires Noldova Desktop 0.0.84 or later, in the range `>=0.0.84 <0.1.0`, and `@noldova/context` from 0.0.24 (#505, #517, #526, #464).
  An app takes this version, that Desktop and that context together.
- A page in the person's own tab can ask for the camera, the microphone or what the person copied (#525).
  The question names the site and has Block, Allow once and Allow; Site details changes the answer later, and the tab shows a camera or a microphone while its page may use one. No agent can answer it or get any of the three.
  An app that ships this needs macOS's two reasons and entitlements for them, which Noldova Desktop adds to the Mac app.
- A PDF opens in the tab, in the engine's own viewer (#526).
  In a tab an agent uses it stays empty, and the tab says why. An agent's call never closes a PDF with changes the person hasn't saved (#504, #526).
- A right click on a page opens a menu, with rows for what was clicked (#464).
- A line above the page says when saved sign-ins can't be read or protected, such as with a locked keyring (#526).
- "Delete what sites saved…" in the settings deletes cookies, sign-ins and stored data, and keeps the history, the bookmarks and the open tabs (#509).
- The time a person takes to answer no longer counts against an agent's call (#533).
- An allowed site that can't open says why, to the person and to the agent (#533).
- A tab whose address is refused shows that address as its name, not the page before (#518).
- The line about a file a page didn't get goes once the page got one (#505).
- In an app that is a browser and has no agents, an address on this computer or its network opens when the person types it or opens it from a bookmark, the history or the new tab page (#517).
  A page, another app's link and the start page never open one.
- In such an app no list of the person's sites is kept beside the history (#521).

## 0.0.24

- Browser requires Noldova Desktop 0.0.81 or later, in the range `>=0.0.81 <0.1.0`, `@noldova/context` from 0.0.22, and pins the UI kit, `@noldova/ui.components.angular`, to 0.0.125 (#477).
  An app that moves to Desktop 0.0.81 needs this version, or files dropped on a page no longer reach it.
- A person can give a page a file, with the page's button or by dropping it on the page (#479).
  A line above the page says when a page didn't get a file or a folder, and why. It has a × and also goes once it is no longer true.
- Sites see one browser, `NoldovaBrowser/<version>`, with the version of Browser's packages (#473).
- An app that is a browser itself names Browser as its `browserModule` in its `package.json`. Settings, notices and menus then leave out the choice between browsers and what is about agents (#487, #462).
- The settings show less that does nothing: "Page to start with" only while "A page I choose" is chosen, and "Let agents use the browser" only in an app that names a permissions module (#477, #462).
- Commands that need arguments are no longer listed under Keyboard shortcuts (#462).
- A tab that opens with an address shows it in the address field from the start (#477).
- More has Settings as its last row (#477).
- A line that said "workspace" says in plain words what happened: "… couldn't open this address. Try again." (#499).
- The bar of a shared tab has no line above it any more (#494).

## 0.0.23

- The Browser page in Settings has four new settings; each one's default keeps an app as it is (#461).
  "When the app starts" chooses the tabs from last time, a new tab, an empty tab or a page of the person's own, given in "Page to start with"; "When the last tab closes" can open a new tab; "Zoom" sets the zoom every page opens at.
  Reset, and Ctrl+0 or Cmd+0 in a page, go back to the zoom from Settings.
  An app that shows only Browser sets its own defaults through `settingDefaults` in its manifest.
- A page opened by typing its address in a new tab is in the history also when the computer is busy (#489).
- An agent reads why Noldova Desktop refused a call when Desktop gives a reason (#480).
- The window package pins the UI kit, `@noldova/ui.components.angular`, to 0.0.123 (#450, #485).
  Browser still requires Noldova Desktop 0.0.77 or later in the range `>=0.0.77 <0.1.0`.

## 0.0.22

- A key or click of an agent that Noldova Desktop refuses, because it would paste, copy or cut, fails as `Refused` with a message that says what to do: type the text, or click with the left button. `browser_press_key` says so in its description (#469, #468).
- A tab keeps its title when its page fails to load, and drops it when the address changes (#459).
- Browser requires Noldova Desktop 0.0.77 or later in the range `>=0.0.77 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.77 and the UI kit, `@noldova/ui.components.angular`, to 0.0.119 (#469, #446).

## 0.0.21

- A new tab of the person's own shows their favorites and the tabs they closed last. A bookmark is a favorite once the person chooses "Show on the new tab page" for it, and the first 12 show. A press on a closed tab opens it again, and Ctrl+Shift+T, or Cmd+Shift+T on macOS, opens the one closed last. The list of closed tabs is only in memory, so a restart empties it, and clearing the browsing data or the history empties it too. The titles of the person's own open tabs are kept beside their addresses until the tabs close, so a tab that was never in front after a restart still shows its title there. The new setting "Show favorites on a new tab" is on at first. No agent can read the page (#438, #453, #365).
- What the person removes from the history is now written out of its file at once also while Noldova Desktop reads that file, where it could stay in the file for another minute. While the file is written anew, a folder beside it holds a copy of the entries that stay. Pages that got older than 90 days are written out of the file the same way (#442, #439, #443).
- Browser requires Noldova Desktop 0.0.75 or later in the range `>=0.0.75 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.75 (#441).

## 0.0.20

- The person can keep pages as bookmarks: a star in the address field, a Bookmarks page with folders and a search, and bookmarks in the address field's list. No tool or command answers with a bookmark, and only the person's own press adds or changes one. Bookmarks are in Browser's own database, which now has Noldova Desktop's daily backup (#429, #364).
- Pages visited in the person's own tabs are kept for 90 days, on their computer only, with a History page and visited pages in the address field's list. The new setting Save history is on at first. The person removes an entry, a site or everything, and Clear browsing data in a tab of their own clears the history too. A page an agent opened is never kept, and no tool, command or event gives an entry (#416, #364).
- A link the person presses to an allowed site, in a tab an agent acted in, is now their own next step, so the tab then opens any site again (#427, #257).
- While Back or Forward waits for its page, every tool names the page the tab still shows, where it named the one the tab was going to (#428, #350).
- A filter list whose connection is reset in the middle no longer counts as whole, so the last good list stays (#424, #383).
- Browser requires Noldova Desktop 0.0.74 or later in the range `>=0.0.74 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.74 and the UI kit, `@noldova/ui.components.angular`, to 0.0.118 (#421, #426).

## 0.0.19

- The blue loading line below the address bar is gone, and with it the 2 px strip it lay in. A loading page still shows in its tab's ring and in the Stop button, and a download keeps its own bar (#411, #409).

## 0.0.18

- The address field shows the page's address again after the person types or pastes exactly that address. Since 0.0.17, it could stay empty once the page opened (#406, #405).
- Browser requires Noldova Desktop 0.0.71 or later in the range `>=0.0.71 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.71 and the UI kit, `@noldova/ui.components.angular`, to 0.0.113 (#402, #404).

## 0.0.17

- The address field also searches: text that isn't an address opens a search with DuckDuckGo, or with Bing, Google or Brave Search when the person chooses one in the settings. A list below the field offers the search and the open tabs that match, and an address the person typed or pressed before is completed as they type. The engine's own suggestions are off at first, and nothing goes to the engine while the person types until they're turned on. A search runs only in a tab of the person's own, so no agent reads it unless the person shares that tab (#387, #362).
- Tabs of the person's own browsing download files, and a Downloads list in the toolbar pauses, resumes, cancels, opens and shows them. A download the person didn't start waits until they allow it. Files go to the system's downloads folder, or where the person says with the new setting "Ask where to save each file", off at first. An agent never downloads: a tab it acts in downloads nothing until the person takes the tab over (#394, #363).
- An app can search the web for a text the person chose, such as one selected in the app, with the window part's new command `browser.search`. It takes `{ text }`, up to 500 characters, and opens the search in a new tab of the person's own (#396, #395).
- A large filter list is unpacked faster on a busy computer, where it could take seconds (#398, #397).
- Browser requires Noldova Desktop 0.0.70 or later in the range `>=0.0.70 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.70 and the UI kit, `@noldova/ui.components.angular`, to 0.0.112 (#391, #393).

## 0.0.16

- When the person takes over a page, the agent's whole turn stays off it, not only the session that last acted. Before, another session of the same turn could act on the page after its chat had moved to another project. The next turn can act again, and another teammate isn't refused. When the person shares the page with a session again, only that session can act on it (#371, #368).
- Browser requires Noldova Desktop 0.0.68 or later in the range `>=0.0.68 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.68 and the UI kit, `@noldova/ui.components.angular`, to 0.0.109 (#370, #373).

## 0.0.15

- When the person presses a page's sign-in button, the provider's page opens as a small window that can answer the page, where it opened as a tab that couldn't. It opens only on the person's own press, one at a time per page, and no tool can list, read or act in it. Any other new window opens as a tab or is blocked, as before (#340).
- A tab of the person's own opens any public site, with frames and secure sockets of other public sites, until an agent acts in it. The list of allowed sites holds the tab from then on, also after a restart, until the person takes it back. An agent's own tabs keep to the list as before. The protocol gains the event `browser.listedPages` and the methods `browser.readListedPages`, `browser.resumePage` and `browser.openFromPage` (#337, #340, #351).
- Browser keeps sites from following the person to other sites, on by default. The new setting Stop cross-site tracking blocks other sites' cookies, shortens the referrer, sends no link pings and sends Global Privacy Control with each request. Site details turns it off for one site, which a sign-in or a player in another site's frame may need. One more filter list blocks trackers that hide behind a name of the site's own (#292).
- An app can close a page it opened with the new command `browser.closePage` (#348).
- An agent's `browser_navigate` can leave a page that never answers. In one of the person's own tabs, it replaces only a load that a navigate under the same share started. The permission card names the page still shown and the load it replaces (#345).
- On a page that has only begun to load, an agent's tools work or fail with `browser.pageLoading`, where they could wait for their whole time limit (#341).
- A tab opened right after others shows its page, where it could stay at "can't show pages here" (#343).
- Browser requires Noldova Desktop 0.0.67 or later in the range `>=0.0.67 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.67 and the UI kit, `@noldova/ui.components.angular`, to 0.0.108 (#340, #361).

## 0.0.14

- A filter list's download no longer ends the app's runtime. In 0.0.13, Node's own `fetch` stopped the whole process when a server closed the connection while a compressed list was still being unpacked, and no code could catch that. The lists and the scriptlets now come over Node's HTTP client, with the same limits for size and time and the same check of the scriptlets (#331).
- Browser blocks with the lists alone when only the scriptlets couldn't be downloaded, and gets them within an hour. Before, it blocked nothing. The Filter lists page says what is missing, `FilterLists` gains the field `lacksScriptlets`, and with Run scriptlets on pages off the scriptlets aren't downloaded (#321).
- A permission card goes away when its page closes or the person stops sharing the tab. Before, it stayed until someone answered it or it expired (#326).
- A call in a shared tab that the person stops right at its start ends as `Stopped`, where it could end as `Unavailable` with `browser.notShared` (#317).
- Browser requires Noldova Desktop 0.0.66 or later in the range `>=0.0.66 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.66 and the UI kit, `@noldova/ui.components.angular`, to 0.0.104 (#325).

## 0.0.13

- Browser blocks ads and trackers on every page, the person's and the teammates', on by default. A shield in the address field shows how many requests the page had blocked and opens Site details, which names the three hosts blocked most and turns blocking off for the site. Settings gains Block ads and trackers, Run scriptlets on pages, the sites blocking is off on, and a Filter lists page with Update now (#262).
- The filter lists are downloaded when blocking is first on, then once a day, and no package holds them. Until the first download is done, pages load unblocked and the shield says so. An app that wants blocking off at first sets `browser.blockAds` to `false` in its setting defaults (#262).
- `@noldova/browser` depends on the blocking engine, `@ghostery/adblocker` 2.20.3, which is under the MPL-2.0 and used unchanged. An app that ships Browser must accept that license for each of the engine's packages in `desktop.packaging.acceptedLicenses` (#262).
- A page that closes during a tool call ends the call at once as `Unavailable` with the new code `browser.pageClosed`, whatever the call waits for. Before, the call could wait for good, or fail with `browser.viewClosed`, which now only means that the page wasn't open when the call began. Past a non-resumable tool's point of no return, the result stays `OutcomeUncertain` and its message says the page was closed. `browser_tabs` leaves out a page that closes while it reads the list (#311).
- Browser is built with Angular's build tools 22.3.2, up from 22.2.6, which bring Vite 8.3.8 and its fix for GHSA-p4f5-76q4-ffq7. The window package pins Angular to 22.3.4, up from 22.3.3 (#296, #301).
- Browser requires Noldova Desktop 0.0.64 or later in the range `>=0.0.64 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.64 and the UI kit, `@noldova/ui.components.angular`, to 0.0.103 (#307, #313).

## 0.0.12

- A person can share an open tab with a recipient before a tool session starts. An app registers the recipient through `browser.shareTargets` and can bind later sessions to the same share. Apps can still offer individual sessions (#246).
- Site approval now lasts only for the current share, including when sharing with one session. Each click, keystroke, text entry, form submission or navigation in a shared tab needs a separate answer from the person. Earlier remembered choices no longer grant access (#246).
- Restored tabs show their saved icons before the pages load, including tabs in the background. Browser makes no network request to restore an icon. Changing origin or clearing browsing data removes the saved icon (#254).
- Browser requires Noldova Desktop 0.0.58 or later in the range `>=0.0.58 <0.1.0`. The window package pins Desktop's protocol and window packages to 0.0.58 and the UI kit, `@noldova/ui.components.angular`, to 0.0.92 (#290, #283).

## 0.0.11

- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.44 <0.1.0`, as `module.json`'s `noldovaDesktop` does, up from `>=0.0.43` (#217).
- `@noldova/browser.window` depends on Noldova Desktop's protocol and window packages at 0.0.44, up from 0.0.43, and on the UI kit, `@noldova/ui.components.angular`, at 0.0.74, up from 0.0.71 (#217).

## 0.0.10

- The person can let one teammate session use a tab of their own browsing, where their sign-ins live, from the tab row's "Let a teammate use this tab"; the main process gains `browser.sharePage`, `browser.stopSharing` and `browser.readShares`, and the windows hear the shares from the new event `browser.pageShares`. The new tool `browser_tabs` lists the session's own page and the tabs shared with it, and the acting and reading tools take an optional `tab`. Before a call acts in a shared tab, the person allows its site with sign-ins, once for the share or always in the chat; every click, typing, key and submit there asks each time, typing into a secret field is refused as `browser.secretInSharedTab`, and a page on a site the person hasn't allowed shows only its host. Frames from such sites are named but never read in a snapshot, a screenshot of a page holding one fails as `browser.frameNotShared`, and `browser_console` leaves out and counts what they wrote. A row under the tab's toolbar and the teammate's bar offer Stop sharing; closing the tab, the session ending or a restart ends a share too. `browser.openPage` returns the page's instance. SECURITY-MODEL.md's "Shared tabs" section says what a share lets an agent do (#198).
- `browser_navigate` fails at once as `browser.notOpened` when its address opens no page, such as an answer with no content or a download, no longer waiting until its deadline and naming the page it never left; a move that lands on the engine's error page fails as `browser.loadFailed` with the engine's reason, such as `ERR_CONNECTION_REFUSED`, where it returned the error page as a success; an `OutcomeUncertain` message carries the failure's own message (#201).
- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.43 <0.1.0`, as `module.json`'s `noldovaDesktop` does, up from `>=0.0.38` (#189, #195, #203, #208, #211).
- `@noldova/browser.window` depends on Noldova Desktop's protocol and window packages at 0.0.43, up from 0.0.38 (the same pull requests), on Angular at 22.3.3, up from 22.3.2 (#211), and on the UI kit, `@noldova/ui.components.angular`, at 0.0.71, up from 0.0.68 (#191, #211).

## 0.0.9

- A person's own click on a link to a site the workspace doesn't allow opens that site, as in any browser, and the site joins the workspace as a typed address's does; a middle, Ctrl or Cmd click opens it in a tab behind the page. An agent's click and a page's own navigation stay limited to the workspace's sites. `@noldova/browser.window`'s API gains `ViewRefusalEvent.isFromPress`, `ViewNewWindowEvent.isFromLink`, `PaneController.onRefusedPress` and `PaneHearing.onRefusedPress` (#123).
- `browser_navigate` fails at once when Noldova Desktop refuses its navigation at a redirect, as `OutcomeUncertain` with a message that names the refusal and the refused origin, no longer waiting until its deadline and reporting the page as still loading (#127).
- A permission request's title and details leave out the control characters of the page's text, and `browser_press_key` answers a key that holds a control character, a bidirectional control, U+2028 or U+2029 as an unknown key and sends nothing (#133).
- When a snapshot's search of closed roots runs out of time, its note names the first node that splits into several parts, no longer a lone parent such as `<body>` (#155).
- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.38 <0.1.0`, as `module.json`'s `noldovaDesktop` does, up from `>=0.0.17` (#109, #122, #129, #140, #149, #153, #162, #164, #178, #183).
- `@noldova/browser.window` depends on Noldova Desktop's protocol and window packages at 0.0.38, up from 0.0.17 (the same pull requests), on Angular at 22.3.2, up from 22.3.0 (#149, #153), and on the UI kit, `@noldova/ui.components.angular`, at 0.0.68, up from 0.0.33 (#89, #107, #111, #114, #116, #142, #147, #149, #153, #159, #178, #181, #185).
- The three packages take context's packages as peers at `>=0.0.20 <0.1.0`, up from `>=0.0.12` (#96, #100, #102, #174, #178).

## 0.0.8

- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.17 <0.1.0`, as `module.json`'s `noldovaDesktop` does, up from `>=0.0.14` (#44, #65).
- `@noldova/browser.window` depends on Noldova Desktop's protocol and window packages at 0.0.17, up from 0.0.14 (#44, #65), and on the UI kit, `@noldova/ui.components.angular`, at 0.0.33, up from 0.0.28 (#41, #52, #61).

## 0.0.7

- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.14 <0.1.0`, as `module.json`'s `noldovaDesktop` does, and follows each view's navigations from its opening, so a navigation that starts before any tool read the view is still waited on and reported as the page still loading (#259).
- A page's tab shows the site's favicon as its image, with the `public` glyph in its place while the page has none, while it loads, after it fails and in forced colours (#285).
- An agent's key that Noldova Desktop refuses as one of the app's shortcuts fails as `Refused` with `browser.shortcutRefused`, no longer as `OutcomeUncertain` (#294).
- Before each press, `browser_click` rates the element it lands on when that element is inside the referenced one, and when that element rates high and the referenced one didn't, presses nothing and refuses the call with the new code `browser.innerElementRiskier` (#24).
- A click on a `LABEL`, or on what it holds other than interactive content, is rated as a click on the control it activates; the pinned element-facts function in `webViews.json` changes with it (#25).
- Enter in a checkbox, a radio button or any other input of a form but a button or a reset button is rated as submitting that form (#26).
- `browser_press_key` answers a single control character, such as a carriage return or a line feed, as an unknown key and sends nothing; a named key such as `Enter` or `Tab` presses it (#21).
- A typed address is judged again against the settings' local origins inside its workspace's turn, so an origin Settings removed meanwhile is refused and never stored (#22).
- An agent's call on a page during a typed load stops that load's later redirects whether or not one has passed yet (#23).
- A field's value no longer shows in the names that `browser_wait_for` matches or that a confirmation card and a tool's result show (#30).
- `browser_type` types only into the element that holds the focus after it focused the field: an element outside the field, or none, fails as `Stale` with the new code `browser.focusMoved`, and a focused element inside the field whose risk is above what the person allowed fails with `browser.riskRose`; a new pinned function in `webViews.json` reads the focused element (#29).

## 0.0.6

- `browser.openPage` takes `profileKey` as optional: without one, the page opens in the person's own browsing, the workspace `links`, at `url` when given, for a command the person runs for themselves, such as an app's Open browser; its address goes through the origin check of `links` and isn't allowed first, as a link's is. An `instance` without a `profileKey` is refused as invalid arguments, so no agent session binds to the person's own browsing, and `links` given by name stays refused (#279).
- A form whose `aria-labelledby` id another tree of the page also uses is named from its own tree's element, as the browser resolves it, no longer from the first element of that id in the page (#273).

## 0.0.5

- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.13 <0.1.0`, as `module.json`'s `noldovaDesktop` does, and `@noldova/browser.window` takes Noldova Desktop's protocol and window packages as peers at `>=0.0.13 <0.1.0` (#159, #189, #196, #254, #258) and `@noldova/ui.components.angular` at `>=0.0.26 <0.1.0` (#161, #172, #186, #198, #202, #211, #217, #240, #256).
  The three packages take `@noldova/context.exceptions` and `@noldova/context.json` as peers at `>=0.0.12 <0.1.0`, and `@noldova/browser.window` (#236) and `@noldova/browser` (#242) now take `@noldova/context.core` as a peer, which each part's entry imports first; every context peer starts at 0.0.12 (#251).
- `browser_navigate`'s wait ends on a move within the document, `Page.navigatedWithinDocument`, which `webViews.json` now declares, unless the frame took a new document first (#157).
- `browser_navigate` takes a load only once the main frame has committed the document of the newest navigation started since its wait began, through `Page.frameStartedNavigating`, which `webViews.json` now declares; `browser_wait_for` says how long it waited and sends `Page.enable` before a load wait (#212).
- After the person allows a navigation, `browser_navigate` reads the page again and fails as `Stale`, moving nowhere, when its document or address changed since the card; once the move has loaded, a page that landed elsewhere than asked fails with the new code `browser.landedElsewhere`, as `OutcomeUncertain` (#193).
- Reload on a page that failed to load reloads the address that failed, read from the frame's `unreachableUrl`, and the card's From names it (#219).
- A frame's URL keeps its fragment in every tool's text and the console's navigation lines, and navigate's landing checks match a page at a fragment; the structured page still holds only the origin and path (#215).
- A Stop or Take over while `browser_navigate` allows a new site leaves the page where it was, and a queued call whose session ended takes no control of the page; both fail as stopped (#187).
- `browser_wait_for` hears a page again in each frame that navigates, and reads the page once more at its limit (#167).
- A view whose Runtime start fails stops its tracker, so a reference lookup on it gives nothing at once and the next use starts it again in full (#229).
- `browser_type` replaces what its field holds, and an empty text clears it, through a new pinned function in `webViews.json`; a field that isn't a text field gets the text at its caret, as before (#203).
  `browser_type` reads the document again after its text, and `browser_press_key` after a key other than Enter or Space, and fails as `OutcomeUncertain` when it changed; the documents state the window that remains for a click, Enter and Space (#207).
- `browser_press_key` with Shift and a letter sends its capital, and typed text, addresses and references count their length in code points, as the tools' schemas do (#208).
- A click on, or a screenshot of, an element the engine doesn't lay out, such as one under `display: none`, fails as not visible, `browser.notVisible`, instead of a protocol failure, and `browser_type` refuses such a field before any input (#209).
- A scrolled snapshot whose start falls inside an element its walk doesn't enter, such as an svg icon's path or a hidden part, starts at that element instead of giving only its ancestors' lines (#204).
- A click, a typed Enter or a pressed key that navigates the main frame is reported with the page the navigation loaded, or with the page's address and a still-loading note when the call's time ends first; `webViews.json` declares `Page.frameRequestedNavigation` and `Page.frameStoppedLoading` for it (#243).
- While the main frame waits for its next document, a call waits for it only as long as its time allows: `browser_snapshot` and `browser_screenshot` report the page still shown as still loading, `browser_console` answers at once, and an answer that reports a page still loading reads its address and title from the view's history (#246, #252).
  A click, typing, a key press or a navigation whose page is still loading at the call's read margin fails as `Unavailable` with the new code `browser.pageLoading`, before any input.
- `browser_screenshot` reads the frame again after its capture and fails as `Stale`, keeping no image, when the page went to another document meanwhile, so an image never carries another document's origin (#263).
- The element facts that rate a click's or an Enter's risk take the form the engine resolves in the element's own tree, so a button in a shadow root no longer takes the page's form of the same id; the pinned function in `webViews.json` changes with it (#265).
- The workspace key `links` is the module's own: `browser.openPage` refuses it as invalid arguments, and a tool call whose session is bound to it fails as `Unavailable` with `browser.unbound`, so an agent never acts in the person's own browsing (#266).
- A typed address that Noldova Desktop refuses stays in the field, marked invalid and described by the refused page's heading, until the person edits it or enters again (#163).
- Enter held down in the address field enters the address once; an entered address still waiting for its answer is left when another navigation starts, a load starts, an agent's call that can move the page starts, or the person presses Stop or Escape; and the lock and "Not secure" show only beside the page's own address (#199).
  `@noldova/browser.protocol` exports `TypedAddressLeft`, `TypedAddressAnswerKind.Left` and `TypedAddressRequest`'s `instance`.
- A typed private address or a name in `.local` with no scheme defaults to `http:`, or to the scheme of the single site Sites on this computer or network names at its host and port (#218).
- Ctrl+L (Cmd+L on macOS), Escape and F6 work while the page has the focus; Escape stops a loading page, from the `stop` loading key `webViews.json` now declares, and reaches a page that loaded (#237).
- A page's new window opens only for a request that used the person's press, or from a site in the new setting Allow pop-ups, `browser.popupSites`; any other is blocked, with Pop-up blocked in the toolbar, whose menu opens the pop-up or always allows pop-ups from its host (#234).
- A middle, Ctrl or Cmd click on a link opens its tab at once for each click, behind the page (#91).
- A link in another site's frame to a site the workspace doesn't allow shows the refused page in that frame, naming the view "<app>'s browser" (#99).
- Every text of the pane that names the module says "<app>'s browser", or "this browser" while the app's name is unknown (#183); the new-window notice starts with a capital, and the local-sites hint and setting ask for the address with its scheme (#173).
- The agent bar's button reads and is named Stop teammate, apart from the toolbar's Stop (#174), and the teammate tag ends with its ellipsis at the page's right edge instead of being cut off (#170).
- A request notice is announced only when its text changes (#175), and a stopped pop-up's notice and a typed address's refusal stay through the same load's commit, title, stop and failure (#225).
- A restored page whose record can't be read shows "This page can't open again" with Close instead of staying blank (#164), and such a page opened again shows in its tab (#221).
- A restored tab that hasn't shown yet comes forward at its kept address when `browser.openPage` names its instance with another address (#270).
- A restored tab whose claim failed keeps a page that a run here claims while the tab's record is read, instead of marking it moved to another window (#271).
- A zoom event whose factor isn't a finite number above zero is dropped instead of showing "NaN%", and the window part asks to be rebuilt instead of failing when it deactivates during a reconnect (#272).
- Closing a page's tab drops its refusal (#220) and a pending place it never showed (#223), and a page closed while its tab awaits its claim or its view opens no view and keeps no agent or record (#224).
- A page whose view is opening keeps its place in the window, so a run of `browser.openPage` on another workspace fails and one on its own brings it forward (#226).
- New page and Ctrl+T are off on a page whose view never opened or has closed, and open nothing beside it (#268).
- The find bar and More's Find on page work only while the page loads or is loaded; an open bar closes when its page leaves those states, giving Reload a focus it held, and a page that comes back from another window shows no bar (#264).
- When another window takes the shown page while the focus is inside it, the focus moves to the state's Close (#200).
- A tab keeps its title while its page loads without one of its own, a title that only repeats the page's address included, and shows the address only once a load ends without a title, so a restored tab no longer reads New tab and then its address before its title (#261).
- Tests and CI: the zoom and scroll reset in the window specs (#166), an end-to-end request's answer limit and a failed test's trace (#169), the downloads folder check after a refusal (#180), the window run's session logs and pinned headless shell (#184, #190), commits, failed loads and a renderer's end in `views.log` (#214), the page keys spec's wait for a painted page (#247), the fixture app's committed lockfile (#249), vitest at 5.0.5 (#231), context's development pins at 0.0.9 and 0.0.10 (#177, #192), and the workflows at `.github`'s v2.41.0, v2.41.1, v2.41.2 and v2.41.4 (#182, #206, #228, #233).
  The packages are unchanged by these.

## 0.0.4

- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.8 <0.1.0`, as `module.json`'s `noldovaDesktop` does, and `@noldova/browser.window` takes Noldova Desktop's protocol and window packages as peers at `>=0.0.8 <0.1.0` (#71, #80, #82, #94, #101) and `@noldova/ui.components.angular` at `>=0.0.17 <0.1.0` (#73, #109).
- A typed address whose host holds a star, written, full-width or percent-encoded, is refused as not an address, and an origin that an earlier version kept that way is dropped when the module updates.
- `browser_snapshot` takes `interactive`, the elements an agent acts on and the headings, `depth`, 1 to 100 levels, and `part`, one element's subtree by a reference an earlier snapshot gave; its answer is bounded at 128 KiB, cut at a line's end with a note on how to read more (#78).
  A reference no snapshot gave fails as `Refused` with the new code `browser.unknownReference`, and one whose element left the page as `Refused` with `browser.staleReference`.
  The snapshot comes from one in-page function pinned in `webViews.json`, which no longer declares `Accessibility.getRootAXNode` or `Accessibility.getPartialAXTree` with its relatives.
- A snapshot under a node whose children pass one reply reads them one element at a time, with `DOM.describeNode` at depth 1, which `webViews.json` now allows, and the walk sends its next reads together, so a page of thousands of rows under one element is read within the call's time (#69).
- Click, type and press-key read the element they act on for their risk check with one pinned function, `ElementFactsScript`, which `@noldova/browser.protocol` exports, instead of the whole document, so they work on a page whose document passes one reply; `webViews.json` adds `DOM.resolveNode` and `Runtime.releaseObject` for it and allows `DOM.getDocument` at depth 0 only (#66).
- A click presses an element that shows at its centre where it is, without scrolling the page; any other element is scrolled to first, and pressed once the page rests (#85).
- Typing into a field that replaces itself when it takes the focus, as some sites' search boxes do, fails as a changed page, `Stale`, which asks for a new snapshot, instead of an uncertain outcome (#103).
- A page's own refused navigation to a public site that isn't among the workspace's sites is headed "This workspace doesn't allow" and the origin, and says the address isn't among the sites the workspace allows; `@noldova/browser.protocol` exports `AddressLimits` (#98).
- Reload on a crashed page loads its address again (#105).
- Tests and CI: the end-to-end workflows for the page's placement and states (#106), each agent tool on a real page (#89), a crash's pending calls (#90), Bluetooth on every system (#102) and a person's refused link click (#112); the test app's start, close and downloads folder (#65, #87, #97), a failed test's attachments (#64) and click-in-view's placement (#111); and the workflows at `.github`'s v2.40.0 (#75, #96, #114).
  The packages are unchanged by these.

## 0.0.3

- `@noldova/browser` takes Noldova Desktop's protocol and runtime packages as peers at `>=0.0.3 <0.1.0`, as `module.json`'s `noldovaDesktop` does, and `@noldova/browser.window` takes Noldova Desktop's protocol and window packages as peers at `>=0.0.3 <0.1.0` (#20, #58).
  A page's own refused top-level navigation, which Noldova Desktop reports since 0.0.3, now shows the pane's refused state naming the refused origin, and a refused page with no origin of its own, such as `about:srcdoc`, is named by its address (#58).
- An agent's call marks the page's view as controlled with Noldova Desktop's `setControlledAsync` for as long as the agent controls the page, so a page in a hidden tab keeps drawing and an agent's press reaches a document it loaded while hidden.
  A call whose view can't be marked does nothing and fails as `Unavailable` with the new code `browser.notControlled`; a view marked by an earlier start of the runtime part, which no control holds, stops being marked (#42).
- A page whose accessibility tree is too large for one reply is still snapshotted, read a part at a time with `Accessibility.getRootAXNode` and `Accessibility.getChildAXNodes`, which `webViews.json` now declares with `Accessibility.enable` and `Accessibility.disable` (#52).
  On such a page, a key press reads the focused element, `browser_wait_for` checks the page's shown text with a fixed page script, and the snapshot reads from where the page is scrolled to, through the read-only calls `webViews.json` adds for them (#55).
- The teammate's bar shows for as long as an agent controls a page, from its first call until the page closes, the person takes over or stops the agent, or the session ends, rather than once per call (#54); the page's tab shows no accent underline while an agent uses it (#51).
- Each approval card names the element and the site, such as `Click "Choose Team" on docs.example.com` (#31).
- The tab row of a group that holds a Browser page has a New page button, from the page document's tab-row menu place `browser.pageTabRow` in `menus.json` (#32).
- Find on page opens a find bar under the toolbar, from More or `Mod+F` (#35).
- A refused request's notice that comes while a page loads stays through that load, its commit and its failure (#24).
- A new page's tab reads "New tab", its address field stays empty and its record keeps no address while its view is at `about:blank`, whether or not the window part heard the view's start there; before, the tab could read "about:blank" (#62).

## 0.0.2

- The packages are published through npm's trusted publishing, with provenance, so the release stores no token.

## 0.0.1

- The first version of `@noldova/browser`, `@noldova/browser.window` and `@noldova/browser.protocol`, under the MIT License.
  The three packages move together.
- `@noldova/browser` holds `module.json`, `settings.json` and `webViews.json` and the runtime part, and exports `./runtime`, with `RuntimePart` and `BrowserLimits`, and `./window`, which re-exports the window package.
  It takes context's `@noldova/context.exceptions` and `@noldova/context.json` as peers at `>=0.0.7 <0.1.0`, and its exceptions extend context's `Exception` through one base, `BrowserRuntimeException`.
  It reads the window part's requests with the protocol's `fromJson`, so a request with a field it doesn't name is refused.
- `@noldova/browser.protocol` holds what the runtime and window parts share: the tool names, methods and events, the page scripts, the address kinds and local sites, and the enums `AddressKind`, `PageAction`, `PageActivityState`, `TypedAddressAnswerKind` and `TypedAddressRefusal`, whose values are their members' names.
  Each message the runtime and window parts exchange is a model class with `toJson` and a static `fromJson`, which refuses a malformed or unknown field with context's `JsonException` naming the field's path: `PageRecord`, `PageRequest`, `PageClaim`, `HeldPages`, `PageAgent`, `PageActivity`, `PageBox`, `PagePoint`, `PageRefusal`, `OpenPagesRequest`, `PageStopRequest`, `BrowsingDataRequest`, `TypedAddressRequest`, `TypedRedirectRequest`, `TypedAddressAllowed` and `TypedAddressRefused`, and `TypedAddressAnswerReader` reads either typed-address answer.
  It takes context's `@noldova/context.json` and `@noldova/context.exceptions` as peers at `>=0.0.7 <0.1.0`.
- `@noldova/browser.window` holds the window part, `windowPart`, with `PaneController`, `PaneHearing`, `PaneStates`, `PaneStatus`, `PlaceholderTracker`, `PopupOffer` and the view events, `ViewEvent` and its ten kinds' classes, the enums `AddressRefusal`, `PaneState`, `RefusedRequest` and `ViewEventKind`, and its exceptions' base, `BrowserWindowException`, with `PaneUnavailableException`.
