import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import {Subscription, timer} from 'rxjs';
import {switchMap, takeWhile} from 'rxjs/operators';
import {saveAs} from 'file-saver';
import {BoardService} from '@data/services/board.service';
import {BoardSetService, BookPdfExport} from '@data/services/board-set.service';
import {TemplateService} from '@data/services/template.service';
import {GlobalSymbolsService} from '@data/services/global-symbols.service';
import {ToolbarService} from '@app/services/toolbar.service';
import {BoardSet} from '@data/models/boardset.model';
import {Board} from '@data/models/board.model';
import {Template} from '@data/models/template.model';
import {PageSize} from '@data/models/page-size.model';
import {ApiError} from '@data/interfaces/api-error.interface';
import {SmallLabelReport} from '@data/interfaces/small-label-report.interface';
import {Symbolset} from '@data/models/symbolset';
import {printPdf, removePrintFrame} from '@shared/components/pdf-settings-panel/print-pdf';

// How often the page asks how far the book PDF has got.
export const BOOK_EXPORT_POLL_MS = 1000;

// A book page in the list beside the whole-book preview, and the PDF page it starts on (1-based): the top page
// comes first when the book has one, and it and each page are followed by the back page when the book has one
// (BookToPdf's order).
export interface PrintPage {
  board: Board;
  pageNumber: number;
  pdfPage: number;
}

// Prints books (D31). Same layout, settings and defaults as the board-set PDF screen.
// - Book mode (/boardsets/:id/book-pdf): the preview is the whole book (the top page, then each page, each one
//   followed by the back page), generated in the background; the loading notice follows the job page by page.
// - Page mode (/boardsets/:id/book-pdf/:board_id?tabRow=&includeBackPage=): one page (and its back) with the
//   tab row chosen for this print only, generated straight away. With ?slot=top the board is the top page (and
//   includeBackPage adds the back page behind it, with no tab).
@Component({
  selector: 'app-book-pdf',
  templateUrl: './book-pdf.component.html',
  styleUrls: ['./book-pdf.component.scss']
})
export class BookPdfComponent implements OnInit, OnDestroy {

  book: BoardSet;
  // The chosen page, or page 1 for the whole book (it sets the default orientation and text size).
  board: Board;
  mode: 'book' | 'page';
  tabRow: number | null = null;
  includeBackPage = false;
  // Page mode: 'top' when printing the top page on its own.
  slot: 'top' | null = null;

  template = new Template();
  pageSizes: PageSize[];
  showReset = false;
  // The settings the preview was made with. The whole book takes a while to generate, so in book mode a
  // change waits for Apply; a single page regenerates straight away.
  private appliedSettings: string | null = null;

  // Book mode: the book's pages beside the preview, and the PDF page the preview opens at (1-based).
  printPages: PrintPage[] = [];
  pdfPage: number | null = null;

  status: 'loading' | 'success' | 'error' = 'loading';
  apiError: ApiError;
  // Labels the preview had to shrink below the readable size.
  smallLabels: SmallLabelReport | null = null;
  compiledPdfUrl = 'about:blank';
  private compiledPdfBlob: Blob | null = null;
  pdfEmbedWidth = 1000;
  pdfEmbedHeight = 600;

  // Book mode: the background export behind the preview.
  bookExport: BookPdfExport | null = null;
  private poll: Subscription;

  symbolsets: Symbolset[] = [];
  symbolsetInfo: Array<{symbolset: Symbolset, count: number}> = [];

  constructor(
    private boardService: BoardService,
    private boardSetService: BoardSetService,
    private templateService: TemplateService,
    private globalSymbolsService: GlobalSymbolsService,
    private route: ActivatedRoute,
    private router: Router,
    private toolbarService: ToolbarService
  ) { }

  ngOnInit(): void {
    const params = this.route.snapshot.paramMap;
    const query = this.route.snapshot.queryParamMap;
    this.mode = params.get('board_id') ? 'page' : 'book';
    this.tabRow = query.get('tabRow') ? Number(query.get('tabRow')) : null;
    this.includeBackPage = query.get('includeBackPage') === 'true';
    this.slot = query.get('slot') === 'top' ? 'top' : null;

    this.toolbarService.setButtons([{
      text: 'Book',
      icon: 'arrow_back',
      action: () => this.returnToBook()
    }]);

    this.boardSetService.get(params.get('id'), 'boards boards.cells boards.cells.picto').subscribe(book => {
      this.book = book;
      const boardId = Number(params.get('board_id'));
      this.board = this.mode === 'page' ? book.boards.find(board => board.id === boardId) : book.pages[0];
      this.printPages = this.mode === 'book' ? this.bookPrintPages() : [];
      this.loadSymbolsets();
      this.setTemplateDefaults();
    });
  }

