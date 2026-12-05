import {
  announcementFromRow,
  catalogRowFromEntry,
  entryFromCatalogRow,
  isUuid,
  supportRequestFromRow,
  usageSummaryFromRow
} from '../../utils/adminRecords';
import type { Announcement, SupportRequest, SupportStatus, UsageSummary } from '../../utils/adminRecords';
import type { CatalogEntry } from '../../utils/catalogDraft';
import { adminAccessToken, cloudCall, cloudGet, cloudSend } from './session';

async function token(): Promise<string | null> {
  return adminAccessToken();
}

export async function probeAdmin(): Promise<boolean> {
  const access = await token();
  if (!access) return false;
  const result = await cloudCall('/rest/v1/rpc/admin_probe', 'POST', access, {});
  return result.ok && result.body === true;
}

export async function fetchAdminCatalog(): Promise<CatalogEntry[] | null> {
  const access = await token();
  if (!access) return null;
  const payload = await cloudGet('/rest/v1/catalog_entries?select=*', access);
  if (!Array.isArray(payload)) return null;
  return payload.flatMap((row) => {
    const entry = entryFromCatalogRow(row);
    return entry?.id ? [entry] : [];
  });
}

export async function publishCatalog(entries: readonly CatalogEntry[]): Promise<boolean> {
  const access = await token();
  if (!access) return false;
  if (entries.length > 0) {
    const saved = await cloudSend(
      '/rest/v1/catalog_entries?on_conflict=id',
      'POST',
      access,
      entries.map(catalogRowFromEntry),
      'resolution=merge-duplicates,return=minimal'
    );
    if (!saved) return false;
  }
  const keep = entries.map((entry) => entry.id).join(',');
  const filter = keep.length > 0 ? `id=not.in.(${keep})` : 'id=not.is.null';
  return cloudSend(`/rest/v1/catalog_entries?${filter}`, 'DELETE', access, null);
}

export async function fetchAnnouncements(): Promise<Announcement[] | null> {
  const access = await token();
  if (!access) return null;
  const payload = await cloudGet(
    '/rest/v1/announcements?select=id,title,body,starts_at,ends_at,published&order=starts_at.desc',
    access
  );
  if (!Array.isArray(payload)) return null;
  return payload.flatMap((row) => {
    const notice = announcementFromRow(row);
    return notice ? [notice] : [];
  });
}

export async function saveAnnouncement(input: {
  id?: string;
  title: string;
  body: string;
  startsAt: string;
  endsAt: string | null;
  published: boolean;
}): Promise<boolean> {
  const access = await token();
  if (!access) return false;
  const body = {
    title: input.title.trim(),
    body: input.body.trim(),
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    published: input.published
  };
  if (input.id && isUuid(input.id)) {
    return cloudSend(`/rest/v1/announcements?id=eq.${input.id}`, 'PATCH', access, body);
  }
  return cloudSend('/rest/v1/announcements', 'POST', access, body);
}

export async function fetchRequests(): Promise<SupportRequest[] | null> {
  const access = await token();
  if (!access) return null;
  const payload = await cloudGet(
    '/rest/v1/support_requests?select=id,kind,status,contact_email,message,created_at&order=created_at.desc',
    access
  );
  if (!Array.isArray(payload)) return null;
  return payload.flatMap((row) => {
    const request = supportRequestFromRow(row);
    return request ? [request] : [];
  });
}

export async function setRequestStatus(id: string, status: SupportStatus): Promise<boolean> {
  const access = await token();
  if (!access || !isUuid(id)) return false;
  return cloudSend(`/rest/v1/support_requests?id=eq.${id}`, 'PATCH', access, { status });
}

export async function deleteRequest(id: string): Promise<boolean> {
  const access = await token();
  if (!access || !isUuid(id)) return false;
  return cloudSend(`/rest/v1/support_requests?id=eq.${id}`, 'DELETE', access, null);
}

export async function fetchUsage(): Promise<UsageSummary | null> {
  const access = await token();
  if (!access) return null;
  const result = await cloudCall('/rest/v1/rpc/admin_usage_summary', 'POST', access, {});
  if (!result.ok) return null;
  return usageSummaryFromRow(result.body);
}
