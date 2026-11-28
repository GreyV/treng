// Small pieces shared by the admin pages.
import type { ReactNode } from "react";

import type { Verdict } from "./api";

const VERDICT_STYLE: Record<Verdict, string> = {
  confirmed: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20",
  corrected: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20",
  added: "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/20",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return <span className={`badge ring-1 ring-inset ${VERDICT_STYLE[verdict]}`}>{verdict}</span>;
}

// CEFR levels from green (easy) to rose (hard).
const LEVEL_STYLE: Record<string, string> = {
  A1: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  A2: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300",
  B1: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  B2: "bg-sapphire-100 text-sapphire-800 dark:bg-sapphire-500/20 dark:text-sapphire-200",
  C1: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  C2: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
};

export function LevelBadge({ level }: { level: string }) {
  return (
    <span
      className={`badge tabular-nums ${LEVEL_STYLE[level] ?? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"}`}
    >
      {level}
    </span>
  );
}

export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800 ${className}`}>
      <div
        className="h-full rounded-full bg-gradient-to-r from-sapphire-500 to-emerald-500 transition-[width] duration-500"
        style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
      />
    </div>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
