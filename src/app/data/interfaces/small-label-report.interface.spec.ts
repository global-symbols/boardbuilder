import {parseSmallLabelsHeader} from './small-label-report.interface';

describe('parseSmallLabelsHeader', () => {
  it('decodes the Base64 UTF-8 JSON report', () => {
    const report = { threshold: 8, count: 1, labels: [
      { kind: 'cell', board_id: 1, board_name: 'Greetings', cell_id: 2, caption: 'Would like a drink / ಪಾನೀಯವನ್ನು ಬಯಸುವಿರಾ?', size: 4.5 }
    ] };
    const bytes = new TextEncoder().encode(JSON.stringify(report));
    const header = btoa(String.fromCharCode(...Array.from(bytes)));

    expect(parseSmallLabelsHeader(header)).toEqual(report as any);
  });

  it('is null when the header is missing or unreadable', () => {
    expect(parseSmallLabelsHeader(null)).toBeNull();
    expect(parseSmallLabelsHeader('not base64 json')).toBeNull();
  });
});
