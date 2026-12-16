/**
 * List and shelf covers ask Wikimedia for a resized file.
 * The path rule is the one Commons documents: insert /thumb/ and append {width}px-{file}.
 * No other host. A URL that is not an upload.wikimedia.org original is returned unchanged.
 */

/**
 * Widths upload.wikimedia.org actually renders. A nearby width such as 320 answers 400.
 * Checked against Azul_board_game.jpg on 2026-12-16. The next step at or above the request is used.
 */
export const COMMONS_THUMB_STEPS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920] as const;
export const COMMONS_SHELF_WIDTH = 330;
export const COMMONS_DETAIL_WIDTH = 960;
/** Month cells are about 48px. This Commons step stays sharp there without a shelf-sized file. */
export const COMMONS_CALENDAR_WIDTH = 120;

export function commonsThumbStep(width: number): number | null {
  if (!Number.isInteger(width) || width < 1) return null;
  for (const step of COMMONS_THUMB_STEPS) {
    if (step >= width) return step;
  }
  return COMMONS_THUMB_STEPS[COMMONS_THUMB_STEPS.length - 1];
}

const UPLOAD_HOST = 'upload.wikimedia.org';
/** These formats are rendered to PNG at the requested width. */
const RENDERS_PNG = /\.(svg|tif|tiff|pdf|djvu|xcf)$/i;

export function commonsThumbnailUrl(imageUrl: string, width: number): string {
  const trimmed = imageUrl.trim();
  const step = commonsThumbStep(width);
  if (step === null) return trimmed;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return trimmed;
  }
  if (url.protocol !== 'https:' || url.hostname !== UPLOAD_HOST || url.username !== '' || url.password !== '') {
    return trimmed;
  }
  const parts = url.pathname.split('/').filter((part) => part.length > 0);
  if (parts.length !== 5 || parts[0] !== 'wikipedia' || parts[1] !== 'commons' || parts.includes('thumb')) {
    return trimmed;
  }
  const file = parts[4];
  if (!file?.includes('.')) return trimmed;
  let decoded = file;
  try {
    decoded = decodeURIComponent(file);
  } catch {
    return trimmed;
  }
  const suffix = RENDERS_PNG.test(decoded) ? '.png' : '';
  return `https://${UPLOAD_HOST}/wikipedia/commons/thumb/${parts[2]}/${parts[3]}/${file}/${step}px-${file}${suffix}`;
}
