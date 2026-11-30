# Treng

A mobile-first web app for learning English words with flashcards. A card shows a picture and a word; tap it to see the Ukrainian translation, swipe right if you know the word, left to see it again a few cards later.

> **Status:** early prototype. The pictures are random placeholders, progress stays in one browser, and about half of the translations still need a person to check them.

## Getting started

Requires **Node.js 20.9 or newer**.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Swiping works with a mouse too.

| Command                  | What it does                                                     |
| ------------------------ | ---------------------------------------------------------------- |
| `npm run dev`            | Dev server with hot reload                                       |
| `npm run build`          | Build the static site into `out/`                                |
| `npm run start`          | Serve `out/` as Firebase Hosting would, at http://localhost:5050 |
| `npm run deploy`         | Build and publish to Firebase Hosting                            |
| `npm run deploy:preview` | Build and publish to a preview URL that expires in 7 days        |
| `npm run lint`           | Run ESLint                                                       |

The word list and translations are edited with local tools in [`tools/`](tools/README.md), a separate package that is not deployed.

## Tech stack

Next.js 16 (Pages Router), React 19, TypeScript, Tailwind CSS 3 and Sass, [Motion](https://motion.dev/) for dragging and animations. The site is a static export served by Firebase Hosting; there is no server code.

## Features

- **Cards:** swipe right ("know") or left ("again"), or use ✕ / ✓ and ← / →. Tap, Space, ↑ or ↓ shows the translation. ↺, Backspace or Ctrl/Cmd+Z undoes a swipe.
- **Quiz:** the word and three Ukrainian translations to pick from (tap or 1, 2, 3). Switch between Cards and Quiz above the progress bar.
- **Sessions:** words still being learned come first, then new words from the learner's level up. New words are shuffled by a saved seed, so the order stays the same between sessions.
- **Account** (`/account`): progress and streak, the word list with search and filters, settings and profile.
- **Progress** is saved in `localStorage` under `treng:v1`. There is no sign-in.
- **Offline and installable:** after the first visit the app works without a network (except pictures) and can be added to the home screen. When a new version is deployed, a banner offers to update.

## Project structure

```
src/
├── components/     # Deck, card, quiz, layout, update banner, account tabs
├── data/           # Word lists, word edits, Ukrainian translations
├── lib/            # Saved state, word loading, stats and sessions, quiz options
├── pages/          # / (learning) and /account
└── styles/
public/             # Service worker, manifest, icons; data/ is built (not in git)
scripts/
├── build-words.mjs # Writes the word list and translations into public/data/
└── build-sw.mjs    # Writes the file list and version into out/sw.js
tools/              # Word list imports, LLM translation, admin app (not deployed)
```

## Words and translations

- **Words:** the [Oxford 3000 and 5000](https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000) lists (5975 words, A1–C1) and the C2 words of the [Octanove Vocabulary Profile](https://github.com/openlanguageprofiles/olp-en-cefrj) (954 words). Changes from the admin app are in [`word-edits.json`](src/data/word-edits.json).
- **Translations** by word id are in [`uk.json`](src/data/translations/uk.json). They come from Wiktionary, picked and filled in by an LLM. The ones the LLM changed or wrote itself wait for review in [`translations-uk-review.json`](tools/data/translations-uk-review.json).
- **Ids must stay stable,** because progress is saved by id. An Oxford id is the entry link plus the part of speech (`lie1_1-verb`, `lie2_1-verb`), since one word can have several entries; an Octanove id is `octanove_` plus the word and the part of speech (`octanove_abhor-verb`).

## Deploy

One-time setup, after creating a project in the [Firebase console](https://console.firebase.google.com/):

```bash
npx firebase login
npx firebase use --add
```

Then `npm run deploy`. A change from the admin app goes live with the next deploy. The words and translations are files of their own (`/data/`), not part of the JS: the app loads them at start, and the service worker keeps them apart from the app's version, so new words need no update banner. An installed app shows them on the launch after the one that downloaded them. Rules for caching and URLs are in [`firebase.json`](firebase.json). The service worker runs only in a production build: try it with `npm run build && npm run start`.

## Licenses

- The Oxford lists belong to Oxford University Press. They are fine for a prototype; before publishing, get permission or switch to an open list.
- The Octanove list and Wiktionary are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/): the app must credit them, and the data built from them is shared under the same license.

## Roadmap

- Sign-in and syncing progress between devices
- Pictures that match the word
- Credits for Wiktionary and Octanove in the app
- Review the translations
