import type {
  CompanyState,
  ConsoleState,
  EventImportance,
  EventKind,
  EventTone,
  GameState,
  History,
  MonthSnapshot,
  SimEvent,
} from '../sim/types';
import { START_YEAR, yearOf } from '../sim/time';
import { formatUnits } from './format';

export interface RetroEvent {
  id: string;
  monthIndex: number;
  headline: string;
  deck: string;
  importance: number;
  kind: EventKind;
  tone: EventTone;
}

export interface YearChapter {
  year: number;
  summary: string;
  events: RetroEvent[];
}

export interface EntrantStory {
  companyId: string;
  companyName: string;
  color: string;
  entryIndex: number;
  entryHeadline: string;
  launches: Array<{ consoleId: string; name: string; monthIndex: number }>;
  finalStatus: 'active' | 'bankrupt';
  finalValue: number;
  finalInstalledBase: number;
  launched: boolean;
}

export interface Retrospective {
  throughIndex: number;
  isFinal: boolean;
  champion?: CompanyState;
  years: YearChapter[];
  topGames: GameState[];
  topConsoles: ConsoleState[];
  companies: CompanyState[];
  entrants: EntrantStory[];
  stats: {
    hardwareUnits: number;
    softwareUnits: number;
    millionSellers: number;
    priceCuts: number;
    bankruptcies: number;
    entries: number;
  };
  finalLabel: string;
}

function eventToRetro(event: SimEvent): RetroEvent {
  return {
    id: event.id,
    monthIndex: event.monthIndex,
    headline: event.headline,
    deck: event.deck,
    importance: event.importance,
    kind: event.kind,
    tone: event.tone,
  };
}

function chapterEventsForYear(
  events: SimEvent[],
  year: number,
  throughIndex: number,
): RetroEvent[] {
  const inYear = events.filter(
    (event) => yearOf(event.monthIndex) === year && event.monthIndex <= throughIndex,
  );
  const rank = (event: SimEvent) => {
    let score = event.importance * 100;
    if (event.importance <= 2 && event.kind === 'market') score -= 50;
    if (event.kind === 'console_launch') score += 20;
    if (event.kind === 'hardware_entry') score += 15;
    if (event.kind === 'bankruptcy') score += 15;
    if (event.kind === 'million') score += 5;
    return score;
  };
  const sorted = [...inYear].sort((a, b) => rank(b) - rank(a) || a.monthIndex - b.monthIndex);
  const selected = sorted.slice(0, 5);
  return selected
    .sort((a, b) => a.monthIndex - b.monthIndex)
    .map(eventToRetro);
}

function entrantsFor(snapshot: MonthSnapshot, events: SimEvent[]): EntrantStory[] {
  const entryEvents = events
    .filter((event) => event.kind === 'hardware_entry' && event.monthIndex <= snapshot.index)
    .sort((a, b) => a.monthIndex - b.monthIndex);
  const seen = new Set<string>();
  const stories: EntrantStory[] = [];
  for (const event of entryEvents) {
    if (!event.companyId || seen.has(event.companyId)) continue;
    seen.add(event.companyId);
    const company = snapshot.companies.find((candidate) => candidate.id === event.companyId);
    if (!company) continue;
    const launchEvents = events
      .filter(
        (candidate) =>
          candidate.kind === 'console_launch' &&
          candidate.companyId === event.companyId &&
          candidate.monthIndex >= event.monthIndex &&
          candidate.monthIndex <= snapshot.index,
      )
      .sort((a, b) => a.monthIndex - b.monthIndex);
    const launches = launchEvents
      .map((launch) => {
        const console = snapshot.consoles.find((candidate) => candidate.id === launch.consoleId);
        return console
          ? { consoleId: console.id, name: console.name, monthIndex: launch.monthIndex }
          : undefined;
      })
      .filter((launch): launch is { consoleId: string; name: string; monthIndex: number } => Boolean(launch));
    const ownedConsoles = snapshot.consoles.filter((console) => console.ownerId === company.id);
    const finalInstalledBase = ownedConsoles.reduce(
      (sum, console) =>
        sum + console.installedBase.jp + console.installedBase.na + console.installedBase.eu,
      0,
    );
    stories.push({
      companyId: company.id,
      companyName: company.name,
      color: company.color,
      entryIndex: event.monthIndex,
      entryHeadline: event.headline,
      launches,
      finalStatus: company.status,
      finalValue: company.firmValue,
      finalInstalledBase,
      launched: launches.length > 0,
    });
  }
  return stories;
}