  get generating(): boolean {
    return !!this.bookExport && ['queued', 'running'].includes(this.bookExport.status);
  }

  // "page 5 of 12" while the book generates.
  get progressText(): string | null {
    const progress = this.bookExport;
    if (!progress?.total) { return null; }
    return $localize`:book pdf progress|Pages of the book PDF drawn so far:Page ${Math.min(progress.progress + 1, progress.total)}:done: of ${progress.total}:total:`;
  }

  // The preview opens at the chosen page. Its <object> is replaced whenever this changes (see the template).
  get previewUrl(): string {
    return this.pdfPage && this.compiledPdfUrl.startsWith('blob:') ? `${this.compiledPdfUrl}#page=${this.pdfPage}` : this.compiledPdfUrl;
  }

  // While the book generates, the pages not drawn yet (progress counts PDF pages).
  pagePending(page: PrintPage): boolean {
    return this.status === 'loading' && !!this.bookExport && page.pdfPage > (this.bookExport.progress || 0);
  }

  showPage(page: PrintPage): void {
    this.pdfPage = page.pdfPage;
  }

  get hasPictos(): boolean {
    return this.cellsForLicence.some(cell => cell.picto);
  }

  // Settings changed since the preview was made, waiting for Apply (book mode). Changing them back clears it.
  get settingsPending(): boolean {
    return this.mode === 'book' && this.appliedSettings !== null && this.settingsKey() !== this.appliedSettings;
  }

  // The same defaults as the board-set PDF screen. On the first load they make the preview straight away;
  // Reset in book mode waits for Apply like any other change.
  setTemplateDefaults(apply = true): void {
    this.showReset = false;
    this.template.orientation = (this.board.rows > this.board.logicalColumns) ? 'portrait' : 'landscape';

    this.templateService.pageSizes().subscribe(sizes => {
      this.pageSizes = sizes;
      this.template.pageSize = sizes.find(s => s.name === 'A4');

      this.template.fontSize = Math.round((this.template.pageSize.y / this.board.rows) * 0.1);
      this.template.cellPadding = 10;
      this.template.cellSpacing = 10;
      this.template.drawCellBorders = true;
      this.template.cellBorderWidth = 1;
      this.template.showHeader = false;
      this.template.imageTextSpacing = -1;

      if (apply) { this.loadPreview(); }
    });
  }

  resetSettings(): void {
    this.setTemplateDefaults(this.mode !== 'book');
  }

  onSettingChanged(): void {
    this.showReset = true;
    if (this.mode !== 'book') { this.loadPreview(); }
  }

  applySettings(): void {
    this.loadPreview();
  }

  private settingsKey(): string {
    return JSON.stringify({ ...this.template, pageSize: this.template.pageSize?.name });
  }

  // What the preview and the page download send: the template plus, in page mode, this print's tab choices.
  previewTemplate(): Template {
    const template = new Template().deserialise({ ...this.template });
    if (this.mode === 'page') {
      if (this.tabRow) { template.tabRow = this.tabRow; }
      template.includeBackPage = this.includeBackPage;
      if (this.slot) { template.slot = this.slot; }
    }
    return template;
  }

  // Regenerates the preview: the page straight away, or the whole book through a background export.
  loadPreview(): void {
    this.appliedSettings = this.settingsKey();
    this.status = 'loading';
    this.apiError = null;
    this.smallLabels = null;
    this.setEmbedHeight();
    this.revokeCompiledPdfUrl();
    this.stopPolling();
    this.bookExport = null;

    if (this.mode === 'book') {
      this.generateBook();
      return;
    }

    this.boardService.pdfPreview(this.board.id, this.previewTemplate()).then(
      ({blob, smallLabels}) => {
        this.smallLabels = smallLabels;
        this.showPdf(blob);
      },
      (error: HttpErrorResponse) => {
        this.status = 'error';
        if (error.error instanceof Blob) {
          error.error.text().then(text => {
            try { this.apiError = JSON.parse(text).error; } catch (e) { /* not JSON */ }
          });
        }
      });
  }

  private showPdf(blob: Blob): void {
    this.compiledPdfBlob = blob;
    this.compiledPdfUrl = URL.createObjectURL(blob);
    this.status = 'success';
  }

