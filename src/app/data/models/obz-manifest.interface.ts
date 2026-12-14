export interface ObzBoards {
  [propName: string]: string;
}

export interface ObzPaths {
  boards: ObzBoards;
  images: ObzBoards;
  sounds: ObzBoards;
}

// A fixed page in the manifest: its board id and type.
export interface ObzFixedPage {
  id: string;
  type: 'core_words' | 'conversation_support';
}

// Book settings in the manifest (book/BOOK-OBZ-FORMAT.md §1).
// book-0.2 adds fixed_pages (every fixed page, at most one per type, shown or not) and top_page. top_page and
// back_page each name one of them, possibly the same one. book-0.1 has back_page only, the one fixed page it carries.
export interface ObzBook {
  format: string;            // 'book-0.2' (book-0.1 is still read)
  producer: string;
  name: string;
  layout: { columns: number, rows: number };
  pages: string[];           // board ids in print order
  fixed_pages?: ObzFixedPage[];
  top_page?: ObzFixedPage | null;
  back_page: ObzFixedPage | null;
  tabs: { edge: 'right', width_ratio: number, placement: 'row_cycle' };
  print: { top_page_first?: boolean, back_page_after_each_page: boolean, mirror_back_page: boolean };
}

export interface ObzManifest {
  format: string;
  root: string;
  paths: ObzPaths;
  ext_globalsymbols_book?: ObzBook;
}
