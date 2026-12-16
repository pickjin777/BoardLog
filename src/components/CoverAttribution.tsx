import type React from 'react';
import { useTranslation } from 'react-i18next';
import { coverLicenseHref, coverLicenseLabel, followExternalLink, httpsHref } from '../utils/coverAttribution';
import { isNativeShell } from '../utils/nativeShell';

interface CoverAttributionProps {
  credit?: string;
  license?: string;
  source?: string;
  className?: string;
  id?: string;
}

const linkClass = 'text-[#3A2C22] underline decoration-[#C6A36A] underline-offset-2';

export const CoverAttribution: React.FC<CoverAttributionProps> = ({
  credit = '',
  license = '',
  source = '',
  className = '',
  id
}) => {
  const { t } = useTranslation();
  const creditText = credit.trim();
  const licenseText = coverLicenseLabel(license, (key) => t(key));
  const sourceHref = httpsHref(source);
  const licenseHref = coverLicenseHref(license, source);
  if (!creditText && !licenseText && !sourceHref) return null;

  const open = (event: React.MouseEvent<HTMLAnchorElement>) => {
    followExternalLink(event, event.currentTarget.href, isNativeShell(), (url) => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  };

  return (
    <p id={id} className={`text-[11px] leading-snug text-[#1C160E] ${className}`}>
      {creditText ? <span>{creditText}</span> : null}
      {licenseText ? (
        <>
          {creditText ? <span aria-hidden="true"> · </span> : null}
          {licenseHref ? (
            <a href={licenseHref} target="_blank" rel="noopener noreferrer" className={linkClass} onClick={open}>
              {licenseText}
            </a>
          ) : (
            <span>{licenseText}</span>
          )}
        </>
      ) : null}
      {sourceHref ? (
        <>
          {creditText || licenseText ? <span aria-hidden="true"> · </span> : null}
          <a href={sourceHref} target="_blank" rel="noopener noreferrer" className={linkClass} onClick={open}>
            {t('game.cover.attribution.source')}
          </a>
        </>
      ) : null}
    </p>
  );
};
