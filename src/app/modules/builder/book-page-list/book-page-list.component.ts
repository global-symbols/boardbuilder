import {Component, EventEmitter, Input, OnChanges, Output, SimpleChanges} from '@angular/core';
import {CdkDragDrop, moveItemInArray} from '@angular/cdk/drag-drop';
import {MatDialog} from '@angular/material/dialog';
import {FixedPageType, Board} from '@data/models/board.model';
import {BoardSet, FixedPageSlot} from '@data/models/boardset.model';
import {BoardService} from '@data/services/board.service';
import {BoardSetService} from '@data/services/board-set.service';
import {BoardEditorDialogComponent} from '@modules/builder/board-editor-dialog/board-editor-dialog.component';

// A board chosen in the book's left panel. slot says which section a fixed page was chosen from, since the same
// board can be both the top page and the back page; it is left out for topic pages.
export interface BookSelection {
  board: Board;
  slot?: FixedPageSlot;
}

// Text for the Top Page and Back Page sections, which share one template.
interface SlotSection {
  slot: FixedPageSlot;
  title: string;
  icon: string;
  none: string;
  add: string;
  actions: string;
  download: string;
  delete: string;
}

// The book's left panel: the Top Page and the Back Page, then the ordered Topic Pages. Core Words and Conversation
// Support are separate fixed pages, one board each, kept with their own content. Each slot shows one of them (or
// none), and both slots may show the same one. Board sets use app-board-tree instead.
@Component({
  selector: 'app-book-page-list',
  templateUrl: './book-page-list.component.html',
  styleUrls: ['./book-page-list.component.scss']
})
export class BookPageListComponent implements OnChanges {

  @Input() boardSet: BoardSet;
  @Input() boards: Board[];
  @Input() selectedBoard: Board;
  // The section the shown fixed page was opened from; tells the two rows apart when one board is in both.
  @Input() selectedSlot: FixedPageSlot | undefined;
  @Output() readonly selectionChange = new EventEmitter<BookSelection>();
  @Output() readonly deleteBoard = new EventEmitter<Board>();
  @Output() readonly duplicateBoard = new EventEmitter<Board>();
  @Output() readonly translateBoard = new EventEmitter<Board>();
  // Emitted after a page or a fixed page changed on the server, so the builder reloads the book.
  @Output() readonly updateBoard = new EventEmitter<Board>();
  // Emitted with the board to show after a slot changed: the fixed page now in it, or the first page when the
  // slot was emptied.
  @Output() readonly boardAdded = new EventEmitter<BookSelection>();
  // Print individual page: the builder asks for the tab row, then opens the book PDF screen.
  @Output() readonly printPage = new EventEmitter<Board>();
  // Print top page: the top page on its own, without a tab.
  @Output() readonly printTopPage = new EventEmitter<Board>();
  // Download page / Download top page / Download back page: the board as a single page OBF file.
  @Output() readonly downloadBoard = new EventEmitter<Board>();

  readonly fixedPageTypes: { type: FixedPageType, name: string }[] = [
    { type: 'core_words', name: $localize`:core words|Back page type:Core Words` },
    { type: 'conversation_support', name: $localize`:conversation support|Back page type:Conversation Support` }
  ];

  readonly slotSections: SlotSection[] = [
    {
      slot: 'top',
      title: $localize`:top page|Top Page section heading in a book:Top Page`,
      icon: 'vertical_align_top',
      none: $localize`:no top page|Shown when a book has no top page:No top page`,
      add: $localize`:add top page|Add top page button:Add top page`,
      actions: $localize`:top page actions|Top Page Actions button:Top Page Actions`,
      download: $localize`:download top page|Download the top page as OBF:Download top page`,
      delete: $localize`:delete top page|Delete the board shown as the top page:Delete top page`
    },
    {
      slot: 'back',
      title: $localize`:back page|Back Page section heading in a book:Back Page`,
      icon: 'flip',
      none: $localize`:no back page|Shown when a book has no back page:No back page`,
      add: $localize`:add back page|Add back page button:Add back page`,
      actions: $localize`:back page actions|Back Page Actions button:Back Page Actions`,
      download: $localize`:download back page|Download the back page as OBF:Download back page`,
      delete: $localize`:delete back page|Delete the shown back page board:Delete back page`
    }
  ];

  readonly lastPageTooltip = $localize`:last page|Tooltip when the only page cannot be deleted:A book needs at least one page`;

  pages: Board[] = [];
  private currentDialogRef;

  constructor(
    public dialog: MatDialog,
    private boardService: BoardService,
    private boardSetService: BoardSetService
  ) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes.boards || changes.boardSet) {
      this.pages = this.boardSet ? this.boardSet.pages : [];
    }
  }

  get readonly(): boolean { return !!this.boardSet?.readonly; }

  get isLastPage(): boolean { return this.pages.length <= 1; }

  // The fixed page shown in this slot, if any.
  slotPage(slot: FixedPageSlot): Board | undefined {
    return this.boardSet?.slotPage(slot);
  }

  isSlotSelected(slot: FixedPageSlot): boolean {
    const board = this.slotPage(slot);
    return !!board && this.selectedBoard === board && this.selectedSlot === slot;
  }

  select(board: Board): void {
    this.selectionChange.emit({ board });
  }

  selectSlot(slot: FixedPageSlot): void {
    const board = this.slotPage(slot);
    if (board) { this.selectionChange.emit({ board, slot }); }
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

  // Has the book kept a board of this type (in a slot or not)?
  hasFixedPageOfType(type: FixedPageType): boolean {
    return !!this.boardSet?.fixedPageOfType(type);
  }

  // Shows the fixed page of this type in the slot: the book's one board of that type if it has it (even when the
  // other slot shows it too), otherwise a new empty board. The board the slot showed before is kept.
  showFixedPage(slot: FixedPageSlot, type: FixedPageType): void {
    if (this.readonly || this.slotPage(slot)?.fixed_page_type === type) { return; }
    const existing = this.boardSet.fixedPageOfType(type);
    if (existing) {
      this.boardSetService.selectFixedPage(this.boardSet, slot, type).subscribe(() => this.boardAdded.emit({ board: existing, slot }));
    } else {
      this.boardSetService.addFixedPage(this.boardSet, type, slot).subscribe(board => this.boardAdded.emit({ board, slot }));
    }
  }

  // Nothing is shown or printed in the slot; the board keeps its content.
  hideFixedPage(slot: FixedPageSlot): void {
    if (this.readonly || !this.slotPage(slot)) { return; }
    this.boardSetService.selectFixedPage(this.boardSet, slot, null).subscribe(() => this.boardAdded.emit({ board: this.pages[0] }));
  }

  fixedPageTypeName(type: FixedPageType): string {
    return this.fixedPageTypes.find(option => option.type === type)?.name;
  }
}
