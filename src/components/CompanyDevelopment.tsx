import { GENRES } from '../sim/data';
import { formatOku, formatUnits } from '../lib/format';
import type { CompanyState, MonthSnapshot } from '../sim/types';
import { dateLabel } from '../sim/time';
import { getHardwareProductionLineMaintenance } from '../sim/engine';
import {
  getDevelopmentLineViews,
  MANAGEMENT_SCALE_LABELS,
  platformName,
} from '../lib/management';

interface CompanyDevelopmentProps {
  company: CompanyState;
  snapshot: MonthSnapshot;
}

function Meter({ value, tone }: { value: number; tone: 'good' | 'neutral' | 'warning' }) {
  return (
    <div className={`progress-bar progress-bar--${tone}`}>
      <span style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function CompanyDevelopment({ company, snapshot }: CompanyDevelopmentProps) {
  if (company.status !== 'active') return null;

  const activeGameProjects = snapshot.gameProjects
    .filter((project) => project.ownerId === company.id && project.status === 'active')
    .sort(
      (a, b) =>
        a.releaseIndex - b.releaseIndex ||
        a.startIndex - b.startIndex ||
        a.title.localeCompare(b.title),
    );
  const activeConsoleProjects = snapshot.consoleProjects
    .filter((project) => project.ownerId === company.id && project.status === 'active')
    .sort((a, b) => a.targetLaunchIndex - b.targetLaunchIndex);
  const activeConsoleProject = activeConsoleProjects[0];
  const namedLines = getDevelopmentLineViews(snapshot, company.id);
  const hardwareLines = company.hardwareDevelopmentLines ?? [];
  const productionLines = company.hardwareProductionLines ?? [];
  const productionCapacity = productionLines.reduce((sum, line) => sum + line.capacity, 0);
  const runningProductionLines = productionLines.filter(
    (line) => !line.paused && line.assignedConsoleId,
  );
  const regularGameProjects = activeGameProjects.filter((project) => !project.isLaunchTitle);
  const slotCount = Math.max(1, company.devSlots);
  const automaticSlots = Array.from({ length: slotCount }, (_, index) => ({
    index: index + 1,
    project: regularGameProjects[index],
  }));
  const hardwareLineStatus =
    hardwareLines.length > 0
      ? '開設済み'
      : company.kind === 'hardware'
        ? '自動経営'
        : '未開設';

  return (
    <>
      <div className="focus-dev">
        <div className="focus-section-title">
          <span>開発ライン</span>
          <span>DEVELOPMENT LINES</span>
        </div>
        <div className="focus-dev-lines">
          {namedLines.length > 0 ? (
            namedLines.map((view) => (
              <div className="focus-dev-line" key={view.line.id}>
                <div className="focus-dev-line__head">
                  <strong>{view.line.name}</strong>
                  <span>{GENRES[view.line.specialty].name}専門</span>
                </div>
                <div className="focus-dev-line__meter">
                  <span>熟練度</span>
                  <Meter
                    value={view.line.proficiency / 100}
                    tone={view.line.proficiency >= 60 ? 'good' : view.line.proficiency >= 40 ? 'neutral' : 'warning'}
                  />
                  <strong>{Math.round(view.line.proficiency)}</strong>
                </div>
                <small>{view.busy ? view.busyReason : '空き'}</small>
              </div>
            ))
          ) : (
            <>
              <div className="focus-dev-line__note">
                COMはソフト開発ラインを自動で編成する。開発枠は{slotCount}本。
              </div>
              {automaticSlots.map((slot) => (
                <div className="focus-dev-line" key={slot.index}>
                  <div className="focus-dev-line__head">
                    <strong>第{slot.index}開発枠</strong>
                    <span>{slot.project ? '自動編成' : '空き'}</span>
                  </div>
                  <small>{slot.project ? slot.project.title : '未編成'}</small>
                </div>
              ))}
            </>
          )}
          <div className="focus-dev-line focus-dev-line--hardware">
            <div className="focus-dev-line__head">
              <strong>ハード開発ライン</strong>
              <span>{hardwareLineStatus}</span>
            </div>
            <small>
              {hardwareLines.length > 0
                ? activeConsoleProject
                  ? `${hardwareLines[0].name} / ${activeConsoleProject.name} を開発中`
                  : `${hardwareLines[0].name} / 待機中`
                : company.kind === 'hardware'
                  ? 'COMは個別のハード開発ラインを管理せず、自動で開発する。'
                  : 'COMは自動判断でハード開発ラインを開設する。'}
            </small>
          </div>
          <div className="focus-dev-line focus-dev-line--hardware">
            <div className="focus-dev-line__head">
              <strong>ハード生産ライン</strong>
              <span>{productionLines.length > 0 ? `${productionLines.length}本` : '未保有'}</span>
            </div>
            <small>
              {productionLines.length > 0
                ? `月産能力 ${formatUnits(productionCapacity, '台')} / 稼働 ${runningProductionLines.length}本 / 月次維持費 ${formatOku(getHardwareProductionLineMaintenance(company), 1)}`
                : '生産ラインがない。ハードの発売には生産ラインの割当が必要。'}
            </small>
          </div>
        </div>
      </div>

      {activeGameProjects.length > 0 ? (
        <div className="focus-dev focus-dev--pipeline">
          <div className="focus-section-title">
            <span>開発中のソフト</span>
            <span>{activeGameProjects.length} TITLES</span>
          </div>
          <div className="focus-dev-projects">
            {activeGameProjects.slice(0, 6).map((project) => {
              const span = Math.max(1, project.releaseIndex - project.startIndex);
              const progress = Math.max(0, Math.min(1, (snapshot.index - project.startIndex) / span));
              const remaining = Math.max(0, project.releaseIndex - snapshot.index);
              const lineName = project.lineId
                ? company.developmentLines?.find((line) => line.id === project.lineId)?.name
                : undefined;
              const kindLabel = project.isLaunchTitle
                ? '看板ソフト'
                : project.isPort
                  ? '移植'
                  : project.isSequel
                    ? '続編'
                    : '新作';
              return (
                <div className="focus-dev-project" key={project.id}>
                  <div className="focus-dev-project__head">
                    <strong>{project.title}</strong>
                    <span className="focus-dev-project__badge">{kindLabel}</span>
                  </div>
                  <div className="focus-dev-project__meta">
                    <span>
                      {platformName(snapshot, project.platformId)} / {GENRES[project.genre].name} /{' '}
                      {MANAGEMENT_SCALE_LABELS[project.scale]}
                    </span>
                    <span>担当: {lineName ?? '自動編成'}</span>
                  </div>
                  <div className="focus-dev-project__meta">
                    <span>{dateLabel(project.releaseIndex)}発売予定</span>
                    <span>{remaining > 0 ? `残り${remaining}か月` : '今月発売'}</span>
                  </div>
                  <Meter
                    value={progress}
                    tone={progress >= 0.75 ? 'good' : progress >= 0.4 ? 'neutral' : 'warning'}
                  />
                </div>
              );
            })}
            {activeGameProjects.length > 6 ? (
              <small className="focus-dev-more">ほか {activeGameProjects.length - 6}本</small>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="focus-dev focus-dev--pipeline">
          <div className="focus-section-title">
            <span>開発中のソフト</span>
            <span>NO TITLES</span>
          </div>
          <p className="focus-dev-empty">開発中のソフトはない。</p>
        </div>
      )}
    </>
  );
}
