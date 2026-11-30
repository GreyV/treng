import type { ReactNode } from "react";

import { Words, retryWords, useWords } from "@/lib/words";

interface Props {
  /** Shown while the words load. */
  loading: ReactNode;
  children: (words: Words) => ReactNode;
}

/** The words could not be loaded: a message and a retry button. */
export const WordsError = () => (
  <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-300 p-6 text-center dark:border-slate-600">
    <p className="font-semibold">Could not load the words</p>
    <p className="text-sm text-gray-500 dark:text-gray-400">Check the connection and try again.</p>
    <button
      type="button"
      onClick={retryWords}
      className="rounded-full bg-sapphire-600 px-5 py-2 font-semibold text-white hover:bg-sapphire-700"
    >
      Retry
    </button>
  </div>
);

/** Renders its children with the words once they are loaded, or WordsError. */
const WithWords = ({ loading, children }: Props) => {
  const state = useWords();
  if (state.status === "ready") return children(state.words);
  if (state.status === "loading") return loading;
  return <WordsError />;
};

export default WithWords;
