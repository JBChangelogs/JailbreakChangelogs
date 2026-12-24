const LINK_CLASS =
  "text-link hover:text-link-hover underline underline-offset-2 transition-colors";

export default function WikiCredit({
  text,
  page,
  className = "",
}: {
  text: string;
  page: string;
  className?: string;
}) {
  return (
    <p className={`text-secondary-text text-xs ${className}`}>
      {text}{" "}
      <a
        href={`https://jailbreak.fandom.com/wiki/${page}`}
        target="_blank"
        rel="noopener noreferrer"
        className={LINK_CLASS}
      >
        Jailbreak Wiki
      </a>{" "}
      (
      <a
        href="https://www.fandom.com/licensing"
        target="_blank"
        rel="noopener noreferrer"
        className={LINK_CLASS}
      >
        CC BY-SA
      </a>
      )
    </p>
  );
}
