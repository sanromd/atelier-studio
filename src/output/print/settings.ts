// Print settings (plan section 7.1). All lengths in cm.

export type PageId = "A4" | "A3" | "A2" | "A1" | "A0" | "custom";
export type Orientation = "auto" | "portrait" | "landscape";

/** ISO 216 sizes in portrait, cm (A0 = 84.1 x 118.9 cm; recalled, high). */
export const ISO_PAGES: Record<Exclude<PageId, "custom">, [number, number]> = {
  A4: [21.0, 29.7],
  A3: [29.7, 42.0],
  A2: [42.0, 59.4],
  A1: [59.4, 84.1],
  A0: [84.1, 118.9],
};

export interface TestSquareResult {
  printer: string;
  page: string;
  /** Measured side of the 100 mm test square, mm. */
  measuredMm: number;
  date: string;
}

export interface PrintSettings {
  printer: string;
  page: PageId;
  customW: number;
  customH: number;
  orientation: Orientation;
  /** Unprinted edge of the page. */
  margin: number;
  /** Shared strip between neighbouring tiles. */
  overlap: number;
  /** Gap between pieces on a sheet (layout margin). */
  gap: number;
  results: TestSquareResult[];
  /** Last page choice per printer. */
  lastPage: Record<string, { page: PageId; customW: number; customH: number }>;
}

export const DEFAULT_PRINT: PrintSettings = {
  printer: "Home printer",
  page: "A4",
  customW: 91.4,
  customH: 150,
  orientation: "auto",
  margin: 1,
  overlap: 1,
  gap: 1,
  results: [],
  lastPage: {},
};

/** Allowed error of the 100 mm test square, mm (CLAUDE.md). */
export const SQUARE_TOLERANCE_MM = 0.5;

export function pageSizeOf(s: Pick<PrintSettings, "page" | "customW" | "customH">): [number, number] {
  return s.page === "custom" ? [s.customW, s.customH] : ISO_PAGES[s.page];
}

export const squareOk = (measuredMm: number): boolean => Math.abs(measuredMm - 100) <= SQUARE_TOLERANCE_MM + 1e-9;