  setEmbedHeight(): void {
    if (!this.template.pageSize) { return; }
    if (this.template.orientation === 'portrait') {
      this.pdfEmbedHeight = this.pdfEmbedWidth * this.template.pageSize.ratio + 60;
    } else {
      this.pdfEmbedHeight = this.pdfEmbedWidth / this.template.pageSize.ratio + 60;
    }
  }

  printPdf(): void {
    if (this.compiledPdfBlob) { printPdf(this.compiledPdfUrl); }
  }

  downloadPdf(): void {
    if (this.compiledPdfBlob) {
      saveAs(this.compiledPdfBlob, `${this.mode === 'book' ? this.book.name : this.board.name}.pdf`);
    }
  }

  // Starts the whole book in the background (replacing any earlier export) and follows it until it is ready.
  private generateBook(): void {
    this.bookExport = { id: null, status: 'queued', progress: 0, total: 0 };
    this.boardSetService.startBookPdfExport(this.book, this.template).subscribe(
      started => this.watchExport(started),
      () => this.exportFailed());
  }

  private watchExport(started: BookPdfExport): void {
    this.bookExport = started;
    this.poll = timer(0, BOOK_EXPORT_POLL_MS).pipe(
      switchMap(() => this.boardSetService.bookPdfExport(this.book, started.id)),
      takeWhile(state => ['queued', 'running'].includes(state.status), true)
    ).subscribe(state => {
      this.bookExport = state;
      if (state.status === 'done') {
        this.smallLabels = state.small_labels || null;
        this.fetchBook(state.id);
      }
      if (state.status === 'failed') { this.exportFailed(state.error); }
    }, () => this.exportFailed());
  }

  // The finished file is fetched once (Rails then deletes it) and kept here for the preview and Download.
  private fetchBook(exportId: number): void {
    this.boardSetService.downloadBookPdfExport(this.book, exportId).subscribe(
      blob => this.showPdf(blob),
      () => this.exportFailed());
  }

  private exportFailed(error?: BookPdfExport['error']): void {
    this.stopPolling();
    this.status = 'error';
    // Layout errors look like the single-board ones, so the same "can't fit" help shows.
    this.apiError = (error || { message: 'The book PDF could not be generated' }) as ApiError;
  }

  returnToBook(): void {
    this.router.navigate(['/', 'boardsets', this.route.snapshot.paramMap.get('id')]);
  }

  // Licence notice covers the symbols being printed: the page (and back), or the whole book.
  private get cellsForLicence() {
    if (!this.book || !this.board) { return []; }
    const boards = this.mode === 'book' ? this.book.boards
      : [this.board, ...(this.includeBackPage && this.book.backPage ? [this.book.backPage] : [])];
    return [].concat(...boards.map(board => board.cells || []));
  }

  private loadSymbolsets(): void {
    this.globalSymbolsService.getSymbolSets().subscribe(symbolsets => {
      this.symbolsets = symbolsets;
      const counts = new Map<number, number>();
      this.cellsForLicence.filter(cell => cell.picto?.symbolset_id).forEach(cell => {
        counts.set(cell.picto.symbolset_id, (counts.get(cell.picto.symbolset_id) || 0) + 1);
      });
      this.symbolsetInfo = Array.from(counts.entries())
        .map(([id, count]) => ({ symbolset: symbolsets.find(s => s.id === id), count }))
        .filter(info => info.symbolset)
        .sort((a, b) => a.symbolset.name.localeCompare(b.symbolset.name));
    }, () => this.symbolsetInfo = []);
  }

  private bookPrintPages(): PrintPage[] {
    const sheetsPerPage = this.book.backPage ? 2 : 1;
    const firstPage = this.book.topPage ? 1 + sheetsPerPage : 1;
    return this.book.pages.map((board, index) => ({ board, pageNumber: index + 1, pdfPage: firstPage + index * sheetsPerPage }));
  }

  private stopPolling(): void {
    if (this.poll) { this.poll.unsubscribe(); this.poll = undefined; }
  }

  ngOnDestroy(): void {
    removePrintFrame();
    this.stopPolling();
    this.revokeCompiledPdfUrl();
  }

  private revokeCompiledPdfUrl(): void {
    if (this.compiledPdfUrl && this.compiledPdfUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.compiledPdfUrl);
    }
    this.compiledPdfUrl = 'about:blank';
    this.compiledPdfBlob = null;
  }
}
