import type { CSSProperties } from 'react';
import { MARKETS, MARKET_IDS } from '../sim/data';
import type { History, MonthSnapshot } from '../sim/types';
import { ERA_LABEL, SIMULATION_YEARS, dateLabel } from '../sim/time';
import { formatOku, formatPercent, formatUnits } from '../lib/format';
import { findPlayer, getOwnOrganicMillionSellers, platformName } from '../lib/management';
import { getWorldDominationStatus, worldMarketNames } from '../lib/worldDomination';
import { ModalShell } from './ModalShell';

interface ManagementFinishProps {
  history: History;
  snapshot: MonthSnapshot;
  playerId: string;
  reason: 'complete' | 'bankrupt';
  onClose: () => void;
  onRestart: () => void;
  onChooseCompany: () => void;
  onWatchSeed: () => void;
}

export function ManagementFinish({
  history,
  snapshot,
  playerId,
  reason,
  onClose,
  onRestart,
  onChooseCompany,
  onWatchSeed,
}: ManagementFinishProps) {
  const player = findPlayer(snapshot, playerId);
  if (!player) return null;

  const ranked = [...snapshot.companies].sort((a, b) => b.firmValue - a.firmValue);
  const rank = ranked.findIndex((company) => company.id === playerId) + 1;
  const ownConsoles = snapshot.consoles
    .filter((console) => console.ownerId === playerId)
    .sort((a, b) => b.lifetimeUnits - a.lifetimeUnits);
  const ownTitles = snapshot.games
    .filter((game) => game.ownerId === playerId)
    .sort((a, b) => b.lifetimeUnits - a.lifetimeUnits)
    .slice(0, 5);
  const organicHits = getOwnOrganicMillionSellers(snapshot, playerId);
  const totalConsoleUnits = ownConsoles.reduce((sum, console) => sum + console.lifetimeUnits, 0);
  const isBankrupt = reason === 'bankrupt';
  const isComplete = reason === 'complete';
  const domination = getWorldDominationStatus(snapshot, playerId);
  const completionLine = isBankrupt
    ? `${dateLabel(snapshot.index)}、会社は力尽きた。`
    : domination?.conquered
      ? `世界11市場を制覇し、企業価値の頂点に立った。`
      : domination?.allMarketsEntered
        ? '世界11市場に進出した。あとは企業価値の頂点を目指す。'
        : rank === 1
          ? `企業価値では世界一。だが、まだ${domination?.missingMarkets.length ?? 0}市場が未開拓だ。`
          : rank <= 3
            ? '上位3社に食い込む経営だった。'
            : '生き残った。それが何よりの成果だ。';
  const kindLine =
    player.kind === 'hardware' ? 'ソフト会社からハードメーカーへ' : 'ソフト専業';

  return (
    <ModalShell
      eyebrow={isBankrupt ? 'BANKRUPTCY / FINAL REPORT' : "PRESIDENT'S REPORT / FINAL"}
      title={isBankrupt ? '経営破綻' : `${SIMULATION_YEARS}年間の経営報告`}
      subtitle={`${dateLabel(snapshot.index)}時点。観測シード${history.seed}の記録をまとめた。`}
      onClose={onClose}
      wide
      footer={
        <div className="finale-actions">
          <span className="finale-seed">観測シード: {history.seed}</span>
          <div className="finale-actions__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onWatchSeed}>
              このシードを観戦する
            </button>
            <button type="button" className="button button--ghost-dark" onClick={onChooseCompany}>
              別の会社で始める
            </button>
            <button type="button" className="button button--primary" onClick={onRestart}>
              同じ条件で再挑戦
            </button>
          </div>
        </div>
      }
    >
      <section className="finale-opening">
        <div className="finale-kicker">
          {isBankrupt ? 'THE COMPANY HAS FALLEN' : `${ERA_LABEL} / THE PRESIDENT`}
        </div>
        <h3>{isComplete ? `${SIMULATION_YEARS}年間、お疲れさまでした。` : '会社は、倒れた。'}</h3>
        <p className="management-finish__deck">{completionLine}</p>
        <div
          className="champion-card management-finish__company"
          style={{ '--company-color': player.color } as CSSProperties}
        >
          <div className="champion-card__crown">FINAL RESULT</div>
          <div className="champion-card__name">{player.name}</div>
          <div className="champion-card__meta">
            <span>{MARKETS[player.home].name}拠点</span>
            <span>{kindLine}</span>
            <strong>
              {rank}位 / {ranked.length}社
            </strong>
          </div>
        </div>
        <div className="final-stats">
          <div>
            <span>最終順位</span>
            <strong>{rank}位 / {ranked.length}社</strong>
          </div>
          <div>
            <span>企業価値</span>
            <strong>{formatOku(player.firmValue, 0)}</strong>
          </div>
          <div>
            <span>手元現金</span>
            <strong>{formatOku(player.cash, 0)}</strong>
          </div>
          <div>
            <span>負債</span>
            <strong>{formatOku(player.debt, 0)}</strong>
          </div>
          <div>
            <span>自社ハード累計</span>
            <strong>{totalConsoleUnits > 0 ? formatUnits(totalConsoleUnits, '台') : '─'}</strong>
          </div>
          <div>
            <span>新作ミリオン</span>
            <strong>{organicHits}本</strong>
          </div>
        </div>
      </section>

      {domination ? (
        <section className="finale-section finale-world-conquest" aria-label="世界制覇の結果">
          <div className="finale-section__head">
            <div>
              <div className="eyebrow">WORLD CONQUEST / ALL MARKETS</div>
              <h3>世界制覇</h3>
            </div>
            <span className={`world-conquest-badge ${domination.conquered ? 'is-conquered' : ''}`}>
              {domination.conquered ? '世界制覇' : '未到'}
            </span>
          </div>
          <div className="world-conquest-summary">
            <div>
              <span>進出市場</span>
              <strong>
                {domination.enteredCount} / {domination.marketCount}
              </strong>
            </div>
            <div>
              <span>世界企業価値</span>
              <strong>
                {domination.globalRank}位 / {domination.companyCount}社
              </strong>
            </div>
            <div>
              <span>世界売上シェア</span>
              <strong>{formatPercent(domination.globalRevenueShare, 1)}</strong>
            </div>
          </div>
          <div className="world-conquest-bar" aria-hidden="true">
            <span
              style={{
                width: `${(domination.enteredCount / Math.max(1, domination.marketCount)) * 100}%`,
              }}
            />
          </div>
          <div className="world-conquest-markets">
            {MARKET_IDS.map((market) => (
              <span
                key={market}
                className={domination.enteredMarkets.includes(market) ? 'is-entered' : ''}
              >
                {MARKETS[market].shortName}
              </span>
            ))}
          </div>
          <p className="world-conquest-note">
            {domination.conquered
              ? '世界11市場すべてに進出し、企業価値でも1位。全世界の市場を制覇した。'
              : domination.allMarketsEntered
                ? '全市場に進出したが、企業価値1位には届かなかった。'
                : `未進出: ${worldMarketNames(domination.missingMarkets)}。11市場への進出と企業価値1位で世界制覇。`}
          </p>
        </section>
      ) : null}

      <section className="finale-section">
        <div className="finale-section__head">
          <div>
            <div className="eyebrow">WHAT YOU BUILT</div>
            <h3>あなたが残したもの</h3>
          </div>
        </div>
        <div className="finale-tables">
          <div className="finale-table-wrap">
            <h4>代表作</h4>
            {ownTitles.length > 0 ? (
              <table className="finale-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>タイトル</th>
                    <th>ハード</th>
                    <th className="num">累計</th>
                  </tr>
                </thead>
                <tbody>
                  {ownTitles.map((game, position) => (
                    <tr key={game.id}>
                      <td>{position + 1}</td>
                      <td>
                        <strong>{game.title}</strong>
                        <small>レビュー {game.quality} / {game.isLegacy ? '旧作' : game.isPort ? '移植版' : '自社開発'}</small>
                      </td>
                      <td>{platformName(snapshot, game.platformId)}</td>
                      <td className="num">{formatUnits(game.lifetimeUnits, '本')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty-copy">市場に残したタイトルはない。</p>
            )}
          </div>
          <div className="finale-table-wrap">
            <h4>自社ハード</h4>
            {ownConsoles.length > 0 ? (
              <table className="finale-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>本体</th>
                    <th>発売</th>
                    <th className="num">累計</th>
                  </tr>
                </thead>
                <tbody>
                  {ownConsoles.slice(0, 5).map((console, position) => (
                    <tr key={console.id}>
                      <td>{position + 1}</td>
                      <td>
                        <strong>{console.name}</strong>
                        <small>{console.active ? '現役' : '終売'}</small>
                      </td>
                      <td>{dateLabel(console.launchIndex)}</td>
                      <td className="num">{formatUnits(console.lifetimeUnits, '台')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty-copy">自社ハードは発売しなかった。</p>
            )}
          </div>
        </div>
      </section>

      <section className="finale-section">
        <div className="finale-section__head">
          <div>
            <div className="eyebrow">FINAL STANDINGS</div>
            <h3>最終企業ランキング</h3>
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
            {ranked.map((company, position) => (
              <tr key={company.id} className={company.id === playerId ? 'is-champion' : ''}>
                <td>{position + 1}</td>
                <td>
                  <span
                    className="table-color-dot"
                    style={{ background: company.color }}
                    aria-hidden="true"
                  />
                  <strong>{company.name}</strong>
                  {company.id === playerId ? <small>あなたの会社</small> : null}
                </td>
                <td>
                  {company.status === 'bankrupt'
                    ? '倒産'
                    : company.kind === 'software'
                      ? 'ソフト専業'
                      : 'ハードメーカー'}
                </td>
                <td>{MARKETS[company.home].name}</td>
                <td className="num">{formatOku(company.firmValue, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="finale-disclaimer">
        本作はフィクションです。企業名・製品名・出来事は実在のものと関係ありません。
      </p>
    </ModalShell>
  );
}
