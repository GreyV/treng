# Treng tools

Local tools for the app's word data: the Oxford and Octanove word list imports, Ukrainian translations from Wiktionary and an LLM, and an admin app for words and translations. They are a separate package, not part of the site: nothing here is built or deployed. They write the app's data files in [`../src/data/`](../src/data/), which are committed like any other change; their own inputs and reports stay in [`data/`](data/).

```bash
cd tools
npm install
```

| Command                     | What it does                                                   |
| --------------------------- | -------------------------------------------------------------- |
| `npm run import:oxford`     | Rebuild the word list from the Oxford site                     |
| `npm run import:octanove`   | Rebuild the C2 words from the Octanove list                    |
| `npm run import:wiktionary` | Collect Ukrainian translations from Wiktionary                 |
| `npm run translate`         | Pick and check translations with an LLM                        |
| `npm run translate:gemini`  | The same with Gemini, in steps, until all words are done       |
| `npm run admin`             | Admin app for words and translations, at http://localhost:3001 |
| `npm run typecheck`         | Type-check the admin app                                       |

All commands run in `tools/`, and the paths below are relative to it unless they start with `src/`, which is the app's `src/` in the repository root.

```
scripts/
├── import-oxford.mjs        # Builds src/data/oxford.json
├── import-octanove.mjs      # Builds src/data/octanove-c2.json
├── import-wiktionary.mjs    # Builds data/wiktionary-uk.json
├── translate.mjs            # Builds src/data/translations/uk.json
└── lib/translate.mjs        # Prompt, LLM call and checks, shared with the admin app
admin/                       # Admin app (Vite + React)
├── api.mjs                  # Its API: reads and writes the data files
└── src/                     # Its pages: words, review, translate
data/                        # Script inputs and reports, not loaded by the app
```

## Word list

