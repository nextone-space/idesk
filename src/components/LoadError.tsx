// The stored desk cannot be read: say why and let the user keep a copy before starting over.
import { useState } from 'react';
import { api, rawData } from '../local/api';
import { download } from '../local/download';
import { t } from '@ui/i18n';
import { useDesk } from '../store';

export function LoadError({ message }: { message: string }) {
  const { reload } = useDesk();
  const [confirm, setConfirm] = useState(false);
  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <section className="card" role="alert" style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 18 }}>{t('Không mở được bàn làm việc')}</h1>
        <p style={{ margin: 0 }}>{message}</p>
        <button type="button" className="btn" onClick={() => download('simple-desk-raw.json', rawData())}>{t('Tải dữ liệu thô về máy')}</button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
          {t('Tôi hiểu dữ liệu hiện có sẽ bị xoá')}
        </label>
        <button type="button" className="btn" disabled={!confirm} onClick={() => api('POST', '/api/reset').then(reload)} style={{ color: '#A12020', borderColor: '#E7B9B9' }}>{t('Xoá dữ liệu và bắt đầu lại')}</button>
      </section>
    </main>
  );
}
