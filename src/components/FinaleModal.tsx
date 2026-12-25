import type { CSSProperties } from 'react';
import { MARKETS } from '../sim/data';
import type { CompanyKind, History, MonthSnapshot } from '../sim/types';
import { ERA_LABEL, SIMULATION_YEARS, dateLabel, yearOf } from '../sim/time';
import type { Retrospective } from '../lib/retrospective';
import { formatOku, formatUnits } from '../lib/format';
import { ModalShell } from './ModalShell';
import { YearChapters } from './YearChapters';

interface FinaleModalProps {
  retrospective: Retrospective;
  history: History;
  onClose: () => void;
  onJump: (monthIndex: number) => void;
  onRestart: () => void;
  onNewHistory: () => void;
}

function platformName(snapshot: MonthSnapshot, platformId: string): string {
  return (
    snapshot.consoles.find((console) => console.id === platformId)?.name ??
    snapshot.consoleProjects.find((project) => project.consoleId === platformId)?.name ??
    '不明なハード'
  );
}

function ownerName(snapshot: MonthSnapshot, ownerId: string): string {
  return snapshot.companies.find((company) => company.id === ownerId)?.shortName ?? '不明';
}

function kindLabel(company: { kind: string; status: string; id: string }, initialKind?: CompanyKind): string {
  if (company.status === 'bankrupt') return '倒産';
  if (initialKind === 'software' && company.kind === 'hardware') return 'ソフト→ハード';
  if (company.kind === 'software') return 'ソフト専業';
  return company.id === 'hokushin' || company.id === 'atlantic' ? '総合家電' : 'ハードメーカー';
}

