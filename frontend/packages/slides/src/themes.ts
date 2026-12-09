import type { DeckData, SlideData } from "./types";

export interface SlideThemePreset {
  id: string;
  name: string;
  background: string;
  titleColor: string;
  bodyColor: string;
  shapeFill: string;
  shapeStroke: string;
  tableHeaderFill: string;
  tableBodyFill: string;
  footerColor: string;
}

export const SLIDE_THEMES: SlideThemePreset[] = [
  {
    id: "clean-light",
    name: "Clean Light",
    background: "#ffffff",
    titleColor: "#111827",
    bodyColor: "#374151",
    shapeFill: "#eff6ff",
    shapeStroke: "#1d5bd6",
    tableHeaderFill: "#e2e8f0",
    tableBodyFill: "#ffffff",
    footerColor: "#64748b",
  },
  {
    id: "dark-slate",
    name: "Dark Modern",
    background: "#0f172a",
    titleColor: "#f8fafc",
    bodyColor: "#cbd5e1",
    shapeFill: "#1e293b",
    shapeStroke: "#38bdf8",
    tableHeaderFill: "#1e293b",
    tableBodyFill: "#0f172a",
    footerColor: "#94a3b8",
  },
  {
    id: "corporate-blue",
    name: "Corporate Blue",
    background: "#eff6ff",
    titleColor: "#1e3a8a",
    bodyColor: "#1e293b",
    shapeFill: "#ffffff",
    shapeStroke: "#2563eb",
    tableHeaderFill: "#bfdbfe",
    tableBodyFill: "#ffffff",
    footerColor: "#3b82f6",
  },
  {
    id: "warm-editorial",
    name: "Warm Minimal",
    background: "#faf7f2",
    titleColor: "#292524",
    bodyColor: "#57534e",
    shapeFill: "#f5efe6",
    shapeStroke: "#b45309",
    tableHeaderFill: "#e7e5e4",
    tableBodyFill: "#ffffff",
    footerColor: "#78716c",
  },
  {
    id: "emerald-night",
    name: "Forest Dark",
    background: "#052e16",
    titleColor: "#ecfdf5",
    bodyColor: "#a7f3d0",
    shapeFill: "#064e3b",
    shapeStroke: "#34d399",
    tableHeaderFill: "#065f46",
    tableBodyFill: "#022c22",
    footerColor: "#6ee7b7",
  },
];

export function applyThemeToSlide(slide: SlideData, theme: SlideThemePreset): SlideData {
  return {
    ...slide,
    background: theme.background,
    elements: slide.elements.map((el) => {
      if (el.type === "text") {
        const isTitle = el.fontSize >= 24 || el.bold;
        return {
          ...el,
          color: isTitle ? theme.titleColor : theme.bodyColor,
        };
      }
      if (el.type === "shape") {
        if (el.shapeKind === "line") {
          return { ...el, stroke: theme.shapeStroke };
        }
        return {
          ...el,
          color: theme.titleColor,
          fill: el.fill ? theme.shapeFill : el.fill,
          stroke: el.stroke ? theme.shapeStroke : el.stroke,
        };
      }
      if (el.type === "table") {
        return {
          ...el,
          headerFill: theme.tableHeaderFill,
          fill: theme.tableBodyFill,
          color: theme.bodyColor,
          stroke: theme.shapeStroke,
        };
      }
      return el;
    }),
  };
}

export function applyThemeToDeck(deck: DeckData, themeId: string): DeckData {
  const theme = SLIDE_THEMES.find((t) => t.id === themeId);
  if (!theme) return deck;
  return {
    ...deck,
    footer: deck.footer
      ? { ...deck.footer, color: theme.footerColor }
      : { showSlideNumber: false, text: "", color: theme.footerColor },
    slides: deck.slides.map((s) => applyThemeToSlide(s, theme)),
  };
}
