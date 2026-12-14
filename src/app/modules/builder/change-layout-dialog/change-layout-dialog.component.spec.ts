import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {HttpErrorResponse} from '@angular/common/http';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {of, throwError} from 'rxjs';

import {BACK_TO_PROPERTIES, ChangeLayoutDialogComponent} from './change-layout-dialog.component';
import {BoardSetService} from '@data/services/board-set.service';
import {BoardSet} from '@data/models/boardset.model';

describe('ChangeLayoutDialogComponent', () => {
  let fixture: ComponentFixture<ChangeLayoutDialogComponent>;
  let component: ChangeLayoutDialogComponent;
  let boardSetService: jasmine.SpyObj<BoardSetService>;
  let dialogRef: jasmine.SpyObj<MatDialogRef<ChangeLayoutDialogComponent>>;

  const cells = (count: number, captions: { [index: number]: string } = {}) =>
    Array.from({ length: count }, (_, index) => ({ id: index + 1, caption: captions[index + 1] || null }));

  // backCaptions: captions on the Core Words back page, by cell number.
  function book(columns: number, rows: number, backCaptions?: { [index: number]: string }): BoardSet {
    const size = columns * rows;
    const boards: any[] = [
      { id: 10, name: 'Food', index: 0, role: 'page', rows, columns, cells: cells(size) },
      { id: 11, name: 'Play', index: 1, role: 'page', rows, columns, cells: cells(size) }
    ];
    if (backCaptions) {
      boards.push({
        id: 99, name: 'Core Words', role: 'fixed_page', fixed_page_type: 'core_words', rows, columns, cells: cells(size, backCaptions)
      });
    }
    return new BoardSet().deserialise({
      id: 1, kind: 'book', book_columns: columns, book_rows: rows, boards, selected_back_page_type: backCaptions ? 'core_words' : null
    });
  }

  function open(boardSet: BoardSet) {
    TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: { book: boardSet } });
    fixture = TestBed.createComponent(ChangeLayoutDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
  const changeButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('.change');

  beforeEach(async () => {
    boardSetService = jasmine.createSpyObj('BoardSetService', ['changeBookLayout']);
    dialogRef = jasmine.createSpyObj('MatDialogRef', ['close']);
    await TestBed.configureTestingModule({
      declarations: [ ChangeLayoutDialogComponent ],
      imports: [ FormsModule, MatCheckboxModule ],
      providers: [
        { provide: BoardSetService, useValue: boardSetService },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: {} }
      ],
      schemas: [ NO_ERRORS_SCHEMA ]
    }).compileComponents();
  });

  it('36 → 12 explains the split into three pages in reading order', () => {
    open(book(6, 6));

    expect(text()).toContain('From 36 cells (6 × 6) to 12 cells (3 × 4)');
    expect(text()).toContain('Each page is split into 3 pages');
    expect(text()).toContain('Food, Food 2, Food 3');
    expect(text()).toContain('Your 2 pages become 6 pages');
    expect(fixture.nativeElement.querySelectorAll('.sketch-grid').length).toBe(4);
    expect(fixture.nativeElement.querySelector('.back-page-confirm')).toBeNull();
    expect(changeButton().textContent.trim()).toBe('Change to 12 cells');
    expect(changeButton().disabled).toBeFalse();
  });

  it('12 → 36 explains that pages expand and are not combined', () => {
    open(book(3, 4, {}));

    expect(text()).toContain('to 36 cells (6 × 6)');
    expect(text()).toContain('Its cells become cells 1–12');
    expect(text()).toContain('your 2 pages stay 2 pages');
    expect(text()).toContain('Back pages grow the same way');
    expect(fixture.nativeElement.querySelector('.back-page-confirm')).toBeNull();
    expect(changeButton().textContent.trim()).toBe('Change to 36 cells');
    const sketchAfter = fixture.nativeElement.querySelectorAll('.sketch-grid')[1];
    expect(sketchAfter.querySelectorAll('.sketch-cell.empty').length).toBe(24);
  });

  it('warns about back page cells with content beyond 12 and needs the box ticked', () => {
    open(book(6, 6, { 1: 'yes', 13: 'more', 30: 'later' }));

    const warning = fixture.nativeElement.querySelector('.back-page-confirm.losing');
    expect(warning.textContent).toContain('Back page cells will be deleted');
    expect(warning.textContent).toContain('Core Words');
    expect(warning.textContent).toContain('2 cells');
    expect(changeButton().disabled).toBeTrue();

    component.confirmDiscard = true;
    fixture.detectChanges();
    expect(changeButton().disabled).toBeFalse();
  });

  it('back pages with nothing beyond cell 12 still need the box ticked, without the deletion warning', () => {
    open(book(6, 6, { 1: 'yes', 12: 'no' }));
    boardSetService.changeBookLayout.and.returnValue(of(new BoardSet()));

    const confirm = fixture.nativeElement.querySelector('.back-page-confirm');
    expect(confirm.classList).not.toContain('losing');
    expect(confirm.textContent).toContain('nothing is lost');
    expect(confirm.textContent).toContain('I understand back pages keep only their first 12 cells');
    expect(changeButton().disabled).toBeTrue();

    component.confirmDiscard = true;
    fixture.detectChanges();
    expect(changeButton().disabled).toBeFalse();
    component.change();
    // Nothing with content is deleted, so Rails needs no confirmation.
    expect(boardSetService.changeBookLayout).toHaveBeenCalledWith(component.data.book, 3, 4, false);
  });

  it('Back returns to the book\'s Properties', () => {
    open(book(3, 4));

    fixture.nativeElement.querySelector('.back').click();

    expect(dialogRef.close).toHaveBeenCalledWith(BACK_TO_PROPERTIES);
  });

  it('changes the layout and closes with the changed book', () => {
    open(book(6, 6, { 20: 'more' }));
    const changed = new BoardSet().deserialise({ id: 1, kind: 'book', book_columns: 3, book_rows: 4 });
    boardSetService.changeBookLayout.and.returnValue(of(changed));
    component.confirmDiscard = true;

    component.change();

    expect(boardSetService.changeBookLayout).toHaveBeenCalledWith(component.data.book, 3, 4, true);
    expect(dialogRef.close).toHaveBeenCalledWith(changed);
  });

  it('shows the error and stays open when the change fails', () => {
    open(book(3, 4));
    boardSetService.changeBookLayout.and.returnValue(throwError(new HttpErrorResponse({ status: 422, error: { error: 'Nope' } })));

    component.change();
    fixture.detectChanges();

    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.change-error').textContent).toContain('Nope');
    expect(changeButton().disabled).toBeFalse();
  });
});
