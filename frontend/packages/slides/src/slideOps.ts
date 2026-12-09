import type {
  AlignOperation,
  DeckData,
  ShapeElement,
  ShapeKind,
  SlideData,
  SlideElement,
  SlideLayoutPreset,
  TableElement,
  TextElement,
} from "./types";

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;

let idSeq = 1;
export function nextId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
}

export function createLayoutElements(preset: SlideLayoutPreset, prefix: string): SlideElement[] {
  if (preset === "blank") return [];

  if (preset === "title") {
    return [
      {
        id: `${prefix}_title`,
        type: "text",
        x: 72,
        y: 150,
        w: 816,
        h: 88,
        text: "Click to add title",
        fontFamily: "Inter",
        fontSize: 36,
        bold: true,
        italic: false,
        underline: false,
        color: "#111827",
        align: "center",
        valign: "middle",
        listStyle: "none",
      },
      {
        id: `${prefix}_sub`,
        type: "text",
        x: 120,
        y: 258,
        w: 720,
        h: 64,
        text: "Click to add subtitle",
        fontFamily: "Inter",
        fontSize: 18,
        bold: false,
        italic: false,
        underline: false,
        color: "#4b5563",
        align: "center",
        valign: "top",
        listStyle: "none",
      },
    ];
  }

  if (preset === "twoColumn") {
    return [
      {
        id: `${prefix}_heading`,
        type: "text",
        x: 64,
        y: 44,
        w: 832,
        h: 56,
        text: "Comparison Slide",
        fontFamily: "Inter",
        fontSize: 28,
        bold: true,
        italic: false,
        underline: false,
        color: "#111827",
        align: "left",
        valign: "top",
        listStyle: "none",
      },
      {
        id: `${prefix}_col1`,
        type: "text",
        x: 64,
        y: 124,
        w: 400,
        h: 340,
        text: "Left column point 1\nLeft column point 2\nLeft column point 3",
        fontFamily: "Inter",
        fontSize: 18,
        bold: false,
        italic: false,
        underline: false,
        color: "#1f2937",
        align: "left",
        valign: "top",
        listStyle: "bullet",
        fill: "#f8fafc",
        stroke: "#cbd5e1",
        strokeWidth: 1,
      },
      {
        id: `${prefix}_col2`,
        type: "text",
        x: 496,
        y: 124,
        w: 400,
        h: 340,
        text: "Right column point 1\nRight column point 2\nRight column point 3",
        fontFamily: "Inter",
        fontSize: 18,
        bold: false,
        italic: false,
        underline: false,
        color: "#1f2937",
        align: "left",
        valign: "top",
        listStyle: "bullet",
        fill: "#f8fafc",
        stroke: "#cbd5e1",
        strokeWidth: 1,
      },
    ];
  }

  return [
    {
      id: `${prefix}_heading`,
      type: "text",
      x: 64,
      y: 44,
      w: 832,
      h: 56,
      text: "Slide Title",
      fontFamily: "Inter",
      fontSize: 28,
      bold: true,
      italic: false,
      underline: false,
      color: "#111827",
      align: "left",
      valign: "top",
      listStyle: "none",
    },
    {
      id: `${prefix}_body`,
      type: "text",
      x: 64,
      y: 122,
      w: 832,
      h: 346,
      text: "First key point\nSecond key point\nSupporting detail",
      fontFamily: "Inter",
      fontSize: 20,
      bold: false,
      italic: false,
      underline: false,
      color: "#1f2937",
      align: "left",
      valign: "top",
      listStyle: "bullet",
    },
  ];
}

export function createSlide(preset: SlideLayoutPreset = "titleContent", background = "#ffffff"): SlideData {
  const id = nextId("slide");
  return {
    id,
    background,
    notes: "",
    transition: "none",
    elements: createLayoutElements(preset, id),
  };
}

export function makeDefaultTextElement(): TextElement {
  return {
    id: nextId("txt"),
    type: "text",
    x: 180,
    y: 180,
    w: 420,
    h: 96,
    text: "Double-click to edit text",
    fontFamily: "Inter",
    fontSize: 20,
    bold: false,
    italic: false,
    underline: false,
    color: "#111827",
    align: "left",
    valign: "top",
    listStyle: "none",
  };
}

