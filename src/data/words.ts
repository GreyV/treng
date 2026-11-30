// The words the app teaches: the Oxford 3000 and 5000 lists and the Octanove
// C2 words, with the changes from the admin app (see merge-words.mjs).
import type { Level } from "@/lib/store";
import { CardData } from "@/types";

import { mergeWords } from "./merge-words.mjs";
import octanove from "./octanove-c2.json";
import oxford from "./oxford.json";
import edits from "./word-edits.json";
// Ukrainian translations by word id, built by tools/scripts/translate.mjs and the admin app.
import uk from "./translations/uk.json";

const translations = uk as Record<string, string[] | undefined>;

export const WORDS: CardData[] = mergeWords([...oxford, ...octanove], edits)
  .filter((word) => !word.hidden)
  .map(({ id, text, pos, level }) => ({
    id,
    text,
    pos,
    level: level as Level,
    translations: translations[id] ?? [],
    // Placeholder: a random photo, the same one for a word every time.
    image: `https://picsum.photos/seed/${encodeURIComponent(id)}/400/600`,
  }));
