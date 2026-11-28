import { ReactNode, useEffect, useState } from "react";

import type { Shared } from "./App";
import { api } from "./api";
import Icon, { IconName } from "./Icon";
import { PageHeader, ProgressBar } from "./ui";

/** Translating many words: with the API from here, or by hand in a chat. */
export default function TranslateView({ words, job, translate, reload, notify }: Shared) {
  const [config, setConfig] = useState<{ provider?: string; model?: string; error?: string } | null>(null);
  const [count, setCount] = useState(100);
  const [reply, setReply] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.config().then(setConfig, (error) => setConfig({ error: error.message }));
  }, []);

  const untranslated = words.filter((w) => !w.hidden && !w.translations.length);
  const next = untranslated.slice(0, count).map((w) => w.id);

  const copyPrompt = async () => {
    try {
      const { prompt, words: n } = await api.prompt(next);
      await navigator.clipboard.writeText(prompt);
      notify(`Prompt for ${n} words copied. Paste it into the chat, then paste the reply below.`);
    } catch (error) {
      notify((error as Error).message);
    }
  };

  const importReply = async (text: string) => {
    try {
      const { imported, skipped, verdicts } = await api.importReply(text);
      setResult({
        ok: true,
        text:
          `Imported ${imported} ${imported === 1 ? "word" : "words"}: ${verdicts.confirmed} confirmed, ` +
          `${verdicts.corrected} corrected, ${verdicts.added} added.` +
          (skipped ? ` Skipped ${skipped} (unknown id or no translation).` : ""),
      });
      setReply("");
      await reload();
    } catch (error) {
      setResult({ ok: false, text: `Not imported: ${(error as Error).message}` });
    }
  };

  return (
    <div>
      <PageHeader
        title="Translate"
        description={
          <>
            <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">
              {untranslated.length.toLocaleString("en")}
            </span>{" "}
            words have no translation yet. To translate chosen words, select them on the Words tab.
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon="sparkles" title="With the API" accent="from-sapphire-500 to-violet-500">
          {config?.error ? (
            <p className="whitespace-pre-wrap rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
              {config.error}
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              {config ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-2 pr-3 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {config.model}
                  <span className="font-normal text-slate-500">· {config.provider}</span>
                </span>
              ) : (
                <span className="h-7 w-40 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
              )}
              <span>from .env.local · 40 words per request, one at a time</span>
            </div>
          )}

          <button
            type="button"
            className="btn-primary self-start px-4 py-2"
            disabled={!!config?.error || job?.running || !untranslated.length}
            onClick={() => translate(untranslated.map((w) => w.id))}
          >
            <Icon name="sparkles" />
            {untranslated.length
              ? `Translate all ${untranslated.length.toLocaleString("en")} words without a translation`
              : "Every word has a translation"}
          </button>

          {job && (
            <div className="flex flex-col gap-4 border-t border-slate-100 pt-5 dark:border-slate-800">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium">
                  {job.running ? (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sapphire-600 border-t-transparent" />
                  ) : (
                    <Icon name="check" className="h-4 w-4 text-emerald-600" />
                  )}
                  {job.running ? "Running" : "Finished"}
                </span>
                <span className="tabular-nums text-slate-500">
                  {job.translated} / {job.total} words · request {job.batch} of {job.batches}
                </span>
              </div>
              <ProgressBar value={job.batches ? job.batch / job.batches : 0} className="h-2" />

              <div className="grid grid-cols-3 gap-2">
                <Tile label="Confirmed" value={job.verdicts.confirmed} tone="text-emerald-600 dark:text-emerald-400" />
                <Tile label="Corrected" value={job.verdicts.corrected} tone="text-amber-600 dark:text-amber-400" />
                <Tile label="Added" value={job.verdicts.added} tone="text-violet-600 dark:text-violet-400" />
              </div>

              <p className="text-xs text-slate-500">
                Tokens {job.tokens.input.toLocaleString("en")} in, {job.tokens.output.toLocaleString("en")} out
                {job.missing > 0 && ` · ${job.missing} missing`}
                {job.failed > 0 && ` · ${job.failed} failed requests`}
              </p>
              {job.error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                  {job.error}
                </p>
              )}
              {job.running && (
                <button type="button" className="btn self-start" onClick={() => api.cancel()}>
                  <Icon name="stop" className="h-3.5 w-3.5" />
                  Stop after this request
                </button>
              )}
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <div className="flex items-center gap-1.5 border-b border-slate-800 px-3 py-2 text-xs text-slate-400">
                  <Icon name="terminal" className="h-3.5 w-3.5" />
                  Log
                </div>
                <pre className="max-h-64 overflow-auto p-3 font-mono text-xs leading-relaxed text-slate-300">
                  {job.log.join("\n") || "…"}
                </pre>
              </div>
            </div>
          )}
        </Section>

        <Section icon="message" title="By hand in a chat" accent="from-emerald-500 to-teal-500">
          <p className="text-sm text-slate-500">
            Copy a prompt, paste it into Gemini, ChatGPT or Claude, and paste the reply here. The reply is checked the
            same way as one from the API.
          </p>

          <Step n={1} title="Copy a prompt">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-600 dark:text-slate-400">Next</span>
              <input
                type="number"
                min={1}
                max={500}
                value={count}
                onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
                className="field w-20 tabular-nums"
                aria-label="Number of words"
              />
              <span className="text-slate-600 dark:text-slate-400">words without a translation</span>
              <button type="button" className="btn ml-auto" disabled={!next.length} onClick={copyPrompt}>
                <Icon name="copy" />
                Copy prompt
              </button>
            </div>
          </Step>

          <Step n={2} title="Paste the reply">
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder='{"items": [...]} — text around it is fine'
              rows={8}
              className="field w-full resize-y font-mono text-xs leading-relaxed"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className="btn-primary" disabled={!reply.trim()} onClick={() => importReply(reply)}>
                <Icon name="check" />
                Import reply
              </button>
              <label className="btn cursor-pointer">
                <Icon name="upload" />
                Open a .json file
                <input
                  type="file"
                  accept=".json,.txt,application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) await importReply(await file.text());
                  }}
                />
              </label>
            </div>
          </Step>

          {result && (
            <p
              className={`animate-fade-in rounded-xl border p-3 text-sm ${
                result.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
              }`}
            >
              {result.text}
            </p>
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({ icon, title, accent, children }: { icon: IconName; title: string; accent: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-5 p-6">
      <h2 className="flex items-center gap-3 text-base font-semibold">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${accent}`}>
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-sm font-medium">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white dark:bg-white dark:text-slate-900">
          {n}
        </span>
        {title}
      </p>
      {children}
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <p className={`text-xl font-semibold tabular-nums ${tone}`}>{value.toLocaleString("en")}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
