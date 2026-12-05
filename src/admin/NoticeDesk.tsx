import { useEffect, useState } from 'react';
import { fetchAnnouncements, saveAnnouncement } from '../services/cloud/adminCloud';
import { fromDatetimeLocalValue, toDatetimeLocalValue, type Announcement } from '../utils/adminRecords';
import { adminHelp, adminInput, adminLabel, adminPaper } from './adminUi';

const empty = {
  id: '',
  title: '',
  body: '',
  startsAt: toDatetimeLocalValue(new Date().toISOString()),
  endsAt: '',
  published: false
};

export function NoticeDesk({ enabled }: { enabled: boolean }) {
  const [rows, setRows] = useState<Announcement[] | null>(null);
  const [draft, setDraft] = useState(empty);
  const [note, setNote] = useState('');

  const load = () => {
    void fetchAnnouncements().then((list) => {
      setRows(list);
      if (!list) setNote('공지를 불러오지 못했습니다.');
    });
  };

  useEffect(() => {
    if (!enabled) return;
    void fetchAnnouncements().then((list) => {
      setRows(list);
      if (!list) setNote('공지를 불러오지 못했습니다.');
    });
  }, [enabled]);

  if (!enabled) {
    return (
      <p id="admin-server-note" className="text-sm leading-relaxed text-[#E4D3B4]">
        서버가 연결되어 있지 않아 공지는 꺼져 있습니다.
      </p>
    );
  }

  const save = (published: boolean) => {
    const startsAt = fromDatetimeLocalValue(draft.startsAt);
    if (!startsAt || draft.title.trim().length < 1 || draft.body.trim().length < 1) {
      setNote('제목, 내용, 시작 시각을 적으세요.');
      return;
    }
    const endsAt = draft.endsAt.trim() === '' ? null : fromDatetimeLocalValue(draft.endsAt);
    if (draft.endsAt.trim() !== '' && !endsAt) {
      setNote('끝나는 시각을 확인하세요.');
      return;
    }
    void saveAnnouncement({
      id: draft.id || undefined,
      title: draft.title,
      body: draft.body,
      startsAt,
      endsAt,
      published
    }).then((ok) => {
      setNote(ok ? '저장했습니다.' : '저장하지 못했습니다.');
      if (ok) {
        setDraft(empty);
        load();
      }
    });
  };

  return (
    <div className="space-y-4">
      <form className={`${adminPaper} space-y-3`} onSubmit={(event) => event.preventDefault()}>
        <h2 className="text-base font-semibold">공지</h2>
        <p className={adminHelp}>홈에 보이는 글입니다. 닫으면 그 기기에는 다시 나오지 않습니다.</p>
        <label className={adminLabel} htmlFor="admin-notice-title">
          제목
        </label>
        <input
          id="admin-notice-title"
          className={adminInput}
          value={draft.title}
          onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
        />
        <label className={adminLabel} htmlFor="admin-notice-body">
          내용
        </label>
        <textarea
          id="admin-notice-body"
          className={`${adminInput} min-h-28 py-2`}
          value={draft.body}
          onChange={(event) => setDraft((prev) => ({ ...prev, body: event.target.value }))}
        />
        <label className={adminLabel} htmlFor="admin-notice-start">
          시작
        </label>
        <input
          id="admin-notice-start"
          className={adminInput}
          type="datetime-local"
          value={draft.startsAt}
          onChange={(event) => setDraft((prev) => ({ ...prev, startsAt: event.target.value }))}
        />
        <label className={adminLabel} htmlFor="admin-notice-end">
          끝
        </label>
        <input
          id="admin-notice-end"
          className={adminInput}
          type="datetime-local"
          value={draft.endsAt}
          onChange={(event) => setDraft((prev) => ({ ...prev, endsAt: event.target.value }))}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-gold px-3 text-sm" onClick={() => save(true)}>
            게시
          </button>
          <button type="button" className="btn-cream px-3 text-sm" onClick={() => save(false)}>
            내리기
          </button>
        </div>
        {note ? <p className="text-sm">{note}</p> : null}
      </form>
      <ul className="space-y-2">
        {(rows ?? []).map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className={`${adminPaper} w-full text-left`}
              onClick={() =>
                setDraft({
                  id: row.id,
                  title: row.title,
                  body: row.body,
                  startsAt: toDatetimeLocalValue(row.startsAt),
                  endsAt: row.endsAt ? toDatetimeLocalValue(row.endsAt) : '',
                  published: row.published
                })
              }
            >
              <span className="text-sm font-semibold">{row.title}</span>
              <span className="mt-1 block text-sm">{row.published ? '게시 중' : '내림'}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
