import { useCallback, useEffect, useState } from "react";

import { AdminWord, Job, api } from "./api";
import Icon, { IconName } from "./Icon";
import ReviewView from "./ReviewView";
import TranslateView from "./TranslateView";
import { ProgressBar } from "./ui";
import WordsView from "./WordsView";

const TABS = ["words", "review", "translate"] as const;
type Tab = (typeof TABS)[number];

/** The tab is kept in the address (#review), so a reload or a link opens it. */
const tabFromHash = (): Tab => {
  const hash = window.location.hash.slice(1);
  return (TABS as readonly string[]).includes(hash) ? (hash as Tab) : "words";
};

/** The open tab, in step with the address: Back and Forward switch tabs too. */
function useTab() {
  const [tab, setTab] = useState<Tab>(tabFromHash);

  useEffect(() => {
    const onChange = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const open = (next: Tab) => {
    if (next !== tabFromHash()) window.location.hash = next;
    setTab(next);
  };

  return [tab, open] as const;
}

export interface Shared {
  words: AdminWord[];
  levels: string[];
  /** Puts a changed word into the list. */
  replace: (word: AdminWord) => void;
  reload: () => Promise<void>;
  job: Job | null;
  /** Starts a translation of these words and shows its progress. */
  translate: (ids: string[]) => Promise<void>;
  notify: (message: string) => void;
}

export default function App() {
  const [tab, setTab] = useTab();
  const [words, setWords] = useState<AdminWord[] | null>(null);
  const [levels, setLevels] = useState<string[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const data = await api.words();
    setWords(data.words);
    setLevels(data.levels);
  }, []);

  const notify = useCallback((text: string) => {
    setMessage(text);
    setTimeout(() => setMessage((current) => (current === text ? null : current)), 5000);
  }, []);

  useEffect(() => {
    api.words().then(
      (data) => {
        setWords(data.words);
        setLevels(data.levels);
      },
      (error) => notify(error.message),
    );
    api.job().then(({ job }) => setJob(job), () => {});
  }, [notify]);

  // While a translation runs, follow it and show the new translations as they come.
  const running = job?.running ?? false;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(async () => {
      const { job } = await api.job();
      setJob(job);
      await reload();
    }, 2000);
    return () => clearInterval(timer);
  }, [running, reload]);

  const replace = (word: AdminWord) => setWords((list) => list?.map((w) => (w.id === word.id ? word : w)) ?? null);

  const translate = async (ids: string[]) => {
    try {
      setJob((await api.translate(ids)).job);
    } catch (error) {
      notify((error as Error).message);
    }
  };

  if (!words) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 text-sm text-slate-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-sapphire-600 border-t-transparent" />
        Loading words…
        {message && <Toast message={message} onClose={() => setMessage(null)} />}
      </div>
    );
  }

  const shared: Shared = { words, levels, replace, reload, job, translate, notify };
  const visible = words.filter((w) => !w.hidden);
  const toReview = visible.filter((w) => w.review).length;
  const translated = visible.filter((w) => w.translations.length).length;
  const hidden = words.length - visible.length;

  const tabs: { key: Tab; label: string; icon: IconName; count?: number }[] = [
    { key: "words", label: "Words", icon: "words", count: visible.length },
    { key: "review", label: "Review", icon: "review", count: toReview },
    { key: "translate", label: "Translate", icon: "translate", count: visible.length - translated },
  ];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/80 lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-4 px-4 py-3 lg:flex-col lg:items-stretch lg:gap-8 lg:px-5 lg:py-6">
          <Brand />

          <nav className="flex flex-1 gap-1 overflow-x-auto lg:flex-none lg:flex-col">
            {tabs.map(({ key, label, icon, count }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  aria-current={active ? "page" : undefined}
                  className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-sapphire-50 text-sapphire-700 dark:bg-sapphire-500/10 dark:text-sapphire-300"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
                  }`}
                >
                  <Icon
                    name={icon}
                    className={`h-[18px] w-[18px] ${active ? "" : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300"}`}
                  />
                  {label}
                  {count !== undefined && count > 0 && (
                    <span
                      className={`ml-auto rounded-full px-2 py-0.5 text-xs tabular-nums ${
                        key === "review"
                          ? "bg-amber-100 font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                          : active
                            ? "bg-sapphire-100 text-sapphire-700 dark:bg-sapphire-500/20 dark:text-sapphire-200"
                            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {count.toLocaleString("en")}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto hidden px-5 pb-6 lg:block">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Translated</p>
              <p className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                {visible.length ? Math.round((translated / visible.length) * 100) : 0}%
              </p>
            </div>
            <ProgressBar value={visible.length ? translated / visible.length : 0} className="mt-2" />
            <dl className="mt-4 grid grid-cols-2 gap-y-3 text-xs">
              <Stat label="Words" value={visible.length} />
              <Stat label="Translated" value={translated} />
              <Stat label="To review" value={toReview} />
              <Stat label="Hidden" value={hidden} />
            </dl>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 lg:pl-64">
        {job?.running && (
          <div className="sticky top-[61px] z-10 border-b border-sapphire-200/60 bg-sapphire-50/90 backdrop-blur dark:border-sapphire-500/20 dark:bg-sapphire-950/80 lg:top-0">
            <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5 text-sm sm:px-8">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sapphire-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sapphire-600" />
              </span>
              <span className="font-medium text-sapphire-900 dark:text-sapphire-100">
                Translating · request {job.batch} of {job.batches}
              </span>
              <span className="hidden text-sapphire-700/80 dark:text-sapphire-300/80 sm:inline">
                {job.translated} of {job.total} words done
              </span>
              <ProgressBar value={job.batches ? job.batch / job.batches : 0} className="hidden max-w-48 flex-1 md:block" />
              <button
                type="button"
                className="btn ml-auto"
                onClick={() => api.cancel().then(({ job }) => setJob(job))}
              >
                <Icon name="stop" className="h-3.5 w-3.5" />
                Stop
              </button>
            </div>
          </div>
        )}

        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          <div key={tab} className="animate-fade-in">
            {tab === "words" && <WordsView {...shared} />}
            {tab === "review" && <ReviewView {...shared} />}
            {tab === "translate" && <TranslateView {...shared} />}
          </div>
        </div>
      </main>

      {message && <Toast message={message} onClose={() => setMessage(null)} />}
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-sapphire-600 text-lg font-black text-white shadow-md shadow-sapphire-600/25">
        T
      </div>
      <div className="hidden leading-tight sm:block">
        <p className="text-[15px] font-bold tracking-tight">Treng</p>
        <p className="text-xs text-slate-500">Admin</p>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {value.toLocaleString("en")}
      </dd>
    </div>
  );
}

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div
      role="status"
      className="animate-toast-in fixed bottom-6 right-6 z-50 flex max-w-md items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/95 p-4 text-sm text-slate-100 shadow-2xl shadow-slate-900/30 backdrop-blur dark:border-slate-700 dark:bg-slate-800/95"
    >
      <Icon name="info" className="mt-0.5 h-4 w-4 text-sapphire-300" />
      <p className="flex-1 whitespace-pre-wrap">{message}</p>
      <button type="button" onClick={onClose} className="-m-1 rounded p-1 text-slate-400 hover:text-white" aria-label="Close">
        <Icon name="x" className="h-4 w-4" />
      </button>
    </div>
  );
}
