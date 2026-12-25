import type { Retrospective } from '../lib/retrospective';
import { ModalShell } from './ModalShell';
import { YearChapters } from './YearChapters';

interface TimelineModalProps {
  retrospective: Retrospective;
  onClose: () => void;
  onJump: (monthIndex: number) => void;
}

export function TimelineModal({ retrospective, onClose, onJump }: TimelineModalProps) {
  return (
    <ModalShell
      eyebrow="INDUSTRY CHRONICLE"
      title="ここまでの年表"
      subtitle={`${retrospective.finalLabel}。出来事を選ぶと、その月の紙面に戻る。`}
      onClose={onClose}
      wide
    >
      <YearChapters years={retrospective.years} onJump={onJump} />
    </ModalShell>
  );
}
