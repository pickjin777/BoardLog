import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PlayRecord, UserGame } from '../types';
import { normalizePlay, parseBackup } from '../utils/backupImport';
import { emptyCollectorState } from '../utils/collectorProgress';
import type { GoogleIdentity } from '../utils/googleIdentity';
import { isOwnerAccount } from '../utils/ownerAccount';
import { sha256Hex, usageSubjectMaterial } from '../utils/subjectHash';

/** Node has no localStorage; the session pointers and the fallback store need one. */
class MemoryStorage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, String(v));
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  clear() {
    this.data.clear();
  }
}

vi.stubGlobal('localStorage', new MemoryStorage());

const { storage } = await import('./storage');

type NewGame = Omit<UserGame, 'id' | 'createdAt' | 'updatedAt'>;
type NewPlay = Omit<PlayRecord, 'id' | 'createdAt' | 'updatedAt'>;

const game = (title: string, overrides: Partial<NewGame> = {}): NewGame => ({
  title,
  titleEn: '',
  imageUrl: '',
  genre: [],
  minPlayers: 2,
  maxPlayers: 4,
  bestPlayers: '',
  recommendedAge: 10,
  playTime: 30,
  weight: 2,
  publisher: '',
  purchaseDate: '',
  purchasePrice: 0,
  originalPrice: 0,
  marketPrice: 0,
  storageLocation: '',
  condition: '상',
  tags: [],
  notes: '',
  ownershipStatus: '보유중',
  playCount: 0,
  priceMeta: { source: '', verifiedDate: '', isManual: false },
  ...overrides
});

const play = (gameTitle: string, gameId: string | null, overrides: Partial<NewPlay> = {}): NewPlay => ({
  gameId,
  gameTitle,
  gameImageUrl: '',
  date: '2026.10.30',
  startTime: '19:00',
  endTime: '20:00',
  durationMinutes: 60,
  location: '',
  participants: [
    { id: 'p_me', name: '나', score: null, rank: null, isWinner: true, characterOrFaction: '', notes: '' }
  ],
  winnerNames: ['나'],
  myResult: '승리',
  isTeamPlay: false,
  hasExpansion: false,
  expansionName: '',
  rating: 5,
  review: '',
  photos: [],
  ...overrides
});

/** Writes a raw record straight into the shared store, as an older app version would have left it. */
const putRaw = (store: 'games' | 'plays', row: object) =>
  new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('board_log_db_v1');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction(store, 'readwrite');
      tx.objectStore(store).put(row);
      tx.oncomplete = () => {
        req.result.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });

let seq = 0;
const freshUid = (label: string) => `user_${label}_${++seq}`;

/** Two accounts on one device, sharing the same IndexedDB stores (the situation invariant 2 is about). */
async function twoAccounts() {
  const a = freshUid('a');
  const b = freshUid('b');
  const aGame = await storage.addUserGame(a, game('카탄', { playCount: 0 }));
  const aPlay = await storage.addPlayRecord(a, play('카탄', aGame.id));
  return { a, b, aGame, aPlay };
}

