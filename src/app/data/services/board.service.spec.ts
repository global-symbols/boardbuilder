import {fakeAsync, flushMicrotasks, TestBed} from '@angular/core/testing';
import {HttpClientTestingModule, HttpTestingController} from '@angular/common/http/testing';

import {BoardService} from './board.service';
import {environment} from '@env';
import {SmallLabelReport} from '@data/interfaces/small-label-report.interface';

describe('BoardService', () => {
  let service: BoardService;
  let httpMock: HttpTestingController;
  const boards = `${environment.boardBuilderApiBase}/boards`;
  const key = '8f3a1c2e-1111-4222-8333-944455556666';
  const pdf = new Blob(['%PDF'], { type: 'application/pdf' });
  const report: SmallLabelReport = { threshold: 8, count: 1, labels: [
    { kind: 'cell', board_id: 7, board_name: 'Play', cell_id: 2, caption: 'Would like a drink / ಪಾನೀಯವನ್ನು ಬಯಸುವಿರಾ?', size: 4.5 }
  ] };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(BoardService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('pdfPreview', () => {
    let result: { blob: Blob, smallLabels: SmallLabelReport | null };

    function respondWithPdf(summary: string | null): void {
      service.pdfPreview(7).then(value => result = value);
      httpMock.expectOne(`${boards}/7/pdf`).flush(pdf, {
        headers: summary ? { 'X-Small-Labels-Summary': summary } : {}
      });
    }

    it('fetches the small-label report named in the header', fakeAsync(() => {
      respondWithPdf(JSON.stringify({ threshold: 8, count: 1, key }));
      const req = httpMock.expectOne(`${boards}/7/small_labels/${key}`);
      expect(req.request.method).toBe('GET');
      req.flush(report);
      flushMicrotasks();

      expect(result.blob).toBe(pdf);
      expect(result.smallLabels).toEqual(report);
    }));

    it('shows the count alone when the report has gone', fakeAsync(() => {
      respondWithPdf(JSON.stringify({ threshold: 8, count: 37, key }));
      httpMock.expectOne(`${boards}/7/small_labels/${key}`).flush({}, { status: 404, statusText: 'Not Found' });
      flushMicrotasks();

      expect(result.blob).toBe(pdf);
      expect(result.smallLabels).toEqual({ threshold: 8, count: 37, labels: [] });
    }));

    it('makes no second request when every label is readable, or Rails kept no report', fakeAsync(() => {
      respondWithPdf(JSON.stringify({ threshold: 8, count: 0 }));
      flushMicrotasks();
      expect(result.smallLabels).toEqual({ threshold: 8, count: 0, labels: [] });

      respondWithPdf(JSON.stringify({ threshold: 8, count: 3 }));
      flushMicrotasks();
      expect(result.smallLabels).toEqual({ threshold: 8, count: 3, labels: [] });
    }));

    it('has no report when the header is missing', fakeAsync(() => {
      respondWithPdf(null);
      flushMicrotasks();

      expect(result.blob).toBe(pdf);
      expect(result.smallLabels).toBeNull();
    }));
  });
});
