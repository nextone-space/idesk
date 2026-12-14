// The dark "Đang tập trung" card: current task, space, steps progress, countdown, controls.
import { useDesk, useFocusClock, useFocusTask } from '../store';
import { SpacePill } from './Tasks';
import { IArrowUR, ICheck, IPause, IPlay } from './icons';
import { t } from '@ui/i18n';

export function FocusControls({ size = 44 }: { size?: number }) {
  const { act } = useDesk();
  const clock = useFocusClock();
  const task = useFocusTask();
  const b: React.CSSProperties = { width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12 };
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <button type="button" onClick={() => act.focus(clock.running ? 'pause' : 'resume')} aria-label={clock.running ? t('Tạm dừng') : t('Tiếp tục')} disabled={!task}
        style={{ ...b, border: 0, background: '#fff', color: 'var(--dark)' }}>
        {clock.running ? <IPause /> : <IPlay />}
      </button>
      <button type="button" onClick={() => act.focus('finish')} aria-label={t('Xong việc này')} disabled={!task} style={{ ...b, border: '1px solid #3A3C44', background: 'transparent', color: '#fff' }}>
        <ICheck size={17} sw={2} />
      </button>
      <button type="button" onClick={() => act.focus('add5')} style={{ ...b, width: 'auto', padding: '0 12px', border: '1px solid #3A3C44', background: 'transparent', color: '#fff', fontSize: 13, fontWeight: 500 }}>{t('+5 phút')}</button>
    </div>
  );
}

export function StepsBar({ done, total, width = 72 }: { done: number; total: number; width?: number }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#C9CBD2' }}>
      <span style={{ width, height: 5, borderRadius: 999, background: '#2E3036', overflow: 'hidden', display: 'block' }}>
        <span style={{ display: 'block', width: total ? `${Math.round((done / total) * 100)}%` : 0, height: '100%', background: 'var(--amber)' }} />
      </span>
      {t('{done}/{total} bước', { done, total })}
    </span>
  );
}

export function FocusCard({ style, compact = false }: { style?: React.CSSProperties; compact?: boolean }) {
  const { state, go } = useDesk();
  const clock = useFocusClock();
  const task = useFocusTask();
  if (!state) return null;
  const stepsDone = task?.steps.filter((s) => s.done).length ?? 0;
  const mins = Math.round(clock.total / 60);
  return (
    <section aria-label={t('Đang tập trung')} className="dark" style={{ background: 'var(--dark)', color: '#fff', borderRadius: 20, padding: compact ? '16px 18px' : '20px 22px', display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: 20, ...style }}>
      <div style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#C9CBD2' }}>
            <span className="dot" style={{ background: 'var(--amber)' }} />{t('Đang tập trung · Phiên {n}', { n: state.focus.session })}
          </span>
          <a href="#/focus" onClick={(e) => { e.preventDefault(); go({ page: 'focus' }); }} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: '#fff', whiteSpace: 'nowrap' }}>
            {t('Toàn màn hình')}<IArrowUR />
          </a>
        </div>
        <h2 className="clamp2" style={{ margin: 0, fontSize: compact ? 17 : 20, lineHeight: 1.3, fontWeight: 600 }}>
          {task ? task.title : t('Chưa chọn việc — bấm ⋯ ở một việc để tập trung')}
        </h2>
        {task && (
          <div style={{ marginTop: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 12 }}>
            <SpacePill id={task.space} dark />
            {task.steps.length > 0 && <StepsBar done={stepsDone} total={task.steps.length} />}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <span className="tabnum" role="timer" aria-label={t('Còn {time}', { time: clock.text })} style={{ fontSize: compact ? 36 : 44, fontWeight: 600, lineHeight: 1, letterSpacing: '-0.02em' }}>{clock.text}</span>
          <span style={{ marginTop: 4, fontSize: 12, color: '#A9ABB3' }}>{t('còn lại / {mins}:00', { mins })}</span>
        </div>
        <FocusControls />
      </div>
    </section>
  );
}
