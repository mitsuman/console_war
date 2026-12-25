import { useCallback, useEffect, useMemo, useState } from 'react';
import { CompanyFocus } from '../components/CompanyFocus';
import { HardwareMarketPage } from '../components/HardwareMarketPage';
import { SoftwareMarketPage } from '../components/SoftwareMarketPage';
import { WorldMapPage } from '../components/WorldMapPage';
import { CompanyRanking } from '../components/CompanyRanking';
import { FinaleModal } from '../components/FinaleModal';
import { PlayIcon } from '../components/Icons';
import { MarketBoard } from '../components/MarketBoard';
import { Newspaper } from '../components/Newspaper';
import { TimelineModal } from '../components/TimelineModal';
import { TopBar, type WatchSpeed } from '../components/TopBar';
import { buildNewspaper } from '../lib/narrator';
import { buildRetrospective } from '../lib/retrospective';
import { runSimulation } from '../sim/engine';
import { randomSeed } from '../sim/rng';
import { ERA_LABEL, SIMULATION_YEARS, dateLabel } from '../sim/time';
import type { CompanyKind, MarketId } from '../sim/types';

const DEFAULT_SEED = 37;
const DEFAULT_FOCUS = 'globe';
const SPEED_DELAYS: Record<WatchSpeed, number> = { 1: 1500, 3: 560, 10: 190 };

type WatchPage = 'paper' | 'company' | 'hardware' | 'software' | 'world';

function readSeedFromUrl(): number {
  const value = new URLSearchParams(window.location.search).get('seed');
  if (value) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed >>> 0;
  }
  return DEFAULT_SEED;
}

