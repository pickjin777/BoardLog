import { useState } from 'react';
import { supabaseConfigured } from '../config/supabasePublic';
import { storage } from '../services/storage';
import { submitSupportRequest } from '../services/cloud/publicCloud';
import { supportDraftIssues, type SupportKind } from '../utils/adminRecords';
import { adminHelp, adminInput, adminLabel } from '../admin/adminUi';

/**
 * Shown only when the server is configured and the age band allows it.
 * The app does not send the reply. The owner writes back from their own mailbox.
 */
export function SupportRequestForm() {
  const [kind, setKind] = useState<SupportKind>('inquiry');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);

  if (!supabaseConfigured() || !storage.allowsOffDeviceCollection()) return null;

  const issues = supportDraftIssues({ kind, email, message });

  return (
    <form
      id="support-request-form"
      className="space-y-3 rounded-2xl bg-[#F6EBD4] p-4 text-[#1C160E]"
      onSubmit={(event) => {
        event.preventDefault();
        if (issues.length > 0 || pending) return;
        setPending(true);
        void submitSupportRequest({ kind, email, message }).then((ok) => {
          setPending(false);
          if (!ok) {
            setNote('보내지 못했습니다. 메일로 적어 주셔도 됩니다.');
            return;
          }
          setMessage('');
          setNote('접수했습니다. 답장은 메일로 직접 드립니다.');
        });
      }}
    >
      <h3 className="text-xs font-semibold">문의와 삭제 요청</h3>
      <p className={adminHelp}>앱이 메일을 보내지 않습니다. 적은 주소로 개발자가 직접 답합니다.</p>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-cream flex-1 px-3 text-xs"
          aria-pressed={kind === 'inquiry'}
          onClick={() => setKind('inquiry')}
        >
          문의
        </button>
        <button
          type="button"
          className="btn-cream flex-1 px-3 text-xs"
          aria-pressed={kind === 'deletion'}
          onClick={() => setKind('deletion')}
        >
          계정 삭제 요청
        </button>
      </div>
      <label className={adminLabel} htmlFor="support-email">
        이메일
      </label>
      <input
        id="support-email"
        className={adminInput}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label className={adminLabel} htmlFor="support-message">
        내용
      </label>
      <textarea
        id="support-message"
        className={`${adminInput} min-h-24 py-2`}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
      {issues.length > 0 && message.trim().length > 0 ? <p className="text-sm">{issues[0]}</p> : null}
      <button type="submit" className="btn-gold w-full px-3 text-sm" disabled={pending || issues.length > 0}>
        {pending ? '보내는 중' : '접수'}
      </button>
      {note ? <p className="text-sm">{note}</p> : null}
    </form>
  );
}
