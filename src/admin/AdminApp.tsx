import { useEffect, useRef, useState } from 'react';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { googleWebClientId } from '../config/googleAuth';
import { supabaseConfigured } from '../config/supabasePublic';
import { identityFromGoogleCredential, renderOfficialGoogleButton } from '../services/googleSignIn';
import { openAdminSession } from '../services/cloud/session';
import { fetchAdminCatalog, probeAdmin, publishCatalog } from '../services/cloud/adminCloud';
import { adminMode } from '../utils/adminGate';
import { normalizeEmail } from '../utils/googleIdentity';
import { isOwnerAccount, OWNER_ACCOUNT_EMAIL } from '../utils/ownerAccount';
import { CatalogWorkshop } from './CatalogWorkshop';
import { NoticeDesk } from './NoticeDesk';
import { RequestDesk } from './RequestDesk';
import { UsageDesk } from './UsageDesk';

type Section = 'catalog' | 'notices' | 'usage' | 'requests';

const SECTIONS: Array<{ id: Section; label: string }> = [
  { id: 'catalog', label: '카탈로그' },
  { id: 'notices', label: '공지' },
  { id: 'usage', label: '집계' },
  { id: 'requests', label: '문의' }
];

function ServerConfirm({ onConfirmed }: { onConfirmed: (ok: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    const parent = host.current;
    if (!parent || !googleWebClientId()) return;
    let cancel = false;
    void renderOfficialGoogleButton(parent, (jwt) => {
      void identityFromGoogleCredential(jwt)
        .then(async (identity) => {
          if (cancel) return;
          if (normalizeEmail(identity.email) !== OWNER_ACCOUNT_EMAIL || identity.emailVerified !== true) {
            setFailed('이 구글 계정으로는 열 수 없습니다.');
            onConfirmed(false);
            return;
          }
          const opened = await openAdminSession(jwt);
          onConfirmed(opened && (await probeAdmin()));
        })
        .catch(() => {
          if (!cancel) setFailed('구글 계정을 확인하지 못했습니다.');
        });
    }).catch(() => {
      if (!cancel) setFailed('구글 버튼을 불러오지 못했습니다.');
    });
    return () => {
      cancel = true;
    };
  }, [onConfirmed]);

  if (!googleWebClientId()) {
    return (
      <p className="mt-3 text-sm leading-relaxed">구글 로그인이 설정되어 있지 않아 서버 확인을 마칠 수 없습니다.</p>
    );
  }

  return (
    <div className="mt-4 space-y-2">
      <p className="text-sm leading-relaxed">서버에서 이 구글 계정을 한 번 더 확인합니다.</p>
      <div ref={host} className="min-h-12" />
      {failed ? <p className="text-sm">{failed}</p> : null}
    </div>
  );
}

function AdminScreen() {
  const { user, isLoading } = useAuth();
  const serverConfigured = supabaseConfigured();
  const ownerOnDevice = isOwnerAccount(user);
  const [serverConfirmed, setServerConfirmed] = useState<boolean | null>(null);
  const [section, setSection] = useState<Section>('catalog');

  useEffect(() => {
    if (isLoading) return;
    if (!serverConfigured || !ownerOnDevice) {
      setServerConfirmed(serverConfigured ? false : null);
      return;
    }
    let cancel = false;
    void probeAdmin().then((ok) => {
      if (!cancel) setServerConfirmed(ok);
    });
    return () => {
      cancel = true;
    };
  }, [isLoading, serverConfigured, ownerOnDevice]);

  const mode = adminMode({
    authReady: !isLoading,
    serverConfigured,
    ownerOnDevice,
    serverConfirmed
  });

  if (mode === 'boot' || mode === 'checking') {
    return (
      <main id="admin-checking" className="mx-auto max-w-lg px-4 py-16 text-[#F6EBD4]">
        <h1 className="text-xl font-semibold">관리</h1>
        <p className="mt-3 text-base">확인하는 중</p>
      </main>
    );
  }

  if (mode === 'locked') {
    return (
      <main id="admin-locked" className="mx-auto max-w-lg px-4 py-16 text-[#F6EBD4]">
        <h1 className="text-xl font-semibold">관리</h1>
        <p className="mt-3 text-base leading-relaxed">이 화면은 열 수 없습니다.</p>
        {serverConfigured && ownerOnDevice ? <ServerConfirm onConfirmed={setServerConfirmed} /> : null}
        <a href="/" className="btn-cream mt-6 inline-flex items-center px-3 text-sm">
          기록으로
        </a>
      </main>
    );
  }

  const server = mode === 'server';

  return (
    <div id="admin-workshop" className="min-h-screen bg-[#0E1628] text-[#F6EBD4]">
      <header className="border-b border-[#2C3C56] px-4 py-4 md:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#E2B657]">보드로그</p>
            <h1 className="text-xl font-semibold">관리</h1>
          </div>
          <a href="/" className="btn-cream inline-flex items-center px-3 text-sm">
            기록으로
          </a>
        </div>
      </header>
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 md:px-6 lg:flex-row lg:gap-6 lg:py-6">
        <nav className="flex gap-2 overflow-x-auto lg:w-52 lg:shrink-0 lg:flex-col lg:overflow-visible">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              id={`admin-nav-${item.id}`}
              type="button"
              className="btn-cream px-3 text-sm lg:w-full"
              aria-pressed={section === item.id}
              onClick={() => setSection(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1">
          {section === 'catalog' ? (
            <CatalogWorkshop
              server={server}
              onPublish={async (entries) => {
                const ok = await publishCatalog(entries);
                if (ok) {
                  const remote = await fetchAdminCatalog();
                  if (remote) {
                    const { replaceRemoteCatalog } = await import('../data/activeCatalog');
                    replaceRemoteCatalog(remote);
                  }
                }
                return ok;
              }}
            />
          ) : null}
          {section === 'notices' ? <NoticeDesk enabled={server} /> : null}
          {section === 'usage' ? <UsageDesk enabled={server} /> : null}
          {section === 'requests' ? <RequestDesk enabled={server} /> : null}
        </div>
      </div>
    </div>
  );
}

export function AdminApp() {
  return (
    <AuthProvider>
      <AdminScreen />
    </AuthProvider>
  );
}
