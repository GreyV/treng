import { useState } from "react";

import { SEPARATOR, splitTranslations } from "./api";

interface Props {
  value: string[];
  /** Called with the new list when it changed: on Enter or when the field loses focus. */
  onSave: (translations: string[]) => void;
  autoFocus?: boolean;
  /** Looks like text until hovered or focused, for lists. */
  inline?: boolean;
  className?: string;
}

/** The translations of a word as one line, separated by ";". Esc puts back the saved ones. */
export default function TranslationInput({ value, onSave, autoFocus, inline, className = "" }: Props) {
  const saved = value.join(SEPARATOR);
  const [text, setText] = useState(saved);
  const [prev, setPrev] = useState(saved);

  // A new value from outside (saved, translated, another word) replaces the draft.
  if (saved !== prev) {
    setPrev(saved);
    setText(saved);
  }

  const commit = () => {
    const list = splitTranslations(text);
    if (list.join(SEPARATOR) !== saved) onSave(list);
  };

  return (
    <input
      lang="uk"
      value={text}
      autoFocus={autoFocus}
      placeholder={inline ? "Add a translation…" : "translation; translation"}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setText(saved);
      }}
      className={`${inline ? "field-inline" : "field"} w-full ${className}`}
    />
  );
}
