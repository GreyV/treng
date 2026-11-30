// The words the app teaches and their Ukrainian translations. They are not in
// the JS bundle: scripts/build-words.mjs writes them to public/data/, and the
// app loads them once per page load, the first time a component asks. The
// service worker keeps them for offline use (see public/sw.js).
import { useSyncExternalStore } from "react";

import type { Level } from "@/lib/store";
import { withTranslations } from "@/lib/quiz";
import { CardData } from "@/types";

const WORDS_URL = "/data/words.json";
const TRANSLATIONS_URL = "/data/translations/uk.json";

export interface Words {
  all: CardData[];
  /** Words with a translation: the only ones the quiz can ask. */
  quiz: CardData[];
}

export type WordsState = { status: "loading" } | { status: "error" } | { status: "ready"; words: Words };

const LOADING: WordsState = { status: "loading" };

let state: WordsState = LOADING;
const listeners = new Set<() => void>();

const setState = (next: WordsState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

async function load() {
  setState(LOADING);
  try {
    const [list, translations] = await Promise.all([
      fetchJson<{ id: string; text: string; pos: string; level: string }[]>(WORDS_URL),
      fetchJson<Record<string, string[] | undefined>>(TRANSLATIONS_URL),
    ]);
    const all = list.map(({ id, text, pos, level }) => ({
      id,
      text,
      pos,
      level: level as Level,
      translations: translations[id] ?? [],
      // Placeholder: a random photo, the same one for a word every time.
      image: `https://picsum.photos/seed/${encodeURIComponent(id)}/400/600`,
    }));
    setState({ status: "ready", words: { all, quiz: withTranslations(all) } });
  } catch (error) {
    console.error("Could not load the words", error);
    setState({ status: "error" });
  }
}

let started = false;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    load();
  }
  return () => listeners.delete(listener);
}

/** The words, loading on first use. "loading" during the server render. */
export const useWords = () => useSyncExternalStore(subscribe, () => state, () => LOADING);

/** Loads the words again after an error. */
export const retryWords = () => {
  if (state.status === "error") load();
};
