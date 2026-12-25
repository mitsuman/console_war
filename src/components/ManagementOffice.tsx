import type { ReactNode } from 'react';
import { ACTIONS_PER_MONTH, getFranchiseList } from '../sim/engine';
import { MEDIA_PARTS, MARKETS, MARKET_IDS } from '../sim/data';
import { getForeignMarkets } from '../sim/trade';
import type { ManagementCommand, MarketId, MonthSnapshot } from '../sim/types';
import {
  END_YEAR,
  SIMULATION_MONTHS,
  SIMULATION_YEARS,
  dateLabel,
  isYearEndSeason,
  seasonIndex,
} from '../sim/time';
import { formatOku, formatPercent, formatUnits } from '../lib/format';
import { getWorldDominationStatus, worldMarketNames } from '../lib/worldDomination';
import type { NewspaperData } from '../lib/narrator';
import { MarketNewsTabs } from './MarketNewsTabs';
import {
  availableGameSlots,
  defaultConsolePlan,
  describeCommand,
  findPlayer,
  getBankStatus,
  getConsoleJoinCandidates,
  getDevelopmentLineViews,
  getPortCandidates,
  type ManagementActionKind,
  type ManagementTab,
} from '../lib/management';
import { ActionPips } from './ActionPips';
import {
  BankIcon,
  BriefcaseIcon,
  BoxIcon,
  CartridgeIcon,
  ChevronRightIcon,
  JoinIcon,
  ConsoleIcon,
  FactoryIcon,
  MegaphoneIcon,
  PortIcon,
  PriceTagIcon,
  TeamIcon,
  TradeIcon,
  XMarkIcon,
} from './Icons';

interface ManagementOfficeProps {
  snapshot: MonthSnapshot;
  newspaper: NewspaperData;
  playerId: string;
  queued: ManagementCommand[];
  actionsLeft: number;
  gameOver: boolean;
  gameOverReason?: 'complete' | 'bankrupt' | null;
  newsMarket: MarketId;
  onNewsMarketChange: (market: MarketId) => void;
  isRoom?: boolean;
  advanceLabel?: string;
  onOpenAction: (kind: ManagementActionKind) => void;
  onRemoveQueued: (index: number) => void;
  onAdvance: () => void;
  onOpenFinish: () => void;
  onSwitchTab: (tab: ManagementTab) => void;
}

