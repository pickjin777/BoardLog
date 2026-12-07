import { useEffect, useState } from 'react';
import { deleteRequest, fetchRequests, setRequestStatus } from '../services/cloud/adminCloud';
import type { SupportRequest, SupportStatus } from '../utils/adminRecords';
import { adminHelp, adminInput, adminPaper } from './adminUi';

const STATUS: Array<{ value: SupportStatus; label: string }> = [
  { value: 'received', label: '접수' },
  { value: 'in_progress', label: '처리중' },
  { value: 'done', label: '완료' }
];

export function RequestDesk({ enabled }: { enabled: boolean }) {
  const [rows, setRows] = useState<SupportRequest[] | null>(null);
  const [note, setNote] = useState('');

  const load = () => {
    void fetchRequests().then((list) => {
      setRows(list);
      if (!list) setNote('요청을 불러오지 못했습니다.');
    });
  };

  useEffect(() => {
    if (!enabled) return;
    void fetchRequests().then((list) => {
      setRows(list);
      if (!list) setNote('요청을 불러오지 못했습니다.');
    });
  }, [enabled]);

  if (!enabled) {
    return (
      <p id="admin-server-note" className="text-sm leading-relaxed text-[#E4D3B4]">
        서버가 연결되어 있지 않아 문의는 꺼져 있습니다.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className={adminPaper}>
        <h2 className="text-base font-semibold">문의와 삭제 요청</h2>
        <p className={`mt-2 ${adminHelp}`}>
          답장은 pickjin777@gmail.com 에서 직접 보냅니다. 이 앱은 메일을 보내지 않습니다. 처리를 마치면 글을 지워
          이메일을 남기지 않습니다.
        </p>
        {note ? <p className="mt-2 text-sm">{note}</p> : null}
      </div>
      {(rows ?? []).map((row) => (
        <article key={row.id} className={`${adminPaper} space-y-3`}>
          <p className="text-sm font-semibold">{row.kind === 'deletion' ? '계정 삭제 요청' : '문의'}</p>
          <p className="text-sm">{row.contactEmail}</p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{row.message}</p>
          <label className="sr-only" htmlFor={`admin-request-${row.id}`}>
            상태
          </label>
          <select
            id={`admin-request-${row.id}`}
            className={adminInput}
            value={row.status}
            onChange={(event) => {
              const status = event.target.value as SupportStatus;
              void setRequestStatus(row.id, status).then((ok) => {
                setNote(ok ? '상태를 바꿨습니다.' : '상태를 바꾸지 못했습니다.');
                if (ok) load();
              });
            }}
          >
            {STATUS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-quiet px-3 text-sm"
            onClick={() => {
              void deleteRequest(row.id).then((ok) => {
                setNote(ok ? '지웠습니다.' : '지우지 못했습니다.');
                if (ok) load();
              });
            }}
          >
            지우기
          </button>
        </article>
      ))}
    </div>
  );
}
