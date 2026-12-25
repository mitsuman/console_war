import { dateLabel } from '../sim/time';
import { BriefcaseIcon, ListIcon, PauseIcon, PlayIcon, SparkIcon, StepIcon } from './Icons';

export type WatchSpeed = 1 | 3 | 10;

interface TopBarProps {
  index: number;
  lastIndex: number;
  playing: boolean;
  speed: WatchSpeed;
  autoPause: boolean;
  isFinal: boolean;
  onTogglePlay: () => void;
  onStep: () => void;
  onSpeedChange: (speed: WatchSpeed) => void;
  onAutoPauseChange: (value: boolean) => void;
  onOpenTimeline: () => void;
  onSwitchToManagement: () => void;
}

const SPEEDS: WatchSpeed[] = [1, 3, 10];

export function TopBar({
  index,
  lastIndex,
  playing,
  speed,
  autoPause,
  isFinal,
  onTogglePlay,
  onStep,
  onSpeedChange,
  onAutoPauseChange,
  onOpenTimeline,
  onSwitchToManagement,
}: TopBarProps) {
  const progress = (index / Math.max(1, lastIndex)) * 100;

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span className="disc-logo" aria-hidden="true" />
        <div className="brand-copy">
          <div className="brand-title">
            ディスクウォーズ <span>199X</span>
          </div>
          <div className="brand-sub">観戦モード / COM ONLY</div>
        </div>
      </div>

      <div className="topbar__now">
        <div className="now-date">{dateLabel(index)}</div>
        <div className="now-meta">
          第{index + 1}号 / 全{lastIndex + 1}号
        </div>
        <div className="progress" aria-label={`進行度 ${Math.round(progress)}%`}>
          <span style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      </div>

      <div className="topbar__controls">
        <button
          type="button"
          className="button button--primary"
          onClick={onTogglePlay}
          disabled={isFinal}
          aria-label={isFinal ? '観戦終了' : playing ? '一時停止' : '再生'}
          title={isFinal ? '観戦終了' : playing ? '一時停止' : '再生'}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
          <span>{isFinal ? '観戦終了' : playing ? '停止' : '再生'}</span>
        </button>
        <button
          type="button"
          className="button button--step"
          onClick={onStep}
          disabled={isFinal}
          aria-label="1か月進む"
          title="1か月進む"
        >
          <StepIcon />
          <span>1か月</span>
        </button>

        <div className="speed-control" role="group" aria-label="再生速度">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              className={`speed-button ${speed === value ? 'is-active' : ''}`}
              aria-pressed={speed === value}
              onClick={() => onSpeedChange(value)}
              title={`${value}倍速`}
            >
              {value}×
            </button>
          ))}
        </div>

        <label className="toggle auto-pause" title="重要なニュースの月で再生を止める">
          <input
            type="checkbox"
            checked={autoPause}
            onChange={(event) => onAutoPauseChange(event.target.checked)}
            aria-label="重要なニュースの月で自動停止"
          />
          <span className="toggle__track" aria-hidden="true" />
          <span className="toggle__label">重要ニュースで停止</span>
        </label>

        <button
          type="button"
          className="button button--ghost timeline-button"
          onClick={onOpenTimeline}
          aria-label={isFinal ? '業界史を読む' : '年表を開く'}
        >
          {isFinal ? <SparkIcon /> : <ListIcon />}
          <span>{isFinal ? '業界史' : '年表'}</span>
        </button>
        <button
          type="button"
          className="button button--mode-switch"
          onClick={onSwitchToManagement}
          aria-label="経営モードへ"
          title="経営モードへ"
        >
          <BriefcaseIcon />
          <span>経営モード</span>
        </button>
      </div>
    </header>
  );
}
