import {Component, EventEmitter, Input, OnChanges, Output, SimpleChanges} from '@angular/core';
import {CdkDragDrop, moveItemInArray} from '@angular/cdk/drag-drop';
import {MatDialog} from '@angular/material/dialog';
import {FixedPageType, Board} from '@data/models/board.model';
import {BoardSet} from '@data/models/boardset.model';
import {BoardService} from '@data/services/board.service';
import {BoardSetService} from '@data/services/board-set.service';
import {BoardEditorDialogComponent} from '@modules/builder/board-editor-dialog/board-editor-dialog.component';

// The book's left panel: ordered Pages, then the Back Page. Core Words and Conversation Support are separate
// fixed pages, each kept with its own content; only the one selected as the back page is listed, shown and
// printed. Board sets use app-board-tree instead.
@Component({
  selector: 'app-book-page-list',
  templateUrl: './book-page-list.component.html',
  styleUrls: ['./book-page-list.component.scss']
})
export class BookPageListComponent implements OnChanges {

  @Input() boardSet: BoardSet;
  @Input() boards: Board[];
  @Input() selectedBoard: Board;
  @Output() readonly selectionChange = new EventEmitter<Board>();
  @Output() readonly deleteBoard = new EventEmitter<Board>();
  @Output() readonly duplicateBoard = new EventEmitter<Board>();
  @Output() readonly translateBoard = new EventEmitter<Board>();
  // Emitted after a page or the back page changed on the server, so the builder reloads the book.
  @Output() readonly updateBoard = new EventEmitter<Board>();
  // Emitted with the board to show after the back page changed: the new or switched-to back page, or the
  // first page when the back page is hidden.
  @Output() readonly boardAdded = new EventEmitter<Board>();
  // Print individual page: the builder asks for the tab row, then opens the book PDF screen.
  @Output() readonly printPage = new EventEmitter<Board>();
  // Download page / Download back page: the board as a single page OBF file.
  @Output() readonly downloadBoard = new EventEmitter<Board>();

  readonly fixedPageTypes: { type: FixedPageType, name: string }[] = [
    { type: 'core_words', name: $localize`:core words|Back page type:Core Words` },
    { type: 'conversation_support', name: $localize`:conversation support|Back page type:Conversation Support` }
  ];

  readonly lastPageTooltip = $localize`:last page|Tooltip when the only page cannot be deleted:A book needs at least one page`;

  pages: Board[] = [];
  backPage: Board | undefined;
  private currentDialogRef;

  constructor(
    public dialog: MatDialog,
    private boardService: BoardService,
    private boardSetService: BoardSetService
  ) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes.boards || changes.boardSet) {
      this.pages = this.boardSet ? this.boardSet.pages : [];
      this.backPage = this.boardSet?.backPage;
    }
  }

  get readonly(): boolean { return !!this.boardSet?.readonly; }

  get isLastPage(): boolean { return this.pages.length <= 1; }

  select(board: Board): void {
    this.selectionChange.emit(board);
  }

  drop(event: CdkDragDrop<Board[]>): void {
    if (this.readonly || event.previousIndex === event.currentIndex) { return; }
    moveItemInArray(this.pages, event.previousIndex, event.currentIndex);
    this.pages.forEach((page, index) => page.index = index);
    this.boardSetService.reorderBoards(this.boardSet, this.pages.map(page => page.id)).subscribe();
  }

  // Rename and the other page properties use the board properties dialog, without layout settings.
  edit(board: Board): void {
    if (this.readonly || this.currentDialogRef !== undefined) { return; }
    this.currentDialogRef = this.dialog.open(BoardEditorDialogComponent, {
      width: '700px',
      data: { board, bookMode: true }
    });
    this.currentDialogRef.afterClosed().subscribe(() => {
      this.currentDialogRef = undefined;
      this.boardService.update(board).subscribe(updated => this.updateBoard.emit(updated));
    });
  }

  // Has the book kept a board of this type (shown or not)?
  hasFixedPageOfType(type: FixedPageType): boolean {
    return !!this.boardSet?.fixedPageOfType(type);
  }

  // Shows the back page of this type: its kept board if the book has one, otherwise a new empty board.
  // The other type's board is kept, hidden, with its content.
  showBackPage(type: FixedPageType): void {
    if (this.readonly || this.backPage?.fixed_page_type === type) { return; }
    const existing = this.boardSet.fixedPageOfType(type);
    if (existing) {
      this.boardSetService.selectBackPage(this.boardSet, type).subscribe(() => this.boardAdded.emit(existing));
    } else {
      this.boardSetService.addFixedPage(this.boardSet, type).subscribe(backPage => this.boardAdded.emit(backPage));
    }
  }

  // No back page is shown or printed; both boards keep their content.
  hideBackPage(): void {
    if (this.readonly || !this.backPage) { return; }
    this.boardSetService.selectBackPage(this.boardSet, null).subscribe(() => this.boardAdded.emit(this.pages[0]));
  }

  fixedPageTypeName(type: FixedPageType): string {
    return this.fixedPageTypes.find(option => option.type === type)?.name;
  }
}
