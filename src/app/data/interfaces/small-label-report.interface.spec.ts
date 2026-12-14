import {countOnlyReport, parseSmallLabelsHeader} from './small-label-report.interface';

describe('parseSmallLabelsHeader', () => {
  it('reads the JSON summary', () => {
    const summary = { threshold: 8, count: 37, key: '8f3a1c2e-1111-4222-8333-944455556666' };

    expect(parseSmallLabelsHeader(JSON.stringify(summary))).toEqual(summary);
  });

  it('is null when the header is missing or unreadable', () => {
    expect(parseSmallLabelsHeader(null)).toBeNull();
    expect(parseSmallLabelsHeader('not json')).toBeNull();
    expect(parseSmallLabelsHeader('{"labels":[]}')).toBeNull();
  });
});

describe('countOnlyReport', () => {
  it('keeps the count and threshold with no labels listed', () => {
    expect(countOnlyReport({ threshold: 8, count: 37, key: 'k' })).toEqual({ threshold: 8, count: 37, labels: [] });
  });
});