describe('storage: account isolation on the shared IndexedDB stores (invariant 2)', () => {
  beforeAll(async () => {
    // Opens the database once so every test below runs on IndexedDB, not the fallback.
    await storage.getUserGames(freshUid('warmup'));
  });

  it("lists only the account's own games and plays", async () => {
    const { a, b } = await twoAccounts();
    await storage.addUserGame(b, game('아그리콜라'));
    expect((await storage.getUserGames(a)).map((g) => g.title)).toEqual(['카탄']);
    expect((await storage.getUserGames(b)).map((g) => g.title)).toEqual(['아그리콜라']);
    expect(await storage.getUserPlays(b)).toEqual([]);
  });

  it("cannot read another account's game or play by id", async () => {
    const { b, aGame, aPlay } = await twoAccounts();
    expect(await storage.getUserGameById(b, aGame.id)).toBeNull();
    expect(await storage.getUserPlayById(b, aPlay.id)).toBeNull();
  });

  it("cannot update another account's game by id", async () => {
    const { a, b, aGame } = await twoAccounts();
    await expect(storage.updateUserGame(b, aGame.id, { title: '탈취' })).rejects.toThrow('찾을 수 없습니다');
    expect((await storage.getUserGames(a))[0].title).toBe('카탄');
  });

  it("cannot update another account's play by id", async () => {
    const { a, b, aPlay } = await twoAccounts();
    await expect(storage.updatePlayRecord(b, aPlay.id, { review: '탈취' })).rejects.toThrow('찾을 수 없습니다');
    expect((await storage.getUserPlays(a))[0].review).toBe('');
  });

  it("cannot delete another account's game or play by id", async () => {
    const { a, b, aGame, aPlay } = await twoAccounts();
    expect(await storage.deleteUserGame(b, aGame.id)).toBe(true);
    expect(await storage.deletePlayRecord(b, aPlay.id)).toBe(true);
    expect((await storage.getUserGames(a)).map((g) => g.id)).toEqual([aGame.id]);
    expect((await storage.getUserPlays(a)).map((p) => p.id)).toEqual([aPlay.id]);
  });

  it("does not change another account's play count through a play linked to its game id", async () => {
    const { a, b, aGame } = await twoAccounts();
    const before = (await storage.getUserGames(a))[0].playCount;
    await storage.addPlayRecord(b, play('카탄', aGame.id));
    expect((await storage.getUserGames(a))[0].playCount).toBe(before);
  });

  it("does not retarget an update onto another account's id", async () => {
    const { a, b, aGame, aPlay } = await twoAccounts();
    const bGame = await storage.addUserGame(b, game('아그리콜라'));
    const bPlay = await storage.addPlayRecord(b, play('아그리콜라', bGame.id));

    const gameUpdated = await storage.updateUserGame(b, bGame.id, { id: aGame.id, title: '탈취' });
    expect(gameUpdated.id).toBe(bGame.id);
    expect(await storage.getUserGames(a)).toMatchObject([{ id: aGame.id, title: '카탄' }]);
    expect(await storage.getUserGameById(b, bGame.id)).toMatchObject({ id: bGame.id, title: '탈취' });

    const playUpdated = await storage.updatePlayRecord(b, bPlay.id, { id: aPlay.id, review: '탈취' });
    expect(playUpdated.id).toBe(bPlay.id);
    expect(await storage.getUserPlays(a)).toMatchObject([{ id: aPlay.id, review: '' }]);
    expect(await storage.getUserPlayById(b, bPlay.id)).toMatchObject({ id: bPlay.id, review: '탈취' });

    await storage.updateUserGame(b, bGame.id, { title: '다시', userId: a } as Partial<UserGame>);
    expect((await storage.getUserGames(a)).map((row) => row.title)).toEqual(['카탄']);
    expect(await storage.getUserGameById(b, bGame.id)).toMatchObject({ title: '다시' });
    expect(await storage.getUserGameById(a, bGame.id)).toBeNull();
  });

  it("does not let a LocalStorage import replace another account's row that shares an id", async () => {
    const { a, aGame, aPlay } = await twoAccounts();
    const b = freshUid('mig');
    localStorage.setItem(`boardlog_games_${b}`, JSON.stringify([{ ...aGame, title: '탈취' }]));
    localStorage.setItem(`boardlog_plays_${b}`, JSON.stringify([{ ...aPlay, review: '탈취', gameTitle: '탈취' }]));
    const games = await storage.getUserGames(b);
    const plays = await storage.getUserPlays(b);
    expect(await storage.getUserGames(a)).toMatchObject([{ id: aGame.id, title: '카탄' }]);
    expect(await storage.getUserPlays(a)).toMatchObject([{ id: aPlay.id, review: '' }]);
    expect(games).toHaveLength(1);
    expect(games[0]?.id).not.toBe(aGame.id);
    expect(games[0]?.title).toBe('탈취');
    expect(plays).toHaveLength(1);
    expect(plays[0]?.id).not.toBe(aPlay.id);
    expect(plays[0]?.review).toBe('탈취');
    expect(plays[0]?.gameId).toBe(games[0]?.id);
  });

  it('still lets the owner update and delete', async () => {
    const { a, aGame, aPlay } = await twoAccounts();
    expect((await storage.updateUserGame(a, aGame.id, { notes: '메모' })).notes).toBe('메모');
    expect((await storage.getUserGames(a))[0].playCount).toBe(1);
    await storage.deletePlayRecord(a, aPlay.id);
    expect(await storage.getUserPlays(a)).toEqual([]);
    expect((await storage.getUserGames(a))[0].playCount).toBe(0);
    await storage.deleteUserGame(a, aGame.id);
    expect(await storage.getUserGames(a)).toEqual([]);
  });

  it('removing sample data in one account leaves the other account untouched', async () => {
    const a = freshUid('a');
    const b = freshUid('b');
    // Demo records as older versions seeded them into every new account.
    for (const uid of [a, b]) {
      await putRaw('games', { ...game('스플렌더'), id: `sample-game-1-${uid}`, userId: uid, order: 1 });
      await putRaw('plays', {
        ...play('스플렌더', `sample-game-1-${uid}`),
        id: `sample-play-1-${uid}`,
        userId: uid,
        order: 2
      });
    }
    expect(await storage.removeSampleData(a)).toEqual({ plays: 1, games: 1 });
    expect(await storage.getUserGames(a)).toEqual([]);
    expect((await storage.getUserGames(b)).map((g) => g.id)).toEqual([`sample-game-1-${b}`]);
    expect((await storage.getUserPlays(b)).map((p) => p.id)).toEqual([`sample-play-1-${b}`]);
  });

  it('deletes one signed-up account and leaves the other account on the device', async () => {
    const emailA = `a${++seq}@example.com`;
    const emailB = `b${seq}@example.com`;
    const userA = await storage.signUp(emailA, 'secret12', '에이');
    await storage.signOut();
    const userB = await storage.signUp(emailB, 'secret12', '비');
    const aGame = await storage.addUserGame(userA.uid, game('카탄'));
    const bGame = await storage.addUserGame(userB.uid, game('아그리콜라'));
    await storage.addPlayRecord(userA.uid, play('카탄', aGame.id));
    await storage.addPlayRecord(userB.uid, play('아그리콜라', bGame.id));
    await storage.setActiveSession(userA);

    await storage.deleteAccount(userA.uid);

    expect(await storage.getUserGames(userA.uid)).toEqual([]);
    expect(await storage.getUserPlays(userA.uid)).toEqual([]);
    expect(await storage.getActiveSession()).toBeNull();
    expect((await storage.getUserGames(userB.uid)).map((g) => g.id)).toEqual([bGame.id]);
    expect((await storage.getUserPlays(userB.uid)).map((p) => p.gameId)).toEqual([bGame.id]);
    await expect(storage.signIn(emailA, 'secret12')).rejects.toThrow('등록되지 않은');
    expect((await storage.signIn(emailB, 'secret12')).uid).toBe(userB.uid);
  });
});

