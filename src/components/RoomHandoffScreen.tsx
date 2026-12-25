interface RoomHandoffScreenProps {
  seed: number;
  nextSeatNumber: number;
  totalSeats: number;
  nextCompanyName: string;
  fileName: string;
  resolvedMonthLabel?: string;
  latestHeadline?: string;
  latestDeck?: string;
  submitted?: boolean;
  onDownload: () => void;
  onTitle: () => void;
}

export function RoomHandoffScreen({
  seed,
  nextSeatNumber,
  totalSeats,
  nextCompanyName,
  fileName,
  resolvedMonthLabel,
  latestHeadline,
  latestDeck,
  submitted = true,
  onDownload,
  onTitle,
}: RoomHandoffScreenProps) {
  return (
    <div className="handoff-screen">
      <header className="handoff-top">
        <div className="setup-brand">
          <span className="disc-logo" aria-hidden="true" />
          <div>
            <div className="brand-title">
              ディスクウォーズ <span>199X</span>
            </div>
            <div className="brand-sub">RELAY ROOM / 非同期リレー</div>
          </div>
        </div>
        <span className="handoff-top__meta">観測シード {seed}</span>
      </header>
      <main className="handoff-main">
        <section className="handoff-card">
          <div className="eyebrow">RELAY HANDOFF / SEAT {nextSeatNumber} OF {totalSeats}</div>
          <h1>{resolvedMonthLabel ? '決算完了。ファイルを次の社長へ。' : '計画を、次の社長へ。'}</h1>
          <p className="handoff-lead">
            {resolvedMonthLabel
              ? `${resolvedMonthLabel}の経営を決算した。次の社長がこのファイルを開くと、続きから計画できる。`
              : 'あなたの計画をルームファイルに保存した。今度は次の社長にファイルを渡す番だ。'}
          </p>

          {resolvedMonthLabel && latestHeadline ? (
            <div className="handoff-result">
              <span>最新の業界紙</span>
              <strong>{latestHeadline}</strong>
              {latestDeck ? <p>{latestDeck}</p> : null}
            </div>
          ) : submitted ? (
            <div className="handoff-result handoff-result--plain">
              <span>提出済み</span>
              <strong>計画はファイルに保存されている。</strong>
              <p>ファイルを次の社長へ渡すまで、この端末で次の席を操作しない。</p>
            </div>
          ) : null}

          <div className="handoff-next">
            <div>
              <span>次の社長</span>
              <strong>社長{nextSeatNumber}</strong>
              <small>{nextCompanyName}</small>
            </div>
            <div>
              <span>ルームファイル</span>
              <strong>{fileName}</strong>
              <small>設定画面の「ルームファイルを開く」から再開できる。</small>
            </div>
          </div>

          <div className="handoff-actions">
            <button type="button" className="button button--primary" onClick={onDownload}>
              ルームファイルを保存
            </button>
            <button type="button" className="button button--ghost" onClick={onTitle}>
              タイトルへ戻る
            </button>
          </div>
          <p className="handoff-note">
            サーバーは使わない。ファイルの受け渡しが、そのまま次のターンになる。
            ファイルには進行状況と提出済みの計画が入っている。
          </p>
        </section>
      </main>
    </div>
  );
}
