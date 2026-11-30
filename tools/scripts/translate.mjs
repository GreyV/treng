#!/usr/bin/env node
// Builds src/data/translations/uk.json: Ukrainian translations for every word in
// the word list (src/data/oxford.json and src/data/octanove-c2.json with the
// changes in word-edits.json; hidden words are skipped), picked by an LLM from the Wiktionary candidates in
// data/wiktionary-uk.json (see scripts/import-wiktionary.mjs), checked, and
// filled in where Wiktionary has none.
//
//   npm run translate -- --dry-run     # show what would be sent, call nothing
//   npm run translate -- --limit 40    # translate 40 words, to try the prompt
//   npm run translate                  # translate every word not done yet
//
// Options: --batch <n> words per request (default 40, or 100 in steps),
// --concurrency <n> requests at a time (default 4).
//
// Or in steps, with a file for every request and every reply:
//   npm run translate -- --steps       # all of the below, in rounds until done
//   npm run translate -- --export      # write the prompts: data/translate-parts/part-NNN.txt
//   npm run translate -- --send        # send each prompt to the API, save the reply as part-NNN.json
//   npm run translate -- --import      # add the replies to uk.json, move them to imported/
// A prompt can be edited before --send, or pasted into a chat by hand with the
// reply saved as part-NNN.json. --send skips parts that have a reply; delete
// one to send it again. Words a reply missed or got wrong go into the next
// --export (and the next round of --steps).
//
// The LLM is set in the environment or in .env.local: see scripts/lib/translate.mjs.
//
// Words already in uk.json are skipped, so a run that stops halfway can simply
// be started again; delete an entry to translate it anew. Every word where the
// model did not just pick from Wiktionary is listed in
// data/translations-uk-review.json with the Wiktionary candidates and a
// comment, for a person to look over.
import { readFile, writeFile, mkdir, readdir, rename, rm } from "node:fs/promises";

import {
  ConfigError,
  applyResults,
  checkItems,
  complete,
  isFatal,
  loadStore,
  parseReply,
  promptInput,
  promptText,
  readConfig,
  saveTranslations,
  translateBatch,
  wordsOfPrompt,
} from "./lib/translate.mjs";

const PARTS = new URL("../data/translate-parts/", import.meta.url);
const IMPORTED = new URL("imported/", PARTS);
const CHAT = new URL("CHAT.md", PARTS);
const API_BATCH = 40;
// A chat handles a longer list per message than is worth the API's retries.
const EXPORT_BATCH = 100;

// What to write in a chat (Gemini, ChatGPT, Claude…) when attaching part files instead of using --send.
const CHAT_MESSAGE = `I attached files with the same instructions and a different list of English words in each.
Follow the instructions for every word in every file. Reply with one JSON file, translations.json, with all the
words of all the files in one list: {"items": [{"id": "...", "translations": ["..."], "verdict": "confirmed",
"comment": ""}]}. Every word once, with its id unchanged, and no other text.`;

