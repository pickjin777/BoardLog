export type ListViewKind = 'loading' | 'error' | 'empty' | 'filterEmpty' | 'ready';

export function listViewKind(input: {
  loading: boolean;
  error: string | null;
  total: number;
  visible: number;
}): ListViewKind {
  if (input.loading) return 'loading';
  if (input.error) return 'error';
  if (input.total <= 0) return 'empty';
  if (input.visible <= 0) return 'filterEmpty';
  return 'ready';
}
