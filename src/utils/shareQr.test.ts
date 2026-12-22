import { describe, expect, it } from 'vitest';
import { QR_QUIET_ZONE, shareQrModuleCount, shareQrSvg } from './shareQr';

describe('shareQr', () => {
  it('renders a high-contrast SVG with a quiet zone and no remote URL', () => {
    const svg = shareQrSvg('https://boardlog-app.vercel.app/share?p=z.abc');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('#FFFFFF');
    expect(svg).toContain('#0E1628');
    expect(svg).not.toContain('http://api');
    expect(shareQrModuleCount('https://boardlog-app.vercel.app/share?p=z.abc')).toBeGreaterThan(QR_QUIET_ZONE * 2);
  });
});
