import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import type { ProjectTabProps } from './shared';
import { toQuery } from './github/util';

// Server logs, read on demand through the agent on the monitoring host. Nothing is stored.

const LIVE_MS = 5_000;
const STATUS_MS = 30_000;

const RANGES = [
  { value: 15, label: '15 phút' },
  { value: 60, label: '1 giờ' },
  { value: 360, label: '6 giờ' },
  { value: 1440, label: '24 giờ' },
  { value: 10080, label: '7 ngày' }
];

const tone = (entry: any) => {
  const text = `${entry.level} ${entry.line.slice(0, 120)}`;
  if (/\b(error|critical|fatal)\b/i.test(text)) return 'error';
  return /\bwarn(ing)?\b/i.test(text) ? 'warn' : '';
};

const formatStamp = (ns: string) =>
  new Date(Number(ns.slice(0, -6))).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export const ProjectLogs: React.FC<ProjectTabProps> = ({ project }) => {
  const base = `/api/team-projects/${project.id}/logs`;
  const [status, setStatus] = useState<any>(null);
  const [filters, setFilters] = useState({ server: '', source: '', minutes: 60, q: '' });
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<any[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [paged, setPaged] = useState(false);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Only the answer to the latest request is shown
  const latest = useRef(0);

  useEffect(() => {
    const load = () => api.get(`${base}/status`, { noCache: true })
      .then(setStatus)
      .catch((err) => setError(getErrorMessage(err, 'Không kiểm tra được trạng thái log')));
    load();
    const timer = window.setInterval(load, STATUS_MS);
    return () => window.clearInterval(timer);
  }, [base]);

  const load = useCallback(async (before?: string) => {
    const id = ++latest.current;
    const [env, host] = filters.server.split('|');
    setBusy(true);
    try {
      const query = toQuery({ env: env || '', host: host || '', source: filters.source, q: filters.q, minutes: filters.minutes, before: before || '' });
      const result = await api.get(`${base}?${query}`, { noCache: true });
      if (latest.current !== id) return;
      setEntries((old) => (before ? [...old, ...result.entries] : result.entries));
      setNext(result.nextBefore);
      setPaged(!!before);
      setError('');
    } catch (err) {
      if (latest.current !== id) return;
      if (!before) setEntries([]);
      setError(getErrorMessage(err, 'Không đọc được log'));
    } finally {
      if (latest.current === id) setBusy(false);
    }
  }, [base, filters]);

  const ready = !!status?.enabled && status.online;
  useEffect(() => { if (ready) load(); }, [ready, load]);
  useEffect(() => {
    // Reloading the newest page would drop the older rows the user asked for
    if (!live || paged || !ready) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, LIVE_MS);
    return () => window.clearInterval(timer);
  }, [live, paged, ready, load]);

  if (!status) return <div className="loading-container">{error || <><span className="spinner" /> Đang tải...</>}</div>;
  if (!status.enabled) return <div className="empty-state"><div style={{ fontWeight: 600 }}>Dự án này chưa bật xem log</div></div>;

  const sources: any[] = status.sources;
  const servers = [...new Set(sources.map((s) => `${s.env}|${s.host}`))].sort();
  const names = [...new Set(sources.filter((s) => !filters.server || `${s.env}|${s.host}` === filters.server).map((s) => s.source))].sort();
  const set = (patch: Partial<typeof filters>) => setFilters({ ...filters, ...patch });

  return (
    <div className="flex flex-col gap-3">
      <form className="lv-bar" onSubmit={(e) => { e.preventDefault(); set({ q: search }); }}>
        <select className="form-input" value={filters.server} aria-label="Server" onChange={(e) => set({ server: e.target.value, source: '' })}>
          <option value="">Mọi server</option>
          {servers.map((s) => <option key={s} value={s}>{s.split('|').filter(Boolean).join(' · ')}</option>)}
        </select>
        <select className="form-input" value={filters.source} aria-label="Nguồn log" onChange={(e) => set({ source: e.target.value })}>
          <option value="">Mọi nguồn</option>
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select className="form-input" value={filters.minutes} aria-label="Khoảng thời gian" onChange={(e) => set({ minutes: Number(e.target.value) })}>
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <input className="form-input lv-search" value={search} maxLength={200} placeholder="Tìm trong log (phân biệt hoa thường)" onChange={(e) => setSearch(e.target.value)} />
        <button type="submit" className="btn btn-secondary btn-sm"><Search size={14} /> Tìm</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !ready} onClick={() => load()}><RefreshCw size={14} /> Tải lại</button>
        <label className="lv-live">
          <input type="checkbox" checked={live} onChange={(e) => { setLive(e.target.checked); if (e.target.checked && ready) load(); }} /> Tự làm mới
        </label>
      </form>

      {!status.online && <div className="lv-note">Máy giám sát chưa kết nối tới VDEV.</div>}
      {error && <div className="lv-note">{error}</div>}

      {entries.length > 0 ? (
        <div className="lv-list">
          {entries.map((entry, i) => (
            <div key={`${entry.ts}-${i}`} className={`lv-row ${tone(entry)}`}>
              <span className="lv-time">{formatStamp(entry.ts)}</span>
              <span className="lv-source" title={`${entry.env} · ${entry.host}`}>{entry.host} · {entry.source}</span>
              <span className="lv-line">{entry.line}</span>
            </div>
          ))}
        </div>
      ) : !error && ready && (
        <div className="lv-note">{busy ? 'Đang lấy log...' : 'Không có dòng log nào khớp bộ lọc.'}</div>
      )}

      {next && (
        <button type="button" className="btn btn-secondary btn-sm lv-more" disabled={busy || !ready} onClick={() => load(next)}>
          {busy ? 'Đang tải...' : 'Xem dòng cũ hơn'}
        </button>
      )}
    </div>
  );
};
