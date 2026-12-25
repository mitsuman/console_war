import type { CompanyKind, CompanyState, MarketId, MonthSnapshot } from '../sim/types';
import { formatOku, formatSignedPercent } from '../lib/format';
import { StarIcon } from './Icons';

interface CompanyRankingProps {
  snapshot: MonthSnapshot;
  previousSnapshot?: MonthSnapshot;
  focusId: string;
  initialKindById: Record<string, CompanyKind>;
  /** 指定すると、その市場に拠点・進出を持つ企業だけを表示する。 */
  market?: MarketId;
  onSelect?: (companyId: string) => void;
  readOnly?: boolean;
}

function kindLabel(company: CompanyState, initialKind?: CompanyKind): string {
  if (company.status === 'bankrupt') return '倒産';
  if (initialKind === 'software' && company.kind === 'hardware') return 'ソフト→ハード';
  if (company.kind === 'software') return 'ソフト専業';
  return company.id === 'hokushin' || company.id === 'atlantic' ? '総合家電' : 'ハードメーカー';
}

export function CompanyRanking({
  snapshot,
  previousSnapshot,
  focusId,
  initialKindById,
  market,
  onSelect,
  readOnly = false,
}: CompanyRankingProps) {
  const companies = [...snapshot.companies]
    .filter(
      (company) =>
        !market || company.home === market || company.distribution[market] > 0,
    )
    .sort((a, b) => b.firmValue - a.firmValue);

  return (
    <section className="paper-card ranking" aria-label="企業ランキング">
      <div className="paper-card__head">
        <div>
          <div className="eyebrow">CORPORATE RANKING{market ? ' / MARKET' : ''}</div>
          <h2>企業ランキング</h2>
        </div>
        <span className="paper-card__note">企業価値（簡易）</span>
      </div>

      <ol className="ranking-list">
        {companies.map((company, position) => {
          const previous = previousSnapshot?.companies.find((candidate) => candidate.id === company.id);
          const previousValue = previous?.firmValue ?? company.previousFirmValue;
          const delta =
            previousValue > 0 ? ((company.firmValue - previousValue) / previousValue) * 100 : 0;
          const isFocused = company.id === focusId;
          const rowClassName = `ranking-row ${isFocused ? 'is-focused' : ''} ${company.status === 'bankrupt' ? 'is-bankrupt' : ''}`;
          const rowContent = (
            <>
              <span className="ranking-row__position">{position + 1}</span>
              <span className="ranking-row__color" style={{ background: company.color }} />
              <span className="ranking-row__main">
                <span className="ranking-row__name">
                  {company.name}
                  {isFocused ? <StarIcon filled /> : null}
                </span>
                <span className="ranking-row__kind">
                  {kindLabel(company, initialKindById[company.id])}
                </span>
              </span>
              <span className="ranking-row__value">
                <strong>{formatOku(company.firmValue, 0)}</strong>
                <span className={delta >= 0 ? 'delta delta--up' : 'delta delta--down'}>
                  {previousSnapshot ? formatSignedPercent(delta) : '—'}
                </span>
              </span>
            </>
          );
          return (
            <li key={company.id}>
              {readOnly ? (
                <div className={rowClassName} title={isFocused ? 'あなたの会社' : undefined}>
                  {rowContent}
                </div>
              ) : (
                <button
                  type="button"
                  className={rowClassName}
                  onClick={() => onSelect?.(company.id)}
                  aria-pressed={isFocused}
                  title={`${company.name}を追う`}
                >
                  {rowContent}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <p className="ranking-footnote">
        企業価値は現金・負債・直近12か月売上・ハード普及台数・ソフト資産から算出した観測用の指標。
        {market ? ' この市場に本拠を置く企業、または進出中の企業だけを表示。' : ''}
      </p>
    </section>
  );
}
