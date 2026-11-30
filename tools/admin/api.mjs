// The admin app's API, served by the Vite dev server (see vite.config.mjs).
// It reads and writes the same files as scripts/translate.mjs, through
// scripts/lib/translate.mjs:
//   src/data/word-edits.json            words added, hidden or changed here
//   src/data/translations/uk.json       the translations the app shows
//   data/translations-uk-review.json    translations for a person to check
// The files are kept in memory and read again when something else (the
// translate script, git) changes them.
import { stat } from "node:fs/promises";

import {
  ConfigError,
  FILES,
  LEVELS,
  applyResults,
  checkItems,
  clean,
  isFatal,
  loadStore,
  parseReply,
  promptText,
  readConfig,
  remerge,
  saveEdits,
  saveTranslations,
  translateBatch,
} from "../scripts/lib/translate.mjs";

try {
  process.loadEnvFile(new URL("../.env.local", import.meta.url));
} catch {
  // No .env.local: the LLM may be set in the environment, or translating is off.
}

// Words per request when translating from here.
const BATCH = 40;
const WATCHED = ["oxford", "octanove", "edits", "translations", "review", "wiktionary"];

let store = null;
let mtimes = "";
// Writes happen one at a time, so the translation job and an edit cannot interleave.
let writing = Promise.resolve();

const fileTimes = async () =>
  (await Promise.all(WATCHED.map((key) => stat(FILES[key]).then((s) => s.mtimeMs, () => 0)))).join();

async function getStore() {
  const now = await fileTimes();
  if (!store || now !== mtimes) {
    store = await loadStore();
    store.listedById = new Map(store.listed.map((w) => [w.id, w]));
    mtimes = now;
  }
  return store;
}

function save(...what) {
  writing = writing.then(async () => {
    if (what.includes("edits")) await saveEdits(store);
    if (what.includes("translations")) await saveTranslations(store);
    mtimes = await fileTimes();
  });
  return writing;
}

/** One word as the admin app sees it. */
function view(s, word) {
  const original = s.listedById.get(word.id);
  const seen = new Set();
  return {
    ...word,
    original: word.edited ? { text: original.text, pos: original.pos, level: original.level } : undefined,
    translations: s.translations[word.id] ?? [],
    review: s.review[word.id] ? { verdict: s.review[word.id].verdict, comment: s.review[word.id].comment ?? "" } : null,
    // One entry per Ukrainian word, with the first meaning Wiktionary gives for it.
    wiktionary: (s.wiktionary[word.id] ?? [])
      .filter((c) => !seen.has(c.word) && seen.add(c.word))
      .map((c) => ({ word: c.word, sense: c.sense ?? "" })),
  };
}

const findWord = (s, id) => s.words.find((w) => w.id === id);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const slug = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'-]+/gu, "_")
    .replace(/^_+|_+$/g, "");

function checkLevel(level) {
  if (!LEVELS.includes(level)) throw new HttpError(400, `level must be one of ${LEVELS.join(", ")}`);
}

/** Changes a word: its translations, or its text, part of speech, level and whether it is hidden. */
async function updateWord(id, patch) {
  const s = await getStore();
  const word = findWord(s, id);
  if (!word) throw new HttpError(404, `no word ${id}`);
  const changed = [];

  if (patch.translations !== undefined) {
    if (!Array.isArray(patch.translations)) throw new HttpError(400, "translations must be a list");
    const translations = [...new Set(patch.translations.map((t) => clean(String(t))).filter(Boolean))];
    if (translations.length) s.translations[id] = translations;
    else delete s.translations[id];
    // A person has set it, so it is checked.
    delete s.review[id];
    changed.push("translations");
  }

  const fields = ["text", "pos", "level", "hidden"].filter((key) => patch[key] !== undefined);
  if (fields.length) {
    if (patch.level !== undefined) checkLevel(patch.level);
    for (const key of ["text", "pos"]) {
      if (patch[key] !== undefined && !String(patch[key]).trim()) throw new HttpError(400, `${key} is empty`);
    }
    const original = s.listedById.get(id);
    const edit = { ...s.edits[id] };
    for (const key of fields) {
      const value = key === "hidden" ? !!patch[key] : String(patch[key]).trim();
      // A listed word keeps only what differs from the list; a word added here keeps everything.
      if (original && (key === "hidden" ? !value : value === original[key])) delete edit[key];
      else edit[key] = value;
    }
    if (Object.keys(edit).length) s.edits[id] = edit;
    else delete s.edits[id];
    remerge(s);
    changed.push("edits");
  }

  await save(...changed);
  return view(s, findWord(s, id));
}

async function addWord({ text, pos, level }) {
  const s = await getStore();
  text = String(text ?? "").trim();
  pos = String(pos ?? "").trim().toLowerCase();
  if (!text || !pos) throw new HttpError(400, "text and pos are needed");
  checkLevel(level);
  const id = `custom_${slug(text)}-${slug(pos)}`;
  if (findWord(s, id) || s.listed.some((w) => w.text.toLowerCase() === text.toLowerCase() && w.pos === pos)) {
    throw new HttpError(409, `"${text}" (${pos}) is already in the list`);
  }
  s.edits[id] = { text, pos, level };
  remerge(s);
  await save("edits");
  return view(s, findWord(s, id));
}

async function deleteWord(id) {
  const s = await getStore();
  const word = findWord(s, id);
  if (!word) throw new HttpError(404, `no word ${id}`);
  if (!word.custom) throw new HttpError(400, "only words added here can be deleted; hide a listed word instead");
  delete s.edits[id];
  delete s.translations[id];
  delete s.review[id];
  remerge(s);
  await save("edits", "translations");
  return { ok: true };
}

