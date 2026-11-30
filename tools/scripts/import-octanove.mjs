#!/usr/bin/env node
// Builds src/data/octanove-c2.json: the C2 words of the Octanove Vocabulary
// Profile C1/C2 that the Oxford list (src/data/oxford.json) does not have.
//
//   npm run import:octanove               # download the list
//   npm run import:octanove -- list.csv   # or read a saved copy of it
//
// The list is by Octanove Labs, published by Open Language Profiles under
// CC BY-SA 4.0: the app must credit it, and the word list built from it is
// shared under the same license.
import { readFile, writeFile } from "node:fs/promises";

const URL =
  "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/octanove-vocabulary-profile-c1c2-1.0.csv";
const OXFORD = new globalThis.URL("../../src/data/oxford.json", import.meta.url);
const OUT = new globalThis.URL("../../src/data/octanove-c2.json", import.meta.url);
const LEVEL = "C2";
const POS = new Set(["noun", "verb", "adjective", "adverb", "preposition"]);

// Mistakes in version 1.0 of the list.
const FIX_POS = { vern: "verb" };
const FIX_TEXT = { "misdemeanor/misdemanour": "misdemeanour" };

async function loadList(file) {
  if (file) return readFile(file, "utf8");
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`GET ${URL}: ${res.status} ${res.statusText}`);
  return res.text();
}

// The list has no quoted fields: headword,pos,CEFR,notes.
function parse(csv) {
  const [header, ...lines] = csv.replace(/^﻿/, "").trim().split(/\r?\n/);
  if (header !== "headword,pos,CEFR,notes") throw new Error(`Unexpected header: ${header}`);
  return lines.map((line) => {
    const [headword, pos, level] = line.split(",");
    return { headword: headword.trim(), pos: pos.trim(), level: level.trim() };
  });
}

// "maneuver/manoeuvre" -> one spelling, the way the Oxford list spells words:
// -ize (organize), otherwise British (colour, centre, analyse).
function spelling(headword) {
  if (FIX_TEXT[headword]) return FIX_TEXT[headword];
  const [american, british] = headword.split("/");
  if (!british) return headword;
  return american.replace(/iz/g, "is") === british ? american : british;
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9-]+/g, "_");

const oxford = JSON.parse(await readFile(OXFORD, "utf8"));
const inOxford = new Set(oxford.map((w) => `${w.text.toLowerCase()}\u0000${w.pos}`));

const rows = parse(await loadList(process.argv[2]));
if (rows.length < 2000) throw new Error(`Only ${rows.length} rows found; did the list change?`);

const words = new Map();
const skipped = { oxford: 0, repeated: 0 };
for (const row of rows) {
  if (row.level !== LEVEL) continue;
  const pos = FIX_POS[row.pos] ?? row.pos;
  if (!POS.has(pos)) throw new Error(`Unknown part of speech "${row.pos}" for "${row.headword}"`);
  const text = spelling(row.headword);
  const key = `${text.toLowerCase()}\u0000${pos}`;
  if (inOxford.has(key)) skipped.oxford += 1;
  else if (words.has(key)) skipped.repeated += 1;
  // The prefix keeps ids apart from Oxford ids and from words added in the admin app (custom_).
  else words.set(key, { id: `octanove_${slug(text)}-${pos}`, text, pos, level: LEVEL });
}

const list = [...words.values()].sort((a, b) => a.text.localeCompare(b.text) || a.pos.localeCompare(b.pos));
const ids = new Set(oxford.map((w) => w.id));
for (const { id } of list) {
  if (ids.has(id)) throw new Error(`Duplicate id: ${id}`);
  ids.add(id);
}

// One word per line keeps diffs readable when the list is updated.
await writeFile(OUT, `[\n${list.map((w) => JSON.stringify(w)).join(",\n")}\n]\n`);
console.log(
  `Wrote ${list.length} ${LEVEL} words to src/data/octanove-c2.json; skipped ${skipped.oxford} in the Oxford list ` +
    `and ${skipped.repeated} listed twice`,
);