export function makeDefaultShapeElement(shapeKind: ShapeKind): ShapeElement {
  const isLine = shapeKind === "line";
  const isSquare = shapeKind === "ellipse" || shapeKind === "diamond" || shapeKind === "star";
  return {
    id: nextId("shp"),
    type: "shape",
    shapeKind,
    x: 280,
    y: isLine ? 250 : 170,
    w: isLine ? 340 : isSquare ? 180 : 260,
    h: isLine ? 24 : isSquare ? 180 : 140,
    text: "",
    fontFamily: "Inter",
    fontSize: 16,
    bold: false,
    italic: false,
    underline: false,
    color: "#1e3a8a",
    align: "center",
    valign: "middle",
    listStyle: "none",
    fill: isLine ? "" : "#dbeafe",
    stroke: "#1d5bd6",
    strokeWidth: isLine ? 3 : 2,
  };
}

export function makeDefaultTableElement(): TableElement {
  return {
    id: nextId("tbl"),
    type: "table",
    x: 120,
    y: 140,
    w: 700,
    h: 220,
    rows: [
      ["Feature", "Owner", "Status"],
      ["Slides Editor", "Core UI", "Ready"],
      ["PPTX Export", "Built-in", "Done"],
    ],
    headerRow: true,
    headerFill: "#e2e8f0",
    fill: "#ffffff",
    stroke: "#cbd5e1",
    color: "#111827",
    fontSize: 14,
  };
}

export function cloneElementsWithOffset(elements: SlideElement[], offsetPx = 18): SlideElement[] {
  return elements.map((el) => {
    const copy = JSON.parse(JSON.stringify(el)) as SlideElement;
    copy.id = nextId("el");
    copy.x = Math.min(CANVAS_WIDTH - 40, el.x + offsetPx);
    copy.y = Math.min(CANVAS_HEIGHT - 30, el.y + offsetPx);
    return copy;
  });
}

export function updateSlideAt(
  deck: DeckData,
  index: number,
  updater: (slide: SlideData) => SlideData,
): DeckData {
  return {
    ...deck,
    slides: deck.slides.map((s, idx) => (idx === index ? updater(s) : s)),
  };
}

export function updateElementOnSlide(
  deck: DeckData,
  slideIdx: number,
  elementId: string,
  updater: (el: SlideElement) => SlideElement,
): DeckData {
  return updateSlideAt(deck, slideIdx, (slide) => ({
    ...slide,
    elements: slide.elements.map((el) => (el.id === elementId ? updater(el) : el)),
  }));
}

export function updateElementsOnSlide(
  deck: DeckData,
  slideIdx: number,
  elementIds: string[],
  updater: (el: SlideElement) => SlideElement,
): DeckData {
  const idSet = new Set(elementIds);
  return updateSlideAt(deck, slideIdx, (slide) => ({
    ...slide,
    elements: slide.elements.map((el) => (idSet.has(el.id) ? updater(el) : el)),
  }));
}

export function alignElementsOnSlide(
  slide: SlideData,
  selectedIds: string[],
  op: AlignOperation,
  stageWidth = CANVAS_WIDTH,
  stageHeight = CANVAS_HEIGHT,
): SlideData {
  const idSet = new Set(selectedIds);
  const targets = slide.elements.filter((el) => idSet.has(el.id));
  if (targets.length === 0) return slide;

  // Single selected element aligns relative to the slide stage
  const singleMode = targets.length === 1;
  const minX = singleMode ? 0 : Math.min(...targets.map((e) => e.x));
  const maxX = singleMode ? stageWidth : Math.max(...targets.map((e) => e.x + e.w));
  const minY = singleMode ? 0 : Math.min(...targets.map((e) => e.y));
  const maxY = singleMode ? stageHeight : Math.max(...targets.map((e) => e.y + e.h));

  const nextPos = new Map<string, { x: number; y: number }>();

  if (op === "distH" && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => a.x - b.x);
    const totalW = sorted.reduce((acc, el) => acc + el.w, 0);
    const span = sorted[sorted.length - 1].x + sorted[sorted.length - 1].w - sorted[0].x;
    const gap = (span - totalW) / (sorted.length - 1);
    let cursor = sorted[0].x;
    sorted.forEach((el) => {
      nextPos.set(el.id, { x: Math.round(cursor), y: el.y });
      cursor += el.w + gap;
    });
  } else if (op === "distV" && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => a.y - b.y);
    const totalH = sorted.reduce((acc, el) => acc + el.h, 0);
    const span = sorted[sorted.length - 1].y + sorted[sorted.length - 1].h - sorted[0].y;
    const gap = (span - totalH) / (sorted.length - 1);
    let cursor = sorted[0].y;
    sorted.forEach((el) => {
      nextPos.set(el.id, { x: el.x, y: Math.round(cursor) });
      cursor += el.h + gap;
    });
  } else {
    targets.forEach((el) => {
      let x = el.x;
      let y = el.y;
      if (op === "left") x = minX;
      else if (op === "center") x = Math.round((minX + maxX) / 2 - el.w / 2);
      else if (op === "right") x = Math.round(maxX - el.w);
      else if (op === "top") y = minY;
      else if (op === "middle") y = Math.round((minY + maxY) / 2 - el.h / 2);
      else if (op === "bottom") y = Math.round(maxY - el.h);
      nextPos.set(el.id, { x, y });
    });
  }

  return {
    ...slide,
    elements: slide.elements.map((el) => {
      const p = nextPos.get(el.id);
      return p ? { ...el, x: p.x, y: p.y } : el;
    }),
  };
}

