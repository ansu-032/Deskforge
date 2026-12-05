import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { getFindReplaceSnapshot } from "../extensions/findReplace";

interface FindReplaceBarProps {
  editor: Editor | null;
  open: boolean;
  showReplace: boolean;
  initialQuery: string;
  focusRequestId: number;
  onToggleReplace: () => void;
  onClose: () => void;
}

function scrollActiveMatchIntoView() {
  window.requestAnimationFrame(() => {
    const activeEl = document.querySelector(".df-find-match-active");
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  });
}

export function FindReplaceBar({
  editor,
  open,
  showReplace,
  initialQuery,
  focusRequestId,
  onToggleReplace,
  onClose,
}: FindReplaceBarProps) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialQuery) {
      setQuery(initialQuery);
      editor?.commands.setFindSearch(initialQuery, caseSensitive);
      scrollActiveMatchIntoView();
    }
    window.setTimeout(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }, 0);
  }, [open, focusRequestId]);

  useEffect(() => {
    if (!open || !editor) return;
    editor.commands.setFindSearch(query, caseSensitive);
    if (query) {
      scrollActiveMatchIntoView();
    }
  }, [open, editor, query, caseSensitive]);

  if (!open) {
    return null;
  }

  const { matchCount, activeIndex } = getFindReplaceSnapshot(editor);

  function handleStep(delta: 1 | -1) {
    if (!editor || matchCount === 0) return;
    editor.commands.stepFindMatch(delta);
    scrollActiveMatchIntoView();
  }

  function handleReplace() {
    if (!editor || matchCount === 0) return;
    editor.commands.replaceActiveMatch(replacement);
    scrollActiveMatchIntoView();
  }

  function handleReplaceAll() {
    if (!editor || matchCount === 0) return;
    editor.commands.replaceAllMatches(replacement);
  }

  function handleClose() {
    editor?.commands.clearFindSearch();
    onClose();
    editor?.commands.focus();
  }

  return (
    <div
      className="df-find-bar"
      role="region"
      aria-label="Find and Replace"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          handleClose();
        }
      }}
    >
      <div className="df-find-row">
        <input
          ref={findInputRef}
          type="text"
          className="df-find-input"
          placeholder="Find in document..."
          aria-label="Find text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              handleStep(event.shiftKey ? -1 : 1);
            }
          }}
        />

        <span className="df-find-count">
          {!query
            ? ""
            : matchCount === 0
              ? "0 matches"
              : `${activeIndex + 1} of ${matchCount}`}
        </span>

        <button
          type="button"
          className={`df-tool-btn ${caseSensitive ? "is-active" : ""}`}
          title="Match case"
          aria-pressed={caseSensitive}
          onClick={() => setCaseSensitive((prev) => !prev)}
        >
          Aa
        </button>

        <button
          type="button"
          className="df-tool-btn"
          disabled={matchCount === 0}
          title="Previous match (Shift+Enter)"
          onClick={() => handleStep(-1)}
        >
          Prev
        </button>

        <button
          type="button"
          className="df-tool-btn"
          disabled={matchCount === 0}
          title="Next match (Enter)"
          onClick={() => handleStep(1)}
        >
          Next
        </button>

        <button
          type="button"
          className={`df-tool-btn ${showReplace ? "is-active" : ""}`}
          onClick={onToggleReplace}
        >
          Replace
        </button>

        <button type="button" className="df-tool-btn" title="Close (Esc)" onClick={handleClose}>
          Close
        </button>
      </div>

      {showReplace && (
        <div className="df-find-row">
          <input
            type="text"
            className="df-find-input"
            placeholder="Replace with..."
            aria-label="Replacement text"
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleReplace();
              }
            }}
          />

          <button
            type="button"
            className="df-tool-btn"
            disabled={matchCount === 0}
            onClick={handleReplace}
          >
            Replace
          </button>

          <button
            type="button"
            className="df-tool-btn"
            disabled={matchCount === 0}
            onClick={handleReplaceAll}
          >
            Replace All
          </button>
        </div>
      )}
    </div>
  );
}
