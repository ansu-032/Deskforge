import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const PAGE_GAP_PX = 24;

export interface PaginationMetrics {
  pageHeightPx: number;
  marginTopPx: number;
  marginBottomPx: number;
}

interface PaginationSpacer {
  kind: "widget" | "break-node" | "list-item-margin";
  pos: number;
  endPos?: number;
  heightPx: number;
}

interface PaginationState {
  spacers: PaginationSpacer[];
  pageCount: number;
  decorations: DecorationSet;
}

export const paginationPluginKey = new PluginKey<PaginationState>("deskforgePagination");

function buildDecorationSet(doc: Parameters<typeof DecorationSet.create>[0], spacers: PaginationSpacer[]): DecorationSet {
  if (spacers.length === 0) {
    return DecorationSet.empty;
  }

  const decorations: Decoration[] = [];
  for (const item of spacers) {
    if (item.kind === "widget") {
      const height = Math.max(0, Math.round(item.heightPx));
      decorations.push(
        Decoration.widget(
          item.pos,
          () => {
            const el = document.createElement("div");
            el.className = "df-pagination-spacer";
            el.style.height = `${height}px`;
            el.setAttribute("aria-hidden", "true");
            return el;
          },
          { side: -1, key: `pg-${item.pos}-${height}` },
        ),
      );
    } else if (item.kind === "break-node" && item.endPos !== undefined) {
      const height = Math.max(24, Math.round(item.heightPx));
      decorations.push(
        Decoration.node(item.pos, item.endPos, {
          style: `height: ${height}px`,
        }),
      );
    } else if (item.kind === "list-item-margin" && item.endPos !== undefined) {
      const marginTop = Math.max(0, Math.round(item.heightPx));
      decorations.push(
        Decoration.node(item.pos, item.endPos, {
          style: `margin-top: ${marginTop}px`,
        }),
      );
    }
  }
  return DecorationSet.create(doc, decorations);
}

function spacersEqual(a: PaginationSpacer[], b: PaginationSpacer[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].kind !== b[i].kind ||
      a[i].pos !== b[i].pos ||
      a[i].endPos !== b[i].endPos ||
      Math.abs(a[i].heightPx - b[i].heightPx) > 1
    ) {
      return false;
    }
  }
  return true;
}

function outerHeightOfElement(el: HTMLElement): { top: number; height: number; bottom: number } {
  const style = window.getComputedStyle(el);
  const top = Number.parseFloat(style.marginTop) || 0;
  const bottom = Number.parseFloat(style.marginBottom) || 0;
  return { top, height: el.offsetHeight, bottom };
}

