import type React from 'react';
import { useEffect, useRef } from 'react';
import { shareQrSvg } from '../utils/shareQr';

interface ShareQrCodeProps {
  link: string;
  label: string;
}

/** Local SVG QR. The play never leaves the device to make this image. */
export const ShareQrCode: React.FC<ShareQrCodeProps> = ({ link, label }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (hostRef.current) hostRef.current.innerHTML = shareQrSvg(link);
  }, [link]);
  return (
    <div
      id="play-share-qr"
      ref={hostRef}
      className="mx-auto flex w-[236px] items-center justify-center rounded-2xl bg-white p-4"
      role="img"
      aria-label={label}
    />
  );
};
