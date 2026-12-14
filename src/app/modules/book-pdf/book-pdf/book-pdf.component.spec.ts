import {ComponentFixture, discardPeriodicTasks, fakeAsync, flush, TestBed, tick, waitForAsync} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {ActivatedRoute, convertToParamMap, Router} from '@angular/router';
import {of} from 'rxjs';

import {BOOK_EXPORT_POLL_MS, BookPdfComponent} from './book-pdf.component';
import {BoardService} from '@data/services/board.service';
import {BoardSetService} from '@data/services/board-set.service';
import {TemplateService} from '@data/services/template.service';
import {GlobalSymbolsService} from '@data/services/global-symbols.service';
import {ToolbarService} from '@app/services/toolbar.service';
import {BoardSet} from '@data/models/boardset.model';
import {Template} from '@data/models/template.model';
import {PageSize} from '@data/models/page-size.model';
import {BypassSanitiserPipe} from '@shared/pipes/bypass-sanitiser.pipe';

describe('BookPdfComponent', () => {
  let fixture: ComponentFixture<BookPdfComponent>;
  let component: BookPdfComponent;
  let boardService: jasmine.SpyObj<BoardService>;
  let boardSetService: jasmine.SpyObj<BoardSetService>;

  const book = () => new BoardSet().deserialise({
    id: 1, name: 'Ali', kind: 'book', book_columns: 3, book_rows: 4,
    boards: [
      { id: 11, name: 'Page 2', index: 1, role: 'page', rows: 4, columns: 3, cells: [] },
      { id: 10, name: 'Page 1', index: 0, role: 'page', rows: 4, columns: 3, cells: [] },
      { id: 99, name: 'Core Words', role: 'fixed_page', fixed_page_type: 'core_words', rows: 4, columns: 3, cells: [] }
    ] as any,
    selected_back_page_type: 'core_words'
  });

  function create(params: { [key: string]: string }, query: { [key: string]: string } = {}) {
    TestBed.overrideProvider(ActivatedRoute, { useValue: {
      snapshot: { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query) }
    } });
    fixture = TestBed.createComponent(BookPdfComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const lastPreview = (): { boardId: number, template: Template } => {
    const [boardId, template] = boardService.pdfPreview.calls.mostRecent().args;
    return { boardId: boardId as number, template };
  };

  beforeEach(waitForAsync(() => {
    boardService = jasmine.createSpyObj('BoardService', ['pdfPreview']);
    boardService.pdfPreview.and.returnValue(Promise.resolve({ blob: new Blob(['%PDF'], { type: 'application/pdf' }), smallLabels: null }));
    boardSetService = jasmine.createSpyObj('BoardSetService', ['get', 'startBookPdfExport', 'bookPdfExport', 'downloadBookPdfExport']);
    boardSetService.get.and.returnValue(of(book()));

    TestBed.configureTestingModule({
      declarations: [ BookPdfComponent, BypassSanitiserPipe ],
      providers: [
        { provide: BoardService, useValue: boardService },
        { provide: BoardSetService, useValue: boardSetService },
        { provide: TemplateService, useValue: { pageSizes: () => of([new PageSize().deserialise({ name: 'A4', x: 595, y: 842 })]) } },
        { provide: GlobalSymbolsService, useValue: { getSymbolSets: () => of([]) } },
        { provide: ToolbarService, useValue: { setButtons: () => {} } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ActivatedRoute, useValue: {} }
      ],
      schemas: [ NO_ERRORS_SCHEMA ]
    }).compileComponents();
  }));

  describe('page mode', () => {
    it('previews the page with this print\'s tab row and back page, using board-set defaults', () => {
      create({ id: '1', board_id: '11' }, { tabRow: '3', includeBackPage: 'true' });

      const { boardId, template } = lastPreview();
      expect(boardId).toBe(11);
      expect(template.tabRow).toBe(3);
      expect(template.includeBackPage).toBeTrue();
      expect(template.pageSize.name).toBe('A4');
      expect([template.cellSpacing, template.cellPadding, template.showHeader]).toEqual([10, 10, false]);
      expect(fixture.nativeElement.textContent).toContain('Tab position for this print only: row');
      expect(fixture.nativeElement.querySelector('.download')).toBeTruthy();
      expect(boardSetService.startBookPdfExport).not.toHaveBeenCalled();
    });

    it('prints a fixed page as the top page with slot=top', () => {
      create({ id: '1', board_id: '99' }, { slot: 'top' });

      const { boardId, template } = lastPreview();
      expect(boardId).toBe(99);
      expect(template.slot).toBe('top');
      expect(template.tabRow).toBeUndefined();
      expect(template.includeBackPage).toBeFalse();
      expect(fixture.nativeElement.querySelector('.print-title').textContent).toContain('Print top page');
    });

    it('prints the top page with the back page behind it when asked', () => {
      create({ id: '1', board_id: '99' }, { slot: 'top', includeBackPage: 'true' });

      const { template } = lastPreview();
      expect([template.slot, template.includeBackPage]).toEqual(['top', true]);
      expect(template.tabRow).toBeUndefined();
    });

    it('has no board-set "Enable tabs" option', () => {
      create({ id: '1', board_id: '10' });

      expect(fixture.nativeElement.textContent).not.toContain('Enable tabs');
    });
  });

  describe('book mode', () => {
    function expectExport(states: any[]) {
      boardSetService.startBookPdfExport.and.returnValue(of({ id: 5, status: 'queued', progress: 0, total: 0 }));
      boardSetService.bookPdfExport.and.returnValues(...states.map(state => of({ id: 5, ...state })));
      boardSetService.downloadBookPdfExport.and.returnValue(of(new Blob(['%PDF book'], { type: 'application/pdf' })));
    }

    it('previews the whole book through a background export, following its progress', fakeAsync(() => {
      expectExport([
        { status: 'running', progress: 2, total: 6 },
        { status: 'done', progress: 6, total: 6 }
      ]);
      create({ id: '1' });

      expect(boardSetService.startBookPdfExport).toHaveBeenCalledWith(component.book, component.template);
      expect(boardService.pdfPreview).not.toHaveBeenCalled();
      tick(0);
      fixture.detectChanges();
      expect(component.status).toBe('loading');
      expect(fixture.nativeElement.querySelector('.book-progress').textContent).toContain('Page 3 of 6');

      tick(BOOK_EXPORT_POLL_MS);
      fixture.detectChanges();
      expect(boardSetService.downloadBookPdfExport).toHaveBeenCalledWith(component.book, 5);
      expect(component.status).toBe('success');
      expect(fixture.nativeElement.querySelector('.book-progress')).toBeNull();
      discardPeriodicTasks();
    }));

    it('lists the labels the finished book had to shrink below the readable size', fakeAsync(() => {
      const smallLabels = { threshold: 8, count: 1, labels: [
        { kind: 'tab', board_id: 10, board_name: 'Page 1', cell_id: 7, caption: 'Greetings & Social', size: 4.5 }
      ] };
      expectExport([{ status: 'done', progress: 6, total: 6, small_labels: smallLabels }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();

      expect(component.smallLabels).toEqual(smallLabels as any);
      discardPeriodicTasks();
    }));

    it('downloads the whole book shown in the preview', fakeAsync(() => {
      expectExport([{ status: 'done', progress: 6, total: 6 }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();
      // file-saver clicks a hidden <a download>; swallow the click so the test browser saves nothing.
      const clicks = spyOn(HTMLAnchorElement.prototype, 'dispatchEvent').and.returnValue(true);

      component.downloadPdf();

      expect(boardSetService.downloadBookPdfExport).toHaveBeenCalledTimes(1);
      expect(fixture.nativeElement.querySelector('.download').disabled).toBeFalse();
      discardPeriodicTasks();
      flush(); // file-saver clicks the link, then cleans up, on timers
      expect((clicks.calls.mostRecent().object as HTMLAnchorElement).download).toBe('Ali.pdf');
    }));

    it('a changed setting waits for Apply before starting a new export', fakeAsync(() => {
      expectExport([{ status: 'done', progress: 6, total: 6 }, { status: 'running', progress: 0, total: 6 }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();

      component.template.cellSpacing = 20;
      component.onSettingChanged();
      fixture.detectChanges();

      expect(boardSetService.startBookPdfExport).toHaveBeenCalledTimes(1);
      expect(component.settingsPending).toBeTrue();
      expect(fixture.nativeElement.querySelector('.print').disabled).toBeTrue();
      expect(fixture.nativeElement.querySelector('.download').disabled).toBeTrue();

      component.applySettings();

      expect(component.status).toBe('loading');
      expect(boardSetService.startBookPdfExport).toHaveBeenCalledTimes(2);
      expect(component.settingsPending).toBeFalse();
      discardPeriodicTasks();
    }));

    it('changing a setting back means nothing is waiting for Apply', fakeAsync(() => {
      expectExport([{ status: 'done', progress: 6, total: 6 }]);
      create({ id: '1' });
      tick(0);
      const fontSize = component.template.fontSize;

      component.template.fontSize = fontSize + 4;
      component.onSettingChanged();
      expect(component.settingsPending).toBeTrue();
      component.template.fontSize = fontSize;
      component.onSettingChanged();

      expect(component.settingsPending).toBeFalse();
      discardPeriodicTasks();
    }));

    it('Reset also waits for Apply', fakeAsync(() => {
      expectExport([{ status: 'done', progress: 6, total: 6 }]);
      create({ id: '1' });
      tick(0);
      component.template.cellSpacing = 20;
      component.applySettings();

      component.resetSettings();

      expect(component.template.cellSpacing).toBe(10);
      expect(component.settingsPending).toBeTrue();
      expect(boardSetService.startBookPdfExport).toHaveBeenCalledTimes(2);
      discardPeriodicTasks();
    }));

    it('shows the board-set "can\'t fit" help when the layout does not fit', fakeAsync(() => {
      expectExport([{ status: 'failed', error: { category: 'insufficient_cell_height', overflow: 12 } }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();

      expect(component.status).toBe('error');
      expect(component.apiError.category).toBe('insufficient_cell_height');
      expect(fixture.nativeElement.textContent).toContain('can\'t fit everything on the page');
      discardPeriodicTasks();
    }));

    const pageNames = (): string[] => Array.from(fixture.nativeElement.querySelectorAll('.pages .page'))
      .map((page: HTMLElement) => ['.page-number', '.page-name'].map(part => page.querySelector(part).textContent.trim()).join(' '));

    it('lists the book\'s pages beside the preview, without the back page', fakeAsync(() => {
      expectExport([{ status: 'done', progress: 4, total: 4 }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();

      expect(pageNames()).toEqual(['1 Page 1', '2 Page 2']);
      // Each page is followed by the back page in the PDF.
      expect(component.printPages.map(page => page.pdfPage)).toEqual([1, 3]);
      discardPeriodicTasks();
    }));

    it('starts the pages after the top page and the back page behind it', fakeAsync(() => {
      const withTop = book();
      withTop.selected_top_page_type = 'core_words';
      boardSetService.get.and.returnValue(of(withTop));
      expectExport([{ status: 'done', progress: 6, total: 6 }]);
      create({ id: '1' });
      tick(0);

      // Top, Back, Page 1, Back, Page 2, Back.
      expect(component.printPages.map(page => page.pdfPage)).toEqual([3, 5]);
      discardPeriodicTasks();
    }));

    it('starts the pages straight after the top page when the book has no back page', fakeAsync(() => {
      const withTop = book();
      withTop.selected_top_page_type = 'core_words';
      withTop.selected_back_page_type = null;
      boardSetService.get.and.returnValue(of(withTop));
      expectExport([{ status: 'done', progress: 3, total: 3 }]);
      create({ id: '1' });
      tick(0);

      // Top, Page 1, Page 2.
      expect(component.printPages.map(page => page.pdfPage)).toEqual([2, 3]);
      discardPeriodicTasks();
    }));

    it('dims the pages not drawn yet while the book generates', fakeAsync(() => {
      expectExport([{ status: 'running', progress: 2, total: 4 }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();

      const pending = Array.from(fixture.nativeElement.querySelectorAll('.pages .page'))
        .map((page: HTMLElement) => page.classList.contains('pending'));
      expect(pending).toEqual([false, true]);
      discardPeriodicTasks();
    }));

    it('picking a page opens a new preview at it', fakeAsync(() => {
      expectExport([{ status: 'done', progress: 4, total: 4 }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();
      const before = fixture.nativeElement.querySelector('object');

      fixture.nativeElement.querySelectorAll('.pages .page')[1].click();
      fixture.detectChanges();

      const preview = fixture.nativeElement.querySelector('object');
      expect(preview.getAttribute('data')).toMatch(/^blob:.*#page=3$/);
      // Chrome blanks an <object> whose data changes only in its #page, so it is replaced.
      expect(preview).not.toBe(before);
      expect(fixture.nativeElement.querySelectorAll('.pages .page')[1].classList).toContain('current');
      discardPeriodicTasks();
    }));

    it('Print opens the finished book in a print frame', fakeAsync(() => {
      expectExport([{ status: 'done', progress: 4, total: 4 }]);
      create({ id: '1' });
      tick(0);
      fixture.detectChanges();

      fixture.nativeElement.querySelector('.print').click();
      const frame = document.getElementById('pdf-print-frame') as HTMLIFrameElement;

      expect(frame.src).toBe(component.compiledPdfUrl);
      component.ngOnDestroy();
      expect(document.getElementById('pdf-print-frame')).toBeNull();
      discardPeriodicTasks();
    }));
  });

  it('printing one page regenerates as soon as a setting changes', () => {
    create({ id: '1', board_id: '11' });

    component.template.cellSpacing = 20;
    component.onSettingChanged();

    expect(boardService.pdfPreview).toHaveBeenCalledTimes(2);
    expect(component.settingsPending).toBeFalse();
  });

  it('printing one page has no page list', () => {
    create({ id: '1', board_id: '11' }, { includeBackPage: 'true' });

    expect(fixture.nativeElement.querySelector('.pages')).toBeNull();
  });
});
