import type { UserGame, PlayRecord, UserProfile } from '../types';
import { translate } from '../i18n/translate';
import { formatDate } from '../utils/formatters';
import { type ParsedBackup, gameDedupKey, playDedupKey } from '../utils/backupImport';
import { parseCollectorState, remapCollectorIds, type CollectorState } from '../utils/collectorProgress';
import {
  type AgeBand,
  allowsOffDeviceCollection as ageAllowsOffDeviceCollection,
  parseAgeBand
} from '../utils/ageGate';
import { loginFailureDelayMs, waitMs } from '../utils/loginBackoff';
import {
  asStoredList,
  parseJsonValue,
  presentPlay,
  presentUserGame,
  recordId,
  StorageDataError
} from '../utils/storedRecords';
import {
  acceptedGoogleIdentity,
  adoptionSourceUids,
  type GoogleIdentity,
  googleUid,
  nicknameForGoogleSignIn
} from '../utils/googleIdentity';
import { parseCloudSession, type CloudSession } from '../utils/cloudSession';
import { sha256Hex, usageSubjectMaterial } from '../utils/subjectHash';

export { StorageDataError };

const DB_NAME = 'board_log_db_v1';
const DB_VERSION = 1;

const STORE_GAMES = 'games';
const STORE_PLAYS = 'plays';

const LS_ACTIVE_USER = 'boardlog_active_user';
const LS_ALL_USERS = 'boardlog_all_users';
const LS_GUEST_UID = 'boardlog_guest_uid';
const LS_SHARE_NAME = 'boardlog_share_name';
const LS_SCAN_ENABLED = 'boardlog_scan_enabled';
const LS_SCAN_CONSENT = 'boardlog_scan_consent';
const LS_AGE_BAND = 'boardlog_age_band';
const LS_TERMS_VERSION = 'boardlog_terms_version';
const LS_UI_LOCALE = 'boardlog_ui_locale';
const LS_LOGIN_FAILURES = 'boardlog_login_failures';
const LS_DISMISSED_NOTICES = 'boardlog_dismissed_notices';
const LS_CATALOG_DRAFT = 'boardlog_catalog_draft';
const LS_CLOUD_SESSION = 'boardlog_cloud_session';

const PBKDF2_ITERATIONS = 210_000;
const PBKDF2_HASH = 'SHA-256';
const PBKDF2_KEY_BITS = 256;
const PBKDF2_SALT_BYTES = 16;

const quotaMessage = () => translate('errors.quota');

const gamesKey = (uid: string) => `boardlog_games_${uid}`;
const playsKey = (uid: string) => `boardlog_plays_${uid}`;
/** XP and quest claims. Separate from games and plays so those formats stay as they are. */
const progressKey = (uid: string) => `boardlog_progress_${uid}`;
/** When this account last downloaded a JSON backup. Not part of the backup file. */
const lastBackupKey = (uid: string) => `boardlog_last_backup_${uid}`;

type Backend = 'idb' | 'ls';

/** Ordering field: `createdAt` is day-resolution only, so it cannot order same-day records. */
type Stored<T> = T & { userId: string; order: number };

interface PasswordRecord {
  algo: 'pbkdf2-sha256';
  salt: string;
  iterations: number;
  hash: string;
}

interface StoredUser {
  profile: UserProfile;
  password?: PasswordRecord;
  /** Reversible base64 from a previous version; upgraded to `password` on next successful sign-in. */
  passwordHash?: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function derivePasswordHash(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits'
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: PBKDF2_HASH },
    keyMaterial,
    PBKDF2_KEY_BITS
  );
  return bytesToBase64(new Uint8Array(bits));
}

async function createPasswordRecord(password: string): Promise<PasswordRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(PBKDF2_SALT_BYTES));
  return {
    algo: 'pbkdf2-sha256',
    salt: bytesToBase64(salt),
    iterations: PBKDF2_ITERATIONS,
    hash: await derivePasswordHash(password, salt, PBKDF2_ITERATIONS)
  };
}

function legacyHashMatches(password: string, legacyHash: string): boolean {
  try {
    return btoa(password) === legacyHash;
  } catch {
    // btoa rejects non-Latin1 input, so such a password was never storable by the legacy path.
    return false;
  }
}

