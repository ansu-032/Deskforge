import type { HeaderFooterConfig, PageSetup, PaperSize } from "../types";

export const DEFAULT_PAGE_SETUP: PageSetup = {
  paperSize: "A4",
  orientation: "portrait",
  marginTopIn: 0.75,
  marginBottomIn: 0.75,
  marginLeftIn: 0.79,
  marginRightIn: 0.79,
};

export const DEFAULT_HEADER_FOOTER: HeaderFooterConfig = {
  headerText: "",
  footerText: "",
  showPageNumber: false,
};

const PAPER_INCHES: Record<PaperSize, { widthIn: number; heightIn: number }> = {
  A4: { widthIn: 8.27, heightIn: 11.69 },
  Letter: { widthIn: 8.5, heightIn: 11.0 },
  Legal: { widthIn: 8.5, heightIn: 14.0 },
};

export const PX_PER_INCH = 96;

export interface PageMetrics {
  widthPx: number;
  minHeightPx: number;
  marginTopPx: number;
  marginBottomPx: number;
  marginLeftPx: number;
  marginRightPx: number;
}

export function computePageMetrics(setup: PageSetup): PageMetrics {
  const base = PAPER_INCHES[setup.paperSize] ?? PAPER_INCHES.A4;
  const widthIn = setup.orientation === "landscape" ? base.heightIn : base.widthIn;
  const heightIn = setup.orientation === "landscape" ? base.widthIn : base.heightIn;

  return {
    widthPx: Math.round(widthIn * PX_PER_INCH),
    minHeightPx: Math.round(heightIn * PX_PER_INCH),
    marginTopPx: Math.round(setup.marginTopIn * PX_PER_INCH),
    marginBottomPx: Math.round(setup.marginBottomIn * PX_PER_INCH),
    marginLeftPx: Math.round(setup.marginLeftIn * PX_PER_INCH),
    marginRightPx: Math.round(setup.marginRightIn * PX_PER_INCH),
  };
}
