import type { CSSProperties } from 'react';
import { MEDIA_PARTS, MARKETS } from '../sim/data';
import type { CompanyKind, History, MonthSnapshot } from '../sim/types';
import { dateLabel } from '../sim/time';
import { formatOku, formatPercent, formatUnits } from '../lib/format';
import { CompanyDevelopment } from './CompanyDevelopment';
import { CompanyIncomeStatement } from './CompanyIncomeStatement';
import { CompanyTrendChart } from './CompanyTrendChart';

interface CompanyFocusProps {
  companyId: string;
  snapshot: MonthSnapshot;
  history: History;
  initialKindById: Record<string, CompanyKind>;
}

function labelFor(company: { status: string; kind: string }, initialKind?: CompanyKind): string {
  if (company.status === 'bankrupt') return '経営破綻';
  if (initialKind === 'software' && company.kind === 'hardware') return 'ソフト会社からハードへ';
  if (company.kind === 'software') return 'ソフト専業';
  return 'ハードメーカー';
}

export function CompanyFocus({ companyId, snapshot, history, initialKindById }: CompanyFocusProps) {
  const company = snapshot.companies.find((candidate) => candidate.id === companyId);
  if (!company) {
    return (
      <section className="paper-card focus-card">
        <p className="empty-copy">企業を選択すると、ここに横顔が表示されます。</p>
      </section>
    );
  }

  const initialKind = initialKindById[company.id];
  const isOriginalSoftware = initialKind === 'software';
  const consoleProjects = snapshot.consoleProjects
    .filter((project) => project.ownerId === company.id)
    .sort((a, b) => a.targetLaunchIndex - b.targetLaunchIndex);
  const ownedConsoles = snapshot.consoles
    .filter((console) => console.ownerId === company.id)
    .sort((a, b) => b.launchIndex - a.launchIndex);
  const ownedGames = snapshot.games
    .filter((game) => game.ownerId === company.id)
    .sort((a, b) => b.lifetimeUnits - a.lifetimeUnits);
  const activeConsoles = ownedConsoles.filter((console) => console.active);
  const soldGames = ownedGames.filter((game) => game.month.units > 0);
  const topSoldGame = [...soldGames].sort((a, b) => b.month.units - a.month.units)[0];
  const soldConsoles = activeConsoles.filter((console) => console.month.hardwareUnits > 0);
  const topSoldConsole = [...soldConsoles].sort(
    (a, b) => b.month.hardwareUnits - a.month.hardwareUnits,
  )[0];
  const hasMonthlyPnl =
    company.status === 'active' || company.month.revenue.total > 0 || company.month.costs.total > 0;
  const topGame = ownedGames[0];
  const activeContracts = (snapshot.platformContracts ?? [])
    .filter(
      (contract) =>
        contract.installmentsRemaining > 0 &&
        contract.endIndex >= snapshot.index &&
        (contract.hardwareCompanyId === company.id ||
          contract.softwareCompanyId === company.id),
    )
    .sort((a, b) => b.startIndex - a.startIndex);
  const pendingOffers = (snapshot.platformOffers ?? [])
    .filter(
      (offer) =>
        offer.softwareCompanyId === company.id && offer.expiresIndex >= snapshot.index,
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  const equityHoldings = (company.equityHoldings ?? [])
    .map((holding) => ({
      holding,
      target: snapshot.companies.find((candidate) => candidate.id === holding.companyId),
    }))
    .filter((entry) => entry.target);
  const equityInvestors = snapshot.companies.flatMap((investor) =>
    (investor.equityHoldings ?? [])
      .filter((holding) => holding.companyId === company.id)
      .map((holding) => ({ investor, holding })),
  );
  const hasContractStatus =
    activeContracts.length > 0 ||
    pendingOffers.length > 0 ||
    equityHoldings.length > 0 ||
    equityInvestors.length > 0;
  const platformName = (platformId: string) =>
    snapshot.consoles.find((console) => console.id === platformId)?.name ??
    snapshot.consoleProjects.find((project) => project.consoleId === platformId)?.name ??
    '不明なハード';
  const recentEvents = history.snapshots
    .slice(0, snapshot.index + 1)
    .flatMap((item) => item.events)
    .filter((event) => event.contributors.includes(company.id) && event.kind !== 'market')
    .sort((a, b) => b.monthIndex - a.monthIndex || b.importance - a.importance);
  const recent = recentEvents[0];

  return (
    <section
      className={`paper-card focus-card ${company.status === 'bankrupt' ? 'is-bankrupt' : ''}`}
      style={{ '--company-color': company.color } as CSSProperties}
      aria-label={`${company.name}の横顔`}
    >
      <div className="focus-card__top">
        <div>
          <div className="eyebrow">WATCHING</div>
          <h2>{company.name}</h2>
          <div className="focus-badges">
            <span>{labelFor(company, initialKind)}</span>
            <span>{MARKETS[company.home].name}拠点</span>
            {isOriginalSoftware && company.kind === 'hardware' && company.status === 'active' ? (
              <span className="focus-badges__highlight">ハード参入</span>
            ) : null}
          </div>
        </div>
        <span className="focus-stamp">追跡中</span>
      </div>

      <p className="focus-profile">{company.profile}</p>

      <div className="focus-stats">
        <div>
          <span>企業価値</span>
          <strong>{formatOku(company.firmValue, 0)}</strong>
        </div>
        <div>
          <span>現金</span>
          <strong>{formatOku(company.cash, 1)}</strong>
        </div>
        <div>
          <span>負債</span>
          <strong>{formatOku(company.debt, 1)}</strong>
        </div>
        <div>
          <span>ブランド</span>
          <strong>{company.brand.toFixed(0)}</strong>
        </div>
      </div>

      {company.status === 'active' ? (
        <CompanyDevelopment company={company} snapshot={snapshot} />
      ) : null}

      {company.status === 'active' && consoleProjects.length > 0 ? (
        <div className="focus-console">
          <div className="focus-section-title">
            <span>ハード開発</span>
            <span>IN DEVELOPMENT</span>
          </div>
          {consoleProjects.slice(0, 2).map((project) => (
            <div className="focus-console__project" key={project.id}>
              <div>
                <strong>{project.name}</strong>
                <span>{dateLabel(project.targetLaunchIndex)}発売予定</span>
              </div>
              <div className="focus-console__specs">
                <span>{project.specs.threeD >= 60 ? '3D重視' : project.specs.twoD >= 60 ? '2D重視' : 'バランス型'}</span>
                <span>{MEDIA_PARTS[project.design.media].label}</span>
                <span>残り{Math.max(0, project.targetLaunchIndex - snapshot.index)}か月</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {company.status === 'active' && consoleProjects.length === 0 && activeConsoles.length > 0 ? (
        <div className="focus-console focus-console--active">
          <div className="focus-section-title">
            <span>最も新しいハード</span>
            <span>CURRENT PLATFORM</span>
          </div>
          {activeConsoles.slice(0, 1).map((console) => (
            <div className="focus-console__project" key={console.id}>
              <div>
                <strong>{console.name}</strong>
                <span>累計 {formatUnits(console.lifetimeUnits, '台')} / 希望小売価格 {console.price.toLocaleString('ja-JP')}円</span>
              </div>
              <div className="focus-console__specs">
                <span>{MEDIA_PARTS[console.design.media].label}</span>
                {console.systemSellerTitle ? (
                  <span>牽引: {console.systemSellerTitle}</span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {company.status === 'active' ? (
        <div className="focus-contracts">
          <div className="focus-section-title">
            <span>契約状況</span>
            <span>EXCLUSIVE DEALS / EQUITY</span>
          </div>
          {!hasContractStatus ? (
            <p className="focus-contracts__empty">独占契約・株式保有・契約提案はない。</p>
          ) : null}

          {activeContracts.slice(0, 5).map((contract) => {
            const hardware = snapshot.companies.find(
              (candidate) => candidate.id === contract.hardwareCompanyId,
            );
            const software = snapshot.companies.find(
              (candidate) => candidate.id === contract.softwareCompanyId,
            );
            const method =
              contract.method === 'funding'
                ? `資金援助 ${formatOku(contract.funding, 1)}`
                : contract.method === 'royalty'
                  ? `ロイヤルティ ${formatPercent(contract.royaltyDiscount, 1)}減免`
                  : `資本提携 株式${formatPercent(contract.equityStake, 1)}`;
            const role =
              contract.hardwareCompanyId === company.id ? '囲い込み' : '独占契約中';
            return (
              <div className="focus-contract-row" key={contract.id}>
                <div>
                  <strong>「{contract.ipTitle}」</strong>
                  <span>
                    {hardware?.shortName ?? 'ハード'} × {software?.shortName ?? 'ソフト'} /{' '}
                    {platformName(contract.platformId)} / {method}
                  </span>
                </div>
                <div className="focus-contract-row__side">
                  <span className="focus-contract-role">{role}</span>
                  <small>残り{contract.installmentsRemaining}作</small>
                </div>
              </div>
            );
          })}
          {activeContracts.length > 5 ? (
            <p className="focus-contracts__more">ほか {activeContracts.length - 5}件</p>
          ) : null}

          {pendingOffers.slice(0, 3).map((offer) => {
            const hardware = snapshot.companies.find(
              (candidate) => candidate.id === offer.hardwareCompanyId,
            );
            return (
              <div className="focus-contract-row focus-contract-row--offer" key={offer.id}>
                <div>
                  <strong>提案: 「{offer.ipTitle}」次{offer.installments}作</strong>
                  <span>
                    提案元 {hardware?.shortName ?? 'ハード'} /{' '}
                    {offer.method === 'funding'
                      ? `資金援助 ${formatOku(offer.funding, 1)}`
                      : offer.method === 'royalty'
                        ? `ロイヤルティ ${formatPercent(offer.royaltyDiscount, 1)}減免`
                        : `資本提携 株式${formatPercent(offer.equityStake, 1)}`}
                  </span>
                </div>
                <div className="focus-contract-row__side">
                  <span className="focus-contract-role">契約提案</span>
                  <small>期限 {dateLabel(offer.expiresIndex)}</small>
                </div>
              </div>
            );
          })}
          {pendingOffers.length > 3 ? (
            <p className="focus-contracts__more">ほか {pendingOffers.length - 3}件の提案</p>
          ) : null}

          {equityHoldings.slice(0, 4).map(({ holding, target }) => (
            <div className="focus-contract-row focus-contract-row--equity" key={holding.companyId}>
              <div>
                <strong>{target?.shortName ?? target?.name}の株式</strong>
                <span>資本提携先 / 取得額 {formatOku(holding.invested, 1)}</span>
              </div>
              <div className="focus-contract-row__side">
                <span className="focus-contract-role">株式保有</span>
                <small>{formatPercent(holding.percent, 1)}</small>
              </div>
            </div>
          ))}
          {equityInvestors.slice(0, 4).map(({ investor, holding }) => (
            <div className="focus-contract-row focus-contract-row--equity" key={investor.id}>
              <div>
                <strong>{investor.shortName}が株主</strong>
                <span>自社株式の保有</span>
              </div>
              <div className="focus-contract-row__side">
                <span className="focus-contract-role">株主</span>
                <small>{formatPercent(holding.percent, 1)}</small>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {hasMonthlyPnl ? (
        <div className="focus-pnl">
          <div className="focus-section-title">
            <span>今月の業績</span>
            <span>MONTHLY SUMMARY</span>
          </div>
          <div className="pnl-row">
            <div>
              <span>売上</span>
              <strong>{formatOku(company.month.revenue.total, 1)}</strong>
            </div>
            <div>
              <span>費用</span>
              <strong>{formatOku(company.month.costs.total, 1)}</strong>
            </div>
            <div className={company.month.netProfit >= 0 ? 'pnl-profit' : 'pnl-loss'}>
              <span>純損益</span>
              <strong>{formatOku(company.month.netProfit, 1)}</strong>
            </div>
          </div>
          <div className="pnl-breakdown">
            <div className="pnl-breakdown__caption">今月の販売内訳</div>
            <div className="pnl-breakdown__item">
              <div className="pnl-breakdown__head">
                <span>ソフト</span>
                <span>{soldGames.length}タイトル</span>
              </div>
              <strong>{formatUnits(company.month.softwareUnits, '本')}</strong>
              <small>
                売上 {formatOku(company.month.revenue.software, 1)}
                {topSoldGame
                  ? ` / 1位「${topSoldGame.title}」${formatUnits(topSoldGame.month.units, '本')}`
                  : ''}
              </small>
            </div>
            <div className="pnl-breakdown__item">
              <div className="pnl-breakdown__head">
                <span>ハード</span>
                <span>{soldConsoles.length}機種</span>
              </div>
              <strong>{formatUnits(company.month.hardwareUnits, '台')}</strong>
              <small>
                売上 {formatOku(company.month.revenue.hardware, 1)}
                {topSoldConsole
                  ? ` / 主力「${topSoldConsole.name}」${formatUnits(topSoldConsole.month.hardwareUnits, '台')}`
                  : ''}
              </small>
            </div>
          </div>
          <div className="focus-pl">
            <div className="focus-section-title">
              <span>損益計算書（P/L）</span>
              <span>INCOME STATEMENT</span>
            </div>
            <div className="focus-pl__table">
              <CompanyIncomeStatement company={company} snapshot={snapshot} />
            </div>
          </div>
        </div>
      ) : null}

      <CompanyTrendChart
        companyId={company.id}
        companyName={company.name}
        history={history}
        upToIndex={snapshot.index}
      />

      {topGame ? (
        <div className="focus-latest">
          <div className="focus-section-title">
            <span>代表作</span>
            <span>TOP TITLE</span>
          </div>
          <div className="focus-latest__title">{topGame.title}</div>
          <div className="focus-latest__meta">
            {platformName(topGame.platformId)} / 累計 {formatUnits(topGame.lifetimeUnits, '本')}
          </div>
        </div>
      ) : null}

      {recent ? (
        <div className="focus-recent">
          <div className="focus-section-title">
            <span>最近の動き</span>
            <span>{dateLabel(recent.monthIndex)}</span>
          </div>
          <p>{recent.headline}</p>
        </div>
      ) : null}
    </section>
  );
}
