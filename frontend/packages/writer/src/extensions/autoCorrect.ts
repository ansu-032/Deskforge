import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const SYMBOL_MAP: Record<string, string> = {
  "->": "→",
  "<-": "←",
  "<->": "↔",
  "=>": "⇒",
  "--": "—",
  "...": "…",
  "(c)": "©",
  "(C)": "©",
  "(r)": "®",
  "(R)": "®",
  "(tm)": "™",
  "(TM)": "™",
  "1/2": "½",
  "1/4": "¼",
  "3/4": "¾",
  "+/-": "±",
  "!=": "≠",
};

const WORD_TYPO_MAP: Record<string, string> = {
  teh: "the",
  hte: "the",
  adn: "and",
  taht: "that",
  waht: "what",
  thier: "their",
  recieve: "receive",
  seperate: "separate",
  occured: "occurred",
  definately: "definitely",
  accomodate: "accommodate",
  untill: "until",
  becuase: "because",
  wich: "which",
  writting: "writing",
  realy: "really",
};

function findAutoCorrection(token: string): string | null {
  if (!token) return null;
  if (Object.prototype.hasOwnProperty.call(SYMBOL_MAP, token)) {
    return SYMBOL_MAP[token];
  }
  if (token === "i") {
    return "I";
  }
  const lower = token.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(WORD_TYPO_MAP, lower)) {
    const fixed = WORD_TYPO_MAP[lower];
    if (token[0] === token[0].toUpperCase() && token[0] !== token[0].toLowerCase()) {
      return fixed.charAt(0).toUpperCase() + fixed.slice(1);
    }
    return fixed;
  }
  return null;
}

function resolvePendingToken(
  view: EditorView,
  from: number,
): { tokenFrom: number; replacement: string } | null {
  const { state } = view;
  const $from = state.doc.resolve(from);
  if (!$from.parent.isTextblock) return null;

  const blockStart = $from.start();
  const lookbackStart = Math.max(blockStart, from - 32);
  const textBefore = state.doc.textBetween(lookbackStart, from, "", "");
  const match = textBefore.match(/(\S+)$/);
  if (!match) return null;

  const token = match[1];
  const replacement = findAutoCorrection(token);
  if (!replacement || replacement === token) return null;

  return {
    tokenFrom: from - token.length,
    replacement,
  };
}

export interface AutoCorrectStorage {
  enabled: boolean;
}

export const AutoCorrect = Extension.create<Record<string, never>, AutoCorrectStorage>({
  name: "autoCorrect",

  addStorage() {
    return {
      enabled: true,
    };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;

    return [
      new Plugin({
        key: new PluginKey("deskforgeAutoCorrect"),
        props: {
          handleTextInput(view, from, to, text) {
            if (!storage.enabled || from !== to || text !== " ") {
              return false;
            }
            const match = resolvePendingToken(view, from);
            if (!match) {
              return false;
            }
            const tr = view.state.tr.insertText(`${match.replacement} `, match.tokenFrom, to);
            view.dispatch(tr);
            return true;
          },
          handleKeyDown(view, event) {
            if (!storage.enabled || event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
              return false;
            }
            const { from, to } = view.state.selection;
            if (from !== to) return false;
            const match = resolvePendingToken(view, from);
            if (!match) return false;
            view.dispatch(view.state.tr.insertText(match.replacement, match.tokenFrom, from));
            return false;
          },
        },
      }),
    ];
  },
});
