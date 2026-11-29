// Fills in the service worker after next build: writes the list of files to
// precache and a version made from their contents into out/sw.js.
// Run by npm run build; see public/sw.js.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const OUT = new URL("../out/", import.meta.url).pathname;
const SW = join(OUT, "sw.js");

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => (entry.isDirectory() ? listFiles(join(dir, entry.name)) : [join(dir, entry.name)])),
  );
  return files.flat();
}

/**
 * The URL a file is requested by. Firebase Hosting serves pages without .html
 * (cleanUrls) and redirects /page.html to /page, and a redirect cannot be
 * cached for a page load, so pages are saved under the clean URL.
 */
function urlOf(file) {
  const path = "/" + relative(OUT, file).split(sep).join("/");
  if (path === "/index.html") return "/";
  if (path.endsWith(".html")) return path.slice(0, -".html".length);
  return path;
}

const files = (await listFiles(OUT)).filter((file) => file !== SW).sort();
const hash = createHash("sha256");
for (const file of files) {
  hash.update(urlOf(file));
  hash.update(await readFile(file));
}
const version = hash.digest("hex").slice(0, 12);
const urls = files.map(urlOf);

let sw = await readFile(SW, "utf8");
const fill = (pattern, value) => {
  if (!pattern.test(sw)) throw new Error(`build-sw: ${pattern} not found in out/sw.js`);
  sw = sw.replace(pattern, value);
};
fill(/^const VERSION = "dev";$/m, `const VERSION = ${JSON.stringify(version)};`);
fill(/^const PRECACHE = \[\];$/m, `const PRECACHE = ${JSON.stringify(urls, null, 2)};`);
await writeFile(SW, sw);

console.log(`Service worker ${version}: ${urls.length} files to precache`);
