import { ReactNode, useState } from "react";

import type { Shared } from "./App";
import { AdminWord, WordPatch, api } from "./api";
import Icon, { IconName } from "./Icon";
import TranslationInput from "./TranslationInput";
import { LevelBadge, PageHeader, VerdictBadge } from "./ui";

type Status = "all" | "untranslated" | "review" | "hidden" | "custom" | "edited";

const STATUSES: [Status, string][] = [
  ["all", "All"],
  ["untranslated", "No translation"],
  ["review", "To review"],
  ["custom", "Added"],
  ["edited", "Changed"],
  ["hidden", "Hidden"],
];

const PAGE_SIZE = 100;

const matches = (word: AdminWord, status: Status) => {
  switch (status) {
    case "all":
      return !word.hidden;
    case "untranslated":
      return !word.hidden && !word.translations.length;
    case "review":
      return !word.hidden && !!word.review;
    case "hidden":
      return word.hidden;
    case "custom":
      return word.custom;
    case "edited":
      return word.edited;
  }
};

export default function WordsView(shared: Shared) {
  const { words, levels, translate, notify } = shared;
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);

  const q = query.trim().toLowerCase();
  const list = words.filter(
    (w) =>
      matches(w, status) &&
      (!level || w.level === level) &&
      (!q || w.text.toLowerCase().includes(q) || w.translations.some((t) => t.toLowerCase().includes(q))),
  );
  const ids = list.map((w) => w.id);
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));
  const chosen = [...selected];

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const resetPage = () => setShown(PAGE_SIZE);

  const copyPrompt = async () => {
    try {
      const { prompt, words: count } = await api.prompt(chosen);
      await navigator.clipboard.writeText(prompt);
      notify(`Prompt for ${count} words copied. Paste the reply on the Translate tab.`);
    } catch (error) {
      notify((error as Error).message);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Words"
        description="Search, edit and translate the word list. Changes are saved to the data files right away."
      >
        <button type="button" className="btn-primary" onClick={() => setAdding((v) => !v)}>
          <Icon name="plus" />
          Add word
        </button>
      </PageHeader>

      {adding && (
        <div className="card animate-fade-in p-4">
          <p className="mb-3 text-sm font-semibold">New word</p>
          <AddWord {...shared} onDone={() => setAdding(false)} />
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPage();
            }}
            placeholder="Search English or Ukrainian…"
            className="field w-full py-2 pl-9"
          />
        </div>
        <select
          value={level}
          onChange={(e) => {
            setLevel(e.target.value);
            resetPage();
          }}
          className="field py-2 lg:w-40"
          aria-label="Level"
        >
          <option value="">All levels</option>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </div>

      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {STATUSES.map(([key, label]) => {
          const active = status === key;
          const count = words.filter((w) => matches(w, key)).length;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStatus(key);
                resetPage();
              }}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                active
                  ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-100"
              }`}
            >
              {label}
              <span className={`text-xs tabular-nums ${active ? "opacity-70" : "text-slate-400 dark:text-slate-500"}`}>
                {count.toLocaleString("en")}
              </span>
            </button>
          );
        })}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => setSelected(allSelected ? new Set() : new Set(ids))}
            aria-label="Select all"
          />
          <span className="w-44 shrink-0 normal-case tracking-normal md:w-52">
            <span className="font-semibold text-slate-700 dark:text-slate-300">{list.length.toLocaleString("en")}</span>{" "}
            {list.length === 1 ? "word" : "words"}
          </span>
          <span className="hidden md:block">Translations</span>
        </div>

        {list.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
              <Icon name="search" className="h-5 w-5" />
            </div>
            <p className="font-medium">No words here</p>
            <p className="text-sm text-slate-500">Try another search, level or filter.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {list.slice(0, shown).map((word) => (
              <WordRow
                key={word.id}
                word={word}
                levels={levels}
                shared={shared}
                selected={selected.has(word.id)}
                onToggle={() => toggle(word.id)}
              />
            ))}
          </ul>
        )}
      </div>

      {list.length > shown && (
        <button type="button" className="btn self-center" onClick={() => setShown((n) => n + PAGE_SIZE)}>
          <Icon name="chevronDown" />
          Show more · {(list.length - shown).toLocaleString("en")} left
        </button>
      )}

      {/* Room for the selection bar, so it does not cover the last row. */}
      {selected.size > 0 && <div className="h-16" />}

      {selected.size > 0 && (
        <div className="animate-toast-in fixed bottom-6 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/95 p-2 pl-4 text-sm text-white shadow-2xl shadow-slate-900/40 backdrop-blur dark:border-slate-700 dark:bg-slate-800/95 lg:ml-32">
          <span className="whitespace-nowrap font-medium tabular-nums">{selected.size} selected</span>
          <span className="mx-1 h-5 w-px bg-white/15" />
          <button
            type="button"
            className="btn-primary"
            disabled={shared.job?.running}
            onClick={() => translate(chosen).then(() => setSelected(new Set()))}
          >
            <Icon name="sparkles" />
            <span className="hidden sm:inline">Translate with the API</span>
            <span className="sm:hidden">Translate</span>
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 font-medium text-slate-200 transition hover:bg-white/10"
            onClick={copyPrompt}
          >
            <Icon name="copy" />
            <span className="hidden sm:inline">Copy prompt for a chat</span>
          </button>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            onClick={() => setSelected(new Set())}
            aria-label="Clear selection"
            title="Clear selection"
          >
            <Icon name="x" />
          </button>
        </div>
      )}
    </div>
  );
}

interface RowProps {
  word: AdminWord;
  levels: string[];
  shared: Shared;
  selected: boolean;
  onToggle: () => void;
}

function WordRow({ word, levels, shared, selected, onToggle }: RowProps) {
  const { replace, reload, notify } = shared;
  const [editing, setEditing] = useState(false);
  const [showWiktionary, setShowWiktionary] = useState(false);

  const save = async (patch: WordPatch) => {
    try {
      replace(await api.update(word.id, patch));
    } catch (error) {
      notify((error as Error).message);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete "${word.text}"? Its translation goes too.`)) return;
    try {
      await api.remove(word.id);
      await reload();
    } catch (error) {
      notify((error as Error).message);
    }
  };

  return (
    <li
      className={`group flex flex-col gap-3 px-4 py-3 transition-colors ${
        selected ? "bg-sapphire-50/70 dark:bg-sapphire-500/[0.07]" : "hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
      }`}
    >
      <div className="flex flex-wrap items-start gap-3">
        <input type="checkbox" checked={selected} onChange={onToggle} className="mt-2.5" aria-label={`Select ${word.text}`} />

        <div className={`w-44 shrink-0 pt-1 md:w-52 ${word.hidden ? "opacity-50" : ""}`}>
          <p className="font-semibold leading-6">
            {word.text}
            {!word.translations.length && !word.hidden && (
              <span className="ml-2 inline-block h-1.5 w-1.5 -translate-y-0.5 rounded-full bg-rose-500" title="No translation" />
            )}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <LevelBadge level={word.level} />
            <span className="italic">{word.pos}</span>
            {word.custom && (
              <span className="badge bg-sapphire-50 text-sapphire-700 dark:bg-sapphire-500/15 dark:text-sapphire-300">added</span>
            )}
            {word.edited && (
              <span
                className="badge bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                title={`Oxford: ${word.original?.text}, ${word.original?.pos}, ${word.original?.level}`}
              >
                changed
              </span>
            )}
            {word.hidden && <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">hidden</span>}
          </div>
        </div>

        <div className={`min-w-64 flex-1 ${word.hidden ? "opacity-50" : ""}`}>
          <TranslationInput inline value={word.translations} onSave={(translations) => save({ translations })} className="-ml-2.5" />

          {word.review && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              <VerdictBadge verdict={word.review.verdict} />
              {word.review.comment && <span className="text-slate-600 dark:text-slate-400">{word.review.comment}</span>}
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                onClick={() => api.accept(word.id).then(replace)}
              >
                <Icon name="check" className="h-3.5 w-3.5" />
                Accept
              </button>
            </div>
          )}

          {word.wiktionary.length > 0 && (
            <button
              type="button"
              className="mt-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              onClick={() => setShowWiktionary((v) => !v)}
              aria-expanded={showWiktionary}
            >
              <Icon name="book" className="h-3.5 w-3.5" />
              Wiktionary · {word.wiktionary.length}
              <Icon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${showWiktionary ? "rotate-180" : ""}`} />
            </button>
          )}
          {showWiktionary && (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {word.wiktionary.map((c) => (
                <li key={c.word}>
                  <button
                    type="button"
                    title={`${c.sense} — click to add`}
                    disabled={word.translations.includes(c.word)}
                    onClick={() => save({ translations: [...word.translations, c.word] })}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs transition hover:border-sapphire-300 hover:bg-sapphire-50 hover:text-sapphire-800 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sapphire-500/50 dark:hover:bg-sapphire-500/10 dark:hover:text-sapphire-200"
                  >
                    <Icon name="plus" className="h-3 w-3" />
                    {c.word}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100">
          <IconButton
            icon="pencil"
            label="Edit word"
            active={editing}
            onClick={() => setEditing((v) => !v)}
          />
          <IconButton
            icon={word.hidden ? "eye" : "eyeOff"}
            label={word.hidden ? "Show in the app" : "Hide from the app"}
            onClick={() => save({ hidden: !word.hidden })}
          />
          {word.custom && <IconButton icon="trash" label="Delete" danger onClick={remove} />}
        </div>
      </div>

      {editing && (
        <div className="animate-fade-in ml-7 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
          <WordFields
            initial={word}
            levels={levels}
            submitLabel="Save"
            onSubmit={async (fields) => {
              await save(fields);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
            onReset={
              word.edited && word.original
                ? async () => {
                    await save(word.original!);
                    setEditing(false);
                  }
                : undefined
            }
          />
        </div>
      )}
    </li>
  );
}

function IconButton({
  icon,
  label,
  onClick,
  danger,
  active,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  danger?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`rounded-lg p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sapphire-500/40 ${
        danger
          ? "text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
          : active
            ? "bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-white"
            : "text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      }`}
    >
      <Icon name={icon} />
    </button>
  );
}

interface FieldsProps {
  initial: { text: string; pos: string; level: string };
  levels: string[];
  submitLabel: string;
  onSubmit: (fields: { text: string; pos: string; level: string }) => Promise<void>;
  onCancel: () => void;
  onReset?: () => void;
}

function WordFields({ initial, levels, submitLabel, onSubmit, onCancel, onReset }: FieldsProps) {
  const [fields, setFields] = useState(initial);
  const set = (key: keyof typeof fields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(fields);
      }}
    >
      <Labeled label="Word">
        <input value={fields.text} onChange={set("text")} placeholder="word" className="field w-48" required autoFocus />
      </Labeled>
      <Labeled label="Part of speech">
        <input value={fields.pos} onChange={set("pos")} placeholder="noun" className="field w-40" list="pos-list" required />
      </Labeled>
      <datalist id="pos-list">
        {["noun", "verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "phrase"].map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <Labeled label="Level">
        <select value={fields.level} onChange={set("level")} className="field w-24">
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </Labeled>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary">
          <Icon name="check" />
          {submitLabel}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        {onReset && (
          <button type="button" className="btn-ghost" onClick={onReset}>
            <Icon name="undo" />
            Back to Oxford
          </button>
        )}
      </div>
    </form>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
      {label}
      {children}
    </label>
  );
}

function AddWord({ levels, reload, notify, onDone }: Shared & { onDone: () => void }) {
  return (
    <WordFields
      initial={{ text: "", pos: "noun", level: levels[0] ?? "A1" }}
      levels={levels}
      submitLabel="Add"
      onCancel={onDone}
      onSubmit={async (fields) => {
        try {
          const word = await api.add(fields);
          await reload();
          notify(`Added "${word.text}". Find it under "No translation" to translate it.`);
          onDone();
        } catch (error) {
          notify((error as Error).message);
        }
      }}
    />
  );
}