function formatSignedOku(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatOku(value, 1)}`;
}

function getAdvice(
  player: ReturnType<typeof findPlayer>,
  activeConsoleProjectName: string | undefined,
  activeConsoleProjectTarget: number | undefined,
  nextStart: number,
  activeOwnConsoleCount: number,
): string {
  if (!player) return '';
  if (activeConsoleProjectName) {
    const remaining = Math.max(0, (activeConsoleProjectTarget ?? nextStart) - nextStart);
    return `「${activeConsoleProjectName}」は発売まであと${remaining}か月。看板ソフトと協力会社のタイトルが並行で走っている。`;
  }
  if (player.kind === 'software') {
    if ((player.hardwareDevelopmentLines?.length ?? 0) === 0) {
      return 'ハードに挑むなら、まず「開発ラインを増減」でハード開発ラインを開設する。';
    }
    return '設計・価格・看板ソフトを決めて、本体開発を始めよう。';
  }
  if (activeOwnConsoleCount > 0) {
    return '価格や広告費を見直すか、次世代機を設計する。サードパーティが集まるほどソフトも売れる。';
  }
  return '新しいハードを設計するか、ソフト会社として再起する。';
}

export function ManagementOffice({
  snapshot,
  newspaper,
  playerId,
  queued,
  actionsLeft,
  gameOver,
  gameOverReason,
  newsMarket,
  onNewsMarketChange,
  isRoom = false,
  advanceLabel,
  onOpenAction,
  onRemoveQueued,
  onAdvance,
  onOpenFinish,
  onSwitchTab,
}: ManagementOfficeProps) {
  const player = findPlayer(snapshot, playerId);
  if (!player) {
    return <p className="empty-copy">自社のデータが見つからない。</p>;
  }

  const nextStart = snapshot.index + 1;
  const worldDomination = getWorldDominationStatus(snapshot, playerId);
  const nextLabel = dateLabel(nextStart);
  const activeOwnConsoles = snapshot.consoles
    .filter((console) => console.ownerId === playerId && console.active)
    .sort((a, b) => b.launchIndex - a.launchIndex);
  const activeConsoleProject = snapshot.consoleProjects
    .filter((project) => project.ownerId === playerId && project.status === 'active')
    .sort((a, b) => a.targetLaunchIndex - b.targetLaunchIndex)[0];
  const ownGames = snapshot.games.filter((game) => game.ownerId === playerId && game.active);
  const availableSlots = availableGameSlots(snapshot, playerId, queued);
  const hardwareLineCount = player.hardwareDevelopmentLines?.length ?? 0;
  const queuedConsole = queued.some((command) => command.type === 'start-console');
  const queuedHardwareLineRemoval = queued.some(
    (command) =>
      command.type === 'manage-development-lines' &&
      command.operation.action === 'remove-hardware',
  );
  const queuedPriceConsoleIds = new Set(
    queued
      .filter(
        (command) =>
          command.type === 'set-console-price' || command.type === 'cut-console-price',
      )
      .map((command) => command.consoleId),
  );
  const queuedPriceGameIds = new Set(
    queued
      .filter(
        (command): command is Extract<ManagementCommand, { type: 'set-game-price' }> =>
          command.type === 'set-game-price',
      )
      .map((command) => command.gameId),
  );
  const queuedMarketingGameIds = new Set(
    queued
      .filter(
        (command): command is Extract<ManagementCommand, { type: 'set-game-marketing' }> =>
          command.type === 'set-game-marketing',
      )
      .map((command) => command.gameId),
  );
  const queuedMarketingConsoleIds = new Set(
    queued
      .filter(
        (command): command is Extract<ManagementCommand, { type: 'set-console-marketing' }> =>
          command.type === 'set-console-marketing',
      )
      .map((command) => command.consoleId),
  );
  const defaultPreview = defaultConsolePlan(snapshot, playerId).preview;
  const sellableGames = ownGames.filter((game) => !game.isLegacy);
  const ownTopSeller = [...ownGames]
    .filter((game) => game.month.units > 0)
    .sort((a, b) => b.month.units - a.month.units)[0];
  const lead = newspaper.lead;
  const canUseAp = !gameOver && actionsLeft > 0;

  const gameEnabled = canUseAp && availableSlots > 0;
  const gameHint =
    availableSlots > 0
      ? `来月の開発ライン 空き${availableSlots}/${player.devSlots}`
      : queued.some((command) => command.type === 'start-game')
        ? '来月の開発ラインが満杯'
        : '開発ラインが満杯';

  let consoleEnabled =
    canUseAp &&
    !activeConsoleProject &&
    !queuedConsole &&
    hardwareLineCount > 0 &&
    !queuedHardwareLineRemoval;
  let consoleTitle = 'ハードに参入';
  if (activeConsoleProject) consoleTitle = 'ハードを開発中';
  else if (player.kind !== 'software') consoleTitle = activeOwnConsoles.length > 0 ? '次世代機を開発' : 'ハードを開発';

  let consoleHint = '';
  if (activeConsoleProject) {
    consoleHint = `「${activeConsoleProject.name}」 / ${dateLabel(activeConsoleProject.targetLaunchIndex)}発売予定`;
  } else if (queuedConsole) {
    consoleHint = '来月の計画に含まれている';
  } else if (queuedHardwareLineRemoval) {
    consoleHint = '来月の計画でハード開発ラインを閉鎖';
  } else if (hardwareLineCount === 0) {
    consoleHint = 'ハード開発ラインを開設して本体を設計する';
  } else if (defaultPreview.ok) {
    consoleHint = '設計と価格、研究開発費の資金を確認';
  } else if (defaultPreview.reason) {
    consoleHint = defaultPreview.reason;
  } else {
    consoleHint = '設計と価格を決める';
  }
  if (!canUseAp || gameOver) consoleEnabled = false;

  const priceEnabled =
    canUseAp &&
    (activeOwnConsoles.some((console) => !queuedPriceConsoleIds.has(console.id)) ||
      sellableGames.some((game) => !queuedPriceGameIds.has(game.id)));
  const priceHint =
    activeOwnConsoles.length + sellableGames.length === 0
      ? '価格を調整できる自社製品なし'
      : `ソフト${sellableGames.length}本 / ハード${activeOwnConsoles.length}基の価格を見直す`;
  const promoEnabled =
    canUseAp &&
    (sellableGames.some((game) => !queuedMarketingGameIds.has(game.id)) ||
      activeOwnConsoles.some((console) => !queuedMarketingConsoleIds.has(console.id)));
  const promoHint =
    sellableGames.length + activeOwnConsoles.length === 0
      ? '広告費を調整できる自社製品なし'
      : `ソフト${sellableGames.length}本 / ハード${activeOwnConsoles.length}基の広告費を見直す`;

  const foreignMarkets = getForeignMarkets(player.home);
  const queuedTrade = queued.some((command) => command.type === 'set-trade-policy');
  const queuedProduction = queued.some((command) => command.type === 'set-production-plans');
  const tradeEnabled = canUseAp && !queuedTrade;
  const productionProducts = ownGames.length;
  const productionEnabled = canUseAp && !queuedProduction && productionProducts > 0;
  const stockProducts = ownGames.filter((game) => game.inventory > 0).length;
  const tradeHint = queuedTrade
    ? '来月の計画に含まれている'
    : foreignMarkets.length === 0
      ? '海外市場なし'
      : player.fxHedgeMonths > 0
        ? `海外${foreignMarkets.length}市場 / 為替ヘッジ残${player.fxHedgeMonths}か月`
        : `海外${foreignMarkets.length}市場 / 販路と為替ヘッジ`;
  const productionHint = queuedProduction
    ? '来月の計画に含まれている'
    : productionProducts === 0
      ? '発売中の自社ソフトなし'
      : stockProducts > 0
        ? `在庫を持つソフト ${stockProducts}本 / 数量指定も可能`
        : '在庫なし / 数量指定で積み増しも可能';
  const productionLines = player.hardwareProductionLines ?? [];
  const queuedHardwareProduction = queued.some(
    (command) => command.type === 'manage-hardware-production-lines',
  );
  const hasProductionAccess =
    player.kind === 'hardware' ||
    hardwareLineCount > 0 ||
    Boolean(activeConsoleProject) ||
    activeOwnConsoles.length > 0 ||
    productionLines.length > 0;
  const hardwareProductionEnabled =
    canUseAp && !queuedHardwareProduction && hasProductionAccess;
  const productionCapacity = productionLines.reduce((sum, line) => sum + line.capacity, 0);
  const pausedProductionLines = productionLines.filter(
    (line) => line.paused || !line.assignedConsoleId,
  ).length;
  const hardwareProductionHint = queuedHardwareProduction
    ? '来月の計画に含まれている'
    : !hasProductionAccess
      ? 'ハード参入後に利用可能'
      : productionLines.length === 0
        ? '生産ラインなし / 月産1・3・10万台を開設'
        : `生産能力 ${formatUnits(productionCapacity, '台')}/月 / 休止 ${pausedProductionLines}本`;

  const lineViews = getDevelopmentLineViews(snapshot, playerId, queued);
  const freeLineCount = lineViews.filter((view) => !view.busy).length;
  const queuedLineOperation = queued.some((command) => command.type === 'manage-development-lines');
  const linesEnabled = canUseAp && !queuedLineOperation;
  const linesHint = queuedLineOperation
    ? '来月の計画に含まれている'
    : `ソフト${lineViews.length}本（空き${freeLineCount}） / ハード${hardwareLineCount}本`;
  const joinCandidates = getConsoleJoinCandidates(snapshot, playerId, nextStart);
  const queuedJoin = queued.some((command) => command.type === 'join-console-project');
  const joinEnabled =
    canUseAp && !queuedJoin && joinCandidates.length > 0 && freeLineCount > 0;
  const joinHint = queuedJoin
    ? '来月の計画に含まれている'
    : joinCandidates.length === 0
      ? '発売前の新機種の案内なし'
      : freeLineCount === 0
        ? `新機種${joinCandidates.length}件 / 空きラインなし`
        : `新機種${joinCandidates.length}件 / ライン固定費は自社負担`;
  const bankStatus = getBankStatus(player);
  const queuedBank = queued.some((command) => command.type === 'bank-transaction');
  const hasBankCapacity = bankStatus.availableCredit > 0.01 || bankStatus.maxRepayment > 0.01;
  const bankEnabled = canUseAp && !queuedBank && hasBankCapacity;
  const bankHint = queuedBank
    ? '来月の計画に含まれている'
    : !bankStatus.canBorrow
      ? bankStatus.maxRepayment > 0.01
        ? `企業価値が負のため借入不可 / 返済可能 ${formatOku(bankStatus.maxRepayment, 0)}`
        : '企業価値が負のため借入不可'
      : !hasBankCapacity
        ? '借入余力・返済可能額なし'
        : `借入余力 ${formatOku(bankStatus.availableCredit, 0)} / 返済可能 ${formatOku(bankStatus.maxRepayment, 0)}`;
  const portCandidates = getPortCandidates(snapshot, playerId, queued);
  const portEnabled = canUseAp && freeLineCount > 0 && portCandidates.length > 0;
  const portHint =
    portCandidates.length === 0
      ? '追加できる移植なし'
      : freeLineCount === 0
        ? `移植候補 ${portCandidates.length}本 / 空きラインなし`
        : `移植候補 ${portCandidates.length}本 / 他機種へ展開`;
  const yearEndSeason = isYearEndSeason(nextStart);
  const nextSeason = seasonIndex(nextStart);

  const eligiblePlatformIps =
    activeOwnConsoles.length > 0
      ? getFranchiseList(snapshot).filter((franchise) => {
          if (!franchise.canSignNextSequel || franchise.ownerId === playerId) return false;
          const owner = snapshot.companies.find(
            (company) => company.id === franchise.ownerId,
          );
          if (!owner || owner.kind !== 'software' || owner.status !== 'active') return false;
          return !(snapshot.platformContracts ?? []).some(
            (contract) =>
              contract.ipId === franchise.ipId &&
              contract.installmentsRemaining > 0 &&
              contract.endIndex >= snapshot.index,
          );
        }).length
      : 0;
  const platformContractEnabled =
    canUseAp && activeOwnConsoles.length > 0 && eligiblePlatformIps > 0;
  const platformContractHint =
    activeOwnConsoles.length === 0
      ? '自社ハードの発売後に利用可能'
      : eligiblePlatformIps === 0
        ? '契約できる人気IPなし'
        : `独占契約できる人気IP ${eligiblePlatformIps}件`;

  const pendingPlatformOffers = (snapshot.platformOffers ?? []).filter((offer) => {
    if (offer.softwareCompanyId !== playerId) return false;
    if (offer.expiresIndex <= snapshot.index) return false;
    const hardware = snapshot.companies.find(
      (company) => company.id === offer.hardwareCompanyId,
    );
    const platform = snapshot.consoles.find((console) => console.id === offer.platformId);
    if (!hardware || hardware.status !== 'active' || !platform || !platform.active) return false;
    return !(snapshot.platformContracts ?? []).some(
      (contract) =>
        contract.ipId === offer.ipId &&
        contract.installmentsRemaining > 0 &&
        contract.endIndex >= snapshot.index,
    );
  });
  const platformOfferEnabled = canUseAp && pendingPlatformOffers.length > 0;
  const platformOfferHint =
    pendingPlatformOffers.length === 0
      ? 'COMハードからの提案なし'
      : `COMハードから ${pendingPlatformOffers.length}件 / 受諾・拒否`;

  const cards: Array<{
    kind: ManagementActionKind;
    title: string;
    hint: string;
    icon: ReactNode;
    enabled: boolean;
    tone: 'red' | 'teal' | 'gold' | 'ink';
  }> = [
    { kind: 'game', title: '新作ソフトを企画', hint: gameHint, icon: <CartridgeIcon />, enabled: gameEnabled, tone: 'red' },
    { kind: 'port', title: '既存タイトルを移植', hint: portHint, icon: <PortIcon />, enabled: portEnabled, tone: 'gold' },
    { kind: 'console', title: consoleTitle, hint: consoleHint, icon: <ConsoleIcon />, enabled: consoleEnabled, tone: 'teal' },
    { kind: 'trade', title: '海外販路・為替', hint: tradeHint, icon: <TradeIcon />, enabled: tradeEnabled, tone: 'gold' },
    { kind: 'production', title: 'ソフト生産・在庫', hint: productionHint, icon: <BoxIcon />, enabled: productionEnabled, tone: 'ink' },
    { kind: 'hardware-production', title: 'ハード生産ライン', hint: hardwareProductionHint, icon: <FactoryIcon />, enabled: hardwareProductionEnabled, tone: 'gold' },
    { kind: 'lines', title: '開発ラインを増減', hint: linesHint, icon: <TeamIcon />, enabled: linesEnabled, tone: 'gold' },
    { kind: 'bank', title: '銀行借入・返済', hint: bankHint, icon: <BankIcon />, enabled: bankEnabled, tone: 'gold' },
    { kind: 'console-join', title: '新機種に参加', hint: joinHint, icon: <JoinIcon />, enabled: joinEnabled, tone: 'teal' },
    { kind: 'price', title: '価格を調整', hint: priceHint, icon: <PriceTagIcon />, enabled: priceEnabled, tone: 'gold' },
    { kind: 'promo', title: '広告費を調整', hint: promoHint, icon: <MegaphoneIcon />, enabled: promoEnabled, tone: 'ink' },
    { kind: 'platform-contract', title: '販売契約', hint: platformContractHint, icon: <BriefcaseIcon />, enabled: platformContractEnabled, tone: 'gold' },
    { kind: 'platform-offer', title: '契約提案', hint: platformOfferHint, icon: <BriefcaseIcon />, enabled: platformOfferEnabled, tone: 'teal' },
  ];

  const advice = getAdvice(
    player,
    activeConsoleProject?.name,
    activeConsoleProject?.targetLaunchIndex,
    nextStart,
    activeOwnConsoles.length,
  );

  return (
    <div className="office-layout">
      <div className="office-layout__main">
        <section className="paper-card briefing-card" aria-labelledby="briefing-title">
          <div className="briefing-card__head">
            <div>
              <div className="eyebrow">LATEST MONTH / {dateLabel(snapshot.index)}</div>
              <h2 id="briefing-title">最新月の結果</h2>
            </div>
            <div className="briefing-card__tools">
              <MarketNewsTabs market={newsMarket} onChange={onNewsMarketChange} compact />
              <button type="button" className="text-button" onClick={() => onSwitchTab('market')}>
                業界紙を読む
                <ChevronRightIcon />
              </button>
            </div>
          </div>
          <div className="briefing-card__story">
            <div className="briefing-card__kicker">
              <span>{lead.kicker}</span>
              {lead.source === 'editorial' ? <span>編集部</span> : <span>既報</span>}
            </div>
            <h3>{lead.headline}</h3>
            <p>{lead.deck}</p>
          </div>
          <div className="briefing-card__business">
            <div className="briefing-card__business-head">
              <span>自社の今月</span>
              {ownTopSeller ? (
                <span className="briefing-card__top-seller">
                  自社トップ「{ownTopSeller.title}」 {formatUnits(ownTopSeller.month.units, '本')}
                </span>
              ) : (
                <span className="briefing-card__top-seller">目立つ新作はなかった</span>
              )}
            </div>
            <div className="briefing-card__figures">
              <div>
                <span>売上</span>
                <strong>{formatOku(player.month.revenue.total, 1)}</strong>
              </div>
              <div>
                <span>費用</span>
                <strong>{formatOku(player.month.costs.total, 1)}</strong>
              </div>
              <div className={player.month.netProfit >= 0 ? 'is-profit' : 'is-loss'}>
                <span>純損益</span>
                <strong>{formatSignedOku(player.month.netProfit)}</strong>
              </div>
              <div>
                <span>手元現金</span>
                <strong>{formatOku(player.cash, 1)}</strong>
              </div>
            </div>
          </div>
        </section>

        {gameOver ? (
          <section className="paper-card management-endcard" aria-labelledby="management-end-title">
            <div className="eyebrow">
              {isRoom
                ? gameOverReason === 'bankrupt'
                  ? 'ROOM ENDED / BANKRUPTCY'
                  : `ROOM ENDED / ${END_YEAR}`
                : gameOverReason === 'bankrupt'
                  ? 'BANKRUPTCY / END OF THE LINE'
                  : `${END_YEAR} / END OF THE TERM`}
            </div>
            <h2 id="management-end-title">
              {isRoom
                ? gameOverReason === 'bankrupt'
                  ? 'ルームは、ここで止まった。'
                  : `${END_YEAR}年、ルームの任期満了。`
                : gameOverReason === 'bankrupt'
                  ? '会社は、ここで止まった。'
                  : `${END_YEAR}年、任期満了。`}
            </h2>
            <p>
              {isRoom
                ? 'ルームの記録は、この画面と企業ランキングに残っている。参加した社長たちの報告書をもう一度読むことができる。'
                : `経営の記録は、この画面と企業ランキングに残っている。${SIMULATION_YEARS}年間の報告書をもう一度読むことができる。`}
            </p>
            <button type="button" className="button button--primary" onClick={onOpenFinish}>
              {isRoom ? 'ルームの経営報告を読む' : '経営報告を読む'}
            </button>
          </section>
        ) : null}

        <section
          className="paper-card action-board"
          aria-labelledby="action-board-title"
          hidden={gameOver}
        >
          <div className="action-board__head">
            <div>
              <div className="eyebrow">NEXT MONTH / {nextLabel}</div>
              <h2 id="action-board-title">経営会議</h2>
            </div>
            <ActionPips used={ACTIONS_PER_MONTH - actionsLeft} total={ACTIONS_PER_MONTH} />
          </div>
          {gameOver ? (
            <p className="action-board__notice">
              観測は終了した。ここまでの経営の記録は残っている。
            </p>
          ) : actionsLeft === 0 ? (
            <p className="action-board__notice">
              行動枠は埋まった。計画を見直すか、このまま翌月を実行する。
            </p>
          ) : (
            <p className="action-board__notice">
              {nextLabel}に向けて、実行する行動を選ぶ。1つにつき行動枠を1つ使う。
            </p>
          )}
          {yearEndSeason ? (
            <div className="year-end-banner">
              <div>
                <span>YEAR-END SALES / 年末商戦</span>
                <strong>{nextLabel}は、ハードもソフトも一年で最も売れる季節。</strong>
              </div>
              <div className="year-end-banner__markets">
                {MARKET_IDS.map((market) => (
                  <span key={market}>
                    {MARKETS[market].name} ハード×{MARKETS[market].seasonalityHardware[nextSeason].toFixed(2)} / ソフト×
                    {MARKETS[market].seasonalitySoftware[nextSeason].toFixed(2)}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="action-grid">
            {cards.map((card, index) => (
              <button
                key={card.kind}
                type="button"
                className={`action-card action-card--${card.tone}`}
                onClick={() => onOpenAction(card.kind)}
                disabled={!card.enabled}
                title={card.enabled ? `${card.title}（行動1）` : card.hint}
                aria-label={`${card.title}（${card.hint}、行動1）`}
              >
                <span className="action-card__top">
                  <span className="action-card__icon">{card.icon}</span>
                  <span className="action-card__number">{String(index + 1).padStart(2, '0')}</span>
                </span>
                <strong>{card.title}</strong>
                <span className="action-card__hint">{card.hint}</span>
                <span className="action-card__cost">行動 1</span>
              </button>
            ))}
          </div>
        </section>

        <section
          className="paper-card plan-card"
          aria-labelledby="plan-title"
          hidden={gameOver}
        >
          <div className="plan-card__head">
            <div>
              <div className="eyebrow">ORDERS FOR {nextLabel}</div>
              <h2 id="plan-title">来月の実行計画</h2>
            </div>
            <span className="paper-card__note">取り消し自由</span>
          </div>
          {queued.length > 0 ? (
            <ol className="plan-list">
              {queued.map((command, index) => {
                const description = describeCommand(command, snapshot, playerId);
                return (
                  <li key={`${command.type}-${index}`}>
                    <span className="plan-list__number">{index + 1}</span>
                    <span className="plan-list__main">
                      <strong>{description.label}</strong>
                      <span>{description.detail}</span>
                    </span>
                    <button
                      type="button"
                      className="icon-button icon-button--paper"
                      onClick={() => onRemoveQueued(index)}
                      aria-label={`計画から削除: ${description.label}`}
                      title="計画から削除"
                    >
                      <XMarkIcon />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="empty-copy">
              まだ計画はない。思いつかなければ、このまま翌月へ進んでもいい。開発は自動で進み、売上は月初に確定する。
            </p>
          )}

          <div className="plan-card__run">
            <div>
              <span className="plan-card__run-label">
                {advanceLabel === '計画を提出' ? '提出' : '翌月へ'}
              </span>
              <strong>{nextLabel}</strong>
              <small>
                {queued.length === 0
                  ? advanceLabel === '計画を提出'
                    ? '計画なしで提出'
                    : '計画なしで実行'
                  : actionsLeft > 0
                    ? `行動枠を${actionsLeft}つ残して${advanceLabel === '計画を提出' ? '提出' : '実行'}`
                    : '行動枠はすべて使用済み'}
              </small>
            </div>
            <button
              type="button"
              className="button button--primary plan-card__run-button"
              onClick={onAdvance}
              disabled={gameOver}
              aria-label={advanceLabel ? `${advanceLabel}（${nextLabel}）` : `${nextLabel}の経営を実行`}
            >
              {advanceLabel ?? 'この計画で翌月へ'}
            </button>
          </div>
        </section>
      </div>

      <aside className="office-layout__side">
        <section
          className="paper-card company-desk"
          style={{ borderTopColor: player.color }}
          aria-labelledby="company-desk-title"
        >
          <div className="company-desk__head">
            <div>
              <div className="eyebrow">PRESIDENT'S DESK</div>
              <h2 id="company-desk-title">{player.name}</h2>
            </div>
            <span className="company-desk__kind">
              {player.kind === 'software' ? 'ソフト専業' : 'ハードメーカー'}
            </span>
          </div>

          <div className="company-desk__stats">
            <div>
              <span>企業価値</span>
              <strong>{formatOku(player.firmValue, 0)}</strong>
            </div>
            <div>
              <span>現金</span>
              <strong>{formatOku(player.cash, 1)}</strong>
            </div>
            <div>
              <span>負債</span>
              <strong>{formatOku(player.debt, 1)}</strong>
            </div>
            <div>
              <span>借入枠</span>
              <strong>{formatOku(player.creditLine, 0)}</strong>
            </div>
            <div>
              <span>販路費用</span>
              <strong>{formatOku(player.month.costs.trade, 1)}</strong>
            </div>
            <div>
              <span>在庫コスト</span>
              <strong>{formatOku(player.month.costs.inventory, 1)}</strong>
            </div>
            <div>
              <span>ブランド</span>
              <strong>{player.brand.toFixed(0)}</strong>
            </div>
            <div>
              <span>開発力</span>
              <strong>{player.softwareStrength.toFixed(0)}</strong>
            </div>
          </div>

          {worldDomination ? (
            <div className="desk-conquest">
              <div className="focus-section-title">
                <span>世界制覇</span>
                <span>WORLD CONQUEST</span>
              </div>
              <div className="desk-conquest__top">
                <strong>
                  {worldDomination.enteredCount}/{worldDomination.marketCount} 市場
                </strong>
                <span className={worldDomination.conquered ? 'is-conquered' : ''}>
                  {worldDomination.conquered
                    ? '制覇'
                    : `世界企業価値 ${worldDomination.globalRank}位`}
                </span>
              </div>
              <div className="desk-conquest__bar" aria-hidden="true">
                <span
                  style={{
                    width: `${(worldDomination.enteredCount / Math.max(1, worldDomination.marketCount)) * 100}%`,
                  }}
                />
              </div>
              <div className="desk-conquest__meta">
                <span>世界売上シェア {formatPercent(worldDomination.globalRevenueShare, 1)}</span>
                <span>{worldDomination.enteredCount}/{worldDomination.marketCount} 市場に進出</span>
              </div>
              <small className="desk-conquest__note">
                {worldDomination.conquered
                  ? '11市場を制覇し、世界企業価値の頂点に立った。'
                  : worldDomination.allMarketsEntered
                    ? '全11市場に進出。世界企業価値1位で世界制覇。'
                    : worldDomination.nextMarkets.length > 0
                      ? `次の開拓候補: ${worldMarketNames(worldDomination.nextMarkets)}`
                      : '接続する市場の販路を整えて、次の地域を開く。'}
              </small>
            </div>
          ) : null}

          {activeConsoleProject ? (
            <div className="hardware-progress">
              <div className="focus-section-title">
                <span>ハード開発中</span>
                <span>IN DEVELOPMENT</span>
              </div>
              <div className="desk-project">
                <strong>{activeConsoleProject.name}</strong>
                <span>{dateLabel(activeConsoleProject.targetLaunchIndex)}発売予定</span>
                <small>
                  {MEDIA_PARTS[activeConsoleProject.design.media].label} / 看板ソフト1本
                  {activeConsoleProject.isEntrant ? '＋協力会社2本' : ''} / ハード開発ライン固定費 2倍
                </small>
              </div>
            </div>
          ) : activeOwnConsoles.length > 0 ? (
            <div className="hardware-progress">
              <div className="focus-section-title">
                <span>自社ハード</span>
                <span>PLATFORM</span>
              </div>
              {activeOwnConsoles.slice(0, 2).map((console) => (
                <div className="desk-project" key={console.id}>
                  <strong>{console.name}</strong>
                  <span>
                    {formatOku(console.price, 0)} / 累計 {formatUnits(console.lifetimeUnits, '台')}
                  </span>
                  <small>
                    今月 {formatUnits(console.month.hardwareUnits, '台')} / 値下げ{" "}
                    {console.priceCutCount}回
                  </small>
                </div>
              ))}
            </div>
          ) : null}

          <div className="desk-advice" hidden={gameOver}>
            <div className="focus-section-title">
              <span>次の一手</span>
              <span>ADVICE</span>
            </div>
            <p>{advice}</p>
            {player.cash < 25 && player.status === 'active' ? (
              <p className="desk-advice__warning">
                現金が細っている。追加販促や新規企画は、入ってくるお金を見て決めたい。
              </p>
            ) : null}
          </div>

          <div className="desk-links">
            <button type="button" className="text-button" onClick={() => onSwitchTab('projects')}>
              開発・製品を見る
              <ChevronRightIcon />
            </button>
            <button type="button" className="text-button" onClick={() => onSwitchTab('trade')}>
              海外・生産を見る
              <ChevronRightIcon />
            </button>
            <button type="button" className="text-button" onClick={() => onSwitchTab('market')}>
              市場・業界を見る
              <ChevronRightIcon />
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}
