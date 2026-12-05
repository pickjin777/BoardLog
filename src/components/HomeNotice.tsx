import { useEffect, useState } from 'react';
import { storage } from '../services/storage';
import { supabaseConfigured } from '../config/supabasePublic';
import { activeAnnouncements } from '../services/cloud/publicCloud';
import type { Announcement } from '../utils/adminRecords';

/** Quiet when the server is unset, the age band blocks it, or nothing is posted. */
export function HomeNotice() {
  const [items, setItems] = useState<Announcement[]>([]);

  useEffect(() => {
    if (!supabaseConfigured() || !storage.allowsOffDeviceCollection()) return;
    let cancel = false;
    void activeAnnouncements().then((rows) => {
      if (cancel) return;
      const hidden = new Set(storage.dismissedNoticeIds());
      setItems(rows.filter((row) => !hidden.has(row.id)));
    });
    return () => {
      cancel = true;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div id="home-notices" className="mb-3 space-y-2">
      {items.map((item) => (
        <section key={item.id} className="rounded-2xl bg-[#F6EBD4] px-4 py-3 text-[#1C160E]">
          <h2 className="text-base font-semibold">{item.title}</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{item.body}</p>
          <button
            type="button"
            className="btn-quiet mt-3 px-3 text-xs"
            onClick={() => {
              storage.dismissNotice(item.id);
              setItems((prev) => prev.filter((row) => row.id !== item.id));
            }}
          >
            닫기
          </button>
        </section>
      ))}
    </div>
  );
}
