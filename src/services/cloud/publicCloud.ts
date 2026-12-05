import { supabasePublicConfig } from '../../config/supabasePublic';
import { replaceRemoteCatalog } from '../../data/activeCatalog';
import { storage } from '../storage';
import { announcementFromRow, entryFromCatalogRow, isNoticeActive, supportInsertBody } from '../../utils/adminRecords';
import type { Announcement, SupportKind } from '../../utils/adminRecords';
import { cloudGet, cloudSend } from './session';

export async function warmPublicCloud(): Promise<void> {
  if (!supabasePublicConfig() || !storage.allowsOffDeviceCollection()) return;
  const payload = await cloudGet('/rest/v1/catalog_entries?select=*', null);
  if (!Array.isArray(payload)) return;
  const entries = payload.flatMap((row) => {
    const entry = entryFromCatalogRow(row);
    return entry?.id ? [entry] : [];
  });
  replaceRemoteCatalog(entries);
}

export async function activeAnnouncements(nowMs = Date.now()): Promise<Announcement[]> {
  if (!supabasePublicConfig() || !storage.allowsOffDeviceCollection()) return [];
  const payload = await cloudGet(
    '/rest/v1/announcements?select=id,title,body,starts_at,ends_at,published&order=starts_at.desc',
    null
  );
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((row) => {
    const notice = announcementFromRow(row);
    if (!notice || !isNoticeActive(notice, nowMs)) return [];
    return [notice];
  });
}

export async function submitSupportRequest(input: {
  kind: SupportKind;
  email: string;
  message: string;
}): Promise<boolean> {
  if (!supabasePublicConfig() || !storage.allowsOffDeviceCollection()) return false;
  return cloudSend('/rest/v1/support_requests', 'POST', null, supportInsertBody(input));
}

/** Hash and two counts. No email, title, name, score, place, or photo. */
export async function recordUsage(playCount: number, collectionCount: number): Promise<void> {
  if (!supabasePublicConfig() || !storage.allowsOffDeviceCollection()) return;
  if (!Number.isInteger(playCount) || !Number.isInteger(collectionCount)) return;
  if (playCount < 0 || collectionCount < 0 || playCount > 1_000_000 || collectionCount > 1_000_000) return;
  const hash = await storage.activeGoogleSubjectHash();
  if (!hash) return;
  await cloudSend('/rest/v1/rpc/record_usage', 'POST', null, {
    p_hash: hash,
    p_play_count: playCount,
    p_collection_count: collectionCount
  });
}
