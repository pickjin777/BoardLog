import { describe, expect, it } from 'vitest';
import { listViewKind } from './listViewState';

describe('listViewKind', () => {
  it('shows loading before data arrives', () => {
    expect(listViewKind({ loading: true, error: null, total: 0, visible: 0 })).toBe('loading');
    expect(listViewKind({ loading: true, error: 'fail', total: 3, visible: 1 })).toBe('loading');
  });

  it('shows error after a failed load', () => {
    expect(listViewKind({ loading: false, error: '불러오기 실패', total: 0, visible: 0 })).toBe('error');
  });

  it('shows empty when the collection has no rows', () => {
    expect(listViewKind({ loading: false, error: null, total: 0, visible: 0 })).toBe('empty');
  });

  it('shows filter-empty when rows exist but none match', () => {
    expect(listViewKind({ loading: false, error: null, total: 4, visible: 0 })).toBe('filterEmpty');
  });

  it('shows the list when at least one row matches', () => {
    expect(listViewKind({ loading: false, error: null, total: 4, visible: 2 })).toBe('ready');
  });
});
