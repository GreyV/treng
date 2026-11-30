// Writes the word data the app loads at run time into public/data/, which git
// ignores: the word list (the imported lists with the admin app's edits, see
// src/data/merge-words.mjs, without hidden words) and the Ukrainian
// translations of those words. Run by npm run dev (again on every change in
// src/data/) and npm run build.
//
// The data is not part of the JS bundle, and the service worker keeps it in a
// cache of its own, apart from the app's version (see public/sw.js). A change
// in the data's shape needs new file names, or an app still running the old
// code would read the new files.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { mergeWords } from "../src/data/merge-words.mjs";

const SRC = new URL("../src/data/", import.meta.url);
const OUT = new URL("../public/data/", import.meta.url);

const readJson = async (path) => JSON.parse(await readFile(new URL(path, SRC), "utf8"));

/** One entry per line: small diffs between builds, easy to read. */
async function writeJson(path, entries, open, close) {
  const file = new URL(path, OUT);
  await mkdir(dirname(file.pathname), { recursive: true });
  await writeFile(file, `${open}\n${entries.join(",\n")}\n${close}\n`);
}

const [oxford, octanove, edits, uk] = await Promise.all(
  ["oxford.json", "octanove-c2.json", "word-edits.json", "translations/uk.json"].map(readJson),
);

const words = mergeWords([...oxford, ...octanove], edits)
  .filter((word) => !word.hidden)
  .map(({ id, text, pos, level }) => ({ id, text, pos, level }));

await writeJson("words.json", words.map((word) => JSON.stringify(word)), "[", "]");
await writeJson(
  "translations/uk.json",
  words.filter(({ id }) => uk[id]?.length).map(({ id }) => `${JSON.stringify(id)}:${JSON.stringify(uk[id])}`),
  "{",
  "}",
);

console.log(`Word data: ${words.length} words in public/data/`);