export function FinaleModal({
  retrospective,
  history,
  onClose,
  onJump,
  onRestart,
  onNewHistory,
}: FinaleModalProps) {
  const snapshot = history.snapshots[retrospective.throughIndex];
  const initialKindById = Object.fromEntries(
    history.snapshots[0].companies.map((company) => [company.id, company.kind]),
  ) as Record<string, CompanyKind>;
  const champion = retrospective.champion;

  return (
    <ModalShell
      eyebrow="THE GAME FRONTIER / SPECIAL ISSUE"
      title={`${ERA_LABEL} ゲーム産業${SIMULATION_YEARS}年史`}
      subtitle={`${retrospective.finalLabel}。COMだけで動いた${SIMULATION_YEARS}年間の記録。`}
      onClose={onClose}
      wide
      footer={
        <div className="finale-actions">
          <span className="finale-seed">観測シード: {history.seed}</span>
          <div className="finale-actions__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onRestart}>
              同じ歴史を最初から
            </button>
            <button type="button" className="button button--primary" onClick={onNewHistory}>
              別の歴史を見る
            </button>
          </div>
        </div>
      }
    >
      <section className="finale-opening">
        <div className="finale-kicker">ROM、CD、DVDがゲームを変えた四半世紀</div>
        <h3>
          勝者は、<br />
          誰だったのか。
        </h3>
        {champion ? (
          <div
            className="champion-card"
            style={{ '--company-color': champion.color } as CSSProperties}
          >
            <div className="champion-card__crown">企業価値トップ</div>
            <div className="champion-card__name">{champion.name}</div>
            <div className="champion-card__meta">
              <span>{MARKETS[champion.home].name}</span>
              <span>{kindLabel(champion, initialKindById[champion.id])}</span>
              <strong>{formatOku(champion.firmValue, 0)}</strong>
            </div>
            <p>{champion.profile}</p>
          </div>
        ) : null}
        <div className="final-stats">
          <div>
            <span>ハード出荷</span>
            <strong>{formatUnits(retrospective.stats.hardwareUnits, '台')}</strong>
          </div>
          <div>
            <span>ソフト販売</span>
            <strong>{formatUnits(retrospective.stats.softwareUnits, '本')}</strong>
          </div>
          <div>
            <span>ミリオン作品</span>
            <strong>{retrospective.stats.millionSellers}本</strong>
          </div>
          <div>
            <span>ソフト会社のハード参入</span>
            <strong>{retrospective.stats.entries}社</strong>
          </div>
          <div>
            <span>本体値下げ</span>
            <strong>{retrospective.stats.priceCuts}回</strong>
          </div>
          <div>
            <span>経営破綻</span>
            <strong>{retrospective.stats.bankruptcies}社</strong>
          </div>
        </div>
      </section>

      {retrospective.entrants.length > 0 ? (
        <section className="finale-section" aria-labelledby="entrants-title">
          <div className="finale-section__head">
            <div>
              <div className="eyebrow">SOFTWARE TO HARDWARE</div>
              <h3 id="entrants-title">ソフト会社、ハードへの挑戦</h3>
            </div>
            <p>ハード開発ラインを開設し、ソフト会社が家庭用ゲーム機市場へ踏み出した。</p>
          </div>
          <div className="entrant-grid">
            {retrospective.entrants.map((entrant) => (
              <article
                className={`entrant-card ${entrant.finalStatus === 'bankrupt' ? 'is-bankrupt' : ''}`}
                key={entrant.companyId}
                style={{ '--company-color': entrant.color } as CSSProperties}
              >
                <div className="entrant-card__head">
                  <span className="entrant-card__dot" />
                  <h4>{entrant.companyName}</h4>
                  <span>{dateLabel(entrant.entryIndex)} 参入</span>
                </div>
                <p className="entrant-card__statement">{entrant.entryHeadline}</p>
                <ul className="entrant-card__timeline">
                  {entrant.launches.map((launch) => (
                    <li key={`${entrant.companyId}-${launch.consoleId}`}>
                      <span>{dateLabel(launch.monthIndex)}</span>
                      <strong>「{launch.name}」発売</strong>
                    </li>
                  ))}
                  {!entrant.launched ? (
                    <li>
                      <span>発売</span>
                      <strong>本体を市場に送り出す前に終わった</strong>
                    </li>
                  ) : null}
                </ul>
                <div className="entrant-card__result">
                  <span>
                    最終インストールベース {formatUnits(entrant.finalInstalledBase, '台')}
                  </span>
                  <span>企業価値 {formatOku(entrant.finalValue, 0)}</span>
                  <strong>{entrant.finalStatus === 'active' ? '存続' : '経営破綻'}</strong>
                </div>
                <p className="entrant-card__verdict">
                  {entrant.launched
                    ? entrant.finalStatus === 'active'
                      ? 'ソフト会社からハードメーカーへ。市場に残った。'
                      : 'ハードを世に送り出したが、経営は続かなかった。'
                    : 'ハードメーカーになる夢は、本体の発売前に途絶えた。'}
                </p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section className="finale-section" aria-labelledby="results-title">
        <div className="finale-section__head">
          <div>
            <div className="eyebrow">THE NUMBERS</div>
            <h3 id="results-title">数字で見る{SIMULATION_YEARS}年間</h3>
          </div>
        </div>
        <div className="finale-tables">
          <div className="finale-table-wrap">
            <h4>ソフト販売トップ</h4>
            <table className="finale-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>タイトル</th>
                  <th>ハード</th>
                  <th>発売元</th>
                  <th className="num">累計</th>
                </tr>
              </thead>
              <tbody>
                {retrospective.topGames.map((game, position) => (
                  <tr key={game.id}>
                    <td>{position + 1}</td>
                    <td>
                      <strong>{game.title}</strong>
                    </td>
                    <td>{platformName(snapshot, game.platformId)}</td>
                    <td>{ownerName(snapshot, game.ownerId)}</td>
                    <td className="num">{formatUnits(game.lifetimeUnits, '本')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="finale-table-wrap">
            <h4>ハード普及トップ</h4>
            <table className="finale-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>ハード</th>
                  <th>メーカー</th>
                  <th>発売元</th>
                  <th className="num">累計</th>
                </tr>
              </thead>
              <tbody>
                {retrospective.topConsoles.map((console, position) => (
                  <tr key={console.id}>
                    <td>{position + 1}</td>
                    <td>
                      <strong>{console.name}</strong>
                      <small>{console.active ? '現役' : '終売'}</small>
                    </td>
                    <td>{ownerName(snapshot, console.ownerId)}</td>
                    <td>{yearOf(console.launchIndex)}年</td>
                    <td className="num">{formatUnits(console.lifetimeUnits, '台')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="finale-section" aria-labelledby="history-title">
        <div className="finale-section__head">
          <div>
            <div className="eyebrow">YEAR BY YEAR</div>
            <h3 id="history-title">年ごとの出来事</h3>
          </div>
          <p>出来事を選ぶと、その月の紙面に戻る。</p>
        </div>
        <YearChapters years={retrospective.years} onJump={onJump} showDecks />
      </section>

      <section className="finale-section" aria-labelledby="ranking-title">
        <div className="finale-section__head">
          <div>
            <div className="eyebrow">FINAL STANDINGS</div>
            <h3 id="ranking-title">最終企業ランキング</h3>
          </div>
        </div>
        <table className="finale-table finale-table--ranking">
          <thead>
            <tr>
              <th>#</th>
              <th>企業</th>
              <th>業態</th>
              <th>本拠地</th>
              <th className="num">企業価値</th>
            </tr>
          </thead>
          <tbody>
            {retrospective.companies.map((company, position) => (
              <tr key={company.id} className={company.id === champion?.id ? 'is-champion' : ''}>
                <td>{position + 1}</td>
                <td>
                  <span
                    className="table-color-dot"
                    style={{ background: company.color }}
                    aria-hidden="true"
                  />
                  <strong>{company.name}</strong>
                </td>
                <td>{kindLabel(company, initialKindById[company.id])}</td>
                <td>{MARKETS[company.home].name}</td>
                <td className="num">{formatOku(company.firmValue, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="finale-disclaimer">
        本紙はフィクションです。実在の企業、製品、人物とは関係ありません。企業価値は観測用の簡易指標であり、将来の収益を保証するものではありません。
      </p>
    </ModalShell>
  );
}
