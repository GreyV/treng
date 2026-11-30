#!/usr/bin/env node
// Collects Ukrainian translations from English Wiktionary for the words in
// src/data/oxford.json and src/data/octanove-c2.json and writes them to
// data/wiktionary-uk.json.
//
//   npm run import:wiktionary                        # use the cached dump, download it if missing
//   npm run import:wiktionary -- --refresh           # download a fresh dump first
//   npm run import:wiktionary -- English.jsonl.gz    # read another copy (.jsonl or .jsonl.gz)
//
// The dump (~530 MB) is kept in .cache/, which git ignores, so it is downloaded
// only once. kaikki.org rebuilds it from Wiktionary every few weeks.
//
// The dump is Wiktionary as extracted by kaikki.org (wiktextract). The result is
// raw material for scripts/translate.mjs, which picks and checks the final
// translations. Wiktionary text is CC BY-SA 4.0: the app must credit it, and
// anything built from it is shared under the same license.
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

const URL = "https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz";
const LISTS = ["oxford.json", "octanove-c2.json"].map((name) => new globalThis.URL(`../../src/data/${name}`, import.meta.url));
const OUT = new globalThis.URL("../data/wiktionary-uk.json", import.meta.url);
const CACHE = fileURLToPath(new globalThis.URL("../.cache/kaikki-English.jsonl.gz", import.meta.url));

// Our part of speech -> Wiktionary (wiktextract) parts of speech.
const POS = {
  noun: ["noun"],
  verb: ["verb"],
  "auxiliary verb": ["verb"],
  "modal verb": ["verb"],
  "linking verb": ["verb"],
  adjective: ["adj"],
  adverb: ["adv"],
  preposition: ["prep"],
  conjunction: ["conj"],
  pronoun: ["pron"],
  determiner: ["det"],
  exclamation: ["intj"],
  number: ["num"],
  "ordinal number": ["num", "adj"],
  "indefinite article": ["article"],
  "definite article": ["article"],
  "infinitive marker": ["particle"],
};

// Verb aspect matters for a learner; gender, transliteration and the like do not.
const KEEP_TAGS = new Set(["imperfective", "perfective"]);

const exists = (file) => stat(file).then(() => true, () => false);

/** Downloads the dump to the cache. A partial download never takes the cached file's place. */
async function download() {
  console.log(`Downloading ${URL}`);
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`GET ${URL}: ${res.status} ${res.statusText}`);

  const total = Number(res.headers.get("content-length")) || 0;
  let received = 0;
  let reported = 0;
  const progress = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      if (received - reported >= 50 * 2 ** 20) {
        reported = received;
        const mb = (n) => Math.round(n / 2 ** 20);
        console.log(`…${mb(received)}${total ? ` of ${mb(total)}` : ""} MB`);
      }
      callback(null, chunk);
    },
  });

  await mkdir(new globalThis.URL("../.cache/", import.meta.url), { recursive: true });
  const partial = `${CACHE}.partial`;
  await pipeline(Readable.fromWeb(res.body), progress, createWriteStream(partial));
  await rename(partial, CACHE);
}

async function openDump(args) {
  const refresh = args.includes("--refresh");
  const file = args.find((a) => !a.startsWith("--"));
  if (!file && (refresh || !(await exists(CACHE)))) await download();
  const path = file ?? CACHE;
  const stream = createReadStream(path);
  return path.endsWith(".gz") ? stream.pipe(createGunzip()) : stream;
}

// "сві́тло" -> "світло": stress marks help with reading aloud, not on a flashcard.
const clean = (word) => word.normalize("NFD").replace(/́/g, "").normalize("NFC").trim();

