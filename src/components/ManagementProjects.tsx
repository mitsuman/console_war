import { GENRES, MEDIA_PARTS } from '../sim/data';
import { SOURCING_SPECS } from '../sim/trade';
import type {
  ConsoleProjectState,
  ConsoleState,
  GameProjectState,
  GameState,
  ManagementCommand,
  MonthSnapshot,
} from '../sim/types';
import { dateLabel } from '../sim/time';
import { formatOku, formatUnits } from '../lib/format';
import {
  findPlayer,
  getDevelopmentLineViews,
  MANAGEMENT_SCALE_LABELS,
  platformName,
} from '../lib/management';

interface ManagementProjectsProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
}

function progressRatio(nextStart: number, startIndex: number, totalMonths: number): number {
  if (totalMonths <= 0) return 1;
  return Math.max(0, Math.min(1, (nextStart - startIndex) / totalMonths));
}

function timingLabel(nextStart: number, releaseIndex: number, devDone: boolean): string {
  const months = Math.max(0, releaseIndex - nextStart);
  if (devDone && months > 0) return '開発完了・発売待ち';
  if (months <= 0) return '次の月に発売';
  return `発売まであと${months}か月`;
}

function companyShortName(snapshot: MonthSnapshot, companyId: string): string {
  return snapshot.companies.find((company) => company.id === companyId)?.shortName ?? '不明';
}

function GameProjectCard({
  project,
  snapshot,
  nextStart,
  lineName,
}: {
  project: GameProjectState;
  snapshot: MonthSnapshot;
  nextStart: number;
  lineName?: string;
}) {
  const devDone = nextStart >= project.startIndex + project.totalMonths;
  const ratio = progressRatio(nextStart, project.startIndex, project.totalMonths);
  const sourceGame = project.portedFromGameId
    ? snapshot.games.find((game) => game.id === project.portedFromGameId)
    : undefined;
  return (
    <article className="dev-card">
      <div className="dev-card__head">
        <div className="dev-card__title-wrap">
          <span className="dev-card__kicker">
            {platformName(snapshot, project.platformId)} / {GENRES[project.genre].name} /{' '}
            {MANAGEMENT_SCALE_LABELS[project.scale]}
          </span>
          <h4>{project.title}</h4>
        </div>
        <span className="dev-card__release">{dateLabel(project.releaseIndex)} 発売予定</span>
      </div>
      <div className="dev-card__tags">
        {project.isPort ? (
          <span className="mini-tag">移植</span>
        ) : project.isSequel ? (
          <span className="mini-tag">続編</span>
        ) : (
          <span className="mini-tag">新規IP</span>
        )}
        {project.isPort && sourceGame ? (
          <span className="mini-tag mini-tag--quiet">
            原作: {platformName(snapshot, sourceGame.platformId)}
          </span>
        ) : null}
        {project.isLaunchTitle ? <span className="mini-tag mini-tag--launch">同時発売</span> : null}
        {project.funderId ? <span className="mini-tag mini-tag--funded">受託開発</span> : null}
        {lineName ? <span className="mini-tag mini-tag--quiet">ライン: {lineName}</span> : null}
        {project.initialPrint !== null && project.initialPrint !== undefined ? (
          <span className="mini-tag mini-tag--quiet">
            初回 {formatUnits(project.initialPrint, '本')}
          </span>
        ) : (
          <span className="mini-tag mini-tag--quiet">初回プレス 自動</span>
        )}
      </div>
      <div className="dev-card__bar-row">
        <div className="dev-progress">
          <span style={{ width: `${ratio * 100}%` }} />
        </div>
        <span className="dev-card__timing">{timingLabel(nextStart, project.releaseIndex, devDone)}</span>
      </div>
      <div className="dev-card__meta">
        <span>開発中の固定費は担当ラインに含む</span>
        <span>{Math.round(ratio * 100)}%</span>
      </div>
    </article>
  );
}

