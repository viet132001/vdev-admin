import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import type { ProjectTabProps } from './shared';
import { toQuery } from './github/util';
import { groupSources, shortName, type LogSource } from './logview/sources';
import { LogHistogram } from './logview/LogHistogram';
import { ServerHealth } from './logview/ServerHealth';
import { CiPanel } from './logview/CiPanel';

// Server logs and health, read on demand through the agent on the monitoring host. Nothing is stored.

const LIVE_MS = 5_000;
const STATUS_MS = 30_000;

const RANGES = [
  { value: 15, label: '15 phút' },
  { value: 60, label: '1 giờ' },
  { value: 360, label: '6 giờ' },
  { value: 1440, label: '24 giờ' },
  { value: 10080, label: '7 ngày' }
];

const LEVELS = [
  { value: '', label: 'Tất cả' },
  { value: 'error', label: 'Lỗi' },
  { value: 'warn', label: 'Cảnh báo' },
  { value: 'info', label: 'Info' }
];

const tone = (entry: any) => {
  const text = `${entry.level} ${entry.line.slice(0, 120)}`;
  if (/\b(error|critical|fatal)\b/i.test(text)) return 'error';
  return /\bwarn(ing)?\b/i.test(text) ? 'warn' : '';
};

const formatStamp = (ns: string) =>
  new Date(Number(ns.slice(0, -6))).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const ALL = { env: '', host: '', source: '' };

export const ProjectLogs: React.FC<ProjectTabProps> = ({ project }) => {
  const base = `/api/team-projects/${project.id}/logs`;
  const [status, setStatus] = useState<any>(null);
  const [view, setView] = useState<'logs' | 'health' | 'ci'>('logs');
  const [pick, setPick] = useState(ALL);
  const [filters, setFilters] = useState({ minutes: 60, level: '', q: '' });
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<any[]>([]);
  const [histogram, setHistogram] = useState<any[]>([]);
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
    setBusy(true);
    try {
      const query = toQuery({ ...pick, ...filters, before: before || '' });
      const result = await api.get(`${base}?${query}`, { noCache: true });
      if (latest.current !== id) return;
      setEntries((old) => (before ? [...old, ...result.entries] : result.entries));
      // Older pages keep the chart of the whole range
      if (!before) setHistogram(result.histogram || []);
      setNext(result.nextBefore);
      setPaged(!!before);
      setError('');
    } catch (err) {
      if (latest.current !== id) return;
      if (!before) { setEntries([]); setHistogram([]); }
      setError(getErrorMessage(err, 'Không đọc được log'));
    } finally {
      if (latest.current === id) setBusy(false);
    }
  }, [base, pick, filters]);

  const ready = !!status?.enabled && status.online;
  const watching = ready && view === 'logs';
  useEffect(() => { if (watching) load(); }, [watching, load]);
  useEffect(() => {
    // Reloading the newest page would drop the older rows the user asked for
    if (!live || paged || !watching) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, LIVE_MS);
    return () => window.clearInterval(timer);
  }, [live, paged, watching, load]);

  if (!status) return <div className="loading-container">{error || <><span className="spinner" /> Đang tải...</>}</div>;
  if (!status.enabled) return <div className="empty-state"><div style={{ fontWeight: 600 }}>Dự án này chưa bật xem log</div></div>;

  const tree = groupSources(status.sources as LogSource[]);
  const set = (patch: Partial<typeof filters>) => setFilters({ ...filters, ...patch });
  const active = (p: typeof ALL) => (p.env === pick.env && p.host === pick.host && p.source === pick.source ? 'active' : '');
  const title = pick.source ? shortName(pick.source) : pick.host || pick.env.toUpperCase() || 'Tất cả nguồn';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex align-center justify-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="tw-segmented">
          <button type="button" className={view === 'logs' ? 'active' : ''} onClick={() => setView('logs')}>Log</button>
          <button type="button" className={view === 'health' ? 'active' : ''} onClick={() => setView('health')}>Sức khoẻ server</button>
          <button type="button" className={view === 'ci' ? 'active' : ''} onClick={() => setView('ci')}>CI/CD</button>
        </div>
        <div className="tw-segmented" aria-label="Khoảng thời gian">
          {RANGES.map((r) => (
            <button key={r.value} type="button" className={filters.minutes === r.value ? 'active' : ''} onClick={() => set({ minutes: r.value })}>{r.label}</button>
          ))}
        </div>
      </div>

      {!status.online && <div className="lv-note">Máy giám sát chưa kết nối tới VDEV.</div>}

      {view === 'ci' ? (
        <CiPanel base={base} minutes={filters.minutes} ready={ready}
          onCiLogs={() => { setPick({ env: 'ci', host: '', source: '' }); setView('logs'); }} />
      ) : view === 'health' ? (
        <ServerHealth base={base} minutes={filters.minutes} ready={ready}
          onLogs={(env, host) => { setPick({ env, host, source: '' }); setView('logs'); }} />
      ) : (
        <div className="lv-layout">
          <nav className="lv-tree" aria-label="Nguồn log">
            <button type="button" className={`lv-env ${active(ALL)}`} onClick={() => setPick(ALL)}>Tất cả nguồn</button>
            {tree.map((e) => (
              <div key={e.env}>
                <button type="button" className={`lv-env ${e.filter ? active({ ...ALL, env: e.filter }) : ''}`} disabled={!e.filter}
                  onClick={() => setPick({ ...ALL, env: e.filter })}>{e.env.toUpperCase()}</button>
                {e.groups.map((g) => (
                  <div key={g.label}>
                    <div className="lv-kind">{g.label}</div>
                    {g.items.map((s) => (
                      <button key={`${s.host}|${s.source}`} type="button" className={`lv-item ${active(s)}`} title={`${s.source} @ ${s.host}`} onClick={() => setPick(s)}>
                        <span>{shortName(s.source)}</span>
                        <small>{s.host}</small>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </nav>

          <div className="flex flex-col gap-3" style={{ minWidth: 0 }}>
            <form className="lv-bar" onSubmit={(e) => { e.preventDefault(); set({ q: search }); }}>
              <b className="lv-title">{title}</b>
              <div className="tw-segmented" aria-label="Mức log">
                {LEVELS.map((l) => (
                  <button key={l.value} type="button" className={filters.level === l.value ? 'active' : ''} onClick={() => set({ level: l.value })}>{l.label}</button>
                ))}
              </div>
              <input className="form-input lv-search" value={search} maxLength={200} placeholder="Tìm trong log" onChange={(e) => setSearch(e.target.value)} />
              <button type="submit" className="btn btn-secondary btn-sm"><Search size={14} /> Tìm</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !ready} onClick={() => load()}><RefreshCw size={14} /> Tải lại</button>
              <label className="lv-live">
                <input type="checkbox" checked={live} onChange={(e) => { setLive(e.target.checked); if (e.target.checked && ready) load(); }} /> Tự làm mới
              </label>
            </form>

            {error && <div className="lv-note">{error}</div>}
            {histogram.length > 0 && <><div className="lv-panel-title">Số dòng log theo mức</div><LogHistogram buckets={histogram} /></>}
            <div className="lv-panel-title">Log</div>

            {entries.length > 0 ? (
              <div className="lv-list">
                {entries.map((entry, i) => (
                  <div key={`${entry.ts}-${i}`} className={`lv-row ${tone(entry)}`}>
                    <span className="lv-time">{formatStamp(entry.ts)}</span>
                    <span className="lv-source" title={`${entry.source} @ ${entry.host} (${entry.env})`}>{shortName(entry.source)}</span>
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
        </div>
      )}
    </div>
  );
};
