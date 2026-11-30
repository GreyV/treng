// The translation core shared by scripts/translate.mjs (the command line) and
// admin/ (the admin app): the data files, the prompt, the LLM call, the checks
// of a reply, and how checked translations are stored.
//
// Talks to the Gemini API directly, or to any API that speaks the OpenAI chat
// completions format (OpenAI, OpenRouter, Mistral, Ollama, LM Studio, vLLM…).
// Set in the environment or in tools/.env.local:
//   LLM_PROVIDER   "openai" (the default) or "gemini"
//   LLM_BASE_URL   the API root, e.g. http://localhost:11434/v1; not needed
//                  for Gemini
//   LLM_MODEL      the model name at that provider
//   LLM_API_KEY    the key, if the provider needs one (Gemini does)
//   LLM_JSON_SCHEMA=off  for providers that reject the JSON schema in the
//                  request; the reply is checked here either way
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";

import { mergeWords } from "../../../src/data/merge-words.mjs";

// The app's data (what the site shows) and the tools' own data (not deployed).
const APP = new URL("../../../", import.meta.url);
const TOOLS = new URL("../../", import.meta.url);
export const FILES = {
  oxford: new URL("src/data/oxford.json", APP),
  octanove: new URL("src/data/octanove-c2.json", APP),
  edits: new URL("src/data/word-edits.json", APP),
  translations: new URL("src/data/translations/uk.json", APP),
  wiktionary: new URL("data/wiktionary-uk.json", TOOLS),
  review: new URL("data/translations-uk-review.json", TOOLS),
};

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const MAX_TRANSLATIONS = 3;
const VERDICTS = ["confirmed", "corrected", "added"];
const RETRIES = 5;
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta";
const PROVIDERS = ["openai", "gemini"];
const TIMEOUT_MS = 10 * 60 * 1000;

const SYSTEM = `You write the Ukrainian side of flashcards in an app where Ukrainian speakers learn English words from the Oxford 3000 and 5000 lists.

You get a JSON list of English words. Each has an id, the word, its part of speech, its CEFR level, and translation candidates taken from English Wiktionary, each with the Wiktionary meaning it belongs to. A candidate with "via" comes from another spelling of the word (colour -> color). A candidate with "pos" comes from another part of speech and fits only if it also works for this one. Wiktionary is incomplete and sometimes wrong, and many words have no candidates.

For every word, give the translations a learner should see on the card:
- One to ${MAX_TRANSLATIONS} translations, the most common meaning of this word in this part of speech first. A learner at the given level meets the common meanings, not rare, archaic, slang or technical ones. Leave out legal, medical and other narrow senses unless they are the main use of the word ("accessory": not "співучасник").
- Of two correct words, give the one people use every day ("зовнішній вигляд", not "з'явисько").
- Prefer distinct meanings over several synonyms of one meaning ("light" adjective: "світлий", "легкий").
- Use a Wiktionary candidate when it is right. Leave out the wrong or rare ones; fix or add translations when the candidates miss a common meaning or are not good modern Ukrainian.
- Verbs as the imperfective infinitive ("покидати", not "покинути"). Nouns in the nominative singular, unless the English word is used only in the plural ("trousers": "штани"). Adjectives in the masculine singular.
- Modern standard Ukrainian: no Russianisms or surzhyk, no stress marks, lowercase unless the word is a name or an abbreviation.
- A word with no Ukrainian equivalent (an article, "to" before a verb, a modal verb) gets a short description in parentheses, for example "(неозначений артикль)".
- A word that is used mostly in one phrase gets the translation of that phrase, with the phrase in parentheses first: "afraid": "(be afraid) боятися"; "about" adjective: "(be about to) збиратися"; "aged": "(aged 15) віком".

Also report how you used Wiktionary, as "verdict":
- "confirmed": every translation you give is one of the candidates (leaving some out or changing their order is fine).
- "corrected": the word had candidates, but you changed or added at least one translation.
- "added": the word had no candidates.
For "corrected", say in "comment", briefly and in Ukrainian, what was wrong or missing. Otherwise leave "comment" empty.

Return every word you were given, once, with its id unchanged. Reply with JSON only, no other text, in this shape:
{"items": [{"id": "...", "translations": ["..."], "verdict": "confirmed", "comment": ""}]}`;

// Put before the list of words in a prompt that is written to a file or given to a chat.
const WORDS_HEADING = "The words:";

const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          translations: { type: "array", items: { type: "string" } },
          verdict: { type: "string", enum: VERDICTS },
          comment: { type: "string" },
        },
        required: ["id", "translations", "verdict", "comment"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};


export class ConfigError extends Error {}