function ConsoleProjectCard({
  project,
  snapshot,
  nextStart,
}: {
  project: ConsoleProjectState;
  snapshot: MonthSnapshot;
  nextStart: number;
}) {
  const ratio = progressRatio(nextStart, project.startIndex, project.totalMonths);
  const remaining = Math.max(0, project.targetLaunchIndex - nextStart);
  const relatedTitles = snapshot.gameProjects.filter(
    (gameProject) => gameProject.platformId === project.consoleId && gameProject.status === 'active',
  );
  return (
    <article className="hardware-dev-card">
      <div className="hardware-dev-card__head">
        <div>
          <span className="dev-card__kicker">
            {project.isEntrant ? 'ソフト会社から参入' : '次世代機'} /{' '}
            {MEDIA_PARTS[project.design.media].label} / {SOURCING_SPECS[project.sourcing].label}
          </span>
          <h4>{project.name}</h4>
        </div>
        <div className="hardware-dev-card__date">
          <span>{dateLabel(project.targetLaunchIndex)} 発売予定</span>
          <strong>あと{remaining}か月</strong>
        </div>
      </div>

      <div className="dev-card__bar-row">
        <div className="dev-progress dev-progress--console">
          <span style={{ width: `${ratio * 100}%` }} />
        </div>
        <span className="dev-card__timing">{Math.round(ratio * 100)}%</span>
      </div>

      <div className="hardware-dev-card__specs">
        <span>2D {project.specs.twoD}</span>
        <span>3D {project.specs.threeD}</span>
        <span>音 {project.specs.audio}</span>
        <span>ロード {project.specs.load}</span>
        <span>信頼性 {project.specs.reliability}</span>
        <span>地域ロック {project.design.regionLock ? 'あり' : 'なし'}</span>
        <span>前世代互換 {project.design.backwardCompatible ? 'あり' : 'なし'}</span>
      </div>

      <div className="hardware-dev-card__terms">
        <span>本体価格 {project.price.toLocaleString('ja-JP')}円</span>
        <span>ロイヤルティ {Math.round(project.royaltyRate * 100)}%</span>
        <span>開発中の固定費 2倍</span>
      </div>

      {relatedTitles.length > 0 ? (
        <div className="hardware-dev-card__lineup">
          <span className="hardware-dev-card__lineup-title">発売時のソフト</span>
          <ul>
            {relatedTitles
              .sort((a, b) => a.releaseIndex - b.releaseIndex)
              .map((title) => (
                <li key={title.id}>
                  <span
                    className={`lineup-role ${title.funderId ? 'lineup-role--partner' : 'lineup-role--own'}`}
                  >
                    {title.funderId ? '協力会社' : '自社'}
                  </span>
                  <strong>{title.title}</strong>
                  <span>
                    {title.funderId ? companyShortName(snapshot, title.ownerId) : GENRES[title.genre].name}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

function ConsoleCard({ console }: { console: ConsoleState }) {
  const installedBase =
    console.installedBase.jp + console.installedBase.na + console.installedBase.eu;
  return (
    <article className="owned-console-card" style={{ borderLeftColor: console.color }}>
      <div className="owned-console-card__head">
        <div>
          <span className="dev-card__kicker">
            {MEDIA_PARTS[console.design.media].label} / {SOURCING_SPECS[console.sourcing].label} /{' '}
            {dateLabel(console.launchIndex)}発売
          </span>
          <h4>{console.name}</h4>
        </div>
        <span className="owned-console-card__price">{console.price.toLocaleString('ja-JP')}円</span>
      </div>
      <div className="owned-console-card__stats">
        <div>
          <span>累計</span>
          <strong>{formatUnits(installedBase, '台')}</strong>
        </div>
        <div>
          <span>今月</span>
          <strong>{formatUnits(console.month.hardwareUnits, '台')}</strong>
        </div>
        <div>
          <span>今月ソフト</span>
          <strong>{formatUnits(console.month.softwareUnits, '本')}</strong>
        </div>
        <div>
          <span>ロイヤルティ</span>
          <strong>{formatOku(console.month.royaltyRevenue, 1)}</strong>
        </div>
      </div>
      <div className="owned-console-card__foot">
        <span>
          2D {console.specs.twoD} / 3D {console.specs.threeD} / 音 {console.specs.audio} /
          地域ロック {console.design.regionLock ? 'あり' : 'なし'}
        </span>
        <span>
          在庫 {formatUnits(console.inventory, '台')} / 値下げ {console.priceCutCount}回
        </span>
      </div>
    </article>
  );
}

function ProductRow({ game, snapshot }: { game: GameState; snapshot: MonthSnapshot }) {
  const platform = snapshot.consoles.find((console) => console.id === game.platformId);
  const paysRoyalty = Boolean(platform && platform.ownerId !== game.ownerId);
  const royaltyRate = paysRoyalty ? (platform?.royaltyRate ?? 0) : 0;
  return (
    <li className="product-row">
      <div className="product-row__main">
        <div className="product-row__title">
          <strong>{game.title}</strong>
          {game.isLegacy ? <span className="mini-tag">旧作</span> : null}
          {game.isPort ? <span className="mini-tag mini-tag--quiet">移植版</span> : null}
          {game.isSequel ? <span className="mini-tag mini-tag--quiet">シリーズ</span> : null}
        </div>
        <span className="product-row__meta">
          {platformName(snapshot, game.platformId)} / {GENRES[game.genre].name} /{' '}
          {dateLabel(game.releaseIndex)}発売
        </span>
        <span className="product-row__royalty">
          {paysRoyalty
            ? `ロイヤルティ ${Math.round(royaltyRate * 100)}%（今月 ${formatOku(game.month.royalty, 1)}）`
            : 'ロイヤルティ なし（自社ハード）'}
        </span>
      </div>
      <span className="product-row__score" title="レビュー">
        {game.quality}
      </span>
      <div className="product-row__units">
        <span>今月</span>
        <strong>{formatUnits(game.month.units, '本')}</strong>
      </div>
      <div className="product-row__units">
        <span>累計</span>
        <strong>{formatUnits(game.lifetimeUnits, '本')}</strong>
      </div>
    </li>
  );
}

export function ManagementProjects({ snapshot, playerId, queued }: ManagementProjectsProps) {
  const player = findPlayer(snapshot, playerId);
  if (!player) return <p className="empty-copy">自社のデータが見つからない。</p>;

  const nextStart = snapshot.index + 1;
  const consoleProjects = snapshot.consoleProjects
    .filter((project) => project.ownerId === playerId && project.status === 'active')
    .sort((a, b) => a.targetLaunchIndex - b.targetLaunchIndex);
  const gameProjects = snapshot.gameProjects
    .filter((project) => project.ownerId === playerId && project.status === 'active')
    .sort((a, b) => a.releaseIndex - b.releaseIndex);
  const activeConsoles = snapshot.consoles
    .filter((console) => console.ownerId === playerId && console.active)
    .sort((a, b) => b.launchIndex - a.launchIndex);
  const games = snapshot.games
    .filter((game) => game.ownerId === playerId && game.active)
    .sort((a, b) => b.month.units - a.month.units || b.lifetimeUnits - a.lifetimeUnits);
  const lineViews = getDevelopmentLineViews(snapshot, playerId, queued);
  const freeLineCount = lineViews.filter((view) => !view.busy).length;
  const lineNameById = new Map(
    (player.developmentLines ?? []).map((line) => [line.id, line.name]),
  );

  return (
    <div className="projects-layout">
      <div className="projects-layout__main">
        <section className="paper-card projects-card" aria-labelledby="dev-lines-title">
          <div className="paper-card__head">
            <div>
              <div className="eyebrow">DEVELOPMENT LINES</div>
              <h2 id="dev-lines-title">開発ライン</h2>
            </div>
            <span className="paper-card__note">
              空き {freeLineCount}/{lineViews.length} / 得意ジャンルと熟練度
            </span>
          </div>
          {lineViews.length > 0 ? (
            <div className="project-line-grid">
              {lineViews.map((view) => (
                <article
                  className={`project-line-card ${view.busy ? 'is-busy' : ''}`}
                  key={view.line.id}
                >
                  <div className="project-line-card__head">
                    <strong>{view.line.name}</strong>
                    <span>{view.busy ? '開発中' : '空き'}</span>
                  </div>
                  <div className="project-line-card__specialty">
                    {GENRES[view.line.specialty].name}専門
                  </div>
                  <div className="project-line-card__bar-row">
                    <span>熟練度 {view.line.proficiency}</span>
                    <div className="project-line-bar" aria-hidden="true">
                      <span style={{ width: `${view.line.proficiency}%` }} />
                    </div>
                  </div>
                  <small>{view.busy ? view.busyReason : '得意ジャンルで品質補正'}</small>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-copy">開発ラインがない。</p>
          )}
          <p className="finance-note">
            開発ラインは「経営会議」の「開発ラインを増減」から1本ずつ増減できる。
            得意ジャンルのラインでは品質が上がり、開発終了時に熟練度が向上する。
          </p>
        </section>

        <section className="paper-card projects-card" aria-labelledby="hardware-dev-title">
          <div className="paper-card__head">
            <div>
              <div className="eyebrow">HARDWARE PIPELINE</div>
              <h2 id="hardware-dev-title">ハード開発</h2>
            </div>
            <span className="paper-card__note">{consoleProjects.length}件</span>
          </div>
          {consoleProjects.length > 0 ? (
            <div className="hardware-dev-list">
              {consoleProjects.map((project) => (
                <ConsoleProjectCard
                  key={project.id}
                  project={project}
                  snapshot={snapshot}
                  nextStart={nextStart}
                />
              ))}
            </div>
          ) : (
            <p className="empty-copy">
              開発中のハードはない。ハード開発ラインを開設すれば、経営会議からハード参入できる。
            </p>
          )}
        </section>

        <section className="paper-card projects-card" aria-labelledby="software-dev-title">
          <div className="paper-card__head">
            <div>
              <div className="eyebrow">SOFTWARE PIPELINE</div>
              <h2 id="software-dev-title">ソフト開発</h2>
            </div>
            <span className="paper-card__note">
              空き {freeLineCount}/{lineViews.length}
            </span>
          </div>
          {gameProjects.length > 0 ? (
            <div className="dev-list">
              {gameProjects.map((project) => (
                <GameProjectCard
                  key={project.id}
                  project={project}
                  snapshot={snapshot}
                  nextStart={nextStart}
                  lineName={project.lineId ? lineNameById.get(project.lineId) : undefined}
                />
              ))}
            </div>
          ) : (
            <p className="empty-copy">
              開発中のソフトはない。経営会議の「新作ソフトを企画」から次のタイトルを決めよう。
            </p>
          )}
        </section>
      </div>

      <aside className="projects-layout__side">
        <section className="paper-card projects-card" aria-labelledby="owned-hardware-title">
          <div className="paper-card__head">
            <div>
              <div className="eyebrow">OWNED PLATFORMS</div>
              <h2 id="owned-hardware-title">保有ハード</h2>
            </div>
            <span className="paper-card__note">{activeConsoles.length}機</span>
          </div>
          {activeConsoles.length > 0 ? (
            <div className="owned-console-list">
              {activeConsoles.map((console) => (
                <ConsoleCard key={console.id} console={console} />
              ))}
            </div>
          ) : (
            <p className="empty-copy">
              自社ハードはまだない。ソフト会社は、ハードを発売して初めてプラットフォームを持つ。
            </p>
          )}
        </section>

        <section className="paper-card projects-card" aria-labelledby="owned-games-title">
          <div className="paper-card__head">
            <div>
              <div className="eyebrow">YOUR CATALOG</div>
              <h2 id="owned-games-title">自社タイトル</h2>
            </div>
            <span className="paper-card__note">{games.length}本</span>
          </div>
          {games.length > 0 ? (
            <ul className="product-list">
              {games.map((game) => (
                <ProductRow key={game.id} game={game} snapshot={snapshot} />
              ))}
            </ul>
          ) : (
            <p className="empty-copy">発売中の自社タイトルはない。</p>
          )}
        </section>
      </aside>
    </div>
  );
}
