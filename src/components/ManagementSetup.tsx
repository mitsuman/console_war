import { useRef, type CSSProperties } from 'react';
import { COMPANY_SEEDS, GENRES } from '../sim/data';
import { MANAGEMENT_DIFFICULTY_MODIFIERS } from '../sim/engine';
import type { ManagementDifficulty } from '../sim/types';
import {
  MANAGEMENT_COMPANIES,
  MANAGEMENT_DIFFICULTY_LABELS,
  MANAGEMENT_ROOM_MODES,
  MANAGEMENT_SAVE_SLOT_COUNT,
  getManagementCompanyInfo,
  savedGameDate,
  savedRoomDate,
  type ManagementSaveSlot,
  type SavedRoomGame,
} from '../lib/management';
import { formatOku } from '../lib/format';
import { END_LABEL, ERA_LABEL, SIMULATION_MONTHS, START_LABEL } from '../sim/time';
import { CheckIcon, StepIcon } from './Icons';

interface ManagementSetupProps {
  seedText: string;
  selectedCompanyId: string;
  difficulty: ManagementDifficulty;
  savedSlots: ManagementSaveSlot[];
  savedRoom: SavedRoomGame | null;
  hasObsoleteSaves: boolean;
  activeSlot: number;
  onSeedTextChange: (value: string) => void;
  onSelectCompany: (companyId: string) => void;
  onDifficultyChange: (difficulty: ManagementDifficulty) => void;
  onSelectSlot: (slot: number) => void;
  onStart: () => void;
  onResumeSlot: (slot: number) => void;
  onDeleteSlot: (slot: number) => void;
  onOpenRoomSetup: () => void;
  onResumeRoom: () => void;
  onDeleteRoom: () => void;
  onImportRoomFile: (file: File) => void;
  onRandomSeed: () => void;
  onBackToWatch: () => void;
}

function seedFor(companyId: string) {
  return COMPANY_SEEDS.find((seed) => seed.id === companyId);
}