function ukrainian(entry) {
  const all = [...(entry.translations ?? []), ...(entry.senses ?? []).flatMap((s) => s.translations ?? [])];
  const out = [];
  for (const t of all) {
    if ((t.lang_code ?? t.code) !== "uk" || !t.word) continue;
    // Tables Wiktionary editors have not sorted by meaning yet.
    if (/to be checked/i.test(t.sense ?? "")) continue;
    const candidate = { word: clean(t.word) };
    if (t.sense) candidate.sense = t.sense;
    const aspect = (t.tags ?? []).filter((tag) => KEEP_TAGS.has(tag));
    if (aspect.length) candidate.aspect = aspect[0];
    out.push(candidate);
  }
  return out;
}

const listed = (await Promise.all(LISTS.map(async (url) => JSON.parse(await readFile(url, "utf8"))))).flat();
for (const { pos } of listed) if (!POS[pos]) throw new Error(`No Wiktionary part of speech for "${pos}"`);

const ours = new Set(listed.map((w) => w.text));

// Any English word -> its entries with Ukrainian translations: [{ pos, candidates }].
const uk = new Map();
// Our word -> words it is another spelling of: "colour" -> "color", "cafe" -> "café".
// Wiktionary keeps translations on one spelling, mostly the American one.
const spellingOf = new Map();

const SPELLING = /spelling of|alternative form of/i;
const add = (map, key, value) => map.set(key, [...(map.get(key) ?? []), value]);

let lines = 0;
const input = createInterface({ input: await openDump(process.argv.slice(2)), crlfDelay: Infinity });
for await (const line of input) {
  if (++lines % 500_000 === 0) console.log(`…${lines.toLocaleString()} entries read`);
  // Most entries have neither Ukrainian nor a spelling link; skip them before parsing.
  if (!line.includes('"uk"') && !SPELLING.test(line)) continue;
  const entry = JSON.parse(line);

  const candidates = ukrainian(entry);
  if (candidates.length) add(uk, entry.word, { pos: entry.pos, candidates });

  if (!ours.has(entry.word)) continue;
  for (const sense of entry.senses ?? []) {
    if (!(sense.glosses ?? []).some((g) => SPELLING.test(g))) continue;
    const target = sense.alt_of?.[0]?.word ?? sense.links?.[0]?.[0];
    if (target && target !== entry.word) add(spellingOf, entry.word, { pos: entry.pos, target });
  }
}

const withPos = (entries, pos) =>
  (entries ?? []).filter((e) => POS[pos].includes(e.pos)).flatMap((e) => e.candidates);

const dedupe = (candidates) => {
  const seen = new Set();
  return candidates.filter((c) => {
    const key = `${c.word}\u0000${c.sense ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// The first source that has anything wins:
// 1. the word itself with the same part of speech;
// 2. the word it is another spelling of, same part of speech (marked with "via");
// 3. the word itself with another part of speech (marked with "pos"), for words
//    the two dictionaries classify differently, like a determiner listed as a pronoun.
const result = [];
const counts = { pos: 0, spelling: 0, otherPos: 0 };
for (const word of listed) {
  let candidates = withPos(uk.get(word.text), word.pos);
  let source = "pos";

  if (!candidates.length) {
    const targets = new Set(
      (spellingOf.get(word.text) ?? []).filter((s) => POS[word.pos].includes(s.pos)).map((s) => s.target),
    );
    candidates = [...targets].flatMap((target) =>
      withPos(uk.get(target), word.pos).map((c) => ({ ...c, via: target })),
    );
    source = "spelling";
  }

  if (!candidates.length) {
    candidates = (uk.get(word.text) ?? []).flatMap((e) => e.candidates.map((c) => ({ ...c, pos: e.pos })));
    source = "otherPos";
  }

  if (!candidates.length) continue;
  counts[source] += 1;
  result.push([word.id, dedupe(candidates)]);
}

// One word per line keeps diffs readable when the data is rebuilt.
await writeFile(
  OUT,
  `{\n${result.map(([id, c]) => `${JSON.stringify(id)}:${JSON.stringify(c)}`).join(",\n")}\n}\n`,
);

console.log(
  `Read ${lines.toLocaleString()} entries. Translations for ${result.length} of ${listed.length} words ` +
    `written to data/wiktionary-uk.json:`,
  counts,
);
