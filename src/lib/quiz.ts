// Answer options for the quiz: the word's translation and two wrong ones.
import { CardData } from "@/types";

export const OPTION_COUNT = 3;
// Random tries among words of the same part of speech before taking any word.
const SAME_POS_TRIES = 40;

const normalize = (text: string) => text.trim().toLowerCase();

/** Words with at least one translation: only they can be asked or used as a wrong answer. */
export const withTranslations = (words: CardData[]) => words.filter((w) => w.translations.length > 0);

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const byPosCache = new WeakMap<CardData[], Map<string, CardData[]>>();

function wordsWithPos(pool: CardData[], pos: string): CardData[] {
  let byPos = byPosCache.get(pool);
  if (!byPos) {
    byPos = new Map();
    for (const word of pool) {
      const list = byPos.get(word.pos);
      if (list) list.push(word);
      else byPos.set(word.pos, [word]);
    }
    byPosCache.set(pool, byPos);
  }
  return byPos.get(pos) ?? [];
}

/**
 * The word's main translation and up to two wrong ones, in random order. Wrong
 * answers are the main translations of other words, of the same part of speech
 * when possible, so they look plausible. A translation that is one of the
 * word's own meanings is never offered as wrong.
 */
export function pickOptions(word: CardData, pool: CardData[]): string[] {
  const correct = word.translations[0];
  // Lower case: "Великий" and "великий" are the same answer.
  const taken = new Set(word.translations.map(normalize));
  const wrong: string[] = [];

  const tryAdd = (other: CardData | undefined) => {
    if (!other || other.id === word.id || other.text === word.text) return;
    const text = other.translations[0];
    if (!text || taken.has(normalize(text))) return;
    taken.add(normalize(text));
    wrong.push(text);
  };

  const samePos = wordsWithPos(pool, word.pos);
  for (let i = 0; i < SAME_POS_TRIES && wrong.length < OPTION_COUNT - 1; i++) {
    tryAdd(samePos[Math.floor(Math.random() * samePos.length)]);
  }
  // Rare parts of speech (articles, numbers) have too few words of their own.
  for (const other of shuffled(pool)) {
    if (wrong.length >= OPTION_COUNT - 1) break;
    tryAdd(other);
  }

  return shuffled([correct, ...wrong]);
}