export function ManagementSetup({
  seedText,
  selectedCompanyId,
  difficulty,
  savedSlots,
  savedRoom,
  hasObsoleteSaves,
  activeSlot,
  onSeedTextChange,
  onSelectCompany,
  onDifficultyChange,
  onSelectSlot,
  onStart,
  onResumeSlot,
  onDeleteSlot,
  onOpenRoomSetup,
  onResumeRoom,
  onDeleteRoom,
  onImportRoomFile,
  onRandomSeed,
  onBackToWatch,
}: ManagementSetupProps) {
  const roomFileInputRef = useRef<HTMLInputElement>(null);
  const selectedInfo = getManagementCompanyInfo(selectedCompanyId);
  const difficultyModifier = MANAGEMENT_DIFFICULTY_MODIFIERS[difficulty];
  const difficultyOptions: Array<{ value: ManagementDifficulty; label: string; note: string }> = [
    {
      value: 'easy',
      label: '容易',
      note: '開始資金 +25% / 借入枠 +20% / 販管費 −10%',
    },
    { value: 'normal', label: '標準', note: '標準バランス。' },
    {
      value: 'hard',
      label: '厳しい',
      note: '開始資金 −18% / 借入枠 −15% / 販管費 +10%',
    },
  ];
  const selectedDifficulty = difficultyOptions.find((option) => option.value === difficulty)!;
  const activeSave = savedSlots.find((entry) => entry.slot === activeSlot)?.save ?? null;

  return (
    <div className="setup-screen">
      <header className="setup-top">
        <div className="setup-brand">
          <span className="disc-logo" aria-hidden="true" />
          <div>
            <div className="brand-title">
              ディスクウォーズ <span>199X</span>
            </div>
            <div className="brand-sub">MANAGEMENT MODE / 経営モード</div>
          </div>
        </div>
        <button type="button" className="button button--ghost" onClick={onBackToWatch}>
          観戦モードに戻る
        </button>
      </header>

      <main className="setup-main">
        <section className="setup-hero">
          <div className="setup-hero__copy">
            <div className="eyebrow">RUN THE COMPANY / {ERA_LABEL}</div>
            <h1>
              ソフト会社から、
              <br />
              <span>ハードメーカーへ。</span>
            </h1>
            <p>
              あなたはゲームソフト会社の社長。作品を企画し、ヒットを生み、資金を貯める。
              ハード開発ラインを開設すれば、自社ハードの開発に踏み切れる。
            </p>
            <ul className="setup-rules">
              <li>{START_LABEL}〜{END_LABEL}、全{SIMULATION_MONTHS}か月を1か月ずつ進める。</li>
              <li>毎月の行動は3つまで。開発は自動で進み、翌月に結果が出る。</li>
              <li>世界11市場。日本・北米・西欧州にソフト会社10社ずつとハードメーカー、ほかの8地域に小規模ソフト会社。起業しやすさは市場規模と業界全体の損益で変わる。</li>
              <li>開発当初は誰も海外展開をしていない。海外市場は貿易政策で自分から開く。</li>
              <li>最後に企業価値で順位が決まる。世界11市場すべてに進出し、企業価値1位で世界制覇。倒産すれば、そこで終わり。</li>
              <li>1〜5キーで経営画面を切り替えられる。</li>
              <li>銀行から借入・返済もできる。企業価値が負の間は新規借入不可。月末に現金が0以下なら即倒産する。</li>
            </ul>
          </div>
          <div className="setup-hero__disc" aria-hidden="true" />
        </section>

        {hasObsoleteSaves ? (
          <div className="setup-legacy-warning" role="status">
            <strong>以前の8年間版のセーブは読み込めません</strong>
            <span>
              この25年間版（1986—2010）はキャンペーンが異なるため、旧セーブとは互換性がない。
              新しいスロットで開始してほしい。古いデータはブラウザの保存領域に残しているが、上書きされることがある。
            </span>
          </div>
        ) : null}

        {savedSlots.length > 0 ? (
          <section className="management-saves" aria-label="保存データ">
            <div className="management-saves__head">
              <div>
                <div className="eyebrow">SAVED SESSIONS</div>
                <h2>続きから経営する。</h2>
              </div>
              <p>ソロ経営は3スロットまで。別スロットで新規開始もできる。</p>
            </div>
            <div className="management-saves__list">
              {savedSlots.map(({ slot, save }) => (
                <article className="management-save" key={slot}>
                  <div className="management-save__body">
                    <span className="management-save__slot">SLOT {slot}</span>
                    <h3>{getManagementCompanyInfo(save.companyId)?.name ?? save.companyId}</h3>
                    <p>
                      {savedGameDate(save)} 時点 / 観測シード {save.seed} / 難易度{' '}
                      {MANAGEMENT_DIFFICULTY_LABELS[save.difficulty]}
                      {save.queued.length > 0 ? ` / 翌月の計画 ${save.queued.length}件` : ''}
                    </p>
                  </div>
                  <div className="management-save__actions">
                    <button
                      type="button"
                      className="button button--gold management-save__resume"
                      onClick={() => onResumeSlot(slot)}
                    >
                      <StepIcon />
                      <span>続きから</span>
                    </button>
                    <button
                      type="button"
                      className="button button--ghost-dark"
                      onClick={() => onDeleteSlot(slot)}
                      aria-label={`SLOT ${slot}のセーブを削除`}
                    >
                      削除
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {savedRoom ? (
          <section className="management-saves management-saves--room" aria-label="ルーム経営の続き">
            <div className="management-saves__head">
              <div>
                <div className="eyebrow">ROOM SESSION</div>
                <h2>ルーム経営の続き。</h2>
              </div>
              <p>
                {MANAGEMENT_ROOM_MODES[savedRoom.roomMode]}の進行状況が保存されている。
              </p>
            </div>
            <div className="management-saves__list">
              <article className="management-save">
                <div className="management-save__body">
                  <span className="management-save__slot">
                    ROOM / {MANAGEMENT_ROOM_MODES[savedRoom.roomMode]} / 社長{savedRoom.companyIds.length}人
                  </span>
                  <h3>
                    {savedRoom.companyIds
                      .map((id) => getManagementCompanyInfo(id)?.name ?? id)
                      .join(' / ')}
                  </h3>
                  <p>
                    {savedRoomDate(savedRoom)} 時点 / 観測シード {savedRoom.seed} / 難易度{' '}
                    {MANAGEMENT_DIFFICULTY_LABELS[savedRoom.difficulty]} / 社長
                    {savedRoom.seatIndex + 1}の番
                  </p>
                </div>
                <div className="management-save__actions">
                  <button
                    type="button"
                    className="button button--gold management-save__resume"
                    onClick={onResumeRoom}
                  >
                    <StepIcon />
                    <span>続きから</span>
                  </button>
                  <button
                    type="button"
                    className="button button--ghost-dark"
                    onClick={onDeleteRoom}
                    aria-label="ホットシートルームのセーブを削除"
                  >
                    削除
                  </button>
                </div>
              </article>
            </div>
          </section>
        ) : null}

        <section className="setup-section" aria-labelledby="setup-company-title">
          <div className="setup-section__head">
            <div>
              <div className="eyebrow">STARTING COMPANY</div>
              <h2 id="setup-company-title">どの会社を継ぐか。</h2>
            </div>
            <p>選べるのは、ソフト会社4社。本拠地・資金・開発力・販売網がそれぞれ違う。日本・北米・西欧州には10社ずつのソフト会社とハードメーカー、ほかの8地域には小規模ソフト会社がおり、その中の1社を率いる。</p>
          </div>

          <div className="setup-company-grid">
            {MANAGEMENT_COMPANIES.map((company) => {
              const seed = seedFor(company.id);
              const selected = company.id === selectedCompanyId;
              if (!seed) return null;
              const topGenres = Object.entries(seed.genreAffinity)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 2)
                .map(([genre]) => GENRES[genre as keyof typeof GENRES].name);
              return (
                <button
                  key={company.id}
                  type="button"
                  className={`setup-company ${selected ? 'is-selected' : ''}`}
                  style={{ '--company-color': company.color } as CSSProperties}
                  aria-pressed={selected}
                  onClick={() => onSelectCompany(company.id)}
                >
                  <div className="setup-company__top">
                    <span className="setup-company__mark" aria-hidden="true" />
                    <span className={`difficulty difficulty--${company.difficultyTone}`}>
                      {company.difficulty}
                    </span>
                    {selected ? (
                      <span className="setup-company__check" aria-hidden="true">
                        <CheckIcon />
                      </span>
                    ) : null}
                  </div>
                  <h3>{company.name}</h3>
                  <p className="setup-company__outline">{company.outline}</p>
                  <div className="setup-company__stats">
                    <div>
                      <span>本拠地</span>
                      <strong>{company.homeName}</strong>
                    </div>
                    <div>
                      <span>初期資金</span>
                      <strong>{formatOku(seed.cash * difficultyModifier.cash, 0)}</strong>
                    </div>
                    <div>
                      <span>開発力</span>
                      <strong>{seed.softwareStrength}</strong>
                    </div>
                    <div>
                      <span>開発ライン</span>
                      <strong>{seed.devSlots}</strong>
                    </div>
                  </div>
                  <div className="setup-company__foot">
                    <span>得意分野</span>
                    <strong>{topGenres.join(' / ')}</strong>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="setup-start-panel" aria-label="経営を始める">
          <div>
            <div className="setup-start-panel__label">観測シード</div>
            <div className="setup-seed-row">
              <input
                type="number"
                min={0}
                max={4294967295}
                step={1}
                inputMode="numeric"
                value={seedText}
                onChange={(event) => onSeedTextChange(event.target.value)}
                aria-label="観測シード"
              />
              <button type="button" className="button button--ghost-dark" onClick={onRandomSeed}>
                別のシード
              </button>
            </div>
            <p>同じシードを選ぶと、ライバル会社の動きと市場の流れも同じになる。</p>
            <div className="setup-difficulty">
              <div className="setup-start-panel__label">経営難易度</div>
              <div className="setup-difficulty__options" role="group" aria-label="経営難易度">
                {difficultyOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`setup-difficulty__button ${difficulty === option.value ? 'is-selected' : ''}`}
                    aria-pressed={difficulty === option.value}
                    onClick={() => onDifficultyChange(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p>{selectedDifficulty.note}</p>
            </div>
            <div className="setup-slot">
              <div className="setup-start-panel__label">セーブスロット</div>
              <div className="setup-slot__options" role="group" aria-label="セーブスロット">
                {Array.from({ length: MANAGEMENT_SAVE_SLOT_COUNT }, (_, index) => {
                  const slot = index + 1;
                  const occupied = savedSlots.some((entry) => entry.slot === slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      className={`setup-slot__button ${activeSlot === slot ? 'is-selected' : ''}`}
                      aria-pressed={activeSlot === slot}
                      onClick={() => onSelectSlot(slot)}
                    >
                      <strong>SLOT {slot}</strong>
                      <small>{occupied ? '上書き' : '空き'}</small>
                    </button>
                  );
                })}
              </div>
              {activeSave ? (
                <p className="setup-start-panel__overwrite">
                  このスロットには{' '}
                  {getManagementCompanyInfo(activeSave.companyId)?.name ?? activeSave.companyId} の{' '}
                  {savedGameDate(activeSave)} 時点のセーブがある。新しく始めると上書きされる。
                </p>
              ) : (
                <p>空きスロット。ここに自動保存される。</p>
              )}
            </div>
          </div>
          <div className="setup-start-panel__action">
            <div className="setup-start-panel__picked">
              <span>社長に就任する会社</span>
              <strong>{selectedInfo?.name ?? '未選択'}</strong>
            </div>
            <button
              type="button"
              className="button button--primary setup-start-button"
              onClick={onStart}
              disabled={!selectedInfo}
            >
              <StepIcon />
              <span>{activeSave ? 'このスロットに上書きして始める' : 'この会社で経営を始める'}</span>
            </button>
          </div>
        </section>

        <section className="setup-room-strip" aria-labelledby="setup-room-title">
          <div>
            <div className="eyebrow">PLAY WITH FRIENDS</div>
            <h2 id="setup-room-title">みんなで経営する。</h2>
            <p>
              2〜4人の社長で1つのルームを運営する。ホットシートは1台の画面で社長を切り替え、
              非同期リレーはルームファイルを次の社長へ渡す。どちらもサーバー不要。
              観測シードと経営難易度は、上の設定を使う。
            </p>
          </div>
          <div className="setup-room-strip__actions">
            <button type="button" className="button button--gold" onClick={onOpenRoomSetup}>
              ルームを開く
            </button>
            <button
              type="button"
              className="button button--ghost-dark"
              onClick={() => roomFileInputRef.current?.click()}
            >
              ルームファイルを開く
            </button>
            <input
              ref={roomFileInputRef}
              className="setup-hidden-file"
              type="file"
              accept=".json,application/json"
              aria-label="ルームファイルを開く"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImportRoomFile(file);
                event.target.value = '';
              }}
            />
          </div>
        </section>

        <footer className="setup-note">
          <span>本作はフィクションです。実在の企業・製品とは関係ありません。</span>
          <span>観測シードで、同じ業界を何度でも。</span>
        </footer>
      </main>
    </div>
  );
}
