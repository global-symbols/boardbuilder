import {ComponentFixture, TestBed, waitForAsync} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA, SimpleChange} from '@angular/core';
import {MatDialog} from '@angular/material/dialog';
import {MatMenuModule} from '@angular/material/menu';
import {NoopAnimationsModule} from '@angular/platform-browser/animations';
import {of} from 'rxjs';

import {BookPageListComponent} from './book-page-list.component';
import {BoardService} from '@data/services/board.service';
import {BoardSetService} from '@data/services/board-set.service';
import {BoardSet} from '@data/models/boardset.model';
import {Board, FixedPageType} from '@data/models/board.model';

describe('BookPageListComponent', () => {
  let component: BookPageListComponent;
  let fixture: ComponentFixture<BookPageListComponent>;
  let boardService: jasmine.SpyObj<BoardService>;
  let boardSetService: jasmine.SpyObj<BoardSetService>;

  // withBackPage: Core Words is kept and shown as the back page. keptOther: a Conversation Support board is kept
  // too (hidden). top: the type shown as the top page.
  function book(withBackPage: boolean, pageCount = 3, keptOther = false, top: FixedPageType | null = null): BoardSet {
    const boards: any[] = [];
    for (let i = pageCount - 1; i >= 0; i--) {
      boards.push({ id: 10 + i, name: `Page ${i + 1}`, index: i, role: 'page', rows: 4, columns: 3 });
    }
    if (withBackPage) {
      boards.push({ id: 99, name: 'Core Words', index: null, role: 'fixed_page', fixed_page_type: 'core_words', rows: 4, columns: 3 });
    }
    if (keptOther) {
      boards.push({
        id: 98, name: 'Conversation Support', index: null, role: 'fixed_page', fixed_page_type: 'conversation_support', rows: 4, columns: 3
      });
    }
    return new BoardSet().deserialise({
      id: 1, kind: 'book', book_columns: 3, book_rows: 4, boards,
      selected_back_page_type: withBackPage ? 'core_words' : null, selected_top_page_type: top
    });
  }

  function load(boardSet: BoardSet) {
    component.boardSet = boardSet;
    component.boards = boardSet.boards;
    component.ngOnChanges({ boards: new SimpleChange(null, boardSet.boards, false) });
    fixture.detectChanges();
  }

  const text = (selector: string): string[] =>
    Array.from(fixture.nativeElement.querySelectorAll(selector)).map((el: HTMLElement) => el.textContent.trim());

  function openMenu(trigger: HTMLElement) {
    trigger.click();
    fixture.detectChanges();
  }

  const overlayButtons = (selector: string): HTMLButtonElement[] =>
    Array.from(document.querySelectorAll(`.cdk-overlay-container ${selector}`));

  beforeEach(waitForAsync(() => {
    boardService = jasmine.createSpyObj('BoardService', ['update']);
    boardSetService = jasmine.createSpyObj('BoardSetService', ['reorderBoards', 'addFixedPage', 'selectFixedPage']);

    TestBed.configureTestingModule({
      declarations: [ BookPageListComponent ],
      imports: [ MatMenuModule, NoopAnimationsModule ],
      providers: [
        { provide: BoardService, useValue: boardService },
        { provide: BoardSetService, useValue: boardSetService },
        { provide: MatDialog, useValue: {} }
      ],
      schemas: [ NO_ERRORS_SCHEMA ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(BookPageListComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach(el => el.innerHTML = '');
  });

  it('lists the Top Page and Back Page sections above the pages, which are flat, numbered and in index order', () => {
    load(book(true, 3, true, 'conversation_support'));

    expect(text('.section-title')).toEqual(['Top Page', 'Back Page', 'Topic Pages']);
    expect(text('.top-page .page-name')).toEqual(['Conversation Support']);
    expect(text('.back-page .page-name')).toEqual(['Core Words']);
    expect(text('.pages .page-name')).toEqual(['Page 1', 'Page 2', 'Page 3']);
    expect(text('.pages .page-number')).toEqual(['1', '2', '3']);
  });

  it('shows one board in both sections when the top page and back page are the same fixed page', () => {
    load(book(true, 3, false, 'core_words'));

    expect(text('.top-page .page-name')).toEqual(['Core Words']);
    expect(text('.back-page .page-name')).toEqual(['Core Words']);
    expect(component.boardSet.fixedPages.length).toBe(1);
  });

  it('highlights only the section the shown fixed page was opened from', () => {
    load(book(true, 3, false, 'core_words'));
    component.selectedBoard = component.boardSet.backPage;
    component.selectedSlot = 'top';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.top-page mat-list-item').classList).toContain('selected');
    expect(fixture.nativeElement.querySelector('.back-page mat-list-item').classList).not.toContain('selected');
  });

  it('reports a fixed page with the section it was chosen from', () => {
    load(book(true, 3, false, 'core_words'));
    const selected = spyOn(component.selectionChange, 'emit');

    component.selectSlot('top');
    component.select(component.pages[0]);

    expect(selected.calls.argsFor(0)[0]).toEqual({ board: component.boardSet.backPage, slot: 'top' });
    expect(selected.calls.argsFor(1)[0]).toEqual({ board: component.pages[0] });
  });

  it('shows "No top page" and "No back page", each with an Add menu offering both types', () => {
    load(book(false));

    expect(fixture.nativeElement.querySelector('.no-top-page').textContent).toContain('No top page');
    expect(fixture.nativeElement.querySelector('.no-back-page').textContent).toContain('No back page');
    openMenu(fixture.nativeElement.querySelector('.add-top-page'));
    expect(overlayButtons('.add-fixed-page-option').map(b => b.textContent.trim()))
      .toEqual(['Core Words', 'Conversation Support']);
  });

  it('adds a fixed page of the chosen type in the chosen slot and reports it', () => {
    load(book(false));
    const created = new Board({
      id: 99, name: 'Conversation Support', role: 'fixed_page', fixed_page_type: 'conversation_support', rows: 4, columns: 3
    });
    boardSetService.addFixedPage.and.returnValue(of(created));
    const added = spyOn(component.boardAdded, 'emit');

    component.showFixedPage('top', 'conversation_support');

    expect(boardSetService.addFixedPage).toHaveBeenCalledWith(component.boardSet, 'conversation_support', 'top');
    expect(added).toHaveBeenCalledWith({ board: created, slot: 'top' });
  });

  it('a top page of a type the book has reuses its one board, even when it is the back page', () => {
    load(book(true));
    boardSetService.selectFixedPage.and.returnValue(of(new BoardSet()));
    const shown = spyOn(component.boardAdded, 'emit');

    component.showFixedPage('top', 'core_words');

    expect(boardSetService.addFixedPage).not.toHaveBeenCalled();
    expect(boardSetService.selectFixedPage).toHaveBeenCalledWith(component.boardSet, 'top', 'core_words');
    expect(shown).toHaveBeenCalledWith({ board: component.boardSet.backPage, slot: 'top' });
  });

  it('lists only the fixed pages in a slot, never a kept one', () => {
    load(book(true, 3, true));

    expect(text('.back-page .page-name')).toEqual(['Core Words']);
    expect(text('.top-page .page-name')).toEqual([]);
  });

  it('switching the back page to a kept fixed page selects its board instead of creating one', () => {
    load(book(true, 3, true));
    boardSetService.selectFixedPage.and.returnValue(of(new BoardSet()));
    const shown = spyOn(component.boardAdded, 'emit');

    component.showFixedPage('back', 'conversation_support');

    expect(boardSetService.addFixedPage).not.toHaveBeenCalled();
    expect(boardSetService.selectFixedPage).toHaveBeenCalledWith(component.boardSet, 'back', 'conversation_support');
    expect(shown.calls.mostRecent().args[0].board.id).toBe(98);
  });

  it('switching to a type the book has not got yet creates its board', () => {
    load(book(true));
    const created = new Board({ id: 98, role: 'fixed_page', fixed_page_type: 'conversation_support' });
    boardSetService.addFixedPage.and.returnValue(of(created));

    component.showFixedPage('back', 'conversation_support');

    expect(boardSetService.addFixedPage).toHaveBeenCalledWith(component.boardSet, 'conversation_support', 'back');
    expect(boardService.update).not.toHaveBeenCalled();
  });

  it('No top page empties only that slot, without deleting, then shows the first page', () => {
    load(book(true, 3, false, 'core_words'));
    boardSetService.selectFixedPage.and.returnValue(of(new BoardSet()));
    const shown = spyOn(component.boardAdded, 'emit');
    const deleted = spyOn(component.deleteBoard, 'emit');

    component.hideFixedPage('top');

    expect(boardSetService.selectFixedPage).toHaveBeenCalledWith(component.boardSet, 'top', null);
    expect(deleted).not.toHaveBeenCalled();
    expect(shown.calls.mostRecent().args[0].board.name).toBe('Page 1');
  });

  it('marks a kept fixed page in the Add menu', () => {
    load(book(false, 3, true));

    openMenu(fixture.nativeElement.querySelector('.add-back-page'));
    const options = overlayButtons('.add-fixed-page-option').map(b => b.textContent.replace(/\s+/g, ' ').trim());
    expect(options).toEqual(['Core Words', 'Conversation Support (saved)']);
  });

  it('offers only the other type, and deleting the back page asks the builder to delete it', () => {
    load(book(true));
    const deleted = spyOn(component.deleteBoard, 'emit');

    openMenu(fixture.nativeElement.querySelector('.back-page button'));
    const switches = overlayButtons('.switch-fixed-page').map(b => b.textContent);
    expect(switches.length).toBe(1);
    expect(switches[0]).toContain('Switch to Conversation Support');
    expect(overlayButtons('.hide-fixed-page').length).toBe(1);
    expect(overlayButtons('.print-top-page').length).toBe(0);
    overlayButtons('.remove-fixed-page')[0].click();

    expect(deleted).toHaveBeenCalledWith(component.boardSet.backPage);
  });

  it('the top page menu prints the top page on its own', () => {
    load(book(false, 3, true, 'conversation_support'));
    const printed = spyOn(component.printTopPage, 'emit');

    openMenu(fixture.nativeElement.querySelector('.top-page button'));
    overlayButtons('.print-top-page')[0].click();

    expect(printed).toHaveBeenCalledWith(component.boardSet.topPage);
  });

  it('disables Delete on the only page', () => {
    load(book(false, 1));

    openMenu(fixture.nativeElement.querySelector('.pages button'));

    expect(overlayButtons('.delete-page')[0].disabled).toBeTrue();
  });

  it('allows Delete when there is more than one page', () => {
    load(book(false, 2));

    openMenu(fixture.nativeElement.querySelector('.pages button'));

    expect(overlayButtons('.delete-page')[0].disabled).toBeFalse();
  });

  it('a read-only book keeps Print and Download but disables changes', () => {
    const b = book(true, 2);
    b.readonly = true;
    load(b);

    openMenu(fixture.nativeElement.querySelector('.pages button'));
    expect(overlayButtons('.print-page')[0].disabled).toBeFalse();
    expect(overlayButtons('.download-page')[0].disabled).toBeFalse();
    expect(overlayButtons('.delete-page')[0].disabled).toBeTrue();
  });

  it('reorders pages through the pages-only endpoint', () => {
    load(book(true));
    boardSetService.reorderBoards.and.returnValue(of(component.boardSet));

    component.drop({ previousIndex: 2, currentIndex: 0 } as any);

    expect(boardSetService.reorderBoards).toHaveBeenCalledWith(component.boardSet, [12, 10, 11]);
    expect(component.pages.map(page => page.index)).toEqual([0, 1, 2]);
  });
});