/** The LLM settings from the environment; throws a ConfigError when they are missing. */
export function readConfig(env = process.env) {
  const { LLM_PROVIDER = "openai", LLM_BASE_URL, LLM_MODEL, LLM_API_KEY, LLM_JSON_SCHEMA } = env;
  const provider = LLM_PROVIDER.trim().toLowerCase();
  if (!PROVIDERS.includes(provider)) {
    throw new ConfigError(`LLM_PROVIDER must be one of: ${PROVIDERS.join(", ")}`);
  }
  const gemini = provider === "gemini";
  const missing = [
    !gemini && !LLM_BASE_URL && "LLM_BASE_URL",
    !LLM_MODEL && "LLM_MODEL",
    gemini && !LLM_API_KEY && "LLM_API_KEY",
  ].filter(Boolean);
  if (missing.length) {
    throw new ConfigError(
      `Set ${missing.join(" and ")} in the environment or in .env.local. For example:\n\n` +
        "  # Ollama or another OpenAI-compatible API\n" +
        "  LLM_BASE_URL=http://localhost:11434/v1\n" +
        "  LLM_MODEL=<model name>\n\n" +
        "  # Gemini (key from https://aistudio.google.com/apikey)\n" +
        "  LLM_PROVIDER=gemini\n" +
        "  LLM_MODEL=<model id>\n" +
        "  LLM_API_KEY=<key>",
    );
  }
  const base = (LLM_BASE_URL || GEMINI_URL).replace(/\/+$/, "");
  // Gemini model ids also come as "models/<id>".
  const model = gemini ? LLM_MODEL.replace(/^models\//, "") : LLM_MODEL;
  return {
    provider,
    url: gemini ? `${base}/models/${encodeURIComponent(model)}:generateContent` : `${base}/chat/completions`,
    model,
    apiKey: LLM_API_KEY,
    jsonSchema: LLM_JSON_SCHEMA !== "off",
  };
}

const readJson = async (url, fallback) => {
  try {
    return JSON.parse(await readFile(url, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
};

// One word per line, in list order, keeps diffs readable. Written to a temporary
// file first, so the app's dev server never reads a half-written file.
async function writeJsonLines(url, entries) {
  await mkdir(new URL(".", url), { recursive: true });
  const temp = new URL(`${url.href}.tmp`);
  await writeFile(temp, `{\n${entries.map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  await rename(temp, url);
}

export const clean = (text) => text.normalize("NFD").replace(/́/g, "").normalize("NFC").trim();

// What the model sees for one word: Wiktionary data without anything it does not need.
const promptWord = (word, candidates = []) => ({
  id: word.id,
  word: word.text,
  pos: word.pos,
  level: word.level,
  wiktionary: candidates,
});

class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}: ${body.slice(0, 500)}`);
    this.status = status;
  }
}

// A bad key, URL, model name or request format fails every request the same way.
export const isFatal = (error) => error instanceof HttpError && [400, 401, 403, 404].includes(error.status);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const authHeaders = ({ provider, apiKey }) =>
  !apiKey ? {} : provider === "gemini" ? { "x-goog-api-key": apiKey } : { Authorization: `Bearer ${apiKey}` };

/** How long to wait before a retry: the Retry-After header, or the retryDelay Gemini puts in the error body. */
function retryDelay(res, body) {
  const header = Number(res.headers.get("retry-after"));
  if (header > 0) return header * 1000;
  const match = body.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/);
  return match ? Number(match[1]) * 1000 : 0;
}

/** POSTs a request, retrying rate limits, server errors and network failures. */
async function post(config, body) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(config.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(config),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt >= RETRIES) throw error;
      await sleep(2 ** attempt * 1000);
      continue;
    }
    if (res.ok) return res.json();

    const text = await res.text();
    const retryable = res.status === 408 || res.status === 409 || res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= RETRIES) throw new HttpError(res.status, text);
    await sleep(retryDelay(res, text) || 2 ** attempt * 1000);
  }
}

/**
 * The items in a reply, also when a model wraps the JSON in a ```json block or
 * adds a sentence, or a chat answers with the bare list instead of {"items": [...]}.
 */
export function parseReply(text) {
  const starts = [text.indexOf("{"), text.indexOf("[")].filter((i) => i >= 0);
  if (!starts.length) throw new Error(`no JSON in the reply: ${text.slice(0, 200)}`);
  const start = Math.min(...starts);
  const end = text.lastIndexOf(text[start] === "[" ? "]" : "}");
  if (end < start) throw new Error(`no JSON in the reply: ${text.slice(0, 200)}`);
  const json = JSON.parse(text.slice(start, end + 1));
  return Array.isArray(json) ? json : (json.items ?? []);
}

/** Checks the items in a reply, keeping those for the given ids. Not every provider enforces the schema. */
export function checkItems(items, ids) {
  const results = new Map();
  for (const item of items) {
    if (!ids.has(item?.id) || results.has(item.id)) continue;
    if (!Array.isArray(item.translations) || !VERDICTS.includes(item.verdict)) continue;
    const translations = [
      ...new Set(item.translations.filter((t) => typeof t === "string").map(clean).filter(Boolean)),
    ].slice(0, MAX_TRANSLATIONS);
    if (!translations.length) continue;
    const comment = typeof item.comment === "string" ? item.comment.trim() : "";
    results.set(item.id, { translations, verdict: item.verdict, comment });
  }
  return results;
}

// Each provider's call returns the same shape: the reply text, why it ended,
// whether it was cut off, and the tokens used.

