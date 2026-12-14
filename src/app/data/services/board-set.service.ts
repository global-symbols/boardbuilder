import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {BoardSet, FixedPageSlot} from '@data/models/boardset.model';
import {FixedPageType, Board} from '@data/models/board.model';
import {Cell} from '@data/models/cell.model';
import {HttpClient} from '@angular/common/http';
import {environment} from '@env';
import {map} from 'rxjs/operators';
import * as JSZip from 'jszip';
import {ObzManifest} from '@data/models/obz-manifest.interface';
import {Template} from '@data/models/template.model';
import {ObzBook} from '@data/models/obz-manifest.interface';
import {Obf} from '@data/models/obf.interface';
import {BOOK_TAB_WIDTH_RATIO, tabRow} from '@data/models/book-tabs';
import * as mime from 'mime/lite';
import {SmallLabelReport} from '@data/interfaces/small-label-report.interface';

// A whole-book PDF generated in the background (Rails BookPdfJob).
export interface BookPdfExport {
  id: number;
  status: 'queued' | 'running' | 'done' | 'failed';
  // Sheets drawn so far, and in total.
  progress?: number;
  total?: number;
  error?: { message?: string, category?: string, overflow?: number } | null;
  // Once done: labels the PDF had to shrink below the readable size.
  small_labels?: SmallLabelReport | null;
}

@Injectable({
  providedIn: 'root'
})
export class BoardSetService {

  private apiEndpoint = `${environment.boardBuilderApiBase}/board_sets`;

  constructor(private http: HttpClient) { }

  list(expand = ''): Observable<BoardSet[]> {
    return this.http.get<BoardSet[]>(this.apiEndpoint, { params: { expand } })
      .pipe(map(arr => arr.map(item => new BoardSet().deserialise(item))));
  }

