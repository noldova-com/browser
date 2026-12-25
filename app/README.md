# Noldova Browser

**Scope:** The app whose only module is Browser, on Noldova Desktop.

## What it is

`app/package.json` names the app under `desktop`, as Noldova Desktop's [BUILD.md](https://github.com/noldova-com/desktop/blob/main/documents/BUILD.md#an-apps-inputs) says, and lists the module `browser`.
`src/noldova.browser.window.app/` is its window: `src/main.ts` starts Noldova Desktop's window with what the build writes in `_build/generated/`.
Everything a person sees comes from the module and from Noldova Desktop, so the app has no code of its own.

The app runs the module of its own commit, never a released one.
That's why `package.json` and `package-lock.json` leave Browser's packages out: `npm run app:prepare` at the repository's root builds them, copies `app/` to `_build/app` and adds them there.
Every other package is pinned exactly, at the versions the module's own tests use.
A pull request that gives the module a new outside dependency, or moves one, therefore changes `app/package.json` and its lock file too, as it does for the test app; a version pull request of the module changes nothing here.

The app names no update feed, so it looks for updates in this repository's releases, where there are none.
An app that releases into a repository it shares with other apps names a feed of its own, since it could otherwise take another app's newest release for its update.

The icon comes from `@noldova/brand`.
`assets/dictionaries` holds the spelling dictionary: the en-US Hunspell dictionary from SCOWL, under the terms in `en-US-SCOWL.txt` and `HUNSPELL-DICTIONARIES-COPYING.txt` beside it.

## Commands

Each runs at the repository's root, after `npm ci`.

| Command | What it does |
|---|---|
| `npm run app:prepare` | Builds the module and the app in `_build/app` |
| `npm start --prefix _build/app` | Starts the app that is built there |
| `npm run app:prepare -- --in-place` | Builds the app in `app/` itself, for a packaging run on a checkout nobody works in |
| `npm run app:prepare -- --refresh-lockfile` | Writes `app/package-lock.json` again after a dependency changed |
