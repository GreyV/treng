export interface WordEdit {
  text?: string;
  pos?: string;
  level?: string;
  hidden?: boolean;
}

export interface ListedWord {
  id: string;
  text: string;
  pos: string;
  level: string;
}

export interface MergedWord extends ListedWord {
  /** Left out of the app. */
  hidden: boolean;
  /** Added by hand, not from an imported list. */
  custom: boolean;
  /** A listed word with its text, part of speech or level changed. */
  edited: boolean;
}

export function mergeWords(listed: ListedWord[], edits: Record<string, WordEdit>): MergedWord[];
