// Labels a PDF had to shrink below the readable size to fit their cell (Rails BoardToPdf.small_label_report).
// A single PDF sends a short summary in the X-Small-Labels-Summary header, and the full report is fetched with
// its key (BoardService.pdfPreview); a book PDF export carries the report as small_labels.
export interface SmallLabel {
  kind: 'cell' | 'tab';
  // The board the label is on; for a tab, the page the tab belongs to.
  board_id: number;
  board_name: string;
  cell_id: number;
  caption: string;
  // Printed size in points.
  size: number;
}

export interface SmallLabelReport {
  // Readable size in points: labels below it are listed.
  threshold: number;
  // How many labels fell below it; labels may list only the first of them.
  count: number;
  labels: SmallLabel[];
}

// What the X-Small-Labels-Summary header says. key is there only when count is above 0 and Rails could keep
// the report: GET boards/:id/small_labels/:key returns it for a few minutes.
export interface SmallLabelSummary {
  threshold: number;
  count: number;
  key?: string;
}

export const SMALL_LABELS_HEADER = 'X-Small-Labels-Summary';

// Reads the X-Small-Labels-Summary header (JSON). Null when absent or unreadable.
export function parseSmallLabelsHeader(value: string | null): SmallLabelSummary | null {
  if (!value) { return null; }
  try {
    const summary = JSON.parse(value);
    return typeof summary?.count === 'number' && typeof summary?.threshold === 'number' ? summary : null;
  } catch (e) {
    return null;
  }
}

// The report to show when the full one can't be fetched: the count, with no labels listed.
export function countOnlyReport(summary: SmallLabelSummary): SmallLabelReport {
  return { threshold: summary.threshold, count: summary.count, labels: [] };
}
