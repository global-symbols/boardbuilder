import {BoardSet} from './boardset.model';
import {Cell} from './cell.model';

describe('BoardSet (books)', () => {
  it('is a board set unless kind is book', () => {
    expect(new BoardSet({ name: 'Set' }).isBook).toBeFalse();
    expect(new BoardSet({ name: 'Set' }).kind).toBe('board_set');
    expect(new BoardSet({ name: 'Book', kind: 'book', book_columns: 6, book_rows: 6 }).isBook).toBeTrue();
  });

  it('counts the cells per book page', () => {
    expect(new BoardSet({ kind: 'book', book_columns: 3, book_rows: 4 }).bookCellCount).toBe(12);
    expect(new BoardSet({ kind: 'board_set' }).bookCellCount).toBeNull();
  });

  it('orders pages by index and keeps the back page apart', () => {
    const book = new BoardSet().deserialise({
      kind: 'book', book_columns: 3, book_rows: 4, selected_back_page_type: 'core_words',
      boards: [
        { id: 3, name: 'Second', index: 1, role: 'page', rows: 4, columns: 3 },
        { id: 9, name: 'Core Words', index: null, role: 'fixed_page', fixed_page_type: 'core_words', rows: 4, columns: 3 },
        { id: 2, name: 'First', index: 0, role: 'page', rows: 4, columns: 3,
          tab_cell: { id: 20, caption: 'Pets' } as Cell }
      ] as any
    });

    expect(book.pages.map(page => page.name)).toEqual(['First', 'Second']);
    expect(book.backPage.fixed_page_type).toBe('core_words');
    expect(book.pages[0].tab_cell instanceof Cell).toBeTrue();
    expect(book.pages[0].tab_cell.caption).toBe('Pets');
  });

  it('shows only the selected back page; the other type is kept hidden', () => {
    const book = new BoardSet().deserialise({
      kind: 'book', book_columns: 3, book_rows: 4, selected_back_page_type: 'conversation_support',
      boards: [
        { id: 1, name: 'Page 1', index: 0, role: 'page', rows: 4, columns: 3 },
        { id: 8, name: 'Core Words', role: 'fixed_page', fixed_page_type: 'core_words', rows: 4, columns: 3 },
        { id: 9, name: 'Conversation Support', role: 'fixed_page', fixed_page_type: 'conversation_support', rows: 4, columns: 3 }
      ] as any
    });

    expect(book.backPage.id).toBe(9);
    expect(book.fixedPageOfType('core_words').id).toBe(8);
    expect(book.isHiddenFixedPage(book.fixedPageOfType('core_words'))).toBeTrue();
    expect(book.isHiddenFixedPage(book.backPage)).toBeFalse();
    expect(book.isHiddenFixedPage(book.pages[0])).toBeFalse();

    book.selected_back_page_type = null;
    expect(book.backPage).toBeUndefined();
  });

  it('has no back page or top page by default', () => {
    const book = new BoardSet({ kind: 'book', book_columns: 3, book_rows: 4 });
    expect(book.backPage).toBeUndefined();
    expect(book.topPage).toBeUndefined();
  });

  it('the top page and back page name fixed pages by type, so both can be the one board', () => {
    const book = new BoardSet().deserialise({
      kind: 'book', book_columns: 3, book_rows: 4,
      boards: [
        { id: 1, name: 'Page 1', index: 0, role: 'page' },
        { id: 98, name: 'Chat', role: 'fixed_page', fixed_page_type: 'conversation_support' },
        { id: 99, name: 'Core', role: 'fixed_page', fixed_page_type: 'core_words' }
      ] as any,
      selected_top_page_type: 'core_words', selected_back_page_type: 'core_words'
    });

    expect(book.topPage.id).toBe(99);
    expect(book.slotPage('top')).toBe(book.slotPage('back'));
    expect(book.fixedPages.map(b => b.id)).toEqual([98, 99]);
    expect(book.isHiddenFixedPage(book.fixedPageOfType('conversation_support'))).toBeTrue();

    book.selected_back_page_type = null;
    expect(book.isHiddenFixedPage(book.topPage)).toBeFalse();
  });
});