async function acceptReview(id) {
  const s = await getStore();
  delete s.review[id];
  await save("translations");
  return view(s, findWord(s, id));
}

/** Adds the translations in a reply pasted from a chat. */
async function importReply(text) {
  const s = await getStore();
  let items;
  try {
    items = parseReply(String(text ?? ""));
  } catch (error) {
    throw new HttpError(400, error.message);
  }
  const results = checkItems(items, new Set(s.words.map((w) => w.id)));
  const verdicts = applyResults(s, results);
  await save("translations");
  return { imported: results.size, skipped: items.length - results.size, verdicts };
}

async function prompt(ids) {
  const s = await getStore();
  const words = ids.map((id) => findWord(s, id)).filter(Boolean);
  if (!words.length) throw new HttpError(400, "no words");
  return { prompt: promptText(words, s.wiktionary), words: words.length };
}

function llmConfig() {
  try {
    return { config: readConfig() };
  } catch (error) {
    if (error instanceof ConfigError) return { error: error.message };
    throw error;
  }
}

// The translation running in the background, one at a time.
let job = null;

const jobView = () =>
  job && {
    running: job.running,
    total: job.total,
    translated: job.translated,
    missing: job.missing,
    failed: job.failed,
    batch: job.batch,
    batches: job.batches.length,
    log: job.log.slice(-50),
    error: job.error,
    tokens: job.tokens,
    verdicts: job.verdicts,
  };

async function startJob(ids) {
  if (job?.running) throw new HttpError(409, "a translation is already running");
  const { config, error } = llmConfig();
  if (error) throw new HttpError(400, error);
  const s = await getStore();
  const words = [...new Set(ids)].map((id) => findWord(s, id)).filter(Boolean);
  if (!words.length) throw new HttpError(400, "no words");
  const batches = [];
  for (let i = 0; i < words.length; i += BATCH) batches.push(words.slice(i, i + BATCH));
  job = {
    running: true,
    cancelled: false,
    total: words.length,
    translated: 0,
    missing: 0,
    failed: 0,
    batch: 0,
    batches,
    log: [],
    error: null,
    tokens: { input: 0, output: 0 },
    verdicts: { confirmed: 0, corrected: 0, added: 0 },
  };
  runJob(job, config);
  return jobView();
}

async function runJob(current, config) {
  const log = (line) => current.log.push(`${new Date().toLocaleTimeString()} ${line}`);
  log(`${current.total} words, ${current.batches.length} requests to ${config.model}`);
  for (const batch of current.batches) {
    if (current.cancelled) {
      log("Cancelled");
      break;
    }
    current.batch += 1;
    const label = `[${current.batch}/${current.batches.length}] ${batch[0].text}…${batch.at(-1).text}`;
    try {
      const s = await getStore();
      const { results, usage } = await translateBatch(config, batch, s.wiktionary);
      // The store may have been read again while the request ran.
      const fresh = await getStore();
      for (const [verdict, n] of Object.entries(applyResults(fresh, results))) current.verdicts[verdict] += n;
      await save("translations");
      current.translated += results.size;
      current.missing += batch.length - results.size;
      current.tokens.input += usage.input;
      current.tokens.output += usage.output;
      const missing = batch.length - results.size;
      log(`${label}: ${results.size} words${missing ? `, ${missing} missing` : ""}`);
    } catch (error) {
      current.failed += 1;
      log(`${label}: failed: ${error.message}`);
      if (isFatal(error)) {
        current.error = error.message;
        break;
      }
    }
  }
  current.running = false;
  log("Done");
}

async function readBody(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, "the body is not JSON");
  }
}

async function route(method, path, req) {
  const [, , name, id, action] = path.split("/").map(decodeURIComponent);
  if (method === "GET" && name === "words") {
    const s = await getStore();
    return { words: s.words.map((w) => view(s, w)), levels: LEVELS };
  }
  if (method === "POST" && name === "words" && !id) return addWord(await readBody(req));
  if (method === "PATCH" && name === "words" && id) return updateWord(id, await readBody(req));
  if (method === "DELETE" && name === "words" && id) return deleteWord(id);
  if (method === "POST" && name === "words" && id && action === "accept") return acceptReview(id);
  if (method === "POST" && name === "import") return importReply((await readBody(req)).text);
  if (method === "POST" && name === "prompt") return prompt((await readBody(req)).ids ?? []);
  if (method === "GET" && name === "config") {
    const { config, error } = llmConfig();
    return config ? { provider: config.provider, model: config.model } : { error };
  }
  if (method === "GET" && name === "job") return { job: jobView() };
  if (method === "POST" && name === "job" && !id) return { job: await startJob((await readBody(req)).ids ?? []) };
  if (method === "POST" && name === "job" && id === "cancel") {
    if (job?.running) job.cancelled = true;
    return { job: jobView() };
  }
  throw new HttpError(404, `no route ${method} ${path}`);
}

/** Vite plugin: serves /api/* from this file. */
export function adminApi() {
  return {
    name: "treng-admin-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url.split("?")[0];
        if (!path.startsWith("/api/")) return next();
        try {
          const result = await route(req.method, path, req);
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(result));
        } catch (error) {
          if (!(error instanceof HttpError)) console.error(error);
          res.statusCode = error.status ?? 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: error.message }));
        }
      });
    },
  };
}
