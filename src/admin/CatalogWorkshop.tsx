import { useEffect, useMemo, useState } from 'react';
import { SEED_GAMES } from '../data/seedGames';
import { storage } from '../services/storage';
import { seedMatchesQuery } from '../utils/titleMatch';
import {
  blankCatalogEntry,
  catalogIssues,
  CATALOG_FORMAT,
  CATALOG_VERSION,
  entryFromSeed,
  newCatalogId,
  readCatalogFile,
  seedLabelsFromGames,
  type CatalogEntry,
  type ImageLicense,
  type TitleMode
} from '../utils/catalogDraft';
import { CoverAttribution } from '../components/CoverAttribution';
import { CoverImage } from '../components/CoverPlaceholder';
import { adminHelp, adminInput, adminLabel, adminPaper } from './adminUi';

const LICENSES: Array<{ value: ImageLicense | ''; label: string }> = [
  { value: '', label: '없음' },
  { value: 'CC0', label: 'CC0' },
  { value: 'CC-BY', label: 'CC BY' },
  { value: 'CC-BY-SA', label: 'CC BY-SA' },
  { value: 'PD', label: '퍼블릭 도메인' }
];

function lines(value: string): string[] {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function countOrNull(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function CatalogWorkshop({
  server,
  onPublish
}: {
  server: boolean;
  onPublish: (entries: CatalogEntry[]) => Promise<boolean>;
}) {
  const seedLabels = useMemo(() => seedLabelsFromGames(SEED_GAMES), []);
  const [games, setGames] = useState<CatalogEntry[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    const read = readCatalogFile(storage.getCatalogDraft(), seedLabels);
    const next = read.ok ? read.file.games : [];
    setGames(next);
    setSelectedId(next[0]?.id ?? null);
  }, [seedLabels]);

  useEffect(() => {
    if (!games) return;
    storage.setCatalogDraft({ format: CATALOG_FORMAT, version: CATALOG_VERSION, games });
  }, [games]);

  const issues = useMemo(
    () => (games ? catalogIssues({ format: CATALOG_FORMAT, version: CATALOG_VERSION, games }, seedLabels) : []),
    [games, seedLabels]
  );
  const selected = games?.find((entry) => entry.id === selectedId) ?? null;
  const hits = query.trim() ? SEED_GAMES.filter((game) => seedMatchesQuery(game, query)).slice(0, 8) : [];

  const update = (patch: Partial<CatalogEntry>) => {
    if (!selected) return;
    setGames((prev) => (prev ?? []).map((entry) => (entry.id === selected.id ? { ...entry, ...patch } : entry)));
  };

  const addBlank = (mode: TitleMode) => {
    const entry = blankCatalogEntry(newCatalogId(), mode);
    setGames((prev) => [...(prev ?? []), entry]);
    setSelectedId(entry.id);
  };

  const adopt = (seedId: string) => {
    const existing = games?.find((entry) => entry.id === seedId);
    if (existing) {
      setSelectedId(existing.id);
      return;
    }
    const seed = SEED_GAMES.find((game) => game.id === seedId);
    if (!seed) return;
    const entry = entryFromSeed(seed);
    setGames((prev) => [...(prev ?? []), entry]);
    setSelectedId(entry.id);
    setQuery('');
  };

  const exportFile = () => {
    if (!games || issues.length > 0) return;
    const blob = new Blob([JSON.stringify({ format: CATALOG_FORMAT, version: CATALOG_VERSION, games }, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'catalogOverlay.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_000_000) {
      setNote('파일이 너무 큽니다.');
      return;
    }
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      setNote('파일을 읽지 못했습니다.');
      return;
    }
    const read = readCatalogFile(json, seedLabels);
    if (!read.ok) {
      setNote(read.reason === 'over-limit' ? '항목이 너무 많습니다.' : '파일 형식이 아닙니다.');
      return;
    }
    setGames(read.file.games);
    setSelectedId(read.file.games[0]?.id ?? null);
    setNote(read.issues.length > 0 ? '가져왔지만 고칠 항목이 있습니다.' : '가져왔습니다.');
  };

  if (!games) return <p className="text-sm text-[#E4D3B4]">불러오는 중</p>;

  return (
    <div id="admin-catalog" className="space-y-4">
      <div className={adminPaper}>
        <h2 className="text-base font-semibold">카탈로그 덧붙임</h2>
        <p className={`mt-2 ${adminHelp}`}>
          제목은 짧은 통칭입니다. 긴 이름은 별칭에 둡니다. 한국어판 이름이 없으면 영문명을 쓰고, 한글 이름을 만들지
          않습니다. 이미지는 Wikimedia Commons의 CC 또는 퍼블릭 도메인만 쓰고, 출처와 라이선스를 같이 적습니다.
        </p>
        <p className={`mt-2 ${adminHelp}`}>
          확인한 초안은 catalogOverlay.json으로 내보내 src/data/catalogOverlay.json에 넣습니다. 서버가 없으면 그 파일이
          앱에 반영되는 경로입니다.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button id="admin-add" type="button" className="btn-gold px-3 text-sm" onClick={() => addBlank('en')}>
            게임 추가
          </button>
          <button
            id="admin-export"
            type="button"
            className="btn-cream px-3 text-sm"
            disabled={issues.length > 0}
            onClick={exportFile}
          >
            JSON 내보내기
          </button>
          <label className="btn-cream inline-flex min-h-12 cursor-pointer items-center px-3 text-sm">
            JSON 가져오기
            <input
              id="admin-import"
              className="sr-only"
              type="file"
              accept="application/json,.json"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void importFile(file);
              }}
            />
          </label>
          {server ? (
            <button
              id="admin-publish"
              type="button"
              className="btn-gold px-3 text-sm"
              disabled={publishing || issues.length > 0}
              onClick={() => {
                setPublishing(true);
                void onPublish(games).then((ok) => {
                  setPublishing(false);
                  setNote(ok ? '서버에 반영했습니다.' : '서버에 반영하지 못했습니다.');
                });
              }}
            >
              {publishing ? '반영하는 중' : '서버에 반영'}
            </button>
          ) : null}
        </div>
        {note ? <p className="mt-3 text-sm">{note}</p> : null}
        {issues.length > 0 ? (
          <ul id="admin-issues" className="mt-3 list-disc space-y-1 pl-5 text-sm">
            {issues.slice(0, 8).map((item) => (
              <li key={`${item.entryId}-${item.field}-${item.message}`}>{item.message}</li>
            ))}
          </ul>
        ) : (
          <p id="admin-issues" className="mt-3 text-sm">
            검사에 걸린 항목이 없습니다.
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className={adminPaper}>
          <label className={adminLabel} htmlFor="admin-seed-search">
            시드에서 고치기
          </label>
          <input
            id="admin-seed-search"
            className={adminInput}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="이름"
          />
          <ul className="mt-3 space-y-2">
            {hits.map((game) => (
              <li key={game.id}>
                <button type="button" className="btn-cream w-full px-3 text-sm" onClick={() => adopt(game.id)}>
                  {game.title}
                </button>
              </li>
            ))}
            {games.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="btn-cream w-full px-3 text-left text-sm"
                  aria-pressed={entry.id === selectedId}
                  onClick={() => setSelectedId(entry.id)}
                >
                  {entry.title || '제목 없음'}
                  {entry.hidden ? ' · 숨김' : ''}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {selected ? (
          <form
            id="admin-catalog-form"
            className={`${adminPaper} space-y-3`}
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="flex flex-wrap gap-2">
              <button
                id="admin-mode-ko"
                type="button"
                className="btn-cream px-3 text-sm"
                aria-pressed={selected.titleMode === 'ko'}
                onClick={() => update({ titleMode: 'ko' })}
              >
                한국어판 이름
              </button>
              <button
                id="admin-mode-en"
                type="button"
                className="btn-cream px-3 text-sm"
                aria-pressed={selected.titleMode === 'en'}
                onClick={() => update({ titleMode: 'en', title: selected.titleEn })}
              >
                영문명만
              </button>
              <button
                type="button"
                className="btn-cream px-3 text-sm"
                aria-pressed={selected.hidden}
                onClick={() => update({ hidden: !selected.hidden })}
              >
                {selected.hidden ? '숨김' : '보임'}
              </button>
            </div>
            <p id="admin-title-help" className={adminHelp}>
              {selected.titleMode === 'en'
                ? '한국어판 이름이 확인되지 않으면 제목은 영문명과 같아야 합니다. 한국어 이름을 만들지 마세요.'
                : '확인된 한국어판 이름만 제목으로 둡니다. 긴 이름은 별칭입니다.'}
            </p>
            <label className={adminLabel} htmlFor="admin-title">
              제목
            </label>
            <input
              id="admin-title"
              className={adminInput}
              value={selected.title}
              onChange={(event) => update({ title: event.target.value })}
            />
            <label className={adminLabel} htmlFor="admin-title-en">
              영문명
            </label>
            <input
              id="admin-title-en"
              className={adminInput}
              value={selected.titleEn}
              onChange={(event) =>
                update(
                  selected.titleMode === 'en'
                    ? { titleEn: event.target.value, title: event.target.value }
                    : { titleEn: event.target.value }
                )
              }
            />
            <label className={adminLabel} htmlFor="admin-aliases">
              별칭
            </label>
            <textarea
              id="admin-aliases"
              className={`${adminInput} min-h-24 py-2`}
              value={selected.aliases.join('\n')}
              onChange={(event) => update({ aliases: lines(event.target.value) })}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={adminLabel} htmlFor="admin-min-players">
                  최소 인원
                </label>
                <input
                  id="admin-min-players"
                  className={adminInput}
                  inputMode="numeric"
                  value={selected.minPlayers ?? ''}
                  onChange={(event) => update({ minPlayers: countOrNull(event.target.value) })}
                />
              </div>
              <div>
                <label className={adminLabel} htmlFor="admin-max-players">
                  최대 인원
                </label>
                <input
                  id="admin-max-players"
                  className={adminInput}
                  inputMode="numeric"
                  value={selected.maxPlayers ?? ''}
                  onChange={(event) => update({ maxPlayers: countOrNull(event.target.value) })}
                />
              </div>
              <div>
                <label className={adminLabel} htmlFor="admin-play-time">
                  시간(분)
                </label>
                <input
                  id="admin-play-time"
                  className={adminInput}
                  inputMode="numeric"
                  value={selected.playTime ?? ''}
                  onChange={(event) => update({ playTime: countOrNull(event.target.value) })}
                />
              </div>
              <div>
                <label className={adminLabel} htmlFor="admin-weight">
                  난이도
                </label>
                <input
                  id="admin-weight"
                  className={adminInput}
                  inputMode="decimal"
                  value={selected.weight ?? ''}
                  onChange={(event) => update({ weight: countOrNull(event.target.value) })}
                />
              </div>
            </div>
            <label className={adminLabel} htmlFor="admin-tags">
              태그
            </label>
            <input
              id="admin-tags"
              className={adminInput}
              value={selected.tags.join(', ')}
              onChange={(event) => update({ tags: lines(event.target.value.replace(/,/g, '\n')) })}
            />
            <h3 className="pt-2 text-sm font-semibold">이미지</h3>
            <label className={adminLabel} htmlFor="admin-image-url">
              주소
            </label>
            <input
              id="admin-image-url"
              className={adminInput}
              value={selected.imageUrl}
              onChange={(event) => update({ imageUrl: event.target.value })}
            />
            <label className={adminLabel} htmlFor="admin-image-source">
              출처
            </label>
            <input
              id="admin-image-source"
              className={adminInput}
              value={selected.imageSource}
              onChange={(event) => update({ imageSource: event.target.value })}
            />
            <label className={adminLabel} htmlFor="admin-image-license">
              라이선스
            </label>
            <select
              id="admin-image-license"
              className={adminInput}
              value={selected.imageLicense}
              onChange={(event) => update({ imageLicense: event.target.value as ImageLicense | '' })}
            >
              {LICENSES.map((item) => (
                <option key={item.label} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <label className={adminLabel} htmlFor="admin-image-credit">
              만든 이
            </label>
            <input
              id="admin-image-credit"
              className={adminInput}
              value={selected.imageCredit}
              onChange={(event) => update({ imageCredit: event.target.value })}
            />
            {selected.imageUrl ? (
              <div className="flex items-start gap-3 pt-1">
                <CoverImage
                  title={selected.title || selected.titleEn || '표지'}
                  imageUrl={selected.imageUrl}
                  className="h-24 w-24 shrink-0 rounded-xl border border-[#C6A36A] object-cover"
                />
                <CoverAttribution
                  credit={selected.imageCredit}
                  license={selected.imageLicense}
                  source={selected.imageSource}
                />
              </div>
            ) : null}
            <button
              type="button"
              className="btn-quiet px-3 text-sm"
              onClick={() => {
                setGames((prev) => (prev ?? []).filter((entry) => entry.id !== selected.id));
                setSelectedId(games.find((entry) => entry.id !== selected.id)?.id ?? null);
              }}
            >
              이 항목 빼기
            </button>
          </form>
        ) : (
          <div className={adminPaper}>
            <p className={adminHelp}>덧붙임이 없습니다. 게임을 추가하거나 시드에서 고르세요.</p>
          </div>
        )}
      </div>
    </div>
  );
}