export function recomputePagination(
  editor: Editor,
  metrics: PaginationMetrics,
  onPageCountChange?: (count: number) => void,
): void {
  const { state, view } = editor;
  if (!view || !view.dom) return;

  const pageHeightPx = Math.max(240, metrics.pageHeightPx);
  const marginTopPx = Math.max(16, metrics.marginTopPx);
  const marginBottomPx = Math.max(16, metrics.marginBottomPx);
  const contentHeightPerPage = Math.max(120, pageHeightPx - marginTopPx - marginBottomPx);
  const pageStridePx = pageHeightPx + PAGE_GAP_PX;
  const gapBetweenPages = marginBottomPx + PAGE_GAP_PX + marginTopPx;

  const pmDom = view.dom as HTMLElement;
  const blockElements = Array.from(pmDom.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && !child.classList.contains("df-pagination-spacer"),
  );

  const spacers: PaginationSpacer[] = [];
  let cursorY = 0;

  let blockIdx = 0;
  state.doc.forEach((node, offset) => {
    const domEl = blockElements[blockIdx];
    blockIdx += 1;
    if (!domEl) return;

    const currentPage = Math.floor(cursorY / pageStridePx);
    const pageContentStart = currentPage * pageStridePx;
    const pageContentEnd = pageContentStart + contentHeightPerPage;
    const nextPageStart = (currentPage + 1) * pageStridePx;

    if (node.type.name === "pageBreak") {
      const targetHeight = Math.max(24, nextPageStart - cursorY);
      spacers.push({
        kind: "break-node",
        pos: offset,
        endPos: offset + node.nodeSize,
        heightPx: targetHeight,
      });
      cursorY = nextPageStart;
      return;
    }

    const { top: mTop, height: elH, bottom: mBottom } = outerHeightOfElement(domEl);
    const totalBlockH = mTop + elH + mBottom;

    // Split long lists across pages per list item rather than pushing the whole list
    if (
      (node.type.name === "bulletList" ||
        node.type.name === "orderedList" ||
        node.type.name === "taskList") &&
      totalBlockH > contentHeightPerPage
    ) {
      const liElements = Array.from(domEl.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && el.tagName === "LI",
      );
      let listCursorY = cursorY + mTop;
      let liIdx = 0;

      node.forEach((liNode, liOffset) => {
        const liEl = liElements[liIdx];
        liIdx += 1;
        if (!liEl) return;

        const liStyle = window.getComputedStyle(liEl);
        const liTop = Number.parseFloat(liStyle.marginTop) || 0;
        const liBottom = Number.parseFloat(liStyle.marginBottom) || 0;
        const liH = liEl.offsetHeight + liBottom;

        const liPage = Math.floor(listCursorY / pageStridePx);
        const liPageEnd = liPage * pageStridePx + contentHeightPerPage;
        const liNextPageStart = (liPage + 1) * pageStridePx;
        const atTopOfPage = listCursorY - liPage * pageStridePx < 4;

        if (listCursorY + liTop + liH > liPageEnd && !atTopOfPage && liH <= contentHeightPerPage) {
          const addedMargin = liNextPageStart - listCursorY;
          spacers.push({
            kind: "list-item-margin",
            pos: offset + 1 + liOffset,
            endPos: offset + 1 + liOffset + liNode.nodeSize,
            heightPx: addedMargin,
          });
          listCursorY = liNextPageStart + liH;
        } else {
          listCursorY += liTop + liH;
        }
      });

      cursorY = listCursorY + mBottom;
      return;
    }

    const atTopOfPage = cursorY - pageContentStart < 4;
    if (cursorY + totalBlockH > pageContentEnd && !atTopOfPage && totalBlockH <= contentHeightPerPage) {
      const spacerHeight = Math.max(gapBetweenPages, nextPageStart - cursorY);
      spacers.push({
        kind: "widget",
        pos: offset,
        heightPx: spacerHeight,
      });
      cursorY = nextPageStart + totalBlockH;
      return;
    }

    cursorY += totalBlockH;
  });

  const lastContentPage = Math.max(0, Math.floor(Math.max(0, cursorY - 1) / pageStridePx));
  const pageCount = lastContentPage + 1;

  const prev = paginationPluginKey.getState(state);
  if (prev && prev.pageCount === pageCount && spacersEqual(prev.spacers, spacers)) {
    return;
  }

  onPageCountChange?.(pageCount);
  const tr = state.tr.setMeta(paginationPluginKey, { spacers, pageCount });
  tr.setMeta("addToHistory", false);
  view.dispatch(tr);
}

export const Pagination = Extension.create({
  name: "pagination",

  addProseMirrorPlugins() {
    return [
      new Plugin<PaginationState>({
        key: paginationPluginKey,
        state: {
          init: () => ({
            spacers: [],
            pageCount: 1,
            decorations: DecorationSet.empty,
          }),
          apply: (tr, prev, _oldState, newState) => {
            const meta = tr.getMeta(paginationPluginKey) as
              | { spacers: PaginationSpacer[]; pageCount: number }
              | undefined;
            if (meta) {
              return {
                spacers: meta.spacers,
                pageCount: meta.pageCount,
                decorations: buildDecorationSet(newState.doc, meta.spacers),
              };
            }
            if (tr.docChanged && prev.decorations !== DecorationSet.empty) {
              return {
                ...prev,
                decorations: prev.decorations.map(tr.mapping, tr.doc),
              };
            }
            return prev;
          },
        },
        props: {
          decorations: (state) => paginationPluginKey.getState(state)?.decorations ?? null,
        },
      }),
    ];
  },
});