function parseArgs(argv) {
  const args = { dryRun: false, steps: false, exportParts: false, sendParts: false, importParts: false, limit: Infinity, batch: 0, concurrency: 4 };
  const number = (name, value) => {
    const n = Number(value);
    if (!(n > 0)) throw new Error(`--${name} needs a positive number`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--steps") args.steps = true;
    else if (arg === "--export") args.exportParts = true;
    else if (arg === "--send") args.sendParts = true;
    else if (arg === "--import") args.importParts = true;
    else if (arg === "--limit") args.limit = number("limit", argv[++i]);
    else if (arg === "--batch") args.batch = number("batch", argv[++i]);
    else if (arg === "--concurrency") args.concurrency = number("concurrency", argv[++i]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (args.steps + args.exportParts + args.sendParts + args.importParts > 1) {
    throw new Error("use one of --steps, --export, --send and --import");
  }
  args.batch ||= args.steps || args.exportParts ? EXPORT_BATCH : API_BATCH;
  return args;
}

const args = parseArgs(process.argv.slice(2));
const store = await loadStore();
if (!Object.keys(store.wiktionary).length) {
  throw new Error("data/wiktionary-uk.json is missing: run npm run import:wiktionary first");
}
const { translations: done, review, wiktionary } = store;
// The words the app shows; hidden ones are not translated.
const words = store.words.filter((w) => !w.hidden);
const save = () => saveTranslations(store);

const config = () => {
  try {
    return readConfig();
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
};

const totals = { input: 0, output: 0, words: 0, failed: 0, verdicts: { confirmed: 0, corrected: 0, added: 0 } };

/** Takes checked translations into uk.json and the review list (saved by save()). */
function apply(results) {
  for (const [verdict, n] of Object.entries(applyResults(store, results))) totals.verdicts[verdict] += n;
  totals.words += results.size;
}

const remaining = () => words.filter((w) => !done[w.id]).slice(0, args.limit);

const toBatches = (words) => {
  const batches = [];
  for (let i = 0; i < words.length; i += args.batch) batches.push(words.slice(i, i + args.batch));
  return batches;
};

const listParts = async (dir = PARTS) => {
  try {
    return (await readdir(dir)).filter((f) => /^part-\d+\.(txt|json)$/.test(f)).sort();
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
};

/**
 * Adds every reply in data/translate-parts/ to uk.json and moves it, with its
 * prompt, to imported/. A reply without JSON stays where it is. Returns false
 * if there was one.
 */
async function importReplies() {
  const ids = new Set(words.map((w) => w.id));
  const replies = await listReplies();
  let ok = true;
  for (const file of replies) {
    let results;
    try {
      results = checkItems(parseReply(await readFile(new URL(file, PARTS), "utf8")), ids);
    } catch (error) {
      ok = false;
      console.error(`${file}: not imported, fix or delete it: ${error.message}`);
      continue;
    }
    apply(results);
    await save();
    await moveToImported(file);
    console.log(`${file}: ${results.size} words imported`);
  }
  // A chat reply can cover several parts, or have any name: a prompt is done once all its words are.
  for (const file of (await listParts()).filter((f) => f.endsWith(".txt"))) {
    const prompt = wordsOfPrompt(await readFile(new URL(file, PARTS), "utf8"));
    if (prompt.every((w) => done[w.id])) await moveToImported(file);
  }
  return ok;
}

/** Every reply waiting in data/translate-parts/: part-NNN.json from --send, or any .json saved from a chat. */
const listReplies = async () =>
  (await readdir(PARTS, { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();

async function moveToImported(file) {
  await mkdir(IMPORTED, { recursive: true });
  const taken = new Set(await readdir(IMPORTED));
  // Chat replies may all be called translations.json.
  let name = file;
  for (let n = 2; taken.has(name); n++) name = file.replace(/(\.\w+)$/, `-${n}$1`);
  await rename(new URL(file, PARTS), new URL(name, IMPORTED));
}

/** Writes a prompt file for every batch of the given words. */
async function exportParts(todo) {
  await mkdir(PARTS, { recursive: true });
  // Prompts with no reply are replaced: their words are in this export again.
  for (const file of await listParts()) await rm(new URL(file, PARTS));
  // Numbers go on from the last part, so a new part never meets an old reply.
  const all = [...(await listParts(IMPORTED))];
  let number = Math.max(0, ...all.map((f) => Number(f.match(/\d+/)[0])));
  for (const batch of toBatches(todo)) {
    const name = `part-${String(++number).padStart(3, "0")}`;
    await writeFile(new URL(`${name}.txt`, PARTS), promptText(batch, wiktionary));
    console.log(`data/translate-parts/${name}.txt: ${batch[0].text}…${batch.at(-1).text}`);
  }
}

/** Sends every prompt that has no reply yet and saves the reply. Returns the error that stopped it, if any. */
async function sendParts(config) {
  const files = await listParts();
  const parts = files.filter((f) => f.endsWith(".txt") && !files.includes(f.replace(/txt$/, "json")));
  let next = 0;
  let fatal = null;
  const worker = async () => {
    while (next < parts.length && !fatal) {
      const file = parts[next++];
      const reply = file.replace(/txt$/, "json");
      try {
        // The whole file is the prompt, instructions included, as it would be in a chat.
        const { text, input, output } = await complete(config, await readFile(new URL(file, PARTS), "utf8"));
        parseReply(text); // Only a reply with JSON is kept; the import checks the rest.
        await writeFile(new URL(reply, PARTS), text.endsWith("\n") ? text : `${text}\n`);
        totals.input += input;
        totals.output += output;
        console.log(`${reply}: saved`);
      } catch (error) {
        totals.failed += 1;
        if (isFatal(error)) fatal ??= error;
        else console.error(`${file}: failed, left for the next send: ${error.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(args.concurrency, parts.length) }, worker));
  return fatal;
}

const stop = (fatal) => {
  console.error(`\nStopped: ${fatal.message}`);
  console.error(
    "Check LLM_PROVIDER, LLM_BASE_URL, LLM_MODEL and LLM_API_KEY. If the provider rejects " +
      "the JSON schema in the request, set LLM_JSON_SCHEMA=off.",
  );
  process.exitCode = 1;
};

const summary = () => {
  const left = words.filter((w) => !done[w.id]).length;
  console.log(
    `\nTranslated ${totals.words} words`,
    totals.verdicts,
    `Failed requests: ${totals.failed}. Tokens: ${totals.input} in, ${totals.output} out. ` +
      `${Object.keys(done).length} of ${words.length} words done, ${left} to go.`,
  );
  console.log(`${Object.keys(review).length} words to review in data/translations-uk-review.json`);
};

if (args.steps) {
  // Rounds of export, send and import, until every word is done or a round adds nothing:
  // a word a reply missed goes into the next round.
  const llm = config();
  console.log(`Model ${llm.model} (${llm.provider}) at ${llm.url}`);
  for (let round = 0; ; round++) {
    const before = totals.words;
    if (!(await importReplies())) {
      process.exitCode = 1;
      break;
    }
    const todo = remaining();
    if (!todo.length) break;
    // With --limit, one round only.
    if (round > 0 && (totals.words === before || Number.isFinite(args.limit))) break;
    const parts = toBatches(todo).length;
    console.log(`\nRound ${round + 1}: ${todo.length} words, ${parts} ${parts === 1 ? "part" : "parts"}`);
    await exportParts(todo);
    const fatal = await sendParts(llm);
    if (fatal) {
      stop(fatal);
      break;
    }
  }
  summary();
  process.exit();
}

if (args.importParts) {
  if (!(await importReplies())) process.exitCode = 1;
  summary();
  process.exit();
}

if (args.sendParts) {
  const llm = config();
  console.log(`Model ${llm.model} (${llm.provider}) at ${llm.url}`);
  const fatal = await sendParts(llm);
  if (fatal) stop(fatal);
  console.log(
    `\nFailed requests: ${totals.failed}. Tokens: ${totals.input} in, ${totals.output} out. ` +
      "Next: npm run translate -- --import.",
  );
  process.exit();
}

if (args.exportParts) {
  // Words of a reply that is not imported yet would be exported again.
  const pending = await listReplies();
  if (pending.length) {
    console.error(`${pending.join(", ")}: not imported yet, run npm run translate -- --import first.`);
    process.exit(1);
  }
  await exportParts(remaining());
  await writeFile(CHAT, `${CHAT_MESSAGE}\n`);
  console.log(
    "\nNext: npm run translate -- --send. Or attach one or more parts to a chat with the message in " +
      "data/translate-parts/CHAT.md, save the reply in data/translate-parts/ as a .json file (any name), " +
      "and run npm run translate -- --import.",
  );
  process.exit();
}

const todo = remaining();
const batches = toBatches(todo);
console.log(
  `${Object.keys(done).length} of ${words.length} words translated. ` +
    `${todo.length} to go, up to ${args.batch} per request: ${batches.length} requests.`,
);
if (args.dryRun) {
  if (batches.length) {
    console.log("\nFirst request:\n");
    console.log(JSON.stringify(promptInput(batches[0], wiktionary), null, 1));
  }
  process.exit(0);
}
if (!batches.length) process.exit(0);

const llm = config();
console.log(`Model ${llm.model} (${llm.provider}) at ${llm.url}`);

// Writes happen one at a time, so two batches finishing together cannot interleave.
let saving = Promise.resolve();
let next = 0;
let fatal = null;

async function worker() {
  while (next < batches.length && !fatal) {
    const index = next++;
    const batch = batches[index];
    const label = `[${index + 1}/${batches.length}] ${batch[0].text}…${batch.at(-1).text}`;
    try {
      const { results, usage } = await translateBatch(llm, batch, wiktionary);
      apply(results);
      totals.input += usage.input;
      totals.output += usage.output;
      const missing = batch.length - results.size;
      console.log(`${label}: ${results.size} words${missing ? `, ${missing} missing (left for the next run)` : ""}`);
      saving = saving.then(save);
      await saving;
    } catch (error) {
      totals.failed += 1;
      if (isFatal(error)) fatal ??= error;
      else console.error(`${label}: failed, left for the next run: ${error.message}`);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(args.concurrency, batches.length) }, worker));

if (fatal) stop(fatal);
summary();