  get(id: number|string, expand = ''): Observable<BoardSet> {
    return this.http.get<BoardSet>(`${this.apiEndpoint}/${id}`, { params: { expand } })
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  add(record: BoardSet): Observable<BoardSet> {
    return this.http.post<BoardSet>(this.apiEndpoint, record)
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  // The top and back pages are changed only by selectFixedPage, so a stale copy of a book never resets them.
  update(record: BoardSet): Observable<BoardSet> {
    const attrs: Partial<BoardSet> = { ...record };
    delete attrs.selected_back_page_type;
    delete attrs.selected_top_page_type;
    return this.http.patch<BoardSet>(`${this.apiEndpoint}/${record.id}`, attrs)
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  delete(record: BoardSet): Observable<BoardSet> {
    return this.http.delete<BoardSet>(`${this.apiEndpoint}/${record.id}`);
  }

  // Featured BoardSets
  featured(expand = ''): Observable<BoardSet[]> {
    return this.http.get<BoardSet[]>(`${this.apiEndpoint}/featured`, { params: { expand } })
      .pipe(map(arr => arr.map(item => new BoardSet().deserialise(item))));
  }

  translateLanguages(): Observable<Array<{code: string, name: string}>> {
    return this.http.get<Array<{code: string, name: string}>>(`${this.apiEndpoint}/translate_languages`);
  }

  translate(boardSet: BoardSet, language: string): Observable<BoardSet> {
    return this.http.post<BoardSet>(`${this.apiEndpoint}/${boardSet.id}/translate`, { language })
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  duplicate(boardSet: BoardSet): Observable<BoardSet> {
    return this.http.post<BoardSet>(`${this.apiEndpoint}/${boardSet.id}/duplicate`, {})
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  // Makes a new book from a board set's chosen boards (the board set is not changed).
  convertToBook(boardSet: BoardSet, book: { name: string, book_columns: number, book_rows: number, board_ids: number[] }):
    Observable<BoardSet> {
    return this.http.post<BoardSet>(`${this.apiEndpoint}/${boardSet.id}/convert_to_book`, book)
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  // Changes a book between 12 and 36 cells in place (D45). Rails answers 409 when fixed page cells with content
  // would be deleted and discardFixedPageCells is false.
  changeBookLayout(book: BoardSet, columns: number, rows: number, discardFixedPageCells: boolean): Observable<BoardSet> {
    return this.http.post<BoardSet>(`${this.apiEndpoint}/${book.id}/change_layout`, {
      book_columns: columns, book_rows: rows, discard_fixed_page_cells: discardFixedPageCells
    }).pipe(map(data => new BoardSet().deserialise(data)));
  }

  // Starts generating the whole book as one PDF, in the background.
  startBookPdfExport(book: BoardSet, template: Template): Observable<BookPdfExport> {
    return this.http.post<BookPdfExport>(`${this.apiEndpoint}/${book.id}/book_pdf_exports`, template);
  }

  bookPdfExport(book: BoardSet, exportId: number): Observable<BookPdfExport> {
    return this.http.get<BookPdfExport>(`${this.apiEndpoint}/${book.id}/book_pdf_exports/${exportId}`);
  }

  // The finished PDF. Rails deletes the export once it has been downloaded.
  downloadBookPdfExport(book: BoardSet, exportId: number): Observable<Blob> {
    return this.http.get(`${this.apiEndpoint}/${book.id}/book_pdf_exports/${exportId}/download`, { responseType: 'blob' });
  }

  // Adds the fixed page of this type to a book and shows it in the slot (top or back); an imported one brings its
  // name and cells. A book has one board per type, so this is only for a type it does not have yet.
  addFixedPage(boardSet: BoardSet, type: FixedPageType, slot: FixedPageSlot,
               imported?: { name: string, cells: Cell[] }): Observable<Board> {
    return this.http.post<Board>(`${this.apiEndpoint}/${boardSet.id}/fixed_page`, { type, slot, ...(imported || {}) })
      .pipe(map(data => new Board().deserialise(data)));
  }

  // Shows the book's fixed page of this type in the slot (its board must exist), or none with null. The board is
  // kept either way, and the other slot is not changed.
  selectFixedPage(boardSet: BoardSet, slot: FixedPageSlot, type: FixedPageType | null): Observable<BoardSet> {
    const column = slot === 'top' ? 'selected_top_page_type' : 'selected_back_page_type';
    return this.http.patch<BoardSet>(`${this.apiEndpoint}/${boardSet.id}`, { [column]: type || '' })
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  reorderBoards(boardSet: BoardSet, boardIds: number[]): Observable<BoardSet> {
    return this.http.patch<BoardSet>(`${this.apiEndpoint}/${boardSet.id}/reorder_boards`, { board_ids: boardIds })
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  moveToFolder(boardSet: BoardSet, folderId: number | null): Observable<BoardSet> {
    return this.http.patch<BoardSet>(`${this.apiEndpoint}/${boardSet.id}`, { folder_id: folderId || 0 })
      .pipe(map(data => new BoardSet().deserialise(data)));
  }

  // Update opened_at date
  touch(record: BoardSet): Observable<BoardSet> {

    record.opened_at = new Date();

    const params = new BoardSet({
      id: record.id,
      opened_at: record.opened_at
    });
    delete params.boards;

    return this.update(params);
  }

  convertToObz(boardSet: BoardSet): Promise<any> {
    return this.writeObz(boardSet.boards, board => board.toObf());
  }

  // A book as an OBZ (book/BOOK-OBZ-FORMAT.md): a normal OBZ of the pages and fixed pages, plus the book settings
  // in ext_globalsymbols_book fields that other apps can ignore. Both fixed pages go in, shown or not.
  convertBookToObz(book: BoardSet): Promise<Blob> {
    const pages = book.pages;
    const fixedPages = book.fixedPages;
    const ref = (board: Board | undefined) => board ? { id: board.id.toString(), type: board.fixed_page_type } : null;
    const ext: ObzBook = {
      format: 'book-0.2',
      producer: 'Global Symbols Board Builder',
      name: book.name,
      layout: { columns: book.book_columns, rows: book.book_rows },
      pages: pages.map(page => page.id.toString()),
      fixed_pages: fixedPages.map(ref),
      top_page: ref(book.topPage),
      back_page: ref(book.backPage),
      tabs: { edge: 'right', width_ratio: Math.round(BOOK_TAB_WIDTH_RATIO * 1000) / 1000, placement: 'row_cycle' },
      print: { top_page_first: true, back_page_after_each_page: true, mirror_back_page: true }
    };

    return this.writeObz([...pages, ...fixedPages], board => this.bookPageObf(book, board), ext);
  }

  // One book page or fixed page as OBF, with its book fields. The same JSON is a page's file inside a book OBZ,
  // and on its own it is a single page file (book/BOOK-OBZ-FORMAT.md §6).
  bookPageObf(book: BoardSet, board: Board): Obf {
    const obf = board.toObf();
    if (board.role === 'fixed_page') {
      obf.ext_globalsymbols_book_page = { role: 'fixed_page', type: board.fixed_page_type };
      return obf;
    }
    const pages = book.pages;
    const index = pages.findIndex(page => page.id === board.id);
    obf.ext_globalsymbols_book_page = { role: 'page', number: index + 1, tab_row: tabRow(index, board.rows) + 1 };
    const tab = board.tab_cell;
    if (tab) {
      // Colours as stored (hex or rgb()); the tab's image sits in this board's images like a button's.
      const tabId = `${board.id}-tab`;
      obf.ext_globalsymbols_book_tab = {
        id: tabId,
        label: tab.caption ?? board.name,
        ...(tab.image_url ? { image_id: tabId } : {}),
        ...(tab.background_colour ? { background_color: tab.background_colour } : {}),
        ...(tab.border_colour ? { border_color: tab.border_colour } : {}),
        ...(tab.text_colour ? { text_color: tab.text_colour } : {})
      };
      if (tab.image_url) {
        obf.images.push({ id: tabId, url: tab.image_url, content_type: mime.getType(tab.image_url) });
      }
    }
    return obf;
  }

  // Zips the boards' OBF files with a manifest. The first board is the root.
  private writeObz(boards: Board[], toObf: (board: Board) => Obf, book?: ObzBook): Promise<Blob> {
    const zip = new JSZip();

    // Prepare the bare OBZ Manifest data
    const manifest: ObzManifest = {
      format: 'open-board-0.1',
      root: 'boards/' + boards[0].id + '.obf',
      paths: {
        boards: { },
        images: { },
        sounds: { }
      }
    };
    if (book) { manifest.ext_globalsymbols_book = book; }

    boards.forEach(board => {
      const boardFilename = 'boards/' + board.id + '.obf';

      // Add the Board OBF file to the ZIP file.
      zip.file(boardFilename, JSON.stringify(toObf(board), null, 2));

      // Add the Board OBF file path to the OBZ Manifest
      return manifest.paths.boards[board.id] = boardFilename;
    });

    // Add the OBZ Manifest file to the ZIP.
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));

    return zip.generateAsync({type: 'blob'});
  }
}
