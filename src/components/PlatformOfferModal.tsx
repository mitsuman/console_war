import { ACTIONS_PER_MONTH } from '../sim/engine';
import { findPlayer } from '../lib/management';
import { formatOku, formatPercent } from '../lib/format';
import { dateLabel } from '../sim/time';
import type { ManagementCommand, MonthSnapshot } from '../sim/types';
import { ModalShell } from './ModalShell';

interface PlatformOfferModalProps {
  snapshot: MonthSnapshot;
  playerId: string;
  queued: ManagementCommand[];
  onClose: () => void;
  onQueue: (command: ManagementCommand) => void;
}

export function PlatformOfferModal({
  snapshot,
  playerId,
  queued,
  onClose,
  onQueue,
}: PlatformOfferModalProps) {
  const player = findPlayer(snapshot, playerId);
  if (!player) return null;
  const activeContracts = snapshot.platformContracts ?? [];
  const offers = (snapshot.platformOffers ?? []).filter((offer) => {
    if (offer.softwareCompanyId !== playerId) return false;
    if (offer.expiresIndex <= snapshot.index) return false;
    const hardware = snapshot.companies.find((company) => company.id === offer.hardwareCompanyId);
    const platform = snapshot.consoles.find((console) => console.id === offer.platformId);
    if (!hardware || hardware.status !== 'active' || !platform || !platform.active) return false;
    return !activeContracts.some(
      (contract) =>
        contract.ipId === offer.ipId &&
        contract.installmentsRemaining > 0 &&
        contract.endIndex >= snapshot.index,
    );
  });
  const actionsFull = queued.length >= ACTIONS_PER_MONTH;

  const respond = (offerId: string, accept: boolean) => {
    onQueue({ type: 'respond-platform-offer', offerId, accept });
    onClose();
  };

  return (
    <ModalShell
      eyebrow="PLATFORM OFFERS / 行動1"
      title="契約提案"
      subtitle="COMハードから、あなたの看板IPの次回作を自社ハードに縛りたいという提案が来ている。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            受諾・拒否は1件につき行動1。受諾すると、該当IPの次の発売から独占契約が働く。提案には期限がある。
          </span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--ghost-dark" onClick={onClose}>
              閉じる
            </button>
          </div>
        </div>
      }
    >
      {offers.length === 0 ? (
        <p className="empty-copy">現在、COMハードからの契約提案はない。</p>
      ) : (
        <div className="platform-offer-list">
          {offers.map((offer) => {
            const hardware = snapshot.companies.find(
              (company) => company.id === offer.hardwareCompanyId,
            );
            const platform = snapshot.consoles.find(
              (console) => console.id === offer.platformId,
            );
            const method =
              offer.method === 'funding'
                ? `資金援助 ${formatOku(offer.funding, 1)}`
                : offer.method === 'royalty'
                  ? `ロイヤルティ ${(offer.royaltyDiscount * 100).toFixed(1)}ポイント減免`
                  : `資本提携 株式${formatPercent(offer.equityStake, 1)}（${formatOku(offer.equityInvestment, 1)}）`;
            const queuedResponse = queued.some(
              (command) =>
                command.type === 'respond-platform-offer' && command.offerId === offer.id,
            );
            return (
              <article className="paper-card platform-offer-card" key={offer.id}>
                <div className="platform-offer-card__top">
                  <div>
                    <div className="eyebrow">
                      {hardware?.shortName ?? 'ハード'} / {platform?.name ?? 'ハード'}
                    </div>
                    <h3>「{offer.ipTitle}」次{offer.installments}作</h3>
                    <p>
                      {offer.method === 'funding'
                        ? '資金援助を受け取り、次回作を対象ハードへ。'
                        : offer.method === 'royalty'
                          ? '対象IPのロイヤルティを減免し、次回作を対象ハードへ。'
                          : '資本提携で株式の一部を渡し、次回作を対象ハードへ。'}
                    </p>
                  </div>
                  <span className="platform-offer-card__deadline">
                    期限 {dateLabel(offer.expiresIndex)}
                  </span>
                </div>
                <dl className="platform-offer-card__terms">
                  <div>
                    <dt>方法</dt>
                    <dd>{method}</dd>
                  </div>
                  <div>
                    <dt>対象</dt>
                    <dd>{platform?.name ?? 'ハード'}</dd>
                  </div>
                  <div>
                    <dt>独占</dt>
                    <dd>次{offer.installments}作</dd>
                  </div>
                </dl>
                <div className="platform-offer-card__actions">
                  <button
                    type="button"
                    className="button button--ghost-dark"
                    disabled={actionsFull || queuedResponse}
                    onClick={() => respond(offer.id, false)}
                  >
                    断る
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={actionsFull || queuedResponse}
                    onClick={() => respond(offer.id, true)}
                  >
                    受諾（行動1）
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
}
