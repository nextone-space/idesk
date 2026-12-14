// A — 3 cột gọn: [Đang tập trung + Việc cần làm] · [Ghi chú] · [Lối tắt]. No sidebar, one screen.
import { useDesk, focusOn } from '../store';
import { TopBar } from '../components/TopBar';
import { FocusCard } from '../components/FocusCard';
import { TaskPanel } from '../components/Tasks';
import { NotesPanel } from '../components/Notes';
import { Shortcuts } from '../components/Shortcuts';
import { t } from '@ui/i18n';

export function ModeA() {
  const { state } = useDesk();
  const showFocus = focusOn(state);
  return (
    <div className="shell">
      <TopBar mode="A" />
      <main className="a-main" style={{ flex: 1, minHeight: 0, display: 'flex', flexWrap: 'wrap', gap: 16, padding: '0 24px 24px' }}>
        <div style={{ flex: '1.15 1 440px', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {showFocus && <FocusCard style={{ flex: '0 0 auto' }} />}
          <TaskPanel style={{ flex: 1 }} />
        </div>
        <div style={{ flex: '1 1 380px', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <NotesPanel style={{ flex: 1 }} />
        </div>
        <section aria-label={t('Lối tắt')} className="card scroll" style={{ flex: '0 1 340px', minWidth: 'min(300px, 100%)', minHeight: 0 }}>
          <Shortcuts variant="list" />
        </section>
      </main>
    </div>
  );
}