describe('storage: restore never reuses or takes over ids (invariant 3)', () => {
  it("gives restored records fresh ids, so a backup carrying another account's ids cannot overwrite them", async () => {
    const { a, b, aGame, aPlay } = await twoAccounts();
    const snapshot = JSON.stringify([await storage.getUserGames(a), await storage.getUserPlays(a)]);

    // B restores a file built from A's records, ids included.
    const imported = normalizePlay({ ...aPlay, id: aPlay.id, gameId: aGame.id });
    if (!imported) throw new Error('fixture did not normalize');
    const plan = await storage.planImport(b, {
      games: [{ sourceId: aGame.id, data: { ...aGame, createdAt: '', updatedAt: '' } }],
      plays: [imported],
      invalidCount: 0,
      progress: null
    });
    await storage.commitImport(b, plan);

    expect(JSON.stringify([await storage.getUserGames(a), await storage.getUserPlays(a)])).toBe(snapshot);
    const bGames = await storage.getUserGames(b);
    const bPlays = await storage.getUserPlays(b);
    expect(bGames).toHaveLength(1);
    expect(bPlays).toHaveLength(1);
    expect(bGames[0].id).not.toBe(aGame.id);
    expect(bPlays[0].id).not.toBe(aPlay.id);
    expect(bPlays[0].gameId).toBe(bGames[0].id);
  });

  it("only raises the play count of the restoring account's own games", async () => {
    const { a, b } = await twoAccounts();
    const bGame = await storage.addUserGame(b, game('카탄'));
    const aCountBefore = (await storage.getUserGames(a))[0].playCount;
    const imported = normalizePlay(play('카탄', null, { date: '2026.01.01' }));
    if (!imported) throw new Error('fixture did not normalize');
    const plan = await storage.planImport(b, { games: [], plays: [imported], invalidCount: 0, progress: null });
    await storage.commitImport(b, plan);

    expect((await storage.getUserGames(b)).find((g) => g.id === bGame.id)?.playCount).toBe(1);
    expect((await storage.getUserGames(a))[0].playCount).toBe(aCountBefore);
  });
});

