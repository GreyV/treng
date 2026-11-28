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
  /** Added by hand, not from the Oxford list. */
  custom: boolean;
  /** An Oxford word with its text, part of speech or level changed. */
  edited: boolean;
}

export function mergeWords(oxford: ListedWord[], edits: Record<string, WordEdit>): MergedWord[];
