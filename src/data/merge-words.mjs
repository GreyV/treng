// The word list: the imported lists (oxford.json, built by
// tools/scripts/import-oxford.mjs, and octanove-c2.json, built by
// tools/scripts/import-octanove.mjs) with the changes made in the admin app
// (word-edits.json) applied. Used by the app (words.ts),
// tools/scripts/translate.mjs and the admin app (tools/admin), so all three
// see the same words.
//
// word-edits.json maps a word id to an edit:
// - for a listed id, the fields that differ from the list ({ "level": "B1" })
//   and "hidden": true for a word the app should leave out;
// - for any other id, a word added by hand: { "text", "pos", "level" }.
// Ids never change, since progress is saved by id.

/**
 * @param {{ id: string, text: string, pos: string, level: string }[]} listed
 * @param {Record<string, { text?: string, pos?: string, level?: string, hidden?: boolean }>} edits
 */
export function mergeWords(listed, edits) {
  const ids = new Set();
  const words = listed.map((word) => {
    ids.add(word.id);
    const { hidden = false, ...changes } = edits[word.id] ?? {};
    return { ...word, ...changes, hidden, custom: false, edited: Object.keys(changes).length > 0 };
  });
  for (const [id, edit] of Object.entries(edits)) {
    if (ids.has(id) || !edit.text || !edit.pos || !edit.level) continue;
    words.push({ id, text: edit.text, pos: edit.pos, level: edit.level, hidden: !!edit.hidden, custom: true, edited: false });
  }
  return words;
}