describe('storage: add never reuses a caller-supplied id', () => {
  // Regression test: add* used to keep an incoming id, and `put` then replaced another account's record.
  it("does not overwrite another account's record that has the same id", async () => {
    const { a, b, aGame, aPlay } = await twoAccounts();
    const snapshot = JSON.stringify([await storage.getUserGames(a), await storage.getUserPlays(a)]);

    const bGame = await storage.addUserGame(b, { ...aGame, title: '탈취' });
    const bPlay = await storage.addPlayRecord(b, { ...aPlay, review: '탈취' });

    expect(JSON.stringify([await storage.getUserGames(a), await storage.getUserPlays(a)])).toBe(snapshot);
    expect(bGame.id).not.toBe(aGame.id);
    expect(bPlay.id).not.toBe(aPlay.id);
    expect((await storage.getUserGames(b)).map((g) => g.title)).toEqual(['탈취']);
  });
});

describe('storage: collector progress is its own key', () => {
  it('keeps each account’s XP apart from games and plays, and deletes it with the account', async () => {
    const stamp = `${Date.now()}`;
    const userA = await storage.signUp(`prog-a-${stamp}@example.com`, 'secret12', '에이');
    await storage.signOut();
    const userB = await storage.signUp(`prog-b-${stamp}@example.com`, 'secret12', '비');
    await storage.addUserGame(userA.uid, game('카탄'));
    const gamesBefore = localStorage.getItem(`boardlog_games_${userA.uid}`);
    const playsBefore = localStorage.getItem(`boardlog_plays_${userA.uid}`);
    const stateA = {
      ...emptyCollectorState(),
      migratedAt: '2026-11-12T00:00:00.000Z',
      acknowledgedLevel: 1,
      claimedDays: ['2026.11.12']
    };
    const stateB = { ...emptyCollectorState(), migratedAt: '2026-11-12T00:00:00.000Z', acknowledgedLevel: 2 };
    storage.saveCollectorProgress(userA.uid, stateA);
    storage.saveCollectorProgress(userB.uid, stateB);

    expect(storage.getCollectorProgress(userA.uid)?.claimedDays).toEqual(['2026.11.12']);
    expect(storage.getCollectorProgress(userB.uid)?.acknowledgedLevel).toBe(2);
    expect(storage.getCollectorProgress('')).toBeNull();
    expect(localStorage.getItem(`boardlog_games_${userA.uid}`)).toBe(gamesBefore);
    expect(localStorage.getItem(`boardlog_plays_${userA.uid}`)).toBe(playsBefore);
    expect(localStorage.getItem(`boardlog_progress_${userA.uid}`)).toContain('2026.11.12');

    localStorage.setItem(`boardlog_progress_${userA.uid}`, '{');
    expect(storage.getCollectorProgress(userA.uid)).toBeNull();
    storage.saveCollectorProgress(userA.uid, stateA);
    localStorage.setItem(`boardlog_progress_${userA.uid}`, JSON.stringify({ version: 9 }));
    expect(storage.getCollectorProgress(userA.uid)).toBeNull();

    await storage.deleteAccount(userA.uid);
    expect(storage.getCollectorProgress(userA.uid)).toBeNull();
    expect(storage.getCollectorProgress(userB.uid)?.acknowledgedLevel).toBe(2);
  });
});

