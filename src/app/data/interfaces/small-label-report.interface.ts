// Labels a PDF had to shrink below the readable size to fit their cell (Rails BoardToPdf.small_label_report).
// A single PDF sends it in the X-Small-Labels header; a book PDF export carries it as small_labels.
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

export const SMALL_LABELS_HEADER = 'X-Small-Labels';

// Decodes the X-Small-Labels header (Base64 of UTF-8 JSON). Null when absent or unreadable.
export function parseSmallLabelsHeader(value: string | null): SmallLabelReport | null {
  if (!value) { return null; }
  try {
    const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) {
    return null;
  }
}
