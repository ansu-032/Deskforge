import { Extension, type Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface FindMatch {
  from: number;
  to: number;
}

export interface FindReplaceState {
  query: string;
  caseSensitive: boolean;
  activeIndex: number;
  matches: FindMatch[];
  decorations: DecorationSet;
}

interface FindMeta {
  type: "set" | "step" | "clear";
  query?: string;
  caseSensitive?: boolean;
  delta?: 1 | -1;
}

export const findReplacePluginKey = new PluginKey<FindReplaceState>("deskforgeFindReplace");

interface TextSegment {
  textStart: number;
  pmPos: number;
  length: number;
}

function collectBlockMatches(
  block: ProseMirrorNode,
  blockStartPos: number,
  needle: string,
  caseSensitive: boolean,
): FindMatch[] {
  const segments: TextSegment[] = [];
  let combined = "";

  block.forEach((child, offset) => {
    if (child.isText && child.text) {
      segments.push({
        textStart: combined.length,
        pmPos: blockStartPos + 1 + offset,
        length: child.text.length,
      });
      combined += child.text;
    } else if (child.type.name === "hardBreak") {
      combined += "\n";
    } else {
      combined += "\ufffc";
    }
  });

  if (!combined) return [];

  const haystack = caseSensitive ? combined : combined.toLowerCase();
  const target = caseSensitive ? needle : needle.toLowerCase();
  if (!target) return [];

  const matches: FindMatch[] = [];
  let cursor = 0;

  while (cursor <= haystack.length - target.length) {
    const idx = haystack.indexOf(target, cursor);
    if (idx === -1) break;

    const matchEnd = idx + target.length;
    const fromPos = mapTextOffsetToPm(segments, idx);
    const toPos = mapTextOffsetToPm(segments, matchEnd);
    if (fromPos !== null && toPos !== null && toPos > fromPos) {
      matches.push({ from: fromPos, to: toPos });
    }
    cursor = matchEnd;
  }

  return matches;
}

function mapTextOffsetToPm(segments: TextSegment[], textOffset: number): number | null {
  for (const seg of segments) {
    const segEnd = seg.textStart + seg.length;
    if (textOffset >= seg.textStart && textOffset <= segEnd) {
      return seg.pmPos + (textOffset - seg.textStart);
    }
  }
  return null;
}

function findMatchesInDoc(
  doc: ProseMirrorNode,
  query: string,
  caseSensitive: boolean,
): FindMatch[] {
  if (!query) return [];
  const allMatches: FindMatch[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      allMatches.push(...collectBlockMatches(node, pos, query, caseSensitive));
      return false;
    }
    return true;
  });
  return allMatches;
}

function buildDecorations(
  doc: ProseMirrorNode,
  matches: FindMatch[],
  activeIndex: number,
): DecorationSet {
  if (matches.length === 0) {
    return DecorationSet.empty;
  }
  const decorations = matches.map((match, idx) =>
    Decoration.inline(match.from, match.to, {
      class: idx === activeIndex ? "df-find-match df-find-match-active" : "df-find-match",
    }),
  );
  return DecorationSet.create(doc, decorations);
}

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    findReplace: {
      setFindSearch: (query: string, caseSensitive: boolean) => ReturnType;
      stepFindMatch: (delta: 1 | -1) => ReturnType;
      replaceActiveMatch: (replacement: string) => ReturnType;
      replaceAllMatches: (replacement: string) => ReturnType;
      clearFindSearch: () => ReturnType;
    };
  }
}

export function getFindReplaceSnapshot(editor: Editor | null): {
  matchCount: number;
  activeIndex: number;
} {
  if (!editor) return { matchCount: 0, activeIndex: 0 };
  const pluginState = findReplacePluginKey.getState(editor.state);
  if (!pluginState) return { matchCount: 0, activeIndex: 0 };
  return {
    matchCount: pluginState.matches.length,
    activeIndex: pluginState.activeIndex,
  };
}

export const FindReplace = Extension.create({
  name: "findReplace",

  addCommands() {
    return {
      setFindSearch:
        (query: string, caseSensitive: boolean) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            const meta: FindMeta = { type: "set", query, caseSensitive };
            dispatch(tr.setMeta(findReplacePluginKey, meta));
          }
          return true;
        },

      stepFindMatch:
        (delta: 1 | -1) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            const meta: FindMeta = { type: "step", delta };
            dispatch(tr.setMeta(findReplacePluginKey, meta));
          }
          return true;
        },

      replaceActiveMatch:
        (replacement: string) =>
        ({ state, tr, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) {
            return false;
          }
          const match = pluginState.matches[pluginState.activeIndex];
          if (!match) return false;
          if (dispatch) {
            dispatch(tr.insertText(replacement, match.from, match.to));
          }
          return true;
        },

      replaceAllMatches:
        (replacement: string) =>
        ({ state, tr, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) {
            return false;
          }
          if (dispatch) {
            for (let i = pluginState.matches.length - 1; i >= 0; i -= 1) {
              const match = pluginState.matches[i];
              tr.insertText(replacement, match.from, match.to);
            }
            dispatch(tr);
          }
          return true;
        },

      clearFindSearch:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            const meta: FindMeta = { type: "clear" };
            dispatch(tr.setMeta(findReplacePluginKey, meta));
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindReplaceState>({
        key: findReplacePluginKey,
        state: {
          init: () => ({
            query: "",
            caseSensitive: false,
            activeIndex: 0,
            matches: [],
            decorations: DecorationSet.empty,
          }),
          apply: (tr, prev, _oldState, newState) => {
            const meta = tr.getMeta(findReplacePluginKey) as FindMeta | undefined;
            if (!meta && !tr.docChanged) {
              return prev;
            }

            if (meta?.type === "clear") {
              return {
                query: "",
                caseSensitive: prev.caseSensitive,
                activeIndex: 0,
                matches: [],
                decorations: DecorationSet.empty,
              };
            }

            const query = meta?.type === "set" ? (meta.query ?? "") : prev.query;
            const caseSensitive =
              meta?.type === "set" ? Boolean(meta.caseSensitive) : prev.caseSensitive;

            if (!query) {
              return {
                query: "",
                caseSensitive,
                activeIndex: 0,
                matches: [],
                decorations: DecorationSet.empty,
              };
            }

            const matches =
              tr.docChanged || meta?.type === "set"
                ? findMatchesInDoc(newState.doc, query, caseSensitive)
                : prev.matches;

            let activeIndex = prev.activeIndex;
            if (meta?.type === "set") {
              activeIndex = 0;
            } else if (meta?.type === "step") {
              activeIndex = clampIndex(prev.activeIndex + (meta.delta ?? 1), matches.length);
            } else {
              activeIndex = clampIndex(prev.activeIndex, matches.length);
            }

            return {
              query,
              caseSensitive,
              activeIndex,
              matches,
              decorations: buildDecorations(newState.doc, matches, activeIndex),
            };
          },
        },
        props: {
          decorations: (state) => findReplacePluginKey.getState(state)?.decorations ?? null,
        },
      }),
    ];
  },
});
