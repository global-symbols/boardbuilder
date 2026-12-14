import {Deserialisable} from './deserialisable.model';
import {FixedPageType, Board} from './board.model';
import {Record} from '@data/models/record';
import {Cell} from '@data/models/cell.model';
import {User} from '@data/models/user.model';

export type BoardSetKind = 'board_set' | 'book';

// The two places a book shows a fixed page: the Top Page (printed once, first, without a tab) and the Back Page
// (printed mirrored behind every page). Both may show the same fixed page.
export type FixedPageSlot = 'top' | 'back';

// Book layouts offered when creating a book: 12 cells (3 × 4) and 36 cells (6 × 6).
export const BOOK_LAYOUTS: ReadonlyArray<{ columns: number, rows: number }> = [
  { columns: 3, rows: 4 },
  { columns: 6, rows: 6 }
];

export class BoardSet extends Record implements Deserialisable {
    public localId: number;
    public name: string;
    public description: string;
    public tags: string[];
    public lang: string;
    public author: string;
    public author_url: string;
    public self_contained: boolean;
    public public: boolean;
    public readonly: boolean;
    public folder_id: number;
    // A book is a board set with a fixed layout, ordered pages, up to two fixed pages (shown as its Top Page and
    // Back Page) and a tab per page.
    public kind: BoardSetKind = 'board_set';
    public book_columns?: number;
    public book_rows?: number;
    // A book keeps up to one fixed page of each type (Core Words, Conversation Support); this one is shown and
    // printed as the back page. null or undefined: no back page.
    public selected_back_page_type?: FixedPageType | null;
    // The fixed page shown and printed as the top page (may be the back page's board too). null or undefined: none.
    public selected_top_page_type?: FixedPageType | null;
    public translated?: number;
    // Messages for the person importing an OBZ (e.g. boards skipped). Not saved.
    public importNotes?: string[];
    public skipped?: number;
    public boards = Array<Board>();
    opened_at: Date;
    preview_cells: Array<Cell>;

    owner?: User;


    constructor(init?: Partial<BoardSet>) {
      super();
      this.deserialise(init);
    }

    deserialise(input: Partial<BoardSet>): this {
      const object = Object.assign(this, input);
      if (object.boards) { this.boards = object.boards.map(board => new Board().deserialise(board)); }
      if (object.preview_cells) { this.preview_cells = object.preview_cells.map(c => new Cell().deserialise(c)); }
      if (object.owner) { this.owner = new User().deserialise(object.owner); }
      return this;
    }

    addBoard() {
        // Forces change detection by changing the Boards array reference.
        this.boards = this.boards.concat([new Board({ title: 'Board ' + (this.boards.length + 1) })]);
    }

    deleteBoard(board: Board) {
      this.boards = this.boards.filter(b => b !== board);
    }

    get title(): string { return this.name; }
    set title(t) { this.name = t; }

    get isBook(): boolean { return this.kind === 'book'; }

    // Cells per book page, e.g. 12 or 36.
    get bookCellCount(): number { return this.isBook ? this.book_columns * this.book_rows : null; }

    // Book pages in print order. Fixed pages are not in it.
    get pages(): Board[] {
      return this.boards
        .filter(board => board.role !== 'fixed_page')
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0) || (a.id ?? 0) - (b.id ?? 0));
    }

    // The fixed page shown and printed as the back page, if any.
    get backPage(): Board | undefined {
      return this.selected_back_page_type ? this.fixedPageOfType(this.selected_back_page_type) : undefined;
    }

    // The fixed page shown and printed as the top page, if any.
    get topPage(): Board | undefined {
      return this.selected_top_page_type ? this.fixedPageOfType(this.selected_top_page_type) : undefined;
    }

    slotPage(slot: FixedPageSlot): Board | undefined {
      return slot === 'top' ? this.topPage : this.backPage;
    }

    // The book's fixed pages, shown or not (at most one per type).
    get fixedPages(): Board[] {
      return this.boards.filter(board => board.role === 'fixed_page');
    }

    // The book's fixed page of this type, shown or not.
    fixedPageOfType(type: FixedPageType): Board | undefined {
      return this.boards.find(board => board.role === 'fixed_page' && board.fixed_page_type === type);
    }

    // A fixed page that is kept but in neither slot.
    isHiddenFixedPage(board: Board): boolean {
      return !!board && board.role === 'fixed_page' && board !== this.backPage && board !== this.topPage;
    }

}
