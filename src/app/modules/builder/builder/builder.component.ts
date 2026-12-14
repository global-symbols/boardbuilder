import {BACK_TO_PROPERTIES, ChangeLayoutDialogComponent} from '@modules/builder/change-layout-dialog/change-layout-dialog.component';
import {ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {environment} from '@env';
import {MediaMatcher} from '@angular/cdk/layout';
import {Clipboard} from '@angular/cdk/clipboard';
import {Board} from '@data/models/board.model';
import {Hotkey, HotkeysService} from '@conflito/angular2-hotkeys';
import {MatDialog} from '@angular/material/dialog';
import {MatSnackBar} from '@angular/material/snack-bar';
import {BoardSet, FixedPageSlot} from '@data/models/boardset.model';
import {BookSelection} from '@modules/builder/book-page-list/book-page-list.component';
import {saveAs} from 'file-saver';
import {ActivatedRoute, Router} from '@angular/router';
import {ConfirmDialogComponent} from '@shared/components/confirm-dialog/confirm-dialog.component';
import {ObfUploadDialogComponent} from '../../../obf-upload-dialog/obf-upload-dialog.component';
import {BoardEditorDialogComponent} from '../board-editor-dialog/board-editor-dialog.component';
import {BoardSetService} from '@data/services/board-set.service';
import {BoardService} from '@data/services/board.service';
import {CellService} from '@data/services/cell.service';
import {BoardSetEditorDialogComponent, CHANGE_BOOK_LAYOUT} from '../board-set-editor-dialog/board-set-editor-dialog.component';
import {ToolbarService} from '@app/services/toolbar.service';
import {Observable, of, throwError, Subscription} from 'rxjs';
import {catchError, map, switchMap} from 'rxjs/operators';
import {CopyBoardSetDialogComponent} from '@shared/components/copy-board-set-dialog/copy-board-set-dialog.component';
import {TranslateBoardSetDialogComponent} from '@shared/components/translate-board-set-dialog/translate-board-set-dialog.component';
import {TranslateBoardDialogComponent} from '../translate-board-dialog/translate-board-dialog.component';
import {DialogService} from '@app/services/dialog.service';
import {Cell} from '@data/models/cell.model';
import {BoardTreeComponent} from '@modules/builder/board-tree/board-tree.component';
import {CellEditorComponent} from '@modules/builder/cell-editor/cell-editor.component';
import {CellActionsService} from '@data/services/cell-actions.service';
import {LANDING_PAGE_NAME} from '@shared/pipes/term.pipe';
import {PrintPageChoice, PrintPageDialogComponent} from '../print-page-dialog/print-page-dialog.component';
import {ObfObzService} from '@data/services/obf-obz.service';
import {NewBookDialogComponent} from '@modules/board-sets/new-book-dialog/new-book-dialog.component';

// Book page tab cells carry their picto too, for adaptable symbols.
const BOARD_SET_EXPAND = 'boards boards.cells boards.cells.picto boards.cells.picto.image boards.header_media ' +
  'boards.tab_cell.picto boards.tab_cell.picto.image';

@Component({
  selector: 'app-builder',
  templateUrl: './builder.component.html',
  styleUrls: ['./builder.component.scss']
})
export class BuilderComponent implements OnInit, OnDestroy {

  boardSet: BoardSet;
  board: Board;
  // Books: the slot the shown fixed page was opened from (top or back); undefined for topic pages.
  fixedPageSlot: FixedPageSlot | undefined;
  selectedCell;

  loading: boolean;
  loadingError = false;

  disableCellEditorAnimations = true;

  cellEditorMobileQuery: MediaQueryList;
  boardTreeMobileQuery: MediaQueryList;
  private readonly mobileQueryListener: () => void;

  @ViewChild(BoardTreeComponent) boardTree: BoardTreeComponent;
  @ViewChild(CellEditorComponent) cellEditor: CellEditorComponent;

  private currentDialogRef;
  private hotkeys: Array<Hotkey | Hotkey[]> = [];
  private routeSubscription: Subscription;
  private actionsSubscription: Subscription;

  constructor(changeDetectorRef: ChangeDetectorRef,
              media: MediaMatcher,
              private boardSetService: BoardSetService,
              private boardService: BoardService,
              private cellService: CellService,
              private hotkeysService: HotkeysService,
              private toolbarService: ToolbarService,
              private dialogService: DialogService,
              public dialog: MatDialog,
              private route: ActivatedRoute,
              private router: Router,
              private clipboard: Clipboard,
              private snackBar: MatSnackBar,
              private cellActions: CellActionsService,
              private obfObzService: ObfObzService
  ) {
    this.mobileQueryListener = () => changeDetectorRef.detectChanges();

    this.boardTreeMobileQuery = media.matchMedia('(max-width: 900px)');
    this.boardTreeMobileQuery.addListener(this.mobileQueryListener);

    this.cellEditorMobileQuery = media.matchMedia('(max-width: 1400px)');
    this.cellEditorMobileQuery.addListener(this.mobileQueryListener);
  }

  ngOnInit() {
    // Subscribe to route parameter changes to handle navigation to copied boardsets
    this.routeSubscription = this.route.paramMap.pipe(
      switchMap(params => {
        this.loading = true;
        return this.boardSetService.get(params.get('id'), BOARD_SET_EXPAND)
          .pipe(
            catchError(e => {
              this.loadingError = true;
              this.loading = false;
              return throwError(e);
            }),
            map(bs => {
              this.loading = false;
              return this.boardSet = bs;
            })
          );
      })
    ).subscribe(bs => {
      this.cellActions.resetUndo();

      // Update the opened_at date, unless this is a readonly boardset
      if (!this.boardSet.readonly) {
        this.boardSetService.touch(this.boardSet).subscribe();
      }

      this.setToolbar();

      // If there are any Boards, select the first one (in a book, the first page).
      const first = this.boardSet.isBook ? this.boardSet.pages[0] : this.boardSet.boards[0];
      if (first) {
        this.selectBoard(first);
      }

      // Check if this is a newly copied boardset and show notification
      const copiedParam = this.route.snapshot.queryParamMap.get('copied');
      if (copiedParam === 'true' && !this.boardSet.readonly) {
        this.snackBar.open(this.boardSet.isBook ? 'This book is now editable' : 'This board is now editable', 'Dismiss', {
          duration: 4000,
        });
        // Clear the query parameter to avoid showing the message again
        this.router.navigate([], {
          queryParams: { copied: null },
          queryParamsHandling: 'merge'
        });
      }
    },
      err => null,
      () => this.loading = false);

    this.setToolbar();

    // Keyboard shortcut - main menu
    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+backspace', 'command+backspace'], (event: KeyboardEvent): boolean => {
        this.router.navigate(['/', 'boardsets']);
        return false; // Prevent bubbling
      }, undefined, 'Return to Main Menu'))
    );

    // Keyboard shortcut - edit Board
    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+s', 'command+s'], (event: KeyboardEvent): boolean => {
        if (this.boardSet) {
          this.editBoardSet();
        }
        return false; // Prevent bubbling
      }, undefined, 'Edit Board Set'))
    );

    // Keyboard shortcut - add Board
    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+enter', 'command+enter'], (event: KeyboardEvent): boolean => {
        this.addBoard();
        return false; // Prevent bubbling
      }, undefined, 'Add Board'))
    );

    // Keyboard shortcut - edit Board
    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+e', 'command+e'], (event: KeyboardEvent): boolean => {
        if (this.board) {
          this.editBoard(this.board);
        }
        return false; // Prevent bubbling
      }, undefined, 'Edit Current Board'))
    );

    // Keyboard shortcut - delete Board
    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+del', 'command+del'], (event: KeyboardEvent): boolean => {
        if (this.board) {
          this.deleteBoard(this.board);
        }
        return false; // Prevent bubbling
      }, undefined, 'Delete Current Board'))
    );

    // Keyboard shortcut - clear Cell
    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['del'], (event: KeyboardEvent): boolean => {
        if (this.isTyping(event) || this.boardSet?.readonly) { return true; }
        if (this.selectedCell && !this.selectedCell.isTab) {
          this.cellActions.delete(this.selectedCell, this.board).subscribe();
        }
        return false;
      }, undefined, 'Delete Selected Cell'))
    );

    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+c', 'command+c'], (event: KeyboardEvent): boolean => {
        if (this.isTyping(event) || this.boardSet?.readonly || !this.selectedCell || this.selectedCell.isTab) { return true; }
        this.cellActions.copy(this.selectedCell);
        return false;
      }, undefined, 'Copy Cell'))
    );

    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+x', 'command+x'], (event: KeyboardEvent): boolean => {
        if (this.isTyping(event) || this.boardSet?.readonly || !this.selectedCell || this.selectedCell.isTab) { return true; }
        this.cellActions.cut(this.selectedCell, this.board).subscribe();
        return false;
      }, undefined, 'Cut Cell'))
    );

    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+v', 'command+v'], (event: KeyboardEvent): boolean => {
        if (this.isTyping(event) || this.boardSet?.readonly || !this.selectedCell || this.selectedCell.isTab) { return true; }
        this.cellActions.paste(this.selectedCell, this.board).subscribe();
        return false;
      }, undefined, 'Paste Cell'))
    );

    this.hotkeys.push(
      this.hotkeysService.add(new Hotkey(['ctrl+z', 'command+z'], (event: KeyboardEvent): boolean => {
        if (this.isTyping(event) || this.boardSet?.readonly) { return true; }
        this.cellActions.undo().subscribe();
        return false;
      }, undefined, 'Undo Cell Action'))
    );

    this.actionsSubscription = this.cellActions.linksChanged$.subscribe(() => {
      if (this.boardTree) { this.boardTree.rebuildTree(); }
    });
  }

  ngOnDestroy(): void {
    this.boardTreeMobileQuery.removeListener(this.mobileQueryListener);

    // Clear navbar buttons
    this.toolbarService.clearButtons();

    // Unassign all keyboard shortcuts
    [].concat(...this.hotkeys).map(hotkey => this.hotkeysService.remove(hotkey));

    // Unsubscribe from route changes
    if (this.routeSubscription) {
      this.routeSubscription.unsubscribe();
    }
    if (this.actionsSubscription) {
      this.actionsSubscription.unsubscribe();
    }
  }

  // The back button goes to the landing page, which lists books and board sets.
  private setToolbar(): void {
    this.toolbarService.setButtons([{
      text: LANDING_PAGE_NAME,
      icon: 'arrow_back',
      action: () => this.router.navigate(['/', 'boardsets'])
    }], [{
      tooltip: 'Keyboard Shortcuts',
      icon: 'keyboard',
      action: () => this.hotkeysService.cheatSheetToggle.next()
    }]);
  }

  private isTyping(event: KeyboardEvent): boolean {
    const el = event.target as HTMLElement;
    if (!el) { return false; }
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  // Gets the BoardSet and loads it into this.boardSet.
  private getBoardSet(): Observable<BoardSet> {
    this.loadingError = false;
    this.loading = true;
    return this.boardSetService.get(this.route.snapshot.paramMap.get('id'), BOARD_SET_EXPAND)
      .pipe(
        catchError(e => {
          this.loadingError = true;
          this.loading = false;
          return throwError(e);
        }),
        map(bs => {
          this.loading = false;
          return this.boardSet = bs;
        })
      );
  }

  // Loads (or re-loads) the current BoardSet.
  // If re-loading, this also re-selects the selected Board after the reload.
  loadBoardSet() {
    const currentBoard = this.board;
    // Get the BoardSet
    this.getBoardSet().subscribe(boardSet => {
      if (currentBoard) { this.selectBoard(currentBoard.id, this.selectedCell?.id); }
    });
  }

  addBoard() {
    if (this.boardSet.readonly) { return; }

    if (this.currentDialogRef !== undefined) { return; }

    // A book page always has the book layout, so there is nothing to ask: add "Page n" at the end.
    if (this.boardSet.isBook) {
      const page = new Board({
        name: 'Page ' + (this.boardSet.pages.length + 1),
        board_set_id: this.boardSet.id,
        rows: this.boardSet.book_rows,
        columns: this.boardSet.book_columns,
        captions_position: 'below'
      });
      this.boardService.add(page).subscribe(created => this.reloadAndSelect(created));
      return;
    }

    const newBoard = new Board({
      name: 'Board ' + (this.boardSet.boards.length + 1),
      board_set_id: this.boardSet.id,
      rows: this.board?.rows,
      columns: this.board?.columns,
      captions_position: this.board?.captions_position,
    });

    this.currentDialogRef = this.dialog.open(BoardEditorDialogComponent, {
      width: '700px',
      data: { board: newBoard }
    });

    this.currentDialogRef.afterClosed().subscribe(confirmed => {

      this.currentDialogRef = undefined;

      if (confirmed) {
        this.boardService.add(newBoard).subscribe(result => {
          this.getBoardSet().subscribe(bs => {
            this.selectLastBoard();
          });
        });
      }
    });
  }

  updateBoardSet() {
    if (this.boardSet.readonly) { return; }
    return this.boardSetService.update(this.boardSet);
  }

  selectBoard(board?: Board | number, cell?: Cell | number) {
    if (typeof board === 'number') {
      this.board = this.boardSet.boards.find(b => b.id === board);
    } else {
      this.board = board;
    }
    // Only fixed pages in a slot are shown; a hidden one (e.g. an old link) opens the first page instead.
    if (this.boardSet?.isBook && this.boardSet.isHiddenFixedPage(this.board)) {
      this.board = this.boardSet.pages[0];
      cell = undefined;
    }
    this.fixedPageSlot = this.slotFor(this.board);

    if (typeof cell === 'number') {
      this.selectedCell = this.board.cells.find(c => c.id === cell);
    } else {
      this.selectedCell = undefined;
    }
  }

  // A board chosen in the book's left panel; a fixed page comes with the section it was chosen from.
  selectBookBoard(selection: BookSelection) {
    this.fixedPageSlot = selection.slot;
    this.selectBoard(selection.board);
  }

  // Reloads the book or board set and selects the given board (e.g. one just added), in the given slot if a fixed page.
  reloadAndSelect(board: Board, slot?: FixedPageSlot) {
    this.getBoardSet().subscribe(() => {
      this.fixedPageSlot = slot;
      this.selectBoard(board.id);
    });
  }

  // The slot to show a fixed page as: the current one if it shows this board, otherwise the back page, then the top.
  private slotFor(board: Board | undefined): FixedPageSlot | undefined {
    if (!this.boardSet?.isBook || board?.role !== 'fixed_page') { return undefined; }
    if (this.fixedPageSlot && this.boardSet.slotPage(this.fixedPageSlot) === board) { return this.fixedPageSlot; }
    return this.boardSet.backPage === board ? 'back' : 'top';
  }

  selectLastBoard() {
    if (this.boardSet.boards.length > 0) {
      this.selectBoard(this.boardSet.boards[this.boardSet.boards.length - 1]);
    }
  }

  selectCell(cell: Cell) {
    this.selectedCell = cell;
  }

  closeCellEditor() {
    this.selectedCell = null;
  }

  duplicateBoard(board: Board) {
    if (this.boardSet.readonly) { return; }
    this.boardService.duplicate(board).subscribe(copy => {
      if (this.boardSet.isBook) { return this.reloadAndSelect(copy); }
      this.getBoardSet().subscribe(() => {
        this.selectLastBoard();
      });
    });
  }

  translateBoard(board: Board) {
    if (this.boardSet.readonly || this.currentDialogRef !== undefined) { return; }
    this.currentDialogRef = this.dialog.open(TranslateBoardDialogComponent, {
      width: '480px',
      data: board
    });
    this.currentDialogRef.afterClosed().subscribe((result: Board) => {
      this.currentDialogRef = undefined;
      if (result) {
        this.getBoardSet().subscribe(() => this.selectBoard(result.id));
      }
    });
  }

  deleteBoard(board: Board) {
    if (this.boardSet.readonly) { return; }
    if (this.currentDialogRef !== undefined) { return; }

    // A book keeps at least one page (Rails refuses too).
    if (this.boardSet.isBook && board.role !== 'fixed_page' && this.boardSet.pages.length <= 1) { return; }

    // A fixed page may be both the top page and the back page: deleting it empties both.
    const isFixedPage = board.role === 'fixed_page';
    const shownAs = [
      ...(this.boardSet.topPage === board ? ['top page'] : []),
      ...(this.boardSet.backPage === board ? ['back page'] : [])
    ].join(' and ') || 'fixed page';
    this.dialogService.delete({
      heading: isFixedPage ? `Delete the ${shownAs} '${board.name}'?` : `Delete '${board.name}'?`,
      content: isFixedPage
        ? `This ${shownAs} and everything on it will be deleted. This cannot be undone. To stop printing it but keep it, choose No top page or No back page instead.`
        : 'This cannot be undone.'
    }).afterClosed().subscribe(result => {

      if (result) {
        this.selectBoard(null);

        // In a book, the neighbours are the pages in print order.
        const siblings = this.boardSet.isBook ? this.boardSet.pages : this.boardSet.boards;

        this.boardService.delete(board).subscribe(r => {
          // Remove the Board from the array of Boards.
          // Then select a Board adjacent to the one that was deleted.
          const deletedBoardIndex = siblings.indexOf(board);
          const remaining = siblings.filter(b => b !== board);
          this.boardSet.boards = this.boardSet.boards.filter(b => b !== board);

          // Try to select the next Board.
          if (remaining[deletedBoardIndex]) {
            this.selectBoard(remaining[deletedBoardIndex]);

          // Try to select the previous Board.
          } else if (remaining[deletedBoardIndex - 1]) {
            this.selectBoard(remaining[deletedBoardIndex - 1]);

          // A fixed page was removed: go back to the first page.
          } else if (this.boardSet.isBook && this.boardSet.pages[0]) {
            this.selectBoard(this.boardSet.pages[0]);
          }
        });
      }

      this.currentDialogRef = undefined;
    });
  }

  deleteBoardSet(boardSet: BoardSet) {
    if (boardSet.isBook) {
      const pages = boardSet.pages.length;
      this.dialogService.deleteBoardSet(boardSet, {
        heading: `Delete '${boardSet.name}'? (contains ${pages} page${pages !== 1 ? 's' : ''})`,
        content: `The book and all its pages will be deleted. This cannot be undone.`,
      }).afterClosed().subscribe(result => {
        if (result) {
          this.boardSetService.delete(boardSet).subscribe(r => this.router.navigate(['/', 'boardsets']));
        }
      });
      return;
    }
    this.dialogService.deleteBoardSet(boardSet, {
      heading: `Delete '${boardSet.name}'? (contains ${boardSet.boards.length} Board${boardSet.boards.length !== 1 ? 's' : ''})`,
      content: `The Board Set and ${boardSet.boards.length} Board${boardSet.boards.length !== 1 ? 's' : ''} will be deleted. This cannot be undone.`,
    }).afterClosed().subscribe(result => {
      if (result) {
        this.boardSetService.delete(boardSet).subscribe(r => this.router.navigate(['/', 'boardsets']));
      }
    });
  }

  editBoard(board: Board) {
    if (this.boardSet.readonly) { return; }
    if (this.currentDialogRef !== undefined) { return; }

    this.currentDialogRef = this.dialog.open(BoardEditorDialogComponent, {
      width: '700px',
      data: { board: this.board, bookMode: this.boardSet.isBook }
    });

    this.currentDialogRef.afterClosed().subscribe(result => {
      this.currentDialogRef = undefined;
      this.boardService.update(board).subscribe();
    });

  }

  downloadBoard(board: Board) {
    saveAs(new Blob([JSON.stringify(board.toObf(), null, 2)], {type: 'text/plain;charset=utf-8'}), board.title + '.obf');
  }

  editBoardSet() {
    if (this.boardSet.readonly) { return; }
    if (this.currentDialogRef !== undefined) { return; }

    this.currentDialogRef = this.dialog.open(BoardSetEditorDialogComponent, {
      width: '500px',
      data: { boardSet: this.boardSet }
    });

    this.currentDialogRef.afterClosed().subscribe(updatedBoardSet => {
      this.currentDialogRef = undefined;
      if (updatedBoardSet instanceof BoardSet) {
        // boardSet = updatedBoardSet;
        this.boardSetService.update(updatedBoardSet).subscribe();
      }
      // Change layout… in a book's Properties: keep the properties, then explain and confirm the change.
      if (updatedBoardSet === CHANGE_BOOK_LAYOUT) {
        this.boardSetService.update(this.boardSet).subscribe(() => this.changeBookLayout());
      }
    });
  }

  // 12 ↔ 36 cells (D45). The book is changed in place, then reloaded on its first page.
  changeBookLayout(): void {
    if (!this.boardSet?.isBook || this.boardSet.readonly || this.currentDialogRef !== undefined) { return; }

    this.currentDialogRef = this.dialog.open(ChangeLayoutDialogComponent, {
      width: '560px',
      data: { book: this.boardSet }
    });
    this.currentDialogRef.afterClosed().subscribe(changed => {
      this.currentDialogRef = undefined;
      if (changed instanceof BoardSet) {
        this.getBoardSet().subscribe(book => this.selectBoard(book.pages[0]));
      }
      if (changed === BACK_TO_PROPERTIES) { this.editBoardSet(); }
    });
  }

  uploadBoardObf() {
    if (this.currentDialogRef !== undefined) { return; }

    this.currentDialogRef = this.dialog.open(ObfUploadDialogComponent, {
      width: '500px',
      data: { boardSet: this.boardSet }
    });

    this.currentDialogRef.afterClosed().subscribe(newBoard => {
      if (newBoard instanceof Board) {
        // Reload the BoardSet.
        this.getBoardSet().subscribe(bs => {
          // Select the new Board
          this.selectLastBoard();
        });
      }
      this.currentDialogRef = undefined;
    });
  }

  // The book as an OBZ with its book settings (book/BOOK-OBZ-FORMAT.md); importing it makes a new book.
  downloadBook() {
    this.boardSetService.convertBookToObz(this.boardSet).then(content => saveAs(content, this.boardSet.title + '.obz'));
  }

  // Download page / top page / back page: one board as a single page OBF (book/BOOK-OBZ-FORMAT.md §6).
  downloadBookPage(board: Board) {
    const obf = this.boardSetService.bookPageObf(this.boardSet, board);
    saveAs(new Blob([JSON.stringify(obf, null, 2)], {type: 'application/json;charset=utf-8'}), board.name + '.obf');
  }

  // Add page from OBF: a page becomes a new page at the end (with its tab); a fixed page replaces the book's board
  // of its type (only if the user confirms) and keeps that board's slots, or becomes the back page if it is new.
  async importBookPage(file: File) {
    if (!file || this.boardSet.readonly) { return; }
    let imported;
    try {
      imported = this.obfObzService.parseBookPageObf(await file.text(), this.boardSet);
    } catch (e) {
      this.dialogService.error({
        heading: $localize`:add page from obf failed|Heading when an OBF file cannot be added to a book:The file could not be added`,
        content: e.message
      });
      return;
    }

    const board: Board = imported.board;
    board.board_set_id = this.boardSet.id;
    // A fixed page file replaces the book's board of the same type (shown or not), in the slots it filled.
    const current = imported.role === 'fixed_page' ? this.boardSet.fixedPageOfType(board.fixed_page_type) : undefined;
    const slots: FixedPageSlot[] = current
      ? (['top', 'back'] as FixedPageSlot[]).filter(slot => this.boardSet.slotPage(slot) === current)
      : [];
    if (slots.length === 0) { slots.push('back'); }
    if (current) {
      const replace = await this.dialogService.messageBox({
        heading: $localize`:replace fixed page heading|Confirm replacing a book's Core Words or Conversation Support board:Replace "${current.name}:name:"?`,
        content: $localize`:replace fixed page text|Confirm replacing a book's Core Words or Conversation Support board:This book already has "${current.name}:name:". Replace it with "${board.name}:newName:"? The current board and everything on it will be deleted; the top page and back page that showed it will show the new one.`,
        icon: 'swap_horiz',
        confirm: $localize`:replace|Replace:Replace`,
        showCancel: true
      }).afterClosed().toPromise();
      if (!replace) { return; }
    }

    const withImages = new BoardSet({ boards: [board] });
    this.obfObzService.uploadInlineImagesToMedia(withImages).pipe(
      switchMap(() => {
        if (imported.role === 'page') { return this.boardService.add(board); }
        const [slot, otherSlot] = slots;
        const add = this.boardSetService.addFixedPage(this.boardSet, board.fixed_page_type, slot, { name: board.name, cells: board.cells }).pipe(
          switchMap(created => otherSlot
            ? this.boardSetService.selectFixedPage(this.boardSet, otherSlot, created.fixed_page_type).pipe(map(() => created))
            : of(created))
        );
        return current ? this.boardService.delete(current).pipe(switchMap(() => add)) : add;
      })
    ).subscribe(created => this.reloadAndSelect(created, created.role === 'fixed_page' ? slots[0] : undefined), error => this.dialogService.error({
      heading: $localize`:add page from obf failed|Heading when an OBF file cannot be added to a book:The file could not be added`,
      content: error?.error?.error || error?.message || ''
    }));
  }

  downloadBoardSetObz() {
    this.boardSetService.convertToObz(this.boardSet).then(content => saveAs(content, this.boardSet.title + '.obz'));
  }

  generatePdf() {
    this.updateBoardSet()
      .subscribe(r => this.router.navigate(['/', 'boardsets', this.boardSet.id, this.board.id, 'pdf']));
  }

  // Convert to book (D40): a new book from this board set's boards that fit; the board set is not changed.
  convertToBook() {
    if (this.boardSet.isBook || this.currentDialogRef !== undefined) { return; }
    this.currentDialogRef = this.dialog.open(NewBookDialogComponent, {
      width: '640px',
      data: { source: this.boardSet }
    });
    this.currentDialogRef.afterClosed().subscribe(book => {
      this.currentDialogRef = undefined;
      if (book instanceof BoardSet) { this.router.navigate(['/', 'boardsets', book.id]); }
    });
  }

  // Books print on their own screen, never the board-set PDF screen (D31).
  printBook() {
    this.router.navigate(['/', 'boardsets', this.boardSet.id, 'book-pdf']);
  }

  // Asks for this print's tab row (and back page), then opens the page on the book PDF screen. Nothing is saved.
  printPage(page: Board) {
    if (this.currentDialogRef !== undefined) { return; }
    this.currentDialogRef = this.dialog.open(PrintPageDialogComponent, {
      width: '520px',
      data: { book: this.boardSet, page }
    });
    this.currentDialogRef.afterClosed().subscribe((choice: PrintPageChoice) => {
      this.currentDialogRef = undefined;
      if (choice) {
        this.router.navigate(['/', 'boardsets', this.boardSet.id, 'book-pdf', page.id], {
          queryParams: { tabRow: choice.tabRow, includeBackPage: choice.includeBackPage }
        });
      }
    });
  }

  // The top page on its own, without a tab, on the book PDF screen. Like in the whole book, the back page
  // (with no tab) always follows it when the book has one.
  printTopPage(topPage: Board) {
    this.router.navigate(['/', 'boardsets', this.boardSet.id, 'book-pdf', topPage.id], {
      queryParams: { slot: 'top', ...(this.boardSet.backPage ? { includeBackPage: true } : {}) }
    });
  }

  translateBoardSet() {
    if (!this.boardSet || this.currentDialogRef !== undefined) { return; }
    this.currentDialogRef = this.dialog.open(TranslateBoardSetDialogComponent, {
      width: '480px',
      data: this.boardSet
    });
    this.currentDialogRef.afterClosed().subscribe(() => {
      this.currentDialogRef = undefined;
    });
  }

  copyBoardSet() {
    if (this.currentDialogRef !== undefined) { return; }

    this.currentDialogRef = this.dialog.open(CopyBoardSetDialogComponent, {
      width: '300px',
      data: this.boardSet
    });

    this.currentDialogRef.afterClosed().subscribe(updatedBoardSet => {
      if (updatedBoardSet instanceof BoardSet) {
        // boardSet = updatedBoardSet;
        this.boardSetService.update(updatedBoardSet).subscribe();
      }

      this.currentDialogRef = undefined;
    });
  }

  copyLinkAG(singleBoards: boolean) {
    if (!this.boardSet.public) {
      this.snackBar.open('Board set must be public to generate link!', 'Close', { duration: 10000 });
      return;
    }
    let link = `${environment.astericsGridBase}/?gridset_provider=Global Symbols&gridset_id=${this.boardSet.id}&single_boards=${singleBoards}`;
    this.clipboard.copy(link);
    this.snackBar.open('Link copied to clipboard!', 'Close', { duration: 10000 });
  }

  refreshTree() {
    if (this.boardTree) { this.boardTree.rebuildTree(); }
  }
}
