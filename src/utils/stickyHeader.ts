/** Sticky chrome must stay within this share of a phone screen. */
export const STICKY_HEADER_MAX_RATIO = 0.25;

export function stickyHeaderFits(headerPx: number, viewportPx: number, maxRatio = STICKY_HEADER_MAX_RATIO): boolean {
  if (viewportPx <= 0 || headerPx < 0) return false;
  return headerPx / viewportPx <= maxRatio;
}