function isQuotaError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'QuotaExceededError';
}

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).substring(2, 9)}${Date.now()}`;
}

/** Demo records seeded by earlier versions all carry this id prefix. */
export const isSampleRecordId = (id: string) => id.startsWith('sample-');

/**
 * What `removeSampleData` would delete: every demo play, and each demo game no real play is
 * logged on. Shared so the "remove" prompt never shows when there is nothing left to remove.
 */
export function findRemovableSampleData(games: UserGame[], plays: PlayRecord[]) {
  const samplePlays = plays.filter((p) => isSampleRecordId(p.id));
  const realPlays = plays.filter((p) => !isSampleRecordId(p.id));
  const sampleGames = games.filter((g) => isSampleRecordId(g.id) && !realPlays.some((p) => p.gameId === g.id));
  return { samplePlays, sampleGames };
}

export interface ImportPlan {
  newGames: UserGame[];
  newPlays: PlayRecord[];
  /** Existing game id -> number of imported plays linked to it. */
  playCountBumps: Map<string, number>;
  skippedGames: number;
  skippedPlays: number;
  invalidCount: number;
  /** Null when the file has no readable collector progress. */
  progress: CollectorState | null;
}

class BoardLogStorage {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private backends = new Map<string, Backend>();
  private lastOrder = 0;

  /** Strictly increasing so records added within the same millisecond keep their insertion order. */
  private nextOrder(): number {
    const now = Date.now();
    this.lastOrder = now > this.lastOrder ? now : this.lastOrder + 1;
    return this.lastOrder;
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_GAMES)) {
            db.createObjectStore(STORE_GAMES, { keyPath: 'id' }).createIndex('userId', 'userId');
          }
          if (!db.objectStoreNames.contains(STORE_PLAYS)) {
            db.createObjectStore(STORE_PLAYS, { keyPath: 'id' }).createIndex('userId', 'userId');
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
          console.warn('IndexedDB unavailable, falling back to LocalStorage');
          resolve(null);
        };
        request.onblocked = () => resolve(null);
      } catch (err) {
        console.warn('IndexedDB threw, falling back to LocalStorage', err);
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  private async idbReadAll<T>(storeName: string, uid: string): Promise<Stored<T>[] | null> {
    const db = await this.openDb();
    if (!db) return null;

    return new Promise((resolve) => {
      try {
        const request = db.transaction(storeName, 'readonly').objectStore(storeName).index('userId').getAll(uid);
        request.onsuccess = () => resolve(request.result as Stored<T>[]);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  /**
   * IndexedDB replaces whatever row already has this id. Reuse it only when it is
   * free or already this account's. A failed read mints a new id rather than risk
   * overwriting another account.
   */
  private async idForOwner(storeName: string, uid: string, id: string, prefix: string): Promise<string> {
    if (!id) return randomId(prefix);
    const db = await this.openDb();
    if (!db) return randomId(prefix);
    const owner = await new Promise<string | null | undefined>((resolve) => {
      try {
        const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(id);
        request.onsuccess = () => {
          const row = request.result as { userId?: unknown } | undefined;
          resolve(row && typeof row.userId === 'string' ? row.userId : null);
        };
        request.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
    if (owner === null || owner === uid) return id;
    return randomId(prefix);
  }

  /**
   * Both stores are keyed by record id alone, so a bare id lookup would reach any
   * account's rows. Every by-id path goes through here to stay inside one owner.
   * `error` means the read itself failed, which is not the same as a missing row.
   */
  private async idbReadOwned<T>(
    storeName: string,
    uid: string,
    id: string
  ): Promise<{ state: 'ok'; record: Stored<T> | null } | { state: 'error' }> {
    const db = await this.openDb();
    if (!db) return { state: 'error' };

    return new Promise((resolve) => {
      try {
        const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(id);
        request.onsuccess = () => {
          const record = (request.result as Stored<T> | undefined) ?? null;
          resolve({ state: 'ok', record: record && record.userId === uid ? record : null });
        };
        request.onerror = () => resolve({ state: 'error' });
      } catch {
        resolve({ state: 'error' });
      }
    });
  }

  /** Resolves false when the store is simply unusable; rejects only when the device is out of space. */
  private async idbWrite(storeName: string, mutate: (store: IDBObjectStore) => void): Promise<boolean> {
    return this.idbWriteTx([storeName], (tx) => mutate(tx.objectStore(storeName)));
  }

  /** One transaction over several stores: either every write commits or none does. */
  private async idbWriteTx(storeNames: string[], mutate: (tx: IDBTransaction) => void): Promise<boolean> {
    const db = await this.openDb();
    if (!db) return false;

    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(storeNames, 'readwrite');
      } catch {
        resolve(false);
        return;
      }

      const settleFailure = () => {
        if (tx.error && tx.error.name === 'QuotaExceededError') {
          reject(new Error(quotaMessage()));
        } else {
          resolve(false);
        }
      };

      tx.oncomplete = () => resolve(true);
      tx.onerror = settleFailure;
      tx.onabort = settleFailure;

      try {
        mutate(tx);
      } catch {
        tx.abort();
      }
    });
  }

  private lsGet<T>(key: string, defaultValue: T): T {
    try {
      const data = localStorage.getItem(key);
      return data ? (JSON.parse(data) as T) : defaultValue;
    } catch {
      return defaultValue;
    }
  }

  /** Games and plays. A broken value throws so the next save cannot replace it with `[]`. */
  private readCollection(key: string): unknown[] {
    return asStoredList(parseJsonValue(localStorage.getItem(key)));
  }

  private readUsers(): Record<string, StoredUser> {
    const parsed = parseJsonValue(localStorage.getItem(LS_ALL_USERS));
    if (parsed.kind === 'missing') return {};
    if (parsed.kind === 'corrupt' || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
      throw new StorageDataError('계정 정보를 읽지 못했습니다. 기존 계정은 덮어쓰지 않았습니다.');
    }
    return parsed.value as Record<string, StoredUser>;
  }

  private presentGames(rows: unknown[]): UserGame[] {
    return rows.map((row) => presentUserGame(row)).filter((game): game is UserGame => game !== null);
  }

  private presentPlays(rows: unknown[]): PlayRecord[] {
    return rows.map((row) => presentPlay(row)).filter((play): play is PlayRecord => play !== null);
  }

  /** For user data: a failed write must reach the user rather than look like a successful save. */
  private lsSet(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      if (isQuotaError(err)) {
        throw new Error(quotaMessage());
      }
      throw err;
    }
  }

  /** For session pointers: losing one costs a re-login, so it must not block the app. */
  private lsSetQuiet(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn('Non-critical LocalStorage write failed', err);
    }
  }

  private async resolveBackend(uid: string): Promise<Backend> {
    const cached = this.backends.get(uid);
    if (cached) return cached;

    const db = await this.openDb();
    if (!db) {
      this.backends.set(uid, 'ls');
      return 'ls';
    }

    let backend: Backend = 'ls';
    try {
      backend = (await this.migrateToIdb(uid)) ? 'idb' : 'ls';
    } catch (err) {
      if (err instanceof StorageDataError) throw err;
      backend = 'ls';
    }
    this.backends.set(uid, backend);
    return backend;
  }

  /** Moves any LocalStorage-era records into IndexedDB. Originals are kept unless both stores commit. */
  private async migrateToIdb(uid: string): Promise<boolean> {
    let legacyGames: unknown[];
    let legacyPlays: unknown[];
    try {
      legacyGames = this.readCollection(gamesKey(uid));
      legacyPlays = this.readCollection(playsKey(uid));
    } catch (err) {
      if (!(err instanceof StorageDataError)) throw err;
      const idbGames = await this.idbReadAll<UserGame>(STORE_GAMES, uid);
      const idbPlays = await this.idbReadAll<PlayRecord>(STORE_PLAYS, uid);
      if ((idbGames && idbGames.length > 0) || (idbPlays && idbPlays.length > 0)) return true;
      throw err;
    }
    if (legacyGames.length === 0 && legacyPlays.length === 0) return true;

    const base = Date.now();
    const gameIdMap = new Map<string, string>();
    const gamesToPut: Stored<UserGame>[] = [];
    for (let i = 0; i < legacyGames.length; i += 1) {
      const game = legacyGames[i];
      if (!game || typeof game !== 'object') continue;
      const raw = game as UserGame;
      const previous = typeof raw.id === 'string' ? raw.id : '';
      const id = await this.idForOwner(STORE_GAMES, uid, previous, 'game');
      if (previous && previous !== id) gameIdMap.set(previous, id);
      gamesToPut.push({ ...raw, id, userId: uid, order: base - i });
    }
    const playsToPut: Stored<PlayRecord>[] = [];
    for (let i = 0; i < legacyPlays.length; i += 1) {
      const play = legacyPlays[i];
      if (!play || typeof play !== 'object') continue;
      const raw = play as PlayRecord;
      const previous = typeof raw.id === 'string' ? raw.id : '';
      const id = await this.idForOwner(STORE_PLAYS, uid, previous, 'play');
      const gameId = typeof raw.gameId === 'string' ? (gameIdMap.get(raw.gameId) ?? raw.gameId) : raw.gameId;
      playsToPut.push({ ...raw, id, gameId, userId: uid, order: base - i });
    }

    const writtenGames = await this.idbWrite(STORE_GAMES, (store) => {
      for (const game of gamesToPut) store.put(game);
    });
    if (!writtenGames) return false;

    const writtenPlays = await this.idbWrite(STORE_PLAYS, (store) => {
      for (const play of playsToPut) store.put(play);
    });
    if (!writtenPlays) return false;

    localStorage.removeItem(gamesKey(uid));
    localStorage.removeItem(playsKey(uid));
    return true;
  }

  // --- Auth methods ---
  async getActiveSession(): Promise<UserProfile | null> {
    return this.lsGet<UserProfile | null>(LS_ACTIVE_USER, null);
  }

  async setActiveSession(user: UserProfile | null): Promise<void> {
    this.lsSetQuiet(LS_ACTIVE_USER, user);
  }

  async signUp(email: string, password: string, nickname: string): Promise<UserProfile> {
    const users = this.readUsers();
    const cleanEmail = email.trim().toLowerCase();
    if (users[cleanEmail]) {
      throw new Error(translate('errors.emailTaken'));
    }

    const uid = randomId('user');
    const newUser: UserProfile = {
      uid,
      email: cleanEmail,
      nickname: nickname.trim() || cleanEmail.split('@')[0],
      isAnonymous: false,
      createdAt: formatDate(),
      theme: 'light',
      authProvider: 'legacy'
    };

    users[cleanEmail] = { profile: newUser, password: await createPasswordRecord(password) };
    this.lsSet(LS_ALL_USERS, users);
    await this.setActiveSession(newUser);

    return newUser;
  }

  async signIn(email: string, password: string): Promise<UserProfile> {
    const failures = this.lsGet<number>(LS_LOGIN_FAILURES, 0);
    await waitMs(loginFailureDelayMs(failures));
    const users = this.readUsers();
    const cleanEmail = email.trim().toLowerCase();
    const record = users[cleanEmail];
    const reject = (message: string): never => {
      this.lsSetQuiet(LS_LOGIN_FAILURES, failures + 1);
      throw new Error(message);
    };

    if (!record) reject(translate('errors.emailUnknown'));

    if (record.password) {
      const candidate = await derivePasswordHash(
        password,
        base64ToBytes(record.password.salt),
        record.password.iterations
      );
      if (candidate !== record.password.hash) reject(translate('errors.password'));
    } else if (record.passwordHash && legacyHashMatches(password, record.passwordHash)) {
      record.password = await createPasswordRecord(password);
      delete record.passwordHash;
      users[cleanEmail] = record;
      this.lsSet(LS_ALL_USERS, users);
    } else {
      reject(translate('errors.password'));
    }

    this.lsSetQuiet(LS_LOGIN_FAILURES, 0);
    await this.setActiveSession(record.profile);
    return record.profile;
  }

  /**
   * One guest identity per browser. A fresh uid per call would orphan that guest's
   * records under an unreachable key on every sign-out.
   */
  private getOrCreateGuestUid(): string {
    const existing = this.lsGet<string | null>(LS_GUEST_UID, null);
    if (existing) return existing;

    const active = this.lsGet<UserProfile | null>(LS_ACTIVE_USER, null);
    const uid = active?.isAnonymous && active.uid ? active.uid : randomId('guest');
    this.lsSetQuiet(LS_GUEST_UID, uid);
    this.dropUnreachableGuestData(uid);
    return uid;
  }

  /** Clears `guest_*` records stranded by the previous per-call uid scheme; no code path can read them. */
  private dropUnreachableGuestData(activeGuestUid: string): void {
    try {
      const stale: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key) continue;
        const match = /^boardlog_(?:games|plays|progress)_(guest_[a-z0-9]+)$/.exec(key);
        if (match && match[1] !== activeGuestUid) {
          stale.push(key);
        }
      }
      stale.forEach((key) => {
        localStorage.removeItem(key);
      });
    } catch (err) {
      console.warn('Guest cleanup skipped', err);
    }
  }

  /**
   * Google sign-in for this device. Records on the current guest or legacy
   * account move to the Google id. Another Google account on the device is not
   * taken over. The nickname already stored for this Google account, or the
   * legacy nickname, is kept.
   */
  async signInWithGoogle(identity: GoogleIdentity): Promise<UserProfile> {
    const accepted = acceptedGoogleIdentity(identity);
    if (!accepted) throw new Error(translate('errors.googleIdentity'));

    const users = this.readUsers();
    const uid = googleUid(accepted.sub);
    const userKey = `google:${accepted.sub}`;
    const active = await this.getActiveSession();
    const sources = adoptionSourceUids({
      active: active
        ? { uid: active.uid, isAnonymous: active.isAnonymous, authProvider: active.authProvider ?? null }
        : null,
      legacyUids: this.legacyUids(users),
      googleUid: uid
    });
    for (const source of sources) {
      await this.reassignAccountData(source, uid);
    }

    const existing = users[userKey]?.profile;
    const legacyNickname = this.adoptedLegacyNickname(users, sources);
    const nickname =
      nicknameForGoogleSignIn({
        googleName: accepted.name,
        existingNickname: existing?.nickname ?? null,
        adoptedLegacyNickname: legacyNickname
      }) || translate('mypage.userFallback');
    const profile: UserProfile = {
      uid,
      email: accepted.email,
      nickname,
      isAnonymous: false,
      createdAt: existing?.createdAt || formatDate(),
      theme: existing?.theme ?? this.adoptedTheme(users, active, sources),
      authProvider: 'google',
      emailVerified: true,
      photoUrl: accepted.picture
    };

    for (const [key, record] of Object.entries(users)) {
      const owner = record.profile;
      if (!owner || owner.authProvider === 'google' || owner.isAnonymous) continue;
      if (sources.includes(owner.uid)) delete users[key];
    }
    users[userKey] = { profile };
    this.lsSet(LS_ALL_USERS, users);
    await this.setActiveSession(profile);
    return profile;
  }

  private legacyUids(users: Record<string, StoredUser>): string[] {
    const uids: string[] = [];
    for (const record of Object.values(users)) {
      const profile = record.profile;
      if (!profile || profile.isAnonymous || profile.authProvider === 'google') continue;
      if (!profile.uid || profile.uid.startsWith('google_')) continue;
      uids.push(profile.uid);
    }
    return uids;
  }

  private adoptedLegacyNickname(users: Record<string, StoredUser>, sources: readonly string[]): string | null {
    for (const record of Object.values(users)) {
      const profile = record.profile;
      if (!profile || profile.isAnonymous || profile.authProvider === 'google') continue;
      if (sources.includes(profile.uid)) return profile.nickname;
    }
    return null;
  }

  private adoptedTheme(
    users: Record<string, StoredUser>,
    active: UserProfile | null,
    sources: readonly string[]
  ): 'light' | 'dark' | 'auto' {
    if (active && !active.isAnonymous && sources.includes(active.uid) && active.theme) return active.theme;
    for (const record of Object.values(users)) {
      const profile = record.profile;
      if (profile && sources.includes(profile.uid) && profile.theme) return profile.theme;
    }
    return 'light';
  }

  /** Moves one account's games, plays, collector progress, and backup stamp. */
  private async reassignAccountData(fromUid: string, toUid: string): Promise<void> {
    if (!fromUid || fromUid === toUid) return;
    const fromBackend = await this.resolveBackend(fromUid);
    const toBackend = await this.resolveBackend(toUid);
    if (fromBackend === 'idb' && toBackend === 'idb') {
      const games = await this.idbReadAll<UserGame>(STORE_GAMES, fromUid);
      const plays = await this.idbReadAll<PlayRecord>(STORE_PLAYS, fromUid);
      if (!games || !plays) throw new Error(translate('errors.restoreFailed'));
      if (games.length > 0 || plays.length > 0) {
        const moved = await this.idbWriteTx([STORE_GAMES, STORE_PLAYS], (tx) => {
          const gameStore = tx.objectStore(STORE_GAMES);
          const playStore = tx.objectStore(STORE_PLAYS);
          for (const game of games) gameStore.put({ ...game, userId: toUid });
          for (const play of plays) playStore.put({ ...play, userId: toUid });
        });
        if (!moved) throw new Error(translate('errors.restoreFailed'));
      }
    } else if (fromBackend === 'ls' && toBackend === 'ls') {
      this.mergeLocalList(gamesKey(fromUid), gamesKey(toUid));
      this.mergeLocalList(playsKey(fromUid), playsKey(toUid));
    } else {
      throw new Error(translate('errors.restoreFailed'));
    }
    this.moveLocalKeyIfAbsent(progressKey(fromUid), progressKey(toUid));
    this.moveLocalKeyIfAbsent(lastBackupKey(fromUid), lastBackupKey(toUid));
    this.backends.delete(fromUid);
    this.backends.delete(toUid);
  }

  private mergeLocalList(fromKey: string, toKey: string): void {
    const incoming = this.readCollection(fromKey);
    if (incoming.length === 0) {
      localStorage.removeItem(fromKey);
      return;
    }
    const existing = this.readCollection(toKey);
    const seen = new Set(existing.map((item) => recordId(item)).filter((id): id is string => id !== null));
    const merged = [...existing];
    for (const item of incoming) {
      const id = recordId(item);
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      merged.push(item);
    }
    this.lsSet(toKey, merged);
    localStorage.removeItem(fromKey);
  }

  private moveLocalKeyIfAbsent(fromKey: string, toKey: string): void {
    const incoming = localStorage.getItem(fromKey);
    if (incoming == null) return;
    if (localStorage.getItem(toKey) != null) return;
    localStorage.setItem(toKey, incoming);
    localStorage.removeItem(fromKey);
  }

  async signInAnonymously(): Promise<UserProfile> {
    const guestUid = this.getOrCreateGuestUid();
    const guestUser: UserProfile = {
      uid: guestUid,
      email: 'guest@boardlog.app',
      nickname: translate('errors.guest'),
      isAnonymous: true,
      createdAt: formatDate(),
      theme: 'light'
    };

    await this.setActiveSession(guestUser);
    return guestUser;
  }

  async signOut(): Promise<void> {
    await this.setActiveSession(null);
  }

  /**
   * Removes one device account and only that account's games and plays.
   * There is no server user record to delete.
   */
  async deleteAccount(uid: string): Promise<void> {
    const users = this.readUsers();
    const backend = await this.resolveBackend(uid);
    const games = await this.getUserGames(uid);
    const plays = await this.getUserPlays(uid);
    if (backend === 'idb') {
      const removed = await this.idbWriteTx([STORE_GAMES, STORE_PLAYS], (tx) => {
        for (const game of games) tx.objectStore(STORE_GAMES).delete(game.id);
        for (const play of plays) tx.objectStore(STORE_PLAYS).delete(play.id);
      });
      if (!removed) {
        throw new Error(translate('errors.deleteFailed'));
      }
    }

    localStorage.removeItem(gamesKey(uid));
    localStorage.removeItem(playsKey(uid));
    localStorage.removeItem(progressKey(uid));
    localStorage.removeItem(lastBackupKey(uid));

    let removedUser = false;
    for (const [email, record] of Object.entries(users)) {
      if (record.profile.uid === uid) {
        delete users[email];
        removedUser = true;
      }
    }
    if (removedUser) this.lsSet(LS_ALL_USERS, users);

    if (this.lsGet<string | null>(LS_GUEST_UID, null) === uid) {
      localStorage.removeItem(LS_GUEST_UID);
    }
    const active = await this.getActiveSession();
    if (active?.uid === uid) {
      await this.setActiveSession(null);
    }
    this.backends.delete(uid);
  }

  async updateProfile(uid: string, updates: Partial<UserProfile>): Promise<UserProfile> {
    const current = await this.getActiveSession();
    if (!current || current.uid !== uid) {
      throw new Error(translate('errors.needLogin'));
    }
    // Email, provider, and verification come only from Google sign-in.
    const updated: UserProfile = { ...current };
    if (typeof updates.nickname === 'string') updated.nickname = updates.nickname;
    if (updates.theme === 'light' || updates.theme === 'dark' || updates.theme === 'auto') {
      updated.theme = updates.theme;
    }
    if (!current.isAnonymous) {
      const users = this.readUsers();
      let changed = false;
      for (const record of Object.values(users)) {
        if (record.profile?.uid === uid) {
          record.profile = updated;
          changed = true;
        }
      }
      if (changed) this.lsSet(LS_ALL_USERS, users);
    }
    await this.setActiveSession(updated);
    return updated;
  }

  // --- Seed default games for a fresh user ---
  /**
   * Earlier versions put a demo game pair and a won demo play into every new account, which
   * showed a 100% win rate and invented companions before the user recorded anything. Removes
   * them on request; a demo game the user has since logged real plays on is kept.
   */
  async removeSampleData(uid: string): Promise<{ plays: number; games: number }> {
    const { samplePlays, sampleGames } = findRemovableSampleData(
      await this.getUserGames(uid),
      await this.getUserPlays(uid)
    );
    for (const play of samplePlays) {
      await this.deleteUserPlay(uid, play.id);
    }
    for (const game of sampleGames) {
      await this.deleteUserGame(uid, game.id);
    }

    return { plays: samplePlays.length, games: sampleGames.length };
  }

  // --- User Games CRUD ---
  async getUserGames(uid: string): Promise<UserGame[]> {
    if ((await this.resolveBackend(uid)) === 'idb') {
      const stored = await this.idbReadAll<UserGame>(STORE_GAMES, uid);
      if (stored) {
        return this.presentGames(stored.sort((a, b) => b.order - a.order).map(({ userId, order, ...game }) => game));
      }
    }
    return this.presentGames(this.readCollection(gamesKey(uid)));
  }

  async getUserGameById(uid: string, id: string): Promise<UserGame | null> {
    const games = await this.getUserGames(uid);
    return games.find((g) => g.id === id) || null;
  }

  async addUserGame(
    uid: string,
    game: Omit<UserGame, 'id' | 'createdAt' | 'updatedAt'> & { createdAt?: string }
  ): Promise<UserGame> {
    const newGame: UserGame = {
      ...game,
      // Always a new id: the stores are shared by every account and `put` replaces by id, so a
      // caller-supplied id could overwrite, and take over, another account's record.
      id: randomId('game'),
      createdAt: game.createdAt || formatDate(),
      updatedAt: formatDate()
    };

    if ((await this.resolveBackend(uid)) === 'idb') {
      const order = this.nextOrder();
      if (await this.idbWrite(STORE_GAMES, (store) => store.put({ ...newGame, userId: uid, order }))) {
        return newGame;
      }
      throw new Error('게임을 저장하지 못했습니다. 다시 시도해 주세요.');
    }

    const games = this.readCollection(gamesKey(uid));
    games.unshift(newGame);
    this.lsSet(gamesKey(uid), games);
    return newGame;
  }

  async updateUserGame(uid: string, id: string, updates: Partial<UserGame>): Promise<UserGame> {
    if ((await this.resolveBackend(uid)) === 'idb') {
      const read = await this.idbReadOwned<UserGame>(STORE_GAMES, uid, id);
      if (read.state === 'error') throw new Error('기록을 확인하지 못해 수정하지 못했습니다. 다시 시도해 주세요.');
      if (!read.record) throw new Error(translate('errors.gameMissing'));
      // `put` replaces by id. A caller-supplied id or userId would overwrite another account.
      const merged = {
        ...read.record,
        ...updates,
        id: read.record.id,
        userId: read.record.userId,
        order: read.record.order,
        updatedAt: formatDate()
      };
      if (await this.idbWrite(STORE_GAMES, (store) => store.put(merged))) {
        const { userId, order, ...game } = merged;
        return game as UserGame;
      }
      throw new Error('수정을 저장하지 못했습니다. 다시 시도해 주세요.');
    }

    const games = this.readCollection(gamesKey(uid));
    const index = games.findIndex((game) => recordId(game) === id);
    if (index === -1) throw new Error(translate('errors.gameMissing'));
    const current = games[index];
    if (!current || typeof current !== 'object') throw new Error(translate('errors.gameMissing'));
    const next = { ...current, ...updates, id, updatedAt: formatDate() };
    games[index] = next;
    this.lsSet(gamesKey(uid), games);
    const presented = presentUserGame(next);
    if (!presented) throw new Error('수정할 게임을 찾을 수 없습니다.');
    return presented;
  }

  async deleteUserGame(uid: string, id: string): Promise<boolean> {
    if ((await this.resolveBackend(uid)) === 'idb') {
      const read = await this.idbReadOwned<UserGame>(STORE_GAMES, uid, id);
      if (read.state === 'error') throw new Error('기록을 확인하지 못해 지우지 못했습니다. 다시 시도해 주세요.');
      if (!read.record) return true;
      if (await this.idbWrite(STORE_GAMES, (store) => store.delete(id))) return true;
      throw new Error('게임을 지우지 못했습니다. 다시 시도해 주세요.');
    }

    const games = this.readCollection(gamesKey(uid));
    this.lsSet(
      gamesKey(uid),
      games.filter((game) => recordId(game) !== id)
    );
    return true;
  }

  // --- Play Records CRUD ---
  async getUserPlays(uid: string): Promise<PlayRecord[]> {
    if ((await this.resolveBackend(uid)) === 'idb') {
      const stored = await this.idbReadAll<PlayRecord>(STORE_PLAYS, uid);
      if (stored) {
        return this.presentPlays(stored.sort((a, b) => b.order - a.order).map(({ userId, order, ...play }) => play));
      }
    }
    return this.presentPlays(this.readCollection(playsKey(uid)));
  }

  async getPlayRecords(uid: string): Promise<PlayRecord[]> {
    return this.getUserPlays(uid);
  }

  async getUserPlayById(uid: string, id: string): Promise<PlayRecord | null> {
    const plays = await this.getUserPlays(uid);
    return plays.find((p) => p.id === id) || null;
  }

  async addUserPlay(
    uid: string,
    play: Omit<PlayRecord, 'id' | 'createdAt' | 'updatedAt'> & { createdAt?: string }
  ): Promise<PlayRecord> {
    const newPlay: PlayRecord = {
      ...play,
      // Always a new id, for the same reason as addUserGame.
      id: randomId('play'),
      createdAt: play.createdAt || formatDate(),
      updatedAt: formatDate()
    };

    if ((await this.resolveBackend(uid)) === 'idb') {
      const order = this.nextOrder();
      const written = await this.idbWrite(STORE_PLAYS, (store) => store.put({ ...newPlay, userId: uid, order }));
      if (!written) throw new Error('플레이 기록을 저장하지 못했습니다. 다시 시도해 주세요.');
    } else {
      const plays = this.readCollection(playsKey(uid));
      plays.unshift(newPlay);
      this.lsSet(playsKey(uid), plays);
    }

    if (newPlay.gameId) {
      const game = await this.getUserGameById(uid, newPlay.gameId);
      if (game) {
        await this.updateUserGame(uid, game.id, { playCount: (game.playCount || 0) + 1 });
      }
    }

    return newPlay;
  }

  async addPlayRecord(
    uid: string,
    play: Omit<PlayRecord, 'id' | 'createdAt' | 'updatedAt'> & { createdAt?: string }
  ): Promise<PlayRecord> {
    return this.addUserPlay(uid, play);
  }

  async updateUserPlay(uid: string, id: string, updates: Partial<PlayRecord>): Promise<PlayRecord> {
    if ((await this.resolveBackend(uid)) === 'idb') {
      const read = await this.idbReadOwned<PlayRecord>(STORE_PLAYS, uid, id);
      if (read.state === 'error') throw new Error('기록을 확인하지 못해 수정하지 못했습니다. 다시 시도해 주세요.');
      if (!read.record) throw new Error(translate('errors.playMissing'));
      const merged = {
        ...read.record,
        ...updates,
        id: read.record.id,
        userId: read.record.userId,
        order: read.record.order,
        updatedAt: formatDate()
      };
      if (await this.idbWrite(STORE_PLAYS, (store) => store.put(merged))) {
        const { userId, order, ...play } = merged;
        return play as PlayRecord;
      }
      throw new Error('수정을 저장하지 못했습니다. 다시 시도해 주세요.');
    }

    const plays = this.readCollection(playsKey(uid));
    const index = plays.findIndex((play) => recordId(play) === id);
    if (index === -1) throw new Error(translate('errors.playMissing'));
    const current = plays[index];
    if (!current || typeof current !== 'object') throw new Error(translate('errors.playMissing'));
    const next = { ...current, ...updates, id, updatedAt: formatDate() };
    plays[index] = next;
    this.lsSet(playsKey(uid), plays);
    const presented = presentPlay(next);
    if (!presented) throw new Error('수정할 플레이 기록을 찾을 수 없습니다.');
    return presented;
  }

  async updatePlayRecord(uid: string, id: string, updates: Partial<PlayRecord>): Promise<PlayRecord> {
    return this.updateUserPlay(uid, id, updates);
  }

  async deleteUserPlay(uid: string, id: string): Promise<boolean> {
    const backend = await this.resolveBackend(uid);
    let target: PlayRecord | null = null;
    if (backend === 'idb') {
      const read = await this.idbReadOwned<PlayRecord>(STORE_PLAYS, uid, id);
      if (read.state === 'error') throw new Error('기록을 확인하지 못해 지우지 못했습니다. 다시 시도해 주세요.');
      if (!read.record) return true;
      const { userId, order, ...play } = read.record;
      target = play as PlayRecord;
      if (!(await this.idbWrite(STORE_PLAYS, (store) => store.delete(id)))) {
        throw new Error('플레이 기록을 지우지 못했습니다. 다시 시도해 주세요.');
      }
    } else {
      const plays = this.readCollection(playsKey(uid));
      const raw = plays.find((play) => recordId(play) === id);
      if (!raw) return true;
      target = presentPlay(raw);
      this.lsSet(
        playsKey(uid),
        plays.filter((play) => recordId(play) !== id)
      );
    }

    if (target?.gameId) {
      const game = await this.getUserGameById(uid, target.gameId);
      if (game && game.playCount > 0) {
        await this.updateUserGame(uid, game.id, { playCount: Math.max(0, game.playCount - 1) });
      }
    }
    return true;
  }

  async deletePlayRecord(uid: string, id: string): Promise<boolean> {
    return this.deleteUserPlay(uid, id);
  }

  // --- Name shown to friends in shared play links ---
  getShareName(): string {
    return this.lsGet<string>(LS_SHARE_NAME, '');
  }

  setShareName(name: string): void {
    this.lsSetQuiet(LS_SHARE_NAME, name.trim());
  }

  /**
   * Self-declared band. Stays on this device. Under 14 also turns photo recognition off,
   * because that path is what sends a picture to Gemini.
   */
  getAgeBand(): AgeBand {
    return parseAgeBand(this.lsGet<unknown>(LS_AGE_BAND, null));
  }

  /** Empty until the person has opened a build. A later terms version can announce itself on launch. */
  getTermsVersion(): string | null {
    const value = this.lsGet<unknown>(LS_TERMS_VERSION, null);
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  setTermsVersion(version: string): void {
    this.lsSetQuiet(LS_TERMS_VERSION, version);
  }

  setAgeBand(band: Exclude<AgeBand, 'unset'>): void {
    this.lsSetQuiet(LS_AGE_BAND, band);
    if (band === 'under_14') {
      this.lsSetQuiet(LS_SCAN_ENABLED, '0');
      this.lsSetQuiet(LS_SCAN_CONSENT, '');
    }
  }

  /** Photo recognition and visit statistics. False until the person says they are 14 or older. */
  allowsOffDeviceCollection(): boolean {
    return ageAllowsOffDeviceCollection(this.getAgeBand());
  }

  /** Missing key means on, except under 14, where the switch cannot be on. */
  isPhotoRecognitionEnabled(): boolean {
    if (this.getAgeBand() === 'under_14') return false;
    return this.lsGet<string>(LS_SCAN_ENABLED, '1') !== '0';
  }

  setPhotoRecognitionEnabled(enabled: boolean): void {
    if (enabled && this.getAgeBand() === 'under_14') {
      this.lsSetQuiet(LS_SCAN_ENABLED, '0');
      return;
    }
    this.lsSetQuiet(LS_SCAN_ENABLED, enabled ? '1' : '0');
  }

  hasPhotoScanConsent(): boolean {
    return this.lsGet<string>(LS_SCAN_CONSENT, '') === '1';
  }

  /** No-op until the age band allows data to leave the device. */
  grantPhotoScanConsent(): void {
    if (!this.allowsOffDeviceCollection()) return;
    this.lsSetQuiet(LS_SCAN_CONSENT, '1');
  }

  revokePhotoScanConsent(): void {
    this.lsSetQuiet(LS_SCAN_CONSENT, '');
  }

  /** Saved language choice. Empty means follow the device, then Korean. */
  getUiLocale(): string {
    const value = this.lsGet<string>(LS_UI_LOCALE, '');
    return /^[a-z]{2}$/.test(value) ? value : '';
  }

  setUiLocale(code: string): void {
    if (!/^[a-z]{2}$/.test(code)) return;
    this.lsSetQuiet(LS_UI_LOCALE, code);
  }

  /** Notice ids the person closed on this device. Capped so the list cannot grow without bound. */
  dismissedNoticeIds(): string[] {
    const raw = this.lsGet<unknown>(LS_DISMISSED_NOTICES, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(id)).slice(0, 50);
  }

  dismissNotice(id: string): void {
    if (!/^[A-Za-z0-9-]{1,80}$/.test(id)) return;
    const next = [...new Set([...this.dismissedNoticeIds(), id])].slice(-50);
    this.lsSetQuiet(LS_DISMISSED_NOTICES, next);
  }

  getCatalogDraft(): unknown {
    return this.lsGet<unknown>(LS_CATALOG_DRAFT, null);
  }

  setCatalogDraft(value: unknown): void {
    this.lsSetQuiet(LS_CATALOG_DRAFT, value);
  }

  clearCatalogDraft(): void {
    try {
      localStorage.removeItem(LS_CATALOG_DRAFT);
    } catch (err) {
      console.warn('Catalog draft clear skipped', err);
    }
  }

  getCloudSession(): CloudSession | null {
    return parseCloudSession(this.lsGet<unknown>(LS_CLOUD_SESSION, null));
  }

  setCloudSession(session: CloudSession): void {
    const parsed = parseCloudSession(session);
    if (!parsed) return;
    this.lsSetQuiet(LS_CLOUD_SESSION, parsed);
  }

  clearCloudSession(): void {
    try {
      localStorage.removeItem(LS_CLOUD_SESSION);
    } catch (err) {
      console.warn('Cloud session clear skipped', err);
    }
  }

  /**
   * SHA-256 of the active Google subject. Null for a guest or a legacy account.
   * The subject itself is not returned.
   */
  async activeGoogleSubjectHash(): Promise<string | null> {
    const session = await this.getActiveSession();
    if (!session || session.isAnonymous || session.authProvider !== 'google') return null;
    let users: Record<string, StoredUser>;
    try {
      users = this.readUsers();
    } catch {
      return null;
    }
    for (const [key, record] of Object.entries(users)) {
      if (record.profile?.uid !== session.uid || !key.startsWith('google:')) continue;
      const sub = key.slice('google:'.length);
      if (!sub) return null;
      return sha256Hex(usageSubjectMaterial(sub));
    }
    return null;
  }

  // --- Import JSON backup ---
  /**
   * Read-only: works out what a backup would add so the user can confirm first.
   * Every imported record gets a fresh id (see ImportedGame for why backup ids are never reused).
   */
  async planImport(uid: string, parsed: ParsedBackup): Promise<ImportPlan> {
    const existingGames = await this.getUserGames(uid);
    const existingPlays = await this.getUserPlays(uid);

    const gameIdByKey = new Map(existingGames.map((g) => [gameDedupKey(g.title), g.id]));
    const existingGameIds = new Set(existingGames.map((g) => g.id));
    const sourceToTarget = new Map<string, string>();
    const newGames: UserGame[] = [];
    let skippedGames = 0;

    parsed.games.forEach(({ sourceId, data }) => {
      const key = gameDedupKey(data.title);
      const known = gameIdByKey.get(key);
      if (known) {
        skippedGames += 1;
        if (sourceId) sourceToTarget.set(sourceId, known);
        return;
      }
      const game: UserGame = {
        ...data,
        id: randomId('game'),
        createdAt: data.createdAt || formatDate(),
        updatedAt: formatDate()
      };
      newGames.push(game);
      gameIdByKey.set(key, game.id);
      if (sourceId) sourceToTarget.set(sourceId, game.id);
    });

    const playKeys = new Set(existingPlays.map(playDedupKey));
    const newPlays: PlayRecord[] = [];
    const playCountBumps = new Map<string, number>();
    const sourcePlayToTarget = new Map<string, string>();
    let skippedPlays = 0;

    parsed.plays.forEach(({ sourceId, sourceGameId, data }) => {
      const key = playDedupKey(data);
      if (playKeys.has(key)) {
        skippedPlays += 1;
        const existing = existingPlays.find((play) => playDedupKey(play) === key);
        if (sourceId && existing) sourcePlayToTarget.set(sourceId, existing.id);
        return;
      }
      playKeys.add(key);
      // Plays without a game in the same file (a shared play, or a backup made without its
      // game) still attach to a game this account already has under the same title.
      const gameId =
        (sourceGameId ? sourceToTarget.get(sourceGameId) : undefined) ??
        gameIdByKey.get(gameDedupKey(data.gameTitle)) ??
        null;
      const id = randomId('play');
      if (sourceId) sourcePlayToTarget.set(sourceId, id);
      newPlays.push({
        ...data,
        id,
        gameId,
        createdAt: data.createdAt || formatDate(),
        updatedAt: formatDate()
      });
      // A new game already carries the backup's playCount; only games that were here before need it raised.
      if (gameId && existingGameIds.has(gameId)) {
        playCountBumps.set(gameId, (playCountBumps.get(gameId) ?? 0) + 1);
      }
    });

    return {
      newGames,
      newPlays,
      playCountBumps,
      skippedGames,
      skippedPlays,
      invalidCount: parsed.invalidCount,
      progress: parsed.progress
        ? remapCollectorIds(parsed.progress, { games: sourceToTarget, plays: sourcePlayToTarget })
        : null
    };
  }

  async commitImport(uid: string, plan: ImportPlan): Promise<void> {
    if (plan.progress) this.saveCollectorProgress(uid, plan.progress);
    if (plan.newGames.length === 0 && plan.newPlays.length === 0) return;

    if ((await this.resolveBackend(uid)) === 'idb') {
      const bumped: Stored<UserGame>[] = [];
      for (const [id, extra] of plan.playCountBumps) {
        const existing = await this.idbReadOwned<UserGame>(STORE_GAMES, uid, id);
        if (existing.state === 'error') throw new Error('복원 데이터를 저장하지 못했습니다. 다시 시도해주세요.');
        if (existing.record) bumped.push({ ...existing.record, playCount: (existing.record.playCount || 0) + extra });
      }

      // Backup arrays are newest first; assigning order oldest-first keeps that ordering.
      const gameOrders = [...plan.newGames]
        .reverse()
        .map(() => this.nextOrder())
        .reverse();
      const playOrders = [...plan.newPlays]
        .reverse()
        .map(() => this.nextOrder())
        .reverse();

      const written = await this.idbWriteTx([STORE_GAMES, STORE_PLAYS], (tx) => {
        const games = tx.objectStore(STORE_GAMES);
        const plays = tx.objectStore(STORE_PLAYS);
        plan.newGames.forEach((game, i) => {
          games.put({ ...game, userId: uid, order: gameOrders[i] });
        });
        bumped.forEach((game) => {
          games.put(game);
        });
        plan.newPlays.forEach((play, i) => {
          plays.put({ ...play, userId: uid, order: playOrders[i] });
        });
      });
      // Reads stay on IndexedDB for this account, so a LocalStorage fallback here would be invisible.
      if (!written) throw new Error(translate('errors.restoreFailed'));
      return;
    }

    const games = this.readCollection(gamesKey(uid)).map((item) => {
      if (!item || typeof item !== 'object') return item;
      const game = item as UserGame;
      const extra = plan.playCountBumps.get(game.id);
      return extra ? { ...game, playCount: (game.playCount || 0) + extra } : item;
    });
    const plays = this.readCollection(playsKey(uid));
    this.lsSet(gamesKey(uid), [...plan.newGames, ...games]);
    this.lsSet(playsKey(uid), [...plan.newPlays, ...plays]);
  }

  /**
   * Collector XP lives in localStorage, not in the game or play stores.
   * A missing or unreadable value is treated as "not migrated yet".
   */
  getCollectorProgress(uid: string): CollectorState | null {
    if (!uid) return null;
    return parseCollectorState(this.lsGet<unknown>(progressKey(uid), null));
  }

  saveCollectorProgress(uid: string, state: CollectorState): void {
    this.lsSet(progressKey(uid), state);
  }

  /** ISO time of the last successful JSON download for this account. Missing or broken values are none. */
  getLastBackupAt(uid: string): string | null {
    if (!uid) return null;
    const value = this.lsGet<unknown>(lastBackupKey(uid), null);
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return null;
    return value;
  }

  setLastBackupAt(uid: string, iso: string): void {
    if (!uid || Number.isNaN(Date.parse(iso))) return;
    this.lsSet(lastBackupKey(uid), iso);
  }

  // --- Export JSON ---
  async exportUserDataJson(uid: string): Promise<string> {
    const games = await this.getUserGames(uid);
    const plays = await this.getUserPlays(uid);
    const session = await this.getActiveSession();
    return JSON.stringify(
      {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        user: session,
        games,
        plays,
        progress: this.getCollectorProgress(uid)
      },
      null,
      2
    );
  }
}

export const storage = new BoardLogStorage();
