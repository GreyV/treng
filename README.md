# Treng

A mobile-first web app for learning English vocabulary with swipeable flashcards. Each card shows a picture and a word; tap it to see the Ukrainian translation, swipe right if you know the word, or left to see it again a few cards later.

> **Status:** early prototype. Words come from the Oxford 3000 and 5000 lists, pictures are random placeholders, progress is saved only in the browser, and many translations still wait for a person to check them.

## Tech stack

- [Next.js](https://nextjs.org/) 16 (Pages Router) and React 19
- TypeScript
- Tailwind CSS 3 and Sass
- [Motion](https://motion.dev/) for dragging and animations

## Getting started

Requires **Node.js 20.9 or newer**.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Swiping is touch-only for now, so on a desktop use your browser's device emulation (in Chrome DevTools: *Toggle device toolbar*).

## Scripts

| Command                  | What it does                                                           |
| ------------------------ | ---------------------------------------------------------------------- |
| `npm run dev`            | Start the dev server with hot reload                                   |
| `npm run build`          | Build the static site into `out/` and fill in the service worker       |
| `npm run start`          | Serve `out/` as Firebase Hosting would, at http://localhost:5050       |
| `npm run deploy`         | Build and publish to Firebase Hosting                                  |
| `npm run deploy:preview` | Build and publish to a temporary preview URL that expires in 7 days    |
| `npm run lint`           | Run ESLint                                                             |

The word list and translations are built and edited with local tools in [`tools/`](tools/), a separate package that is not part of the site: see [tools/README.md](tools/README.md).

## Deploy

The app is a static site: `next build` exports it to `out/` (`output: 'export'` in [`next.config.js`](next.config.js)), and [Firebase Hosting](https://firebase.google.com/docs/hosting) serves it. There is no server code, so the free Spark plan is enough. The word data is built into the site, so a change made with the [admin app](tools/README.md#admin-app) goes live with the next deploy: commit it, then `npm run deploy`. The admin app itself is not deployed.

One-time setup, after creating a project in the [Firebase console](https://console.firebase.google.com/):

```bash
npx firebase login
npx firebase use --add    # pick the project; writes .firebaserc, which is committed
```

[`firebase.json`](firebase.json) sets how files are served:

- `/account` serves `account.html` (`cleanUrls`), and an unknown path gets `404.html`. There is no catch-all rewrite to `index.html`: every page has its own HTML file, and a JS file that is gone after a deploy should fail as a 404, not come back as HTML.
- Files in `/_next/static/` have a hash in their name, so browsers keep them for a year (`immutable`). Everything else, HTML and `sw.js` included, is `no-cache`: the browser checks for a new version on every load, so a deploy shows up at once.

`npm run start` runs the Hosting emulator with these rules, without a Firebase project. Each deploy is a release in the console (Hosting → Release history), where an earlier one can be rolled back in one click.

### Installing

The app can be installed to the home screen or as a desktop app: "Install" in Chrome's address bar or menu, "Add to Home Screen" in Safari's share menu. [`public/manifest.webmanifest`](public/manifest.webmanifest) gives the name, a standalone window and the icons; [`_document.tsx`](src/pages/_document.tsx) links it, with the icons for browser tabs and iOS and a theme color for each color scheme. Chrome offers to install only over HTTPS (or on localhost) and with the service worker running.

The icons in [`public/icons/`](public/icons/) are drawn in `icon.svg` (rounded corners, for browsers) and `icon-maskable.svg` (full square with the artwork in the middle 80%, which Android may cut to a circle). `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` (180 px, full square, as iOS rounds it) and the 16 and 32 px images in `favicon.ico` are rendered from them; after changing an SVG, render the PNGs again at the same sizes.

### Offline and updates

After the first visit the app works without a network. The service worker in [`public/sw.js`](public/sw.js) saves every file of the build in Cache Storage when it installs: the pages, JS, CSS and fonts, and with the JS the word list and translations. From then on pages and files come from that cache first, online or not. A page that is not in the cache comes from the network, or offline from the cached 404 page. Pictures come from picsum, another origin, and are not saved, so offline a card shows no picture. Progress is in `localStorage` either way.

`npm run build` runs [`scripts/build-sw.mjs`](scripts/build-sw.mjs) after `next build`. It writes the list of files and a version, a hash of their contents, into `out/sw.js`, so a deploy that changes any file brings a new service worker. The browser looks for one on every page load, and the app asks again each time it comes back to the screen. The new version installs next to the running one and waits, and a banner says it is ready ([`UpdateBanner.tsx`](src/components/UpdateBanner.tsx)): **Update** reloads the page with the new version, **Later** keeps the old one until every tab of the app is closed. The app never changes version by itself in the middle of a session.

The service worker runs only in a production build, so try it with `npm run build && npm run start`; `next dev` removes one left on its origin. DevTools → Application → Service workers has an Offline switch and shows the waiting version.

## Project structure

```
src/
├── components/
│   ├── SwipeableCards.tsx   # The deck: queue, stack, buttons, undo
│   ├── Card.tsx             # One card: drag, tilt and fly-out animation
│   ├── CardContent.tsx      # The word shown over the image
│   ├── QuizDeck.tsx         # Quiz mode: the word and three translations to pick from
│   ├── Layout.tsx           # Header with navigation, wraps every page
│   ├── UpdateBanner.tsx     # Registers the service worker, shows "new version"
│   └── account/             # Account tabs: progress, words, settings, profile
├── data/
│   ├── oxford.json          # Oxford 3000/5000 words (generated)
│   ├── word-edits.json      # Words added, hidden or changed in the admin app
│   ├── merge-words.mjs      # Applies word-edits.json to the Oxford list
│   ├── translations/uk.json # Ukrainian translations by word id (generated, edited in the admin app)
│   └── words.ts             # Turns them into cards
├── lib/
│   ├── store.ts             # Saved state (localStorage) and actions that change it
│   ├── stats.ts             # Counts, streak, session building
│   └── quiz.ts              # Answer options for the quiz
├── pages/
│   ├── index.tsx            # Learning page: one session of cards
│   └── account.tsx          # Account page (?tab=progress|words|settings|profile)
├── styles/
│   └── globals.scss         # Tailwind layers and global styles
└── types.ts                 # Shared types (CardData, props)
public/
├── sw.js                    # Service worker: the app offline (a template, filled in by the build)
├── manifest.webmanifest     # Name, colors and icons for installing the app
└── icons/                   # App icons: SVG sources and the PNGs made from them
scripts/build-sw.mjs         # Writes the file list and version into out/sw.js
tools/                       # Local tools for the word data, not deployed (own package.json)
├── scripts/                 # Oxford, Octanove and Wiktionary imports, LLM translation
├── admin/                   # Admin app (Vite + React)
└── data/                    # Script inputs and reports, not loaded by the app
```

## How it works

- **Cards** are `{ id, text, pos, level, translations, image }` objects from [`src/data/words.ts`](src/data/words.ts), passed to `<SwipeableCards data={...} />`. The picture is a random [picsum](https://picsum.photos/) photo seeded by the word id, so it stays the same for a word but has nothing to do with it.
- **The deck** is a queue; the top three cards are shown as a stack. Swiping right ("know") removes the word. Swiping left ("again") puts it back three cards later (`REQUEUE_GAP` in [`SwipeableCards.tsx`](src/components/SwipeableCards.tsx)). When the queue is empty, a "Start over" button appears.
- **A swipe counts** when the drag distance plus a bit of the release speed passes 120px (`SWIPE_THRESHOLD` and `VELOCITY_WEIGHT` in [`Card.tsx`](src/components/Card.tsx)), so a short fast flick also works. Otherwise the card springs back. Touch and mouse both work.
- **Translation:** tap or click the card (or press Space, ↑ or ↓) to show the translations under the word, tap again to hide them. A drag does not count as a tap. Each card starts hidden, also when it comes back. A word without a translation shows "No translation yet". The word list in the account shows translations too, and its search finds words by them.
- **Buttons and keys:** ✕ / ← and ✓ / → swipe the top card with the same animation; ↺, Backspace or Ctrl/Cmd+Z undo the last swipe.
- **Quiz mode:** the switch above the progress bar changes between Cards and Quiz; the choice is saved in settings and starts a new session. The quiz shows the English word and three Ukrainian translations: the word's main translation and the main translations of two other words, of the same part of speech when possible, never one of the word's own meanings ([`src/lib/quiz.ts`](src/lib/quiz.ts)). Pick one with a tap or 1, 2, 3. A right answer marks the word known and the next word comes by itself; a wrong one shows the right answer and all the word's translations, marks the word as learning and brings it back a few words later with new options; Enter, Space or → goes on. Only words with a translation are asked. There is no undo in the quiz.
- **Callbacks:** `onSwipeLeft(id)` and `onSwipeRight(id)` on `SwipeableCards` receive the id of the swiped card. Undo calls `onUndo(id, dir)`.
- **Progress** is saved in `localStorage` under `treng:v1` ([`src/lib/store.ts`](src/lib/store.ts)); there is no login, so it stays in one browser. Each swipe updates the word's status (new → learning → known) and today's counts; undo reverts both.
- **Sessions** take the words still being learned first, then new ones, up to the session size from settings. New words start at the English level from the profile and go up, easiest level first; easier words are skipped as most likely known. Within a level, new words are shuffled by a seed saved in settings, so the order is random but the same in every session, and a word keeps its place when others are learned; "New order" in settings picks a new seed and turns shuffle on; the next session uses it. With shuffle off they go in list (alphabetical) order. Known words are skipped.
- **Account** (`/account`) shows progress (counts, today vs. daily goal, streak, last 7 days), the word list with filters and manual status changes, settings (session size, repeat gap, shuffle and a new random order, reset progress) and the profile (name, avatar, level, daily goal).

### Word list

The words are the [Oxford 3000 and 5000](https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000) lists, 5975 entries from A1 to C1, and the C2 words of the [Octanove Vocabulary Profile C1/C2](https://github.com/openlanguageprofiles/olp-en-cefrj), 954 entries that the Oxford list does not have. Each entry is one headword with one part of speech and a CEFR level. [`src/data/oxford.json`](src/data/oxford.json) is built by `npm run import:oxford` and [`src/data/octanove-c2.json`](src/data/octanove-c2.json) by `npm run import:octanove`, both in [`tools/`](tools/README.md).

Progress is stored by id, so ids must stay stable. An Oxford id is the Oxford entry link plus the part of speech (`abandon_1-verb`, `lie1_1-verb`, `lie2_1-verb`), because one entry can cover several parts of speech and one word can have several entries. An Octanove id is `octanove_` plus the word and the part of speech (`octanove_abhor-verb`).

The Oxford lists belong to Oxford University Press. They are fine for a prototype; before publishing the app, get permission or switch to an open list such as the CEFR-J Wordlist. The Octanove Vocabulary Profile is by Octanove Labs under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/): the app must credit it, and the word list built from it is shared under the same license.

### Translations

Ukrainian translations are stored by word id in [`src/data/translations/uk.json`](src/data/translations/uk.json) (`{ "light_2-adjective": ["світлий", "легкий"] }`), so a word's translation survives a rebuild of the word list. They are collected from Wiktionary and picked and checked by an LLM; words are added, hidden or changed in [`src/data/word-edits.json`](src/data/word-edits.json), applied by [`merge-words.mjs`](src/data/merge-words.mjs). Both files are written by the tools in [`tools/`](tools/README.md) and committed like any other change.

Wiktionary content is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The app must credit Wiktionary, and the translations built from it are shared under the same license.

Images are shown with `next/image` in `unoptimized` mode (a static export has no image optimizer), so the browser loads them straight from picsum and keeps them in its HTTP cache. A new image host needs no config.

## Roadmap

- Sign-in and syncing progress between devices
- Pictures that match the word