function yearSummary(
  snapshots: MonthSnapshot[],
  year: number,
  throughIndex: number,
): string {
  const yearSnapshots = snapshots.filter(
    (snapshot) => yearOf(snapshot.index) === year && snapshot.index <= throughIndex,
  );
  const last = yearSnapshots[yearSnapshots.length - 1];
  const hardwareUnits = yearSnapshots.reduce((sum, snapshot) => sum + snapshot.market.hardwareUnits, 0);
  const softwareUnits = yearSnapshots.reduce((sum, snapshot) => sum + snapshot.market.softwareUnits, 0);
  return `ハード${formatUnits(hardwareUnits, '台')} / ソフト${formatUnits(softwareUnits, '本')} / CD ${last ? Math.round(last.market.cdHardwareShare * 100) : 0}%・DVD ${last ? Math.round(last.market.dvdHardwareShare * 100) : 0}%`;
}

export function buildRetrospective(history: History, throughIndex: number): Retrospective {
  const snapshots = history.snapshots.slice(0, throughIndex + 1);
  const snapshot = snapshots[snapshots.length - 1];
  const events = snapshots.flatMap((item) => item.events);
  const startYear = history.startYear;
  const endYear = yearOf(throughIndex);
  const years: YearChapter[] = [];
  for (let year = startYear; year <= endYear; year += 1) {
    years.push({
      year,
      summary: yearSummary(history.snapshots, year, throughIndex),
      events: chapterEventsForYear(events, year, throughIndex),
    });
  }

  const allGames = [...snapshot.games].sort((a, b) => b.lifetimeUnits - a.lifetimeUnits);
  const allConsoles = [...snapshot.consoles].sort((a, b) => b.lifetimeUnits - a.lifetimeUnits);
  const companies = [...snapshot.companies].sort((a, b) => b.firmValue - a.firmValue);
  const activeCompanies = companies.filter((company) => company.status === 'active');
  const millionSellers = snapshot.games.filter(
    (game) => !game.isLegacy && !game.isPort && game.lifetimeUnits >= 1_000_000,
  ).length;

  const hardwareUnits = snapshots.reduce((sum, item) => sum + item.market.hardwareUnits, 0);
  const softwareUnits = snapshots.reduce((sum, item) => sum + item.market.softwareUnits, 0);

  return {
    throughIndex,
    isFinal: throughIndex === history.snapshots.length - 1,
    champion: (activeCompanies.length > 0 ? activeCompanies : companies)[0],
    years,
    topGames: allGames.slice(0, 6),
    topConsoles: allConsoles.slice(0, 5),
    companies,
    entrants: entrantsFor(snapshot, events),
    stats: {
      hardwareUnits,
      softwareUnits,
      millionSellers,
      priceCuts: events.filter((event) => event.kind === 'price_cut').length,
      bankruptcies: events.filter((event) => event.kind === 'bankruptcy').length,
      entries: events.filter((event) => event.kind === 'hardware_entry').length,
    },
    finalLabel: `${START_YEAR}年1月〜${yearOf(throughIndex)}年${snapshot.month}月`,
  };
}

export function eventImportanceLabel(importance: EventImportance): string {
  if (importance >= 5) return '速報';
  if (importance === 4) return '重要';
  if (importance === 3) return '注目';
  return '';
}
