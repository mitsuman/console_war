interface ActionPipsProps {
  used: number;
  total: number;
  compact?: boolean;
}

export function ActionPips({ used, total, compact = false }: ActionPipsProps) {
  const remaining = Math.max(0, total - Math.min(total, used));
  return (
    <span
      className={`action-pips ${compact ? 'action-pips--compact' : ''}`}
      aria-label={`行動枠 残り${remaining} / ${total}`}
    >
      <span className="action-pips__dots" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <i key={index} className={index < remaining ? 'is-open' : 'is-used'} />
        ))}
      </span>
      <span className="action-pips__label">
        行動 残り{remaining}/{total}
      </span>
    </span>
  );
}
