/** What the Coach says, wherever it says it: the words, where they come from, and what went wrong. */
import type { ReactNode } from "react";

import { isOutOfAi, problem, type Source, tellOutOfAi } from "./api";

/** The Coach's words: paragraphs, and lines starting with "- " as a list. */
export function CoachText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length)
      blocks.push(
        <ul key={`l${blocks.length}`}>
          {list.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>,
      );
    list = [];
  };
  for (const line of text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)) {
    const item = /^[-•*]\s+(.*)$/.exec(line);
    if (item) list.push(item[1]!);
    else {
      flush();
      blocks.push(<p key={`p${blocks.length}`}>{line}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

/** Where an answer came from, in one quiet line. */
export function Sources({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <p className="sources">
      From{" "}
      {sources.map((source, n) => (
        <span key={`${source.title}${source.heading}`}>
          {n ? "; " : ""}
          {source.url ? (
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title}
            </a>
          ) : (
            source.title
          )}
          , {source.heading}
        </span>
      ))}
    </p>
  );
}

/** What went wrong, and a way to try again. */
export function Failed({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <>
      <p>{problem(error)}</p>
      <div className="failed-acts">
        {isOutOfAi(error) ? (
          <button className="small-btn" type="button" onClick={() => tellOutOfAi(error)}>
            What can I do?
          </button>
        ) : null}
        {onRetry ? (
          <button className="small-btn" type="button" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </div>
    </>
  );
}
