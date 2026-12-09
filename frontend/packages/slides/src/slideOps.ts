import type {
  DeckData,
  ShapeElement,
  ShapeKind,
  SlideData,
  SlideElement,
  SlideLayoutPreset,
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
    listStyle: "none",
  };
}

export function makeDefaultShapeElement(shapeKind: ShapeKind): ShapeElement {
  return {
    id: nextId("shp"),
    type: "shape",
    shapeKind,
    x: 280,
    y: 170,
    w: shapeKind === "ellipse" ? 200 : 280,
    h: shapeKind === "ellipse" ? 200 : 150,
    text: "",
    fontFamily: "Inter",
    fontSize: 16,
    bold: false,
    italic: false,
    underline: false,
    color: "#1e3a8a",
    align: "center",
    listStyle: "none",
    fill: "#dbeafe",
    stroke: "#1d5bd6",
    strokeWidth: 2,
  };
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
