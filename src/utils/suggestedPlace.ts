/** A suggestion is active only when the place field equals that suggestion. */
export function isSuggestedPlaceSelected(location: string, label: string, canonical: string): boolean {
  const value = location.trim();
  if (!value) return false;
  if (value === label.trim()) return true;
  const stored = canonical.trim();
  return stored.length > 0 && value === stored;
}
