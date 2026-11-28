import { ReactNode, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { pickOptions } from "@/lib/quiz";

import { CardData } from "@/types";

// After a right answer the next word comes by itself after this many ms.
// After a wrong one the learner presses "Next", so there is time to see the right answer.
const AUTO_NEXT_MS = 800;

// A word can be asked more than once (each time it is missed), so every
// appearance gets its own key and its own set of options.
interface Entry {
  card: CardData;
  key: string;
  options: string[];
}

interface Answer {
  chosen: string;
  correct: boolean;
}

interface QuizDeckProps {
  data: CardData[];
  /** Words whose translations can be offered as wrong answers. */
  pool: CardData[];
  /** A missed word comes back after this many other words. Default 3. */
  requeueGap?: number;
  /** Called once per answer, right when an option is picked. */
  onAnswer?: (id: string, correct: boolean) => void;
  /** Shown when all words are answered right. */
  emptyState?: ReactNode;
}

const QuizDeck = ({ data, pool, requeueGap = 3, onAnswer, emptyState }: QuizDeckProps) => {
  const [queue, setQueue] = useState<Entry[]>(() =>
    data.map((card) => ({ card, key: `${card.id}:0`, options: pickOptions(card, pool) })),
  );
  const [answer, setAnswer] = useState<Answer | null>(null);
  const round = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const reduceMotion = useReducedMotion();

  const top = queue[0];
  const correctText = top?.card.translations[0];

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Takes the answered word off the top: gone if right, back later with new options if wrong.
  const advance = (current: Answer) => {
    window.clearTimeout(timer.current);
    const [first, ...rest] = queue;
    if (!first) return;
    setAnswer(null);

    if (current.correct) {
      setQueue(rest);
    } else {
      round.current += 1;
      const again = { card: first.card, key: `${first.card.id}:${round.current}`, options: pickOptions(first.card, pool) };
      setQueue([...rest.slice(0, requeueGap), again, ...rest.slice(requeueGap)]);
    }
  };

  const choose = (option: string) => {
    if (!top || answer) return;
    const result = { chosen: option, correct: option === correctText };
    setAnswer(result);
    onAnswer?.(top.card.id, result.correct);
    if (result.correct) timer.current = window.setTimeout(() => advance(result), AUTO_NEXT_MS);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const index = Number(event.key) - 1;
      if (top && !answer && index >= 0 && index < top.options.length) {
        choose(top.options[index]);
      } else if (answer && (event.key === "Enter" || event.key === " " || event.key === "ArrowRight")) {
        // Space would also scroll the page or press a focused button.
        event.preventDefault();
        advance(answer);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!top) {
    return <div className="mx-auto aspect-[2/3] w-full max-w-sm">{emptyState}</div>;
  }

  const optionClass = (option: string) => {
    const base =
      "flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-lg font-semibold transition";
    if (!answer) {
      return `${base} border-gray-200 bg-white hover:border-sapphire-400 hover:bg-sapphire-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:hover:border-sapphire-500 dark:hover:bg-slate-800`;
    }
    if (option === correctText) {
      return `${base} border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200`;
    }
    if (option === answer.chosen) {
      return `${base} border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200`;
    }
    return `${base} border-gray-200 bg-white opacity-50 dark:border-slate-700 dark:bg-slate-900`;
  };

  const shift = reduceMotion ? 0 : 60;

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-5">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={top.key}
          className="flex w-full flex-col gap-4"
          initial={{ opacity: 0, x: shift }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -shift }}
          transition={{ duration: 0.18 }}
        >
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-800 shadow-xl">
            <Image
              className="object-cover"
              src={top.card.image}
              alt=""
              fill
              sizes="(max-width: 448px) 100vw, 384px"
              priority
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-6 pb-5 pt-14 text-center text-white">
              <p className="text-3xl font-bold tracking-wide">{top.card.text}</p>
              <p className="mt-1 text-sm text-white/80">
                <i>{top.card.pos}</i> · {top.card.level}
              </p>
            </div>
          </div>

          <div role="group" aria-label="Pick the translation" className="flex flex-col gap-2.5">
            {top.options.map((option, i) => (
              <button
                key={option}
                type="button"
                lang="uk"
                onClick={() => choose(option)}
                disabled={answer !== null}
                className={optionClass(option)}
              >
                <span
                  aria-hidden
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/5 text-sm text-gray-500 dark:bg-white/10 dark:text-gray-400"
                >
                  {i + 1}
                </span>
                {option}
              </button>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Fixed height, so the buttons do not jump when the feedback shows. */}
      <div className="flex min-h-[4.5rem] w-full flex-col items-center justify-center gap-2 text-center" aria-live="polite">
        {!answer ? (
          <p className="text-sm text-gray-500">{queue.length} left</p>
        ) : answer.correct ? (
          <p className="font-semibold text-emerald-600 dark:text-emerald-400">Correct!</p>
        ) : (
          <>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {top.card.text}:{" "}
              <span lang="uk" className="font-semibold text-gray-900 dark:text-gray-100">
                {top.card.translations.join(", ")}
              </span>
            </p>
            <button
              type="button"
              onClick={() => advance(answer)}
              title="Next (Enter)"
              className="rounded-full bg-sapphire-600 px-6 py-2 font-semibold text-white hover:bg-sapphire-700"
            >
              Next
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default QuizDeck;