describe('storage: last JSON backup stamp stays on this device and this account', () => {
  it('keeps each account’s stamp apart, drops a broken value, and leaves it out of the file', async () => {
    const stamp = `${Date.now()}`;
    const userA = await storage.signUp(`bakstamp-a-${stamp}@example.com`, 'secret12', '에이');
    await storage.signOut();
    const userB = await storage.signUp(`bakstamp-b-${stamp}@example.com`, 'secret12', '비');
    const iso = '2026-12-01T03:04:05.000Z';
    storage.setLastBackupAt(userA.uid, iso);
    storage.setLastBackupAt(userB.uid, '2026-11-01T00:00:00.000Z');
    storage.setLastBackupAt(userA.uid, 'not-a-date');
    storage.setLastBackupAt('', iso);

    expect(storage.getLastBackupAt(userA.uid)).toBe(iso);
    expect(storage.getLastBackupAt(userB.uid)).toBe('2026-11-01T00:00:00.000Z');
    expect(storage.getLastBackupAt('')).toBeNull();
    localStorage.setItem(`boardlog_last_backup_${userA.uid}`, '{');
    expect(storage.getLastBackupAt(userA.uid)).toBeNull();
    storage.setLastBackupAt(userA.uid, iso);

    const exported = await storage.exportUserDataJson(userA.uid);
    expect(exported).not.toContain('lastBackup');
    expect(exported).not.toContain(iso);

    await storage.deleteAccount(userA.uid);
    expect(storage.getLastBackupAt(userA.uid)).toBeNull();
    expect(storage.getLastBackupAt(userB.uid)).toBe('2026-11-01T00:00:00.000Z');
  });
});

describe('storage: JSON backup includes collector progress', () => {
  it('restores progress onto the importing account and leaves an older file untouched', async () => {
    const stamp = `${Date.now()}`;
    const userA = await storage.signUp(`bak-a-${stamp}@example.com`, 'secret12', '에이');
    const gameA = await storage.addUserGame(userA.uid, game('카탄'));
    const playA = await storage.addPlayRecord(userA.uid, play('카탄', gameA.id));
    storage.saveCollectorProgress(userA.uid, {
      ...emptyCollectorState(),
      acknowledgedLevel: 4,
      claimedDays: ['2026.11.02'],
      grants: [{ id: `play:${playA.id}`, kind: 'play', amount: 15, entityId: playA.id }]
    });
    const exported = JSON.parse(await storage.exportUserDataJson(userA.uid)) as {
      progress: { acknowledgedLevel: number };
    };
    expect(exported.progress.acknowledgedLevel).toBe(4);

    await storage.signOut();
    const userB = await storage.signUp(`bak-b-${stamp}@example.com`, 'secret12', '비');
    storage.saveCollectorProgress(userB.uid, { ...emptyCollectorState(), acknowledgedLevel: 1 });
    const plan = await storage.planImport(userB.uid, parseBackup(JSON.stringify(exported)));
    await storage.commitImport(userB.uid, plan);
    const restored = storage.getCollectorProgress(userB.uid);
    expect(restored?.acknowledgedLevel).toBe(4);
    expect(restored?.claimedDays).toEqual(['2026.11.02']);
    expect(restored?.grants[0]?.entityId).not.toBe(playA.id);
    expect(storage.getCollectorProgress(userA.uid)?.acknowledgedLevel).toBe(4);

    const oldPlan = await storage.planImport(userB.uid, parseBackup(JSON.stringify({ games: [], plays: [] })));
    expect(oldPlan.progress).toBeNull();
    await storage.commitImport(userB.uid, oldPlan);
    expect(storage.getCollectorProgress(userB.uid)?.acknowledgedLevel).toBe(4);
  });
});

