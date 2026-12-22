import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import type { ProjectTabProps } from './shared';
import { toQuery } from './github/util';
import { groupSources, type LogSource } from './logview/sources';
import { LogList } from './logview/LogList';
import { ALL, SourcePicker } from './logview/SourcePicker';
import { LogHistogram } from './logview/LogHistogram';
import { ServerHealth } from './logview/ServerHealth';
import { CiPanel } from './logview/CiPanel';
import { CronPanel } from './logview/CronPanel';

// Server logs and health, read on demand through the agent on the monitoring host. Nothing is stored.

const STATUS_MS = 30_000;

const RANGES = [
  { value: 15, label: '15 phút qua' },
  { value: 60, label: '1 giờ qua' },
  { value: 360, label: '6 giờ qua' },
  { value: 1440, label: '24 giờ qua' },
  { value: 10080, label: '7 ngày qua' }
];

const LEVELS = [
  { value: 'error', label: 'Lỗi' },
  { value: 'warn', label: 'Cảnh báo' },
  { value: '', label: 'Mọi thứ' }
];

export const ProjectLogs: React.FC<ProjectTabProps> = ({ project }) => {
  const base = `/api/team-projects/${project.id}/logs`;
  const [status, setStatus] = useState<any>(null);
  const [view, setView] = useState<'logs' | 'cron' | 'health' | 'ci'>('logs');
  const [pick, setPick] = useState(ALL);
  const [filters, setFilters] = useState({ minutes: 60, level: 'error', q: '', quiet: '1' });
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<any[]>([]);
  const [histogram, setHistogram] = useState<any[]>([]);
  const [next, setNext] = useState<string | null>(null);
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
  if (!status) return <div className="loading-container">{error || <><span className="spinner" /> Đang tải...</>}</div>;
  if (!status.enabled) return <div className="empty-state"><div style={{ fontWeight: 600 }}>Dự án này chưa bật xem log</div></div>;

  const tree = groupSources(status.sources as LogSource[]);
  const set = (patch: Partial<typeof filters>) => setFilters({ ...filters, ...patch });
  const total = (key: string) => histogram.reduce((sum, b) => sum + b[key], 0);
  const range = RANGES.find((r) => r.value === filters.minutes)?.label;
  // One sentence that answers "is something wrong?"
  const errors = total('error');
  const warns = total('warn');
  const summary = filters.level === 'warn' ? `${warns.toLocaleString('vi-VN')} cảnh báo trong ${range}`
    : errors ? `${errors.toLocaleString('vi-VN')} dòng lỗi trong ${range}`
    : `Không thấy lỗi nào trong ${range}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex align-center justify-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="tw-segmented">
          <button type="button" className={view === 'logs' ? 'active' : ''} onClick={() => setView('logs')}>Log</button>
          <button type="button" className={view === 'cron' ? 'active' : ''} onClick={() => setView('cron')}>Cron</button>
          <button type="button" className={view === 'health' ? 'active' : ''} onClick={() => setView('health')}>Máy chủ</button>
          <button type="button" className={view === 'ci' ? 'active' : ''} onClick={() => setView('ci')}>Build & deploy</button>
        </div>
        <select className="form-input lv-range" aria-label="Khoảng thời gian" value={filters.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })}>
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      {!status.online && <div className="lv-note">Máy giám sát chưa kết nối tới VDEV.</div>}

      {view === 'cron' ? (
        <CronPanel base={base} minutes={filters.minutes} ready={ready} />
      ) : view === 'ci' ? (
        <CiPanel base={base} minutes={filters.minutes} ready={ready}
          onCiLogs={() => { setPick({ env: 'ci', host: '', source: '' }); setView('logs'); }} />
      ) : view === 'health' ? (
        <ServerHealth base={base} minutes={filters.minutes} ready={ready}
          onLogs={(env, host) => { setPick({ env, host, source: '' }); setView('logs'); }} />
      ) : (
        <div className="flex flex-col gap-3" style={{ minWidth: 0 }}>
          <SourcePicker tree={tree} pick={pick} onPick={setPick} />

          <form className="lv-bar" onSubmit={(e) => { e.preventDefault(); set({ q: search }); }}>
            <div className="tw-segmented" aria-label="Mức log">
              {LEVELS.map((l) => (
                <button key={l.value} type="button" className={filters.level === l.value ? 'active' : ''} onClick={() => set({ level: l.value })}>
                  {l.label}
                </button>
              ))}
            </div>
            <input className="form-input lv-search" type="search" value={search} maxLength={200} placeholder="Tìm: số đơn, tên lỗi, tên job.."
              aria-label="Tìm trong log" onChange={(e) => { setSearch(e.target.value); if (!e.target.value && filters.q) set({ q: '' }); }} />
            <button type="submit" className="btn btn-secondary btn-sm"><Search size={14} /> Tìm</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !ready} onClick={() => load()}><RefreshCw size={14} /> Tải lại</button>
            {/* Failed cron runs are errors, so the other two levels never contain these lines */}
            {filters.level === '' && (
              <label className="lv-live">
                <input type="checkbox" checked={!!filters.quiet} onChange={(e) => set({ quiet: e.target.checked ? '1' : '' })} /> Ẩn cron chạy bình thường
              </label>
            )}
          </form>

          {error && <div className="lv-note">{error}</div>}
          {!error && filters.level !== '' && histogram.length > 0 && (
            <div className={`lv-summary ${filters.level === 'error' && !errors ? 'ok' : ''}`}>{summary}</div>
          )}

          {entries.length > 0 ? (
            <>
              <div className="lv-note">
                {filters.level ? 'Lỗi giống nhau được gom lại. ' : ''}{filters.level && next ? `Đang gom ${entries.length} dòng mới nhất. ` : ''}Bấm vào một dòng để xem chi tiết.
              </div>
              <LogList entries={entries} grouped={filters.level !== ''} />
              {histogram.length > 0 && (
                <details className="lv-more-chart"><summary>Xem biểu đồ theo thời gian</summary><LogHistogram buckets={histogram} /></details>
              )}
            </>
          ) : !error && ready && (
            <div className="lv-note">
              {busy ? 'Đang lấy log...' : 'Không có gì khớp. '}
              {!busy && filters.minutes < 10080 && <button type="button" className="btn btn-secondary btn-sm" onClick={() => set({ minutes: 10080 })}>Tìm trong 7 ngày</button>}
            </div>
          )}

          {next && (
            <button type="button" className="btn btn-secondary btn-sm lv-more" disabled={busy || !ready} onClick={() => load(next)}>
              {busy ? 'Đang tải...' : 'Xem dòng cũ hơn'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
