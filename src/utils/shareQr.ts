import { encode, renderSVG } from 'uqr';

/** Quiet zone is 4 modules, the ISO minimum that phone cameras expect. */
export const QR_QUIET_ZONE = 4;

export function shareQrSvg(link: string): string {
  return renderSVG(link, {
    ecc: 'M',
    border: QR_QUIET_ZONE,
    pixelSize: 8,
    whiteColor: '#FFFFFF',
    blackColor: '#0E1628'
  });
}

export function shareQrModuleCount(link: string): number {
  return encode(link, { ecc: 'M', border: QR_QUIET_ZONE }).size;
}
