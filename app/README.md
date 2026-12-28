# Noldova Browser

**Scope:** The app whose only module is Browser, on Noldova Desktop.

## What it is

`app/package.json` names the app under `desktop`, as Noldova Desktop's [BUILD.md](https://github.com/noldova-com/desktop/blob/main/documents/BUILD.md#an-apps-inputs) says, and lists the module `browser`.
`src/noldova.browser.window.app/` is its window: `src/main.ts` starts Noldova Desktop's window with what the build writes in `_build/generated/`.
Everything a person sees comes from the module and from Noldova Desktop, so the app has no code of its own.

In Settings, open Browser and look under Links to see whether this is your default browser.
Choose Make default to ask the system to change it.
On Windows, make the choice in Windows Settings and return to Browser to see the result.
Web links from other programs open in new tabs, including when Browser has to start first.
When you open a saved page such as `Trip.html` from the file manager, Browser shows the page and loads only pictures and styles from the `Trip_files` folder beside it.

The app runs the module of its own commit, never a released one.
That's why `package.json` and `package-lock.json` leave Browser's packages out: `npm run app:prepare` at the repository's root builds them, copies `app/` to `_build/app` and adds them there.
Every other package is pinned exactly, at the versions the module's own tests use.
A pull request that gives the module a new outside dependency, or moves one, therefore changes `app/package.json` and its lock file too, as it does for the test app; a version pull request of the module changes nothing here.

Its official build runs in another repository, which signs it, from a commit on `main` that passed "Build and test".
It looks for updates only at the address that `updateFeed` names, since `noldova-com/downloads`, where it releases, also holds other apps' releases.
`desktop.supportedTargets` is left out until a target's build has been tried on that system, so a build makes every target and names none as supported.

The window has no status bar, no button for a left dock, and no Back, Forward and Settings in its title bar, which `statusBar`, `titleBarLeftDock` and `titleBarNavigation` leave out: each tab has its own Back and Forward.
`browserModule` says that the app is a browser itself, so it doesn't ask which browser opens a link.
Settings is in the app menu on macOS and in each tab's More menu everywhere.
What the bell and an update have to say shows at the title bar's end while there is something, and Notifications in the View menu opens the list at any time.
About's releases link leads to the releases of `noldova-com/downloads` whose tag has `browser-`, since that repository's latest release can be another app's.

The icon comes from `@noldova/brand`.
`assets/dictionaries` holds the spelling dictionary: the en-US Hunspell dictionary from SCOWL, under the terms in `en-US-SCOWL.txt` and `HUNSPELL-DICTIONARIES-COPYING.txt` beside it.

What the app keeps on the person's computer and what it sends is in [PRIVACY.md](PRIVACY.md).
A change to either belongs there in the same pull request.

## Its check

The job "Package unsigned" of `.github/workflows/build-and-test.yml` prepares the app with `--in-place`, packages it for Linux x64, starts it and quits it, on every pull request and on `main`.
"All targets" requires it, so a change that breaks the app holds its own merge.

## Commands

Each runs at the repository's root, after `npm ci`.

| Command | What it does |
|---|---|
| `npm run app:prepare` | Builds the module and the app in `_build/app` |
| `npm start --prefix _build/app` | Starts the app that is built there |
| `npm run app:prepare -- --in-place` | Builds the app in `app/` itself, for a packaging run on a checkout nobody works in |
| `npm run app:prepare -- --refresh-lockfile` | Writes `app/package-lock.json` again after a dependency changed |
