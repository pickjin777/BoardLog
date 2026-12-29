import type React from 'react';
import { useTranslation } from 'react-i18next';
import { UserCheck, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isNativeShell } from '../utils/nativeShell';
import { storagePlace } from '../utils/storageNotice';
import { TreasureChest } from './TreasureChest';

interface NavbarProps {
  onOpenAuth: () => void;
  chestVariant?: string;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenAuth, chestVariant }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const onDevice = storagePlace(isNativeShell(), navigator.userAgent) === 'device';

  return (
    <header id="top-app-header" className="sticky top-0 z-30 border-b border-[#2C3C56] bg-[#0E1628]">
      <div className="mx-auto flex min-h-14 max-w-xl flex-wrap items-center justify-between gap-2 px-4 py-1 md:max-w-3xl md:px-6 lg:max-w-6xl">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#E2B657]">
            <TreasureChest className="h-8 w-8" variant={chestVariant} />
          </div>
          <h1 className="text-lg font-medium text-[#F6EBD4]">{t('shell.brand')}</h1>
          <span className="hidden rounded-full border border-[#2C3C56] px-2 py-0.5 text-[10px] font-medium text-[#E2B657] sm:inline">
            Board Log
          </span>
        </div>

        <button
          id="header-user-profile-btn"
          type="button"
          onClick={onOpenAuth}
          title={
            user?.isAnonymous
              ? t(onDevice ? 'shell.navbar.accountDeviceOnly' : 'shell.navbar.accountBrowserOnly')
              : t(onDevice ? 'shell.navbar.accountOnDevice' : 'shell.navbar.accountOnBrowser')
          }
          className="flex max-w-[42%] shrink-0 items-center gap-1.5 rounded-full bg-[#172033] px-3 py-1.5 text-xs font-medium text-[#F6EBD4]"
        >
          {user?.isAnonymous ? (
            <>
              <LogIn className="h-3.5 w-3.5 shrink-0 text-[#E4D3B4]" />
              <span className="truncate">{t('shell.navbar.thisDevice')}</span>
            </>
          ) : (
            <>
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#E2B657]" />
              <span className="truncate">{user?.nickname || t('shell.navbar.myAccount')}</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
