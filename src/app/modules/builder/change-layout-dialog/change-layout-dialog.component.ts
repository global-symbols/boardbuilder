import {Component, Inject} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {BoardSet} from '@data/models/boardset.model';
import {Board} from '@data/models/board.model';
import {Cell} from '@data/models/cell.model';
import {BoardSetService} from '@data/services/board-set.service';

export interface ChangeLayoutDialogData {
  book: BoardSet;
}

// Closing with this returns to the book's Properties.
export const BACK_TO_PROPERTIES = 'back-to-properties';

interface Layout {
  columns: number;
  rows: number;
}

// One cell in the sketch of what happens: its number, and the new page it lands on (0 = first).
interface SketchCell {
  number: number | null;
  part: number;
}

// The cells with content a back page loses going to 12 cells.
interface FixedPageLoss {
  board: Board;
  count: number;
}

// Changes a book between 12 cells (3×4) and 36 cells (6×6), in place (D45). Going to 12 cells splits each page
// into three in reading order; going to 36 cells expands each page. Back pages can't be split, so they keep their
// first 12 cells, which the user must tick a box to accept (more strongly worded when cells with content are
// deleted). Closes with the changed book, or BACK_TO_PROPERTIES.
@Component({
  selector: 'app-change-layout-dialog',
  templateUrl: './change-layout-dialog.component.html',
  styleUrls: ['./change-layout-dialog.component.scss']
})
export class ChangeLayoutDialogComponent {

  readonly from: Layout;
  readonly to: Layout;
  readonly splitting: boolean;
  // New pages made from each page when splitting (3).
  readonly parts: number;
  readonly pageCount: number;
  readonly newPageCount: number;
  readonly examplePageName: string;
  readonly fixedPageLosses: FixedPageLoss[];
  readonly hasFixedPages: boolean;

  // Sketch: the page before, and the page(s) after.
  readonly before: SketchCell[];
  readonly after: SketchCell[][];

  confirmDiscard = false;
  saving = false;
  error: string | null = null;

  constructor(
    public dialogRef: MatDialogRef<ChangeLayoutDialogComponent, BoardSet | typeof BACK_TO_PROPERTIES>,
    @Inject(MAT_DIALOG_DATA) public data: ChangeLayoutDialogData,
    private boardSetService: BoardSetService
  ) {
    const book = data.book;
    this.from = { columns: book.book_columns, rows: book.book_rows };
    this.to = this.from.columns === 3 ? { columns: 6, rows: 6 } : { columns: 3, rows: 4 };
    const fromSize = this.size(this.from);
    const toSize = this.size(this.to);
    this.splitting = toSize < fromSize;
    this.parts = this.splitting ? fromSize / toSize : 1;
    this.pageCount = book.pages.length;
    this.newPageCount = this.pageCount * this.parts;
    this.examplePageName = book.pages[0]?.name || 'Page 1';

    const fixedPages = book.boards.filter(board => board.role === 'fixed_page');
    this.hasFixedPages = fixedPages.length > 0;
    this.fixedPageLosses = this.splitting
      ? fixedPages.map(board => ({ board, count: (board.cells || []).slice(toSize).filter(cell => this.hasContent(cell)).length }))
          .filter(loss => loss.count > 0)
      : [];

    const numbers = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
    if (this.splitting) {
      this.before = numbers(fromSize).map(n => ({ number: n, part: Math.floor((n - 1) / toSize) }));
      this.after = Array.from({ length: this.parts }, (_, part) =>
        numbers(toSize).map(n => ({ number: part * toSize + n, part })));
    } else {
      this.before = numbers(fromSize).map(n => ({ number: n, part: 0 }));
      this.after = [numbers(toSize).map(n => ({ number: n <= fromSize ? n : null, part: 0 }))];
    }
  }

  // Back pages are cut down to 12 cells.
  get needsConfirmation(): boolean {
    return this.splitting && this.hasFixedPages;
  }

  // "Change to 12 cells"
  get changeLabel(): string {
    return $localize`:change to cells|Button that changes the book layout, e.g. Change to 12 cells:Change to ${this.size(this.to)}:count: cells`;
  }

  back(): void {
    this.dialogRef.close(BACK_TO_PROPERTIES);
  }

  get canChange(): boolean {
    return !this.saving && (!this.needsConfirmation || this.confirmDiscard);
  }

  change(): void {
    if (!this.canChange) { return; }
    this.saving = true;
    this.error = null;
    // Rails needs the confirmation only when back page cells with content are deleted.
    const discard = this.fixedPageLosses.length > 0 && this.confirmDiscard;
    this.boardSetService.changeBookLayout(this.data.book, this.to.columns, this.to.rows, discard).subscribe(
      book => this.dialogRef.close(book),
      (response: HttpErrorResponse) => {
        this.saving = false;
        this.error = response.error?.error || $localize`:change layout failed|Error when a book's layout could not be changed:The layout could not be changed. Try again.`;
      });
  }

  layoutName(layout: Layout): string {
    return $localize`:book layout name|A book layout, e.g. 12 cells (3 × 4):${this.size(layout)}:count: cells (${layout.columns}:columns: × ${layout.rows}:rows:)`;
  }

  private size(layout: Layout): number {
    return layout.columns * layout.rows;
  }

  // Same rule as Rails (ChangeBookLayout.content?): a caption, symbol or image. Colours alone don't count.
  private hasContent(cell: Cell): boolean {
    return !!(cell.caption?.trim() || cell.picto_id || cell.picto || cell.media_id || cell.media || cell.image_url);
  }
}
