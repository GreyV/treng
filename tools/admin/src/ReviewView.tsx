import { useState } from "react";

import type { Shared } from "./App";
import { SEPARATOR, api, splitTranslations } from "./api";
import Icon from "./Icon";
import { LevelBadge, PageHeader, VerdictBadge } from "./ui";

/** The words whose translation waits for a person, one at a time. */
export default function ReviewView({ words, replace, translate, notify, job }: Shared) {
  const queue = words.filter((w) => !w.hidden && w.review);
  // Skipped words go to the end of this session's queue.
  const [skipped, setSkipped] = useState<string[]>([]);
  const ordered = [...queue.filter((w) => !skipped.includes(w.id)), ...queue.filter((w) => skipped.includes(w.id))];
  const word = ordered[0];

  const [draft, setDraft] = useState("");
  const [draftFor, setDraftFor] = useState<string | null>(null);
  if (word && draftFor !== word.id) {
    setDraftFor(word.id);
    setDraft(word.translations.join(SEPARATOR));
  }

  if (!word) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Review" />
        <div className="card flex flex-col items-center gap-3 px-6 py-20 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
            <Icon name="check" className="h-7 w-7" />
          </div>
          <p className="text-lg font-semibold">All caught up</p>
          <p className="text-sm text-slate-500">Nothing to review right now.</p>
        </div>
      </div>
    );
  }

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (error) {
      notify((error as Error).message);
    }
  };

  // Saving changed translations also takes the word out of the queue.
  const accept = () =>
    run(async () => {
      const list = splitTranslations(draft);
      const changed = list.join(SEPARATOR) !== word.translations.join(SEPARATOR);
      replace(changed ? await api.update(word.id, { translations: list }) : await api.accept(word.id));
    });

  const skip = () => setSkipped((s) => [...s.filter((id) => id !== word.id), word.id]);
  const draftList = splitTranslations(draft);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Review"
        description="Translations the model corrected or wrote itself, one at a time. Check them before they reach the app."
      >
        <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold tabular-nums text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          {queue.length.toLocaleString("en")} left
        </span>
      </PageHeader>

      <div key={word.id} className="card animate-fade-in overflow-hidden">
        <div className="border-b border-slate-100 bg-gradient-to-br from-sapphire-50/80 via-white to-emerald-50/50 px-6 py-8 dark:border-slate-800 dark:from-sapphire-500/[0.08] dark:via-slate-900/0 dark:to-emerald-500/[0.05] sm:px-8">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <LevelBadge level={word.level} />
            <span className="italic">{word.pos}</span>
          </div>
          <p className="mt-3 text-4xl font-bold tracking-tight">{word.text}</p>

          {word.review && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white/70 p-3 text-sm dark:border-slate-700/60 dark:bg-slate-900/60">
              <Icon name="message" className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <VerdictBadge verdict={word.review.verdict} />
                {word.review.verdict === "added" && (
                  <span className="text-slate-500">Wiktionary had nothing; the model wrote this itself.</span>
                )}
                {word.review.comment && <span className="text-slate-700 dark:text-slate-300">{word.review.comment}</span>}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6 px-6 py-6 sm:px-8">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">
              Translations{" "}
              <span className="font-normal text-slate-500">· the main one first, separated by &quot;;&quot;</span>
            </span>
            <input
              lang="uk"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") accept();
              }}
              className="field px-4 py-3 text-lg"
            />
          </label>

          {word.wiktionary.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                <Icon name="book" className="h-3.5 w-3.5" />
                Wiktionary · click to add
              </p>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {word.wiktionary.map((c) => {
                  const added = draftList.includes(c.word);
                  return (
                    <li key={c.word}>
                      <button
                        type="button"
                        disabled={added}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition hover:bg-sapphire-50/70 disabled:cursor-default disabled:hover:bg-transparent dark:hover:bg-sapphire-500/10"
                        onClick={() => setDraft((d) => [...splitTranslations(d), c.word].join(SEPARATOR))}
                      >
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-md ${
                            added
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                          }`}
                        >
                          <Icon name={added ? "check" : "plus"} className="h-3 w-3" />
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{c.word}</span>
                        <span className="truncate text-slate-500">{c.sense}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/40 sm:px-8">
          <button type="button" className="btn-primary" onClick={accept}>
            <Icon name="check" />
            Accept
            <span className="kbd ml-1">↵</span>
          </button>
          <button type="button" className="btn" onClick={skip}>
            <Icon name="skip" />
            Skip
          </button>
          <div className="ml-auto flex flex-wrap gap-1">
            <button
              type="button"
              className="btn-ghost"
              disabled={job?.running}
              title="Send this word to the API again"
              onClick={() => run(() => translate([word.id]))}
            >
              <Icon name="refresh" />
              Translate again
            </button>
            <button
              type="button"
              className="btn-ghost hover:!bg-rose-50 hover:!text-rose-600 dark:hover:!bg-rose-500/10 dark:hover:!text-rose-400"
              title="Leave the word out of the app"
              onClick={() => run(async () => replace(await api.update(word.id, { hidden: true })))}
            >
              <Icon name="eyeOff" />
              Hide word
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