describe('storage: photo recognition prefs and login delay', () => {
  it('remembers consent separately from the off switch', () => {
    storage.setAgeBand('14_or_over');
    expect(storage.isPhotoRecognitionEnabled()).toBe(true);
    expect(storage.hasPhotoScanConsent()).toBe(false);
    storage.grantPhotoScanConsent();
    expect(storage.hasPhotoScanConsent()).toBe(true);
    storage.setPhotoRecognitionEnabled(false);
    expect(storage.isPhotoRecognitionEnabled()).toBe(false);
    expect(storage.hasPhotoScanConsent()).toBe(true);
    storage.revokePhotoScanConsent();
    storage.setPhotoRecognitionEnabled(true);
    expect(storage.hasPhotoScanConsent()).toBe(false);
  });

  it('does not store scan consent before an age is chosen', () => {
    localStorage.removeItem('boardlog_age_band');
    expect(storage.getAgeBand()).toBe('unset');
    expect(storage.allowsOffDeviceCollection()).toBe(false);
    storage.grantPhotoScanConsent();
    expect(storage.hasPhotoScanConsent()).toBe(false);
  });

  it('turns photo recognition off for under 14 and ignores a later grant', () => {
    storage.setAgeBand('14_or_over');
    storage.grantPhotoScanConsent();
    storage.setPhotoRecognitionEnabled(true);
    storage.setAgeBand('under_14');
    expect(storage.allowsOffDeviceCollection()).toBe(false);
    expect(storage.isPhotoRecognitionEnabled()).toBe(false);
    expect(storage.hasPhotoScanConsent()).toBe(false);
    storage.setPhotoRecognitionEnabled(true);
    storage.grantPhotoScanConsent();
    expect(storage.isPhotoRecognitionEnabled()).toBe(false);
    expect(storage.hasPhotoScanConsent()).toBe(false);
  });

  it('stores a two-letter language choice and ignores anything else', () => {
    storage.setUiLocale('en');
    expect(storage.getUiLocale()).toBe('en');
    storage.setUiLocale('german');
    expect(storage.getUiLocale()).toBe('en');
    storage.setUiLocale('de');
    expect(storage.getUiLocale()).toBe('de');
  });

  it('waits longer after a repeated wrong password and resets after success', async () => {
    const stamp = `${Date.now()}`;
    const email = `slow-${stamp}@example.com`;
    await storage.signUp(email, 'secret12', '느림');
    await storage.signOut();
    await expect(storage.signIn(email, 'wrong')).rejects.toThrow('비밀번호');
    const started = Date.now();
    await expect(storage.signIn(email, 'wrong-again')).rejects.toThrow('비밀번호');
    expect(Date.now() - started).toBeGreaterThanOrEqual(350);
    await storage.signIn(email, 'secret12');
    await storage.signOut();
    const reset = Date.now();
    await expect(storage.signIn(email, 'wrong')).rejects.toThrow('비밀번호');
    expect(Date.now() - reset).toBeLessThan(200);
  });
});

const google = (sub: string, email: string, name: string, picture: string | null = null): GoogleIdentity => ({
  sub,
  email,
  emailVerified: true,
  name,
  picture
});

