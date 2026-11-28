interface CardContentProps {
  text: string;
  pos: string;
  level: string;
  translations: string[];
  showTranslation: boolean;
}

const CardContent = ({ text, pos, level, translations, showTranslation }: CardContentProps) => {
  return (
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-6 pb-6 pt-16 text-center font-sans text-white">
      <p className="text-3xl font-bold tracking-wide">{text}</p>
      <p className="mt-1 text-sm text-white/80">
        <i>{pos}</i> · {level}
      </p>
      {/* Fixed height, so the word does not jump when the translation shows. */}
      <div className="mt-3 flex min-h-[3.5rem] items-center justify-center" aria-live="polite">
        {!showTranslation ? (
          <p className="text-xs uppercase tracking-wider text-white/60">Tap to see translation</p>
        ) : translations.length > 0 ? (
          <p lang="uk" className="text-xl font-semibold text-sapphire-200">
            {translations.join(", ")}
          </p>
        ) : (
          <p className="text-sm text-white/70">No translation yet</p>
        )}
      </div>
    </div>
  );
};

export default CardContent;
