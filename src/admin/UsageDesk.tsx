import { useEffect, useState } from 'react';
import { fetchUsage } from '../services/cloud/adminCloud';
import type { UsageSummary } from '../utils/adminRecords';
import { adminHelp, adminPaper } from './adminUi';

export function UsageDesk({ enabled }: { enabled: boolean }) {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    void fetchUsage().then((row) => {
      setSummary(row);
      setFailed(row == null);
    });
  }, [enabled]);

  if (!enabled) {
    return (
      <p id="admin-server-note" className="text-sm leading-relaxed text-[#E4D3B4]">
        서버가 연결되어 있지 않아 이용 집계는 꺼져 있습니다.
      </p>
    );
  }

  const cards = [
    ['구글 로그인', summary?.signupCount],
    ['오늘 연 사람', summary?.dau],
    ['기록 수', summary?.playCount],
    ['소장 수', summary?.collectionCount]
  ] as const;

  return (
    <div className="space-y-4">
      <div className={adminPaper}>
        <h2 className="text-base font-semibold">이용 집계</h2>
        <p className={`mt-2 ${adminHelp}`}>
          이메일 없이, 구글 계정 식별자의 해시와 기록 건수·소장 건수만 모읍니다. 게임 이름, 함께한 사람, 점수, 장소,
          사진은 올라오지 않습니다. 이 수는 구글 서명까지 확인한 가입자 수는 아닙니다.
        </p>
      </div>
      {failed ? <p className="text-sm text-[#E4D3B4]">집계를 불러오지 못했습니다.</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map(([label, value]) => (
          <section key={label} className={adminPaper}>
            <h3 className="text-sm font-medium text-[#5C4632]">{label}</h3>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{value ?? '…'}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
