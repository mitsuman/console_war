import { GENRES } from '../sim/data';
import { formatOku, formatPercent, formatUnits } from '../lib/format';
import type { MarketConditions } from '../lib/market';

interface MarketConditionsPanelProps {
  conditions: MarketConditions;
  variant?: 'compact' | 'full';
  tone?: 'paper' | 'dark';
}

export function MarketConditionsPanel({
  conditions,
  variant = 'compact',
  tone = 'paper',
}: MarketConditionsPanelProps) {
  const topGenres = conditions.topGenres.slice(0, 3);
  const rising = [...conditions.trendGenres]
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 2)
    .filter((item) => item.units > 0 || item.heat > 0);

  if (variant === 'compact') {
    return (
      <div className={`market-conditions market-conditions--compact ${tone === 'dark' ? 'market-conditions--dark' : ''}`}>
        <div className="market-conditions__metrics">
          <span>実稼働台数 {formatUnits(conditions.installedBase, '台')}</span>
          <span>月間ハード {formatUnits(conditions.hardwareUnits, '台')}</span>
          <span>月間ソフト {formatUnits(conditions.softwareUnits, '本')}</span>
        </div>
        <div className="market-genre-row">
          {topGenres.map((item) => (
            <span className="market-genre-chip" key={item.genre}>
              {GENRES[item.genre].name}
              <b>{formatPercent(item.share)}</b>
            </span>
          ))}
        </div>
        <div className="market-conditions__note">
          {conditions.topConsole ? (
            <span>
              首位ハード {conditions.topConsole.name}（{conditions.topConsole.ownerName}）
            </span>
          ) : null}
          {conditions.topGame ? (
            <span>
              首位ソフト「{conditions.topGame.title}」（{conditions.topGame.ownerName}）
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={`market-conditions ${tone === 'dark' ? 'market-conditions--dark' : ''}`}>
      <div className="market-conditions__metrics market-conditions__metrics--full">
        <div>
          <span>実稼働台数</span>
          <strong>{formatUnits(conditions.installedBase, '台')}</strong>
        </div>
        <div>
          <span>月間ハード</span>
          <strong>{formatUnits(conditions.hardwareUnits, '台')}</strong>
        </div>
        <div>
          <span>月間ソフト</span>
          <strong>{formatUnits(conditions.softwareUnits, '本')}</strong>
        </div>
        <div>
          <span>月間小売</span>
          <strong>
            {formatOku(conditions.hardwareRevenue + conditions.softwareRevenue, 1)}
          </strong>
        </div>
      </div>
      <div className="market-conditions__grid">
        <div>
          <div className="market-conditions__label">先月の人気ジャンル</div>
          <div className="market-genre-row">
            {topGenres.map((item) => (
              <span className="market-genre-chip" key={item.genre}>
                {GENRES[item.genre].name}
                <b>{formatPercent(item.share)}</b>
              </span>
            ))}
          </div>
          <small>
            人気の伸び: {rising.map((item) => GENRES[item.genre].name).join(' / ') || '—'}
          </small>
        </div>
        <div>
          <div className="market-conditions__label">売れ筋</div>
          <div className="market-conditions__leaders">
            <span>
              ハード:{' '}
              {conditions.topConsole
                ? `${conditions.topConsole.name}（${conditions.topConsole.ownerName}）`
                : '—'}
            </span>
            <span>
              ソフト:{' '}
              {conditions.topGame ? `「${conditions.topGame.title}」` : '—'}
            </span>
          </div>
        </div>
      </div>
      <div className="market-conditions__season">
        <span>
          来月の需要係数: ハード ×{conditions.nextHardwareSeason.toFixed(2)} / ソフト ×
          {conditions.nextSoftwareSeason.toFixed(2)}
        </span>
        {conditions.nextIsYearEnd ? <b>年末商戦</b> : null}
      </div>
    </div>
  );
}