function clampIndex(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

export default function WatchMode() {
  const [seed, setSeed] = useState(readSeedFromUrl);
  const history = useMemo(() => runSimulation(seed), [seed]);
  const lastIndex = history.snapshots.length - 1;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<WatchSpeed>(1);
  const [autoPause, setAutoPause] = useState(true);
  const [focusId, setFocusId] = useState(DEFAULT_FOCUS);
  const [newsMarket, setNewsMarket] = useState<MarketId>(
    () => history.snapshots[0]?.companies.find((company) => company.id === DEFAULT_FOCUS)?.home ?? 'jp',
  );
  const [modal, setModal] = useState<'timeline' | 'finale' | null>(null);
  const [page, setPage] = useState<WatchPage>('paper');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = 'ディスクウォーズ 199X — 観戦モード';
  }, []);

  const isFinal = index >= lastIndex;
  const snapshot = history.snapshots[index];
  const previousSnapshot = index > 0 ? history.snapshots[index - 1] : undefined;

  const initialKindById = useMemo(
    () =>
      Object.fromEntries(
        history.snapshots[0].companies.map((company) => [company.id, company.kind]),
      ) as Record<string, CompanyKind>,
    [history],
  );
  const newspaper = useMemo(
    () => buildNewspaper(snapshot, history, newsMarket),
    [snapshot, history, newsMarket],
  );
  const selectFocus = useCallback(
    (companyId: string) => {
      setFocusId(companyId);
      const company = snapshot.companies.find((candidate) => candidate.id === companyId);
      if (company) setNewsMarket(company.home);
    },
    [snapshot],
  );
  const retrospective = useMemo(() => buildRetrospective(history, index), [history, index]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('seed', String(seed));
    window.history.replaceState(null, '', url);
  }, [seed]);

  useEffect(() => {
    if (!playing) return;
    if (index >= lastIndex) {
      setPlaying(false);
      return;
    }
    const next = index + 1;
    const timer = window.setTimeout(() => {
      setIndex(next);
      if (next >= lastIndex) {
        setPlaying(false);
        setModal('finale');
        return;
      }
      if (autoPause && history.snapshots[next].events.some((event) => event.importance >= 4)) {
        setPlaying(false);
      }
    }, SPEED_DELAYS[speed]);
    return () => window.clearTimeout(timer);
  }, [playing, index, lastIndex, speed, autoPause, history]);

  const togglePlay = useCallback(() => {
    if (index >= lastIndex) return;
    setPlaying((value) => !value);
  }, [index, lastIndex]);

  const stepMonth = useCallback(() => {
    setPlaying(false);
    setIndex((value) => Math.min(lastIndex, value + 1));
  }, [lastIndex]);

  const jumpTo = useCallback(
    (monthIndex: number) => {
      setPlaying(false);
      setIndex(clampIndex(monthIndex, lastIndex));
      setModal(null);
    },
    [lastIndex],
  );

  const closeModal = useCallback(() => setModal(null), []);

  const switchPage = useCallback((next: WatchPage) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openFinale = useCallback(() => {
    setPlaying(false);
    setModal('finale');
  }, []);

  const openTimeline = useCallback(() => {
    setPlaying(false);
    setModal(isFinal ? 'finale' : 'timeline');
  }, [isFinal]);

  const restart = useCallback(() => {
    setIndex(0);
    setPlaying(false);
    setModal(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const newHistory = useCallback(() => {
    let next = randomSeed();
    if (next === seed) next = (next + 1) >>> 0;
    setSeed(next);
    setIndex(0);
    setPlaying(false);
    setModal(null);
    setFocusId(DEFAULT_FOCUS);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [seed]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (modal) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, a')) return;
      if (event.code === 'Space') {
        event.preventDefault();
        togglePlay();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepMonth();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, togglePlay, stepMonth]);

  const openManagement = useCallback(() => {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('mode', 'management');
    url.searchParams.set('seed', String(seed));
    window.location.assign(url.toString());
  }, [seed]);

  const copyShareLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, []);

  return (
    <div className="app-shell">
      <TopBar
        index={index}
        lastIndex={lastIndex}
        playing={playing}
        speed={speed}
        autoPause={autoPause}
        isFinal={isFinal}
        onTogglePlay={togglePlay}
        onStep={stepMonth}
        onSpeedChange={setSpeed}
        onAutoPauseChange={setAutoPause}
        onOpenTimeline={openTimeline}
        onSwitchToManagement={openManagement}
      />

      <nav className="watch-page-nav" aria-label="観戦ページ">
        <button
          type="button"
          className={page === 'paper' ? 'is-active' : ''}
          aria-pressed={page === 'paper'}
          onClick={() => switchPage('paper')}
        >
          業界ウォッチ
        </button>
        <button
          type="button"
          className={page === 'company' ? 'is-active' : ''}
          aria-pressed={page === 'company'}
          onClick={() => switchPage('company')}
        >
          企業情報
        </button>
        <button
          type="button"
          className={page === 'hardware' ? 'is-active' : ''}
          aria-pressed={page === 'hardware'}
          onClick={() => switchPage('hardware')}
        >
          ハード市場
        </button>
        <button
          type="button"
          className={page === 'software' ? 'is-active' : ''}
          aria-pressed={page === 'software'}
          onClick={() => switchPage('software')}
        >
          ソフト市場
        </button>
        <button
          type="button"
          className={page === 'world' ? 'is-active' : ''}
          aria-pressed={page === 'world'}
          onClick={() => switchPage('world')}
        >
          ワールドマップ
        </button>
      </nav>

      {page === 'paper' && index === 0 && !playing ? (
        <section className="intro-strip" aria-label="観戦の開始">
          <div>
            <span className="eyebrow">INDUSTRY WATCH / {ERA_LABEL}</span>
            <h2>COMだけの{SIMULATION_YEARS}年間を、1か月ずつ。</h2>
            <p>
              再生を押すと、紙面と数字が動き出す。重要なニュースの月では自動で止まる。好きな会社を追いながら読める。
            </p>
          </div>
          <button type="button" className="button button--primary button--start" onClick={togglePlay}>
            <PlayIcon />
            <span>観戦をはじめる</span>
          </button>
        </section>
      ) : null}

      {page === 'paper' ? (
        <main className="layout">
          <div className="layout__paper">
            <Newspaper
              snapshot={snapshot}
              newspaper={newspaper}
              market={newsMarket}
              onMarketChange={setNewsMarket}
              isFinal={isFinal}
              onOpenFinale={openFinale}
            />
          </div>
          <aside className="layout__side">
            <MarketBoard history={history} index={index} snapshot={snapshot} market={newsMarket} />
          </aside>
        </main>
      ) : page === 'company' ? (
        <main className="watch-company-main">
          <header className="hardware-market-hero">
            <div>
              <div className="eyebrow">COMPANY FILES / ALL COMPANIES</div>
              <h2>企業情報</h2>
              <p>
                企業ランキングから会社を選び、企業価値、開発ライン、生産ライン、
                開発パイプライン、月次損益を確認する。
              </p>
            </div>
            <div className="hardware-market-hero__meta">
              <span>SELECTED MONTH</span>
              <strong>{dateLabel(index)}</strong>
              <small>{snapshot.companies.length}社 / 企業価値順</small>
            </div>
          </header>
          <div className="layout layout--company">
            <div className="layout__paper">
              <CompanyFocus
                companyId={focusId}
                snapshot={snapshot}
                history={history}
                initialKindById={initialKindById}
              />
            </div>
            <aside className="layout__side">
              <CompanyRanking
                snapshot={snapshot}
                previousSnapshot={previousSnapshot}
                focusId={focusId}
                initialKindById={initialKindById}
                onSelect={selectFocus}
              />
            </aside>
          </div>
        </main>
      ) : page === 'hardware' ? (
        <main className="watch-hardware-main">
          <HardwareMarketPage history={history} index={index} />
        </main>
      ) : page === 'world' ? (
        <main className="watch-hardware-main">
          <WorldMapPage history={history} index={index} />
        </main>
      ) : (
        <main className="watch-hardware-main">
          <SoftwareMarketPage history={history} index={index} />
        </main>
      )}

      <footer className="site-footer">
        <div className="footer-copy">
          <span className="eyebrow">DISC WARS 199X / WATCH MODE PROTOTYPE</span>
          <p>
            円盤は、安い。だから、在庫という賭けになる。— ROMカートリッジ期からCD-ROM、DVD-ROMへ。25年のゲーム産業を、日本・北米・欧州それぞれの業界紙で追う観戦用シミュレーション。
          </p>
          <small>
            企業・製品・出来事はすべてフィクション。パッケージ販売が中心。経営モードでは、輸出入、現地化、開発ライン、生産・在庫、損益計算まで扱う。
          </small>
        </div>
        <div className="footer-actions">
          <span className="seed-badge">観測シード <b>{seed}</b></span>
          <button type="button" className="button button--ghost-dark" onClick={copyShareLink}>
            {copied ? 'コピーしました' : '観戦URLをコピー'}
          </button>
          <button type="button" className="button button--primary" onClick={newHistory}>
            別の歴史を見る
          </button>
        </div>
      </footer>

      {modal === 'timeline' ? (
        <TimelineModal retrospective={retrospective} onClose={closeModal} onJump={jumpTo} />
      ) : null}
      {modal === 'finale' ? (
        <FinaleModal
          retrospective={retrospective}
          history={history}
          onClose={closeModal}
          onJump={jumpTo}
          onRestart={restart}
          onNewHistory={newHistory}
        />
      ) : null}
    </div>
  );
}