export function addSlideAfter(
  deck: DeckData,
  index: number,
  preset: SlideLayoutPreset = "titleContent",
): DeckData {
  const newSlide = createSlide(preset);
  const insertAt = Math.max(0, Math.min(deck.slides.length, index + 1));
  const nextSlides = [
    ...deck.slides.slice(0, insertAt),
    newSlide,
    ...deck.slides.slice(insertAt),
  ];
  return { ...deck, activeSlideIndex: insertAt, slides: nextSlides };
}

export function duplicateSlideAt(deck: DeckData, index: number): DeckData {
  const source = deck.slides[index];
  if (!source) return deck;
  const cloned = JSON.parse(JSON.stringify(source)) as SlideData;
  cloned.id = nextId("slide");
  cloned.elements = cloned.elements.map((el) => ({ ...el, id: nextId("el") }));
  const nextSlides = [
    ...deck.slides.slice(0, index + 1),
    cloned,
    ...deck.slides.slice(index + 1),
  ];
  return { ...deck, activeSlideIndex: index + 1, slides: nextSlides };
}

export function deleteSlideAt(deck: DeckData, index: number): DeckData {
  if (deck.slides.length <= 1) return deck;
  const nextSlides = deck.slides.filter((_, idx) => idx !== index);
  const nextActive = Math.max(0, Math.min(index, nextSlides.length - 1));
  return { ...deck, activeSlideIndex: nextActive, slides: nextSlides };
}

export function moveSlide(deck: DeckData, fromIdx: number, delta: number): DeckData {
  const toIdx = fromIdx + delta;
  if (toIdx < 0 || toIdx >= deck.slides.length) return deck;
  const copy = [...deck.slides];
  const [item] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, item);
  return { ...deck, activeSlideIndex: toIdx, slides: copy };
}

export function moveSlideTo(deck: DeckData, fromIdx: number, toIdx: number): DeckData {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || toIdx >= deck.slides.length) return deck;
  const copy = [...deck.slides];
  const [item] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, item);
  return { ...deck, activeSlideIndex: toIdx, slides: copy };
}

export function reorderElement(
  deck: DeckData,
  slideIdx: number,
  elementId: string,
  direction: "forward" | "backward",
): DeckData {
  return updateSlideAt(deck, slideIdx, (slide) => {
    const idx = slide.elements.findIndex((el) => el.id === elementId);
    if (idx < 0) return slide;
    const targetIdx = direction === "forward" ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= slide.elements.length) return slide;
    const copy = [...slide.elements];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    return { ...slide, elements: copy };
  });
}

export function mutateTableElement(
  table: TableElement,
  action:
    | { type: "cell"; row: number; col: number; value: string }
    | { type: "addRow" }
    | { type: "deleteRow" }
    | { type: "addCol" }
    | { type: "deleteCol" },
): TableElement {
  if (action.type === "cell") {
    return {
      ...table,
      rows: table.rows.map((r, rIdx) =>
        rIdx === action.row ? r.map((v, cIdx) => (cIdx === action.col ? action.value : v)) : r,
      ),
    };
  }
  const cols = table.rows[0]?.length ?? 1;
  if (action.type === "addRow") {
    return { ...table, rows: [...table.rows, Array.from({ length: cols }, () => "")] };
  }
  if (action.type === "deleteRow") {
    if (table.rows.length <= 1) return table;
    return { ...table, rows: table.rows.slice(0, -1) };
  }
  if (action.type === "addCol") {
    return { ...table, rows: table.rows.map((r, idx) => [...r, idx === 0 ? `Col ${cols + 1}` : ""]) };
  }
  if (cols <= 1) return table;
  return { ...table, rows: table.rows.map((r) => r.slice(0, -1)) };
}