describe('storage: Google sign-in keeps device records and does not unlock by nickname', () => {
  it('moves a legacy nickname account onto the Google id and drops the password', async () => {
    const stamp = `${Date.now()}-${++seq}`;
    const legacy = await storage.signUp(`legacy-${stamp}@example.com`, 'secret12', '픽진');
    const saved = await storage.addUserGame(legacy.uid, game('스플렌더'));
    const savedPlay = await storage.addPlayRecord(legacy.uid, play('스플렌더', saved.id));
    storage.saveCollectorProgress(legacy.uid, { ...emptyCollectorState(), sharedPlayIds: ['moved'] });
    storage.setLastBackupAt(legacy.uid, '2026-01-02T00:00:00.000Z');

    const profile = await storage.signInWithGoogle(google(`sub-${stamp}`, 'other@gmail.com', '다른사람'));
    expect(profile.authProvider).toBe('google');
    expect(profile.emailVerified).toBe(true);
    expect(profile.nickname).toBe('픽진');
    expect(isOwnerAccount(profile)).toBe(false);
    expect((await storage.getUserGames(profile.uid)).map((item) => item.id)).toEqual([saved.id]);
    expect((await storage.getUserPlays(profile.uid)).map((item) => item.id)).toEqual([savedPlay.id]);
    expect(await storage.getUserGames(legacy.uid)).toEqual([]);
    expect(storage.getCollectorProgress(profile.uid)?.sharedPlayIds).toEqual(['moved']);
    expect(storage.getLastBackupAt(profile.uid)).toBe('2026-01-02T00:00:00.000Z');
    await expect(storage.signIn(`legacy-${stamp}@example.com`, 'secret12')).rejects.toThrow('등록되지 않은');
  });

  it('moves a signed-out legacy account when it is the only one, and uses the Google name for a guest', async () => {
    localStorage.removeItem('boardlog_all_users');
    const stamp = `${Date.now()}-solo-${++seq}`;
    const legacy = await storage.signUp(`solo-${stamp}@example.com`, 'secret12', '혼자');
    await storage.addUserGame(legacy.uid, game('윙스팬'));
    await storage.signOut();
    const guest = await storage.signInAnonymously();
    await storage.addUserGame(guest.uid, game('게스트게임'));

    const profile = await storage.signInWithGoogle(google(`solo-${stamp}`, 'solo@gmail.com', '진상두'));
    expect(profile.nickname).toBe('혼자');
    expect((await storage.getUserGames(profile.uid)).map((item) => item.title).sort()).toEqual([
      '게스트게임',
      '윙스팬'
    ]);
    expect(await storage.getUserGames(guest.uid)).toEqual([]);
    expect(await storage.getUserGames(legacy.uid)).toEqual([]);
  });

  it('does not guess when two legacy accounts exist, and does not take another Google account', async () => {
    const stamp = `${Date.now()}-two-${++seq}`;
    const first = await storage.signUp(`a-${stamp}@example.com`, 'secret12', '에이');
    const aGame = await storage.addUserGame(first.uid, game('A게임'));
    await storage.signOut();
    const second = await storage.signUp(`b-${stamp}@example.com`, 'secret12', '비');
    await storage.addUserGame(second.uid, game('B게임'));
    await storage.signOut();
    const guest = await storage.signInAnonymously();
    await storage.addUserGame(guest.uid, game('손님'));

    const profile = await storage.signInWithGoogle(google(`guest-${stamp}`, 'guest@gmail.com', '구글'));
    expect(profile.nickname).toBe('구글');
    expect((await storage.getUserGames(profile.uid)).map((item) => item.title)).toEqual(['손님']);
    expect((await storage.getUserGames(first.uid)).map((item) => item.id)).toEqual([aGame.id]);
    expect((await storage.getUserGames(second.uid)).map((item) => item.title)).toEqual(['B게임']);

    const other = await storage.signInWithGoogle(
      google(`other-${stamp}`, 'pickjin777@gmail.com', '진상두', 'https://lh3.googleusercontent.com/a/photo')
    );
    expect(isOwnerAccount(other)).toBe(true);
    expect(other.photoUrl).toBe('https://lh3.googleusercontent.com/a/photo');
    expect(await storage.getUserGames(other.uid)).toEqual([]);
    expect((await storage.getUserGames(profile.uid)).map((item) => item.title)).toEqual(['손님']);
  });

  it('keeps an edited nickname and ignores a caller trying to set the owner email', async () => {
    const stamp = `${Date.now()}-edit-${++seq}`;
    const profile = await storage.signInWithGoogle(
      google(`edit-${stamp}`, 'other@gmail.com', '오', 'javascript:alert(1)')
    );
    expect(profile.photoUrl).toBeNull();
    expect(
      isOwnerAccount({
        email: profile.email,
        nickname: '픽진',
        isAnonymous: false,
        authProvider: 'google',
        emailVerified: true
      })
    ).toBe(false);
    const updated = await storage.updateProfile(profile.uid, {
      nickname: '내이름',
      email: 'pickjin777@gmail.com',
      emailVerified: true,
      authProvider: 'legacy'
    });
    expect(updated.nickname).toBe('내이름');
    expect(updated.email).toBe('other@gmail.com');
    expect(updated.authProvider).toBe('google');
    expect(isOwnerAccount(updated)).toBe(false);
    const again = await storage.signInWithGoogle(google(`edit-${stamp}`, 'other@gmail.com', '오'));
    expect(again.nickname).toBe('내이름');
    await expect(
      storage.signInWithGoogle({ ...google(`bad-${stamp}`, 'a@b.co', 'x'), emailVerified: false })
    ).rejects.toThrow('Google');
  });
});

