import { useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";

import QuizDeck from "@/components/QuizDeck";
import SwipeableCards, { MAX_HISTORY } from "@/components/SwipeableCards";
import { WordsError } from "@/components/WithWords";
import { buildSession, countByStatus, newWordsFor, streak, today } from "@/lib/stats";
import {
  LearnMode,
  WordProgress,
  getAppState,
  recordAnswer,
  revertAnswer,
  updateSettings,
  useAppState,
  useHydrated,
} from "@/lib/store";
import { Words, useWords } from "@/lib/words";

import { CardData, SwipeDirection } from "@/types";

// The quiz can only ask words that have a translation.
const wordsFor = (words: Words, mode: LearnMode) => (mode === "quiz" ? words.quiz : words.all);

const MODES: readonly { value: LearnMode; label: string; hint: string }[] = [
  { value: "cards", label: "Cards", hint: "Swipe right if you know the word" },
  { value: "quiz", label: "Quiz", hint: "Pick the right translation" },
];

interface Session {
  id: number;
  mode: LearnMode;
  words: CardData[];
}

const newSession = (id: number, words: Words): Session => {
  const { progress, settings, profile } = getAppState();
  return {
    id,
    mode: settings.mode,
    words: buildSession(wordsFor(words, settings.mode), progress, settings, profile.level),
  };
};

export default function IndexPage() {
  const state = useAppState();
  const hydrated = useHydrated();
  const wordsState = useWords();
  const words = wordsState.status === "ready" ? wordsState.words : null;
  const [session, setSession] = useState<Session | null>(null);
  // Progress before each swipe, so undo can put it back.
  const undoStack = useRef<(WordProgress | undefined)[]>([]);

  // Build the session once saved progress and the words are known. It must not
  // follow every progress change, or each swipe would start a new deck.
  if (hydrated && words && session === null) {
    setSession(newSession(1, words));
  }

  const startSession = () => {
    if (!words) return;
    undoStack.current = [];
    setSession((prev) => newSession((prev?.id ?? 0) + 1, words));
  };

  const changeMode = (mode: LearnMode) => {
    if (mode === session?.mode) return;
    updateSettings({ mode });
    startSession();
  };

  const answer = (id: string, known: boolean) => {
    undoStack.current = [...undoStack.current, recordAnswer(id, known)].slice(-MAX_HISTORY);
  };

  const handleUndo = (id: string, dir: SwipeDirection) => {
    revertAnswer(id, undoStack.current.at(-1), dir === "right");
    undoStack.current = undoStack.current.slice(0, -1);
  };

  const day = today(state.activity);
  const goal = state.profile.dailyGoal;
  const days = streak(state.activity);
  // Words still to learn at the learner's level; easier new words are not counted.
  const activeMode = session?.mode ?? state.settings.mode;
  const pool = words ? wordsFor(words, activeMode) : [];
  const remaining =
    countByStatus(pool, state.progress).learning + newWordsFor(pool, state.progress, state.profile.level).length;

  const sessionDone = (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-gray-300 p-6 text-center dark:border-slate-600">
      <p className="text-xl font-semibold">Session complete! 🎉</p>
      <p className="text-gray-500 dark:text-gray-400">
        {remaining > 0
          ? `${remaining} ${remaining === 1 ? "word" : "words"} left to learn.`
          : "You know all the words at your level. You can change the level or reset words in your account."}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        {remaining > 0 && (
          <button
            type="button"
            onClick={startSession}
            className="rounded-full bg-sapphire-600 px-5 py-2 font-semibold text-white hover:bg-sapphire-700"
          >
            Next session
          </button>
        )}
        <Link
          href="/account"
          className="rounded-full border border-gray-300 px-5 py-2 font-semibold hover:bg-black/5 dark:border-slate-600 dark:hover:bg-white/10"
        >
          See progress
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <Head>
        <title>Treng</title>
        <meta name="description" content="Learn English words with swipeable flashcards and quizzes" />
      </Head>

      <div className="mx-auto mb-4 flex w-full max-w-sm flex-col items-center gap-1.5">
        <div
          role="radiogroup"
          aria-label="Learning mode"
          className="flex w-full rounded-full bg-gray-200/70 p-1 ring-1 ring-inset ring-black/5 dark:bg-slate-800 dark:ring-white/10"
        >
          {MODES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === activeMode}
              disabled={!session}
              onClick={() => changeMode(value)}
              className="flex-1 rounded-full px-3 py-1.5 text-sm font-medium text-gray-600 transition hover:text-gray-900 aria-checked:bg-white aria-checked:text-sapphire-700 aria-checked:shadow-sm dark:text-gray-300 dark:hover:text-white dark:aria-checked:bg-sapphire-600 dark:aria-checked:text-white"
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{MODES.find((m) => m.value === activeMode)?.hint}</p>
      </div>

      <div className="mx-auto mb-5 w-full max-w-sm">
        <div className="mb-1.5 flex justify-between text-sm text-gray-500 dark:text-gray-400">
          <span>
            Today: <b className="text-gray-900 dark:text-gray-100">{day.reviewed}</b> / {goal}
          </span>
          {days > 0 && <span>🔥 {days} {days === 1 ? "day" : "days"}</span>}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700">
          <div
            className="h-full rounded-full bg-sapphire-600 transition-[width]"
            style={{ width: `${Math.min(100, (day.reviewed / goal) * 100)}%` }}
          />
        </div>
      </div>

      {session?.mode === "quiz" ? (
        <QuizDeck
          key={session.id}
          data={session.words}
          pool={words?.quiz ?? []}
          requeueGap={state.settings.requeueGap}
          onAnswer={answer}
          emptyState={sessionDone}
        />
      ) : session ? (
        <SwipeableCards
          key={session.id}
          data={session.words}
          requeueGap={state.settings.requeueGap}
          onSwipeLeft={(id) => answer(id, false)}
          onSwipeRight={(id) => answer(id, true)}
          onUndo={handleUndo}
          emptyState={sessionDone}
        />
      ) : wordsState.status === "error" ? (
        <WordsError />
      ) : (
        // Saved progress or the words are not loaded yet.
        <div className="mx-auto mb-8 aspect-[2/3] w-full max-w-sm animate-pulse rounded-xl bg-gray-200 dark:bg-slate-800" />
      )}
    </>
  );
}
