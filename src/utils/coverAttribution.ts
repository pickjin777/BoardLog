const LICENSE_LABEL_KEY: Record<string, string> = {
  CC0: 'game.cover.attribution.licenseCc0',
  'CC-BY': 'game.cover.attribution.licenseBy',
  'CC-BY-SA': 'game.cover.attribution.licenseBySa',
  PD: 'game.cover.attribution.licensePd'
};

/** CC0 has one deed. BY and BY-SA versions are only on the file page, so that page is the license link. */
const DEED: Record<string, string> = {
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/'
};

export function httpsHref(value: string | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return '';
    return url.href;
  } catch {
    return '';
  }
}

export function coverLicenseLabel(license: string | undefined, translate: (key: string) => string): string {
  const trimmed = license?.trim() ?? '';
  if (!trimmed) return '';
  const key = LICENSE_LABEL_KEY[trimmed];
  return key ? translate(key) : trimmed;
}

export function coverLicenseHref(license: string | undefined, source: string | undefined): string {
  const trimmed = license?.trim() ?? '';
  const deed = DEED[trimmed];
  if (deed) return deed;
  if (trimmed === 'CC-BY' || trimmed === 'CC-BY-SA') return httpsHref(source);
  return '';
}

export function matchingCoverAttribution(
  play: { gameId: string | null; gameTitle: string; gameImageUrl: string } | null,
  games: readonly {
    id: string;
    title: string;
    imageUrl: string;
    imageCredit?: string;
    imageLicense?: string;
    imageSource?: string;
  }[]
): { imageCredit?: string; imageLicense?: string; imageSource?: string } {
  if (!play) return {};
  const game =
    games.find((item) => play.gameId !== null && item.id === play.gameId) ??
    games.find((item) => item.title === play.gameTitle);
  if (!game) return {};
  const url = game.imageUrl.trim();
  if (!url || url !== play.gameImageUrl.trim()) return {};
  return {
    imageCredit: game.imageCredit,
    imageLicense: game.imageLicense,
    imageSource: game.imageSource
  };
}

/** On the Android shell, leave the WebView in place and open the link outside it. */
export function followExternalLink(
  event: { preventDefault(): void },
  href: string,
  native: boolean,
  open: (url: string) => void
): void {
  if (!native) return;
  event.preventDefault();
  const safe = httpsHref(href);
  if (!safe) return;
  open(safe);
}