async function completeOpenAI(config, prompt, system) {
  const reply = await post(config, {
    model: config.model,
    messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: prompt }],
    ...(config.jsonSchema
      ? { response_format: { type: "json_schema", json_schema: { name: "translations", strict: true, schema: SCHEMA } } }
      : {}),
  });
  const choice = reply.choices?.[0];
  return {
    text: choice?.message?.content,
    finish: choice?.finish_reason,
    truncated: choice?.finish_reason === "length",
    input: reply.usage?.prompt_tokens ?? 0,
    output: reply.usage?.completion_tokens ?? 0,
  };
}

async function completeGemini(config, prompt, system) {
  const reply = await post(config, {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      ...(config.jsonSchema ? { responseJsonSchema: SCHEMA } : {}),
    },
  });
  const candidate = reply.candidates?.[0];
  const usage = reply.usageMetadata ?? {};
  return {
    // Thinking models may send their thoughts as parts too; only the answer counts.
    text: (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join(""),
    // A blocked prompt gets no candidate, only the block reason.
    finish: candidate?.finishReason ?? reply.promptFeedback?.blockReason,
    truncated: candidate?.finishReason === "MAX_TOKENS",
    input: usage.promptTokenCount ?? 0,
    // Thinking tokens are billed as output.
    output: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
  };
}

/** Sends one prompt; returns the reply text and the tokens used. */
export async function complete(config, prompt, system) {
  const send = config.provider === "gemini" ? completeGemini : completeOpenAI;
  const reply = await send(config, prompt, system);
  if (reply.truncated) throw new Error("the reply was cut off; try a smaller --batch");
  if (!reply.text) throw new Error(`no text in the reply (finish reason ${reply.finish})`);
  return reply;
}

export async function translateBatch(config, batch, wiktionary) {
  const input = batch.map((word) => promptWord(word, wiktionary[word.id]));
  const reply = await complete(config, JSON.stringify(input, null, 1), SYSTEM);
  const { text } = reply;

  const results = checkItems(parseReply(text), new Set(batch.map((w) => w.id)));
  return { results, usage: { input: reply.input, output: reply.output } };
}

/** A whole prompt as one text, instructions and words, for a file or a chat. */
export const promptText = (words, wiktionary) =>
  `${SYSTEM}\n\n${WORDS_HEADING}\n\n${JSON.stringify(
    words.map((w) => promptWord(w, wiktionary[w.id])),
    null,
    1,
  )}\n`;

/** The words of a prompt written by promptText. */
export const wordsOfPrompt = (text) => JSON.parse(text.slice(text.lastIndexOf(WORDS_HEADING) + WORDS_HEADING.length));

/** What the model gets for a batch, for --dry-run. */
export const promptInput = (words, wiktionary) => words.map((w) => promptWord(w, wiktionary[w.id]));

/**
 * Everything about the words, read from the data files:
 * - words: the merged word list, hidden words included (see merge-words.mjs)
 * - translations: { id: ["…"] }, what the app shows
 * - review: { id: { verdict, translations, wiktionary, comment } }, for a person to check
 * - wiktionary: { id: [{ word, sense, … }] }, the candidates
 * - listed, edits: the two halves of the word list: the imported lists
 *   (Oxford, Octanove C2) and the changes made in the admin app
 */
export async function loadStore() {
  const store = {
    listed: [
      ...JSON.parse(await readFile(FILES.oxford, "utf8")),
      ...JSON.parse(await readFile(FILES.octanove, "utf8")),
    ],
    edits: await readJson(FILES.edits, {}),
    translations: await readJson(FILES.translations, {}),
    review: await readJson(FILES.review, {}),
    wiktionary: await readJson(FILES.wiktionary, {}),
  };
  store.words = mergeWords(store.listed, store.edits);
  return store;
}

/** The word list again, after store.edits changed. */
export function remerge(store) {
  store.words = mergeWords(store.listed, store.edits);
}

/** Takes checked translations into the store; returns how many of each verdict. */
export function applyResults(store, results) {
  const verdicts = { confirmed: 0, corrected: 0, added: 0 };
  for (const [id, item] of results) {
    store.translations[id] = item.translations;
    verdicts[item.verdict] += 1;
    if (item.verdict === "confirmed") {
      delete store.review[id];
    } else {
      store.review[id] = {
        verdict: item.verdict,
        translations: item.translations,
        wiktionary: [...new Set((store.wiktionary[id] ?? []).map((c) => c.word))],
        ...(item.comment ? { comment: item.comment } : {}),
      };
    }
  }
  return verdicts;
}

// Entries in word list order; entries for ids no longer in the list are dropped.
const inOrder = (store, map) => store.words.filter((w) => map[w.id]).map((w) => [w.id, map[w.id]]);

export async function saveTranslations(store) {
  await writeJsonLines(FILES.translations, inOrder(store, store.translations));
  await writeJsonLines(FILES.review, inOrder(store, store.review));
}

export async function saveEdits(store) {
  await writeJsonLines(FILES.edits, inOrder(store, store.edits));
}
