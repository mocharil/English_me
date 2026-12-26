import { useSyncStatus } from '../lib/sync';
import { navigate } from '../lib/nav';

function ago(ts: number | null): string {
  if (!ts) return '';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'barusan';
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} jam lalu` : `${Math.round(h / 24)} hari lalu`;
}

export function ConnectionBadge() {
  const st = useSyncStatus();
  let cls = 'offline';
  let text = 'Tersimpan di perangkat ini';
  if (st.email && st.online) {
    cls = st.pending ? 'partial' : 'online';
    text = st.syncing ? 'Menyimpan ke cloud…' : st.pending ? 'Menunggu sinkron…' : `Tersimpan di cloud ${ago(st.lastSync)}`;
  } else if (st.email) {
    cls = 'partial';
    text = st.pending ? `Offline, ${st.pending} perubahan menunggu` : 'Offline, progres aman';
  } else if (st.configured) {
    cls = 'warn';
    text = 'Belum masuk, progres belum di cloud';
  }
  return (
    <button className={`conn ${cls}`} onClick={() => navigate('/settings')} title="Status penyimpanan progres">
      <span className="dot" /> <span className="conn-text">{text}</span>
    </button>
  );
}