`npm run import:oxford` rebuilds `src/data/oxford.json` from the [Oxford 3000 and 5000](https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000) lists (it downloads the list page); `npm run import:oxford -- page.html` reads a saved copy. Ids must stay stable, since the app saves progress by id: see the main [README](../README.md#words-and-translations).

`npm run import:octanove` rebuilds `src/data/octanove-c2.json` from the C2 words of the [Octanove Vocabulary Profile C1/C2](https://github.com/openlanguageprofiles/olp-en-cefrj) (it downloads the CSV from GitHub); `npm run import:octanove -- list.csv` reads a saved copy. Words the Oxford list already has with the same part of speech are left out, so run it after `npm run import:oxford`. Where the list gives two spellings (`maneuver/manoeuvre`), the script keeps the one the Oxford list would use: `-ize`, otherwise British. The list is CC BY-SA 4.0, see the main [README](../README.md#licenses).

## Translations

Ukrainian translations are built in two steps and stored by word id, so a word's translation survives a rebuild of the word list.

1. `npm run import:wiktionary` reads English Wiktionary as extracted by [kaikki.org](https://kaikki.org/dictionary/English/) (a ~530 MB download, kept in `.cache/`, which git ignores, so it happens once; `--refresh` downloads a fresh dump, and `npm run import:wiktionary -- English.jsonl.gz` reads another copy) and writes the Ukrainian translations of our words, each with the meaning it belongs to, to [`data/wiktionary-uk.json`](data/wiktionary-uk.json). Words are matched by text and part of speech. British spellings follow Wiktionary's link to the main spelling (colour → color), and a word with nothing for its part of speech gets the translations of its other parts of speech. About 5460 of the 6929 words get something.
2. `npm run translate` sends the words to an LLM in requests of 40, with the Wiktionary candidates. The model picks up to three translations per word, most common meaning first, fixes wrong ones and fills in the words Wiktionary does not have. The result goes to `src/data/translations/uk.json` (`{ "light_2-adjective": ["світлий", "легкий"] }`), which the app reads; until the first run it is an empty `{}`. Every word the model corrected or added from scratch goes to `data/translations-uk-review.json` with the Wiktionary candidates and a comment, for a person to check. Start with `--dry-run` (shows the first request) or `--limit 40`; `--batch` changes the request size. `npm run translate` sends one request at a time, so it stays under free-tier rate limits; `npm run translate -- --concurrency 4` sends four at once (the script's own default). Words already translated are skipped, so a stopped run can be started again; delete a word's entry to translate it anew.

   The same can be done in steps, with a file for every request and every reply (in `data/translate-parts/`, which git ignores). `npm run translate:gemini` does it all with Gemini in one command: it writes the prompts, 100 words each, sends them one at a time, adds the replies to `uk.json`, and repeats for the words a reply missed until all are done or a round adds nothing. A stopped run picks up where it was. Each step can also be run on its own:

   ```bash
   npm run translate -- --export   # the prompts: part-001.txt, part-002.txt…
   npm run translate -- --send     # sends each prompt to the API, saves the reply as part-001.json…
   npm run translate -- --import   # checks the replies, adds them to uk.json, moves them to imported/
   ```

   A prompt is the whole instruction plus its words, so it can be edited before `--send`, or given to a chat by hand: attach one or more parts to Gemini, ChatGPT or Claude with the message from `data/translate-parts/CHAT.md`, and save the reply in `data/translate-parts/` as a `.json` file with any name (text around the JSON is fine). `--import` takes every `.json` there and moves a prompt to `imported/` once all its words are done. `--send` skips parts that already have a reply; delete one to send it again. Words a reply missed or got wrong go into the next `--export`, which refuses to run while there are replies that are not imported yet. `--batch` and `--limit` work here too; with `--limit` there is one round only.

   The script talks to the Gemini API directly, or to any provider with an OpenAI-compatible chat completions API: OpenAI, OpenRouter, Mistral, or a local model in Ollama, LM Studio or vLLM. Set it in `tools/.env.local` (not committed) or the environment:

   ```bash
   LLM_BASE_URL=http://localhost:11434/v1   # the API root
   LLM_MODEL=<model name>
   LLM_API_KEY=<key>                        # if the provider needs one
   # LLM_JSON_SCHEMA=off                    # if the provider rejects the JSON schema in the request
   ```

   For Gemini, set the provider and a key from [Google AI Studio](https://aistudio.google.com/apikey); `LLM_BASE_URL` is not needed:

   ```bash
   LLM_PROVIDER=gemini
   LLM_MODEL=<model id>                     # as listed at https://ai.google.dev/gemini-api/docs/models
   LLM_API_KEY=<key>
   ```

   On a rate limit the script waits as long as Gemini asks (`retryDelay`) and tries again. Thinking tokens are counted as output in the token total.

   The reply is checked in the script either way. Translation quality depends on the model: try `--limit 40` with a few models and compare before translating everything.

## Admin app

`npm run admin` opens a local app at http://localhost:3001 for managing the words and their translations. It is a separate Vite app in [`admin/`](admin/), not part of the site, and it writes straight to the data files in the repository, so its changes show up in `git diff` and are committed like any other change. The app's dev server picks them up on reload.

- **Words:** search in English or Ukrainian, filter by level and by state (no translation, to review, added, changed, hidden). Edit the translations in place, separated by `;` since a translation can have a comma ("після того, як"), and add a Wiktionary candidate with a click. Change a word's text, part of speech or level, hide it from the app, or add a word of your own.
- **Review:** the words in `data/translations-uk-review.json`, one at a time, with the model's comment and the Wiktionary candidates. Enter accepts (with your changes, if any), or skip, translate again or hide the word.
- **Translate:** send the words without a translation, or the ones selected on the Words tab, to the LLM from `.env.local`, 40 per request, with progress and a stop button. Or copy a prompt for a chat and paste or open its reply; it is checked like a reply from the API.

Word changes go to [`src/data/word-edits.json`](../src/data/word-edits.json), not to `oxford.json` or `octanove-c2.json`, so they survive a new import. For a word from these lists it keeps what differs from the list (`{ "abandon_1-verb": { "level": "B1" } }`, `{ "hidden": true }`); a word added by hand gets an id starting with `custom_` and keeps all its fields. The app, `npm run translate` and the admin app all read the word list through [`merge-words.mjs`](../src/data/merge-words.mjs): hidden words are not shown or translated, added ones are. Ids never change, so progress stays. Only words added by hand can be deleted; a word from the lists can only be hidden.