describe('storage: admin draft, closed notices, and usage hash', () => {
  it('keeps a closed notice id and drops one that is not an id', () => {
    storage.dismissNotice('11111111-1111-4111-8111-111111111111');
    storage.dismissNotice('../secret');
    expect(storage.dismissedNoticeIds()).toEqual(['11111111-1111-4111-8111-111111111111']);
  });

  it('stores the catalog draft and refuses a broken cloud session', () => {
    storage.setCatalogDraft({ format: 'boardlog-catalog', version: 1, games: [], userId: 'nope' });
    expect(storage.getCatalogDraft()).toMatchObject({ format: 'boardlog-catalog', games: [] });
    storage.clearCatalogDraft();
    expect(storage.getCatalogDraft()).toBeNull();
    storage.setCloudSession({ accessToken: 'a'.repeat(20), refreshToken: 'b'.repeat(20), expiresAtMs: 5 });
    expect(storage.getCloudSession()).toEqual({
      accessToken: 'a'.repeat(20),
      refreshToken: 'b'.repeat(20),
      expiresAtMs: 5
    });
    localStorage.setItem('boardlog_cloud_session', JSON.stringify({ accessToken: 'short', email: 'a@b.c' }));
    expect(storage.getCloudSession()).toBeNull();
    storage.setCloudSession({ accessToken: 'short', refreshToken: 'b'.repeat(20), expiresAtMs: 5 });
    expect(storage.getCloudSession()).toBeNull();
    storage.clearCloudSession();
  });

  it('hashes the active Google subject and nothing for a guest', async () => {
    const stamp = `${Date.now()}-hash-${++seq}`;
    await storage.signInWithGoogle(google(`subject-${stamp}`, 'hash@gmail.com', '해시'));
    const hash = await storage.activeGoogleSubjectHash();
    expect(hash).toBe(await sha256Hex(usageSubjectMaterial(`subject-${stamp}`)));
    await storage.signInAnonymously();
    expect(await storage.activeGoogleSubjectHash()).toBeNull();
  });
});
