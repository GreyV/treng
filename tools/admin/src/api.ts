// Calls to the admin API (admin/api.mjs).

export type Verdict = "confirmed" | "corrected" | "added";

export interface AdminWord {
  id: string;
  text: string;
  pos: string;
  level: string;
  hidden: boolean;
  /** Added in the admin app, not from an imported list. */
  custom: boolean;
  /** A listed word with its text, part of speech or level changed. */
  edited: boolean;
  /** The list's values of an edited word. */
  original?: { text: string; pos: string; level: string };
  translations: string[];
  /** Set while the translation waits for a person to check it. */
  review: { verdict: Verdict; comment: string } | null;
  wiktionary: { word: string; sense: string }[];
}

export interface WordPatch {
  translations?: string[];
  text?: string;
  pos?: string;
  level?: string;
  hidden?: boolean;
}

export interface Job {
  running: boolean;
  total: number;
  translated: number;
  missing: number;
  failed: number;
  batch: number;
  batches: number;
  log: string[];
  error: string | null;
  tokens: { input: number; output: number };
  verdicts: Record<Verdict, number>;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data as T;
}

const word = (id: string) => `words/${encodeURIComponent(id)}`;

export const api = {
  words: () => call<{ words: AdminWord[]; levels: string[] }>("GET", "words"),
  update: (id: string, patch: WordPatch) => call<AdminWord>("PATCH", word(id), patch),
  add: (fields: { text: string; pos: string; level: string }) => call<AdminWord>("POST", "words", fields),
  remove: (id: string) => call<{ ok: true }>("DELETE", word(id)),
  accept: (id: string) => call<AdminWord>("POST", `${word(id)}/accept`),
  config: () => call<{ provider?: string; model?: string; error?: string }>("GET", "config"),
  job: () => call<{ job: Job | null }>("GET", "job"),
  translate: (ids: string[]) => call<{ job: Job }>("POST", "job", { ids }),
  cancel: () => call<{ job: Job | null }>("POST", "job/cancel"),
  prompt: (ids: string[]) => call<{ prompt: string; words: number }>("POST", "prompt", { ids }),
  importReply: (text: string) =>
    call<{ imported: number; skipped: number; verdicts: Record<Verdict, number> }>("POST", "import", { text }),
};

/** Translations are edited as one line; a comma can be part of one ("після того, як"). */
export const SEPARATOR = "; ";
export const splitTranslations = (line: string) =>
  line
    .split(";")
    .map((t) => t.trim())
    .filter(Boolean);
