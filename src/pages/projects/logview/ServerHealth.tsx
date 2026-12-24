import React, { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../../../services/api';

const REFRESH_MS = 30_000;
const METERS = [
  { key: 'cpu', label: 'CPU' },
  { key: 'ram', label: 'RAM' },
  { key: 'disk', label: 'Đĩa' }
] as const;

const tone = (value: number) => (value >= 90 ? 'error' : value >= 75 ? 'warn' : '');

const formatBytes = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;

// "1,8" / "125": one decimal only where it matters
const gb = (bytes: number) => {
  const value = bytes / 1024 ** 3;
  return value.toLocaleString('vi-VN', { maximumFractionDigits: value < 10 ? 1 : 0 });
};

/** What the machine has, next to how much of it is in use. Empty for hosts whose agent is too old to say. */
const capacity = (host: any, key: 'cpu' | 'ram' | 'disk', percent?: number) => {
  if (key === 'cpu') return host.cores ? `${host.cores} nhân` : '';
  const total: number | undefined = key === 'ram' ? host.ramBytes : host.diskBytes;
  if (!total) return '';
  return percent === undefined ? `${gb(total)} GB` : `${gb((total * percent) / 100)} / ${gb(total)} GB`;
};

/** Line over 0–100 % */
const Sparkline: React.FC<{ values: number[] }> = ({ values }) => (
  <svg className="lv-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
    <polyline points={values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${29 - (v / 100) * 28}`).join(' ')} />
  </svg>
);

export const ServerHealth: React.FC<{ base: string; minutes: number; ready: boolean; onLogs: (env: string, host: string) => void }> = ({ base, minutes, ready, onLogs }) => {
  const [hosts, setHosts] = useState<any[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await api.get(`${base}/health?minutes=${minutes}`, { noCache: true });
      setHosts(result.health || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Không đọc được số đo'));
    }
  }, [base, minutes]);

  useEffect(() => {
    if (!ready) return;
    load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [ready, load]);

  if (error) return <div className="lv-note">{error}</div>;
  if (!hosts) return <div className="lv-note">{ready ? 'Đang lấy số đo...' : ''}</div>;
  if (!hosts.length) return <div className="lv-note">Chưa máy nào gửi số đo.</div>;

  return (
    <div className="lv-hosts">
      {hosts.map((h) => (
        <div key={`${h.env}|${h.host}`} className="lv-host">
          <div className="flex align-center justify-between gap-2">
            <b>{h.host}</b>
            {h.env && <span className="badge">{h.env}</span>}
          </div>
          {METERS.map(({ key, label }) => {
            const values: number[] = h[key] || [];
            const now = values[values.length - 1];
            return (
              <div key={key} className={`lv-meter ${now === undefined ? '' : tone(now)}`}>
                <span className="lv-meter-label">{label}<small>{capacity(h, key, now)}</small></span>
                <Sparkline values={values} />
                <b>{now === undefined ? '—' : `${Math.round(now)}%`}</b>
              </div>
            );
          })}
          {h.containers.length > 0 && (
            <div className="lv-containers">
              <div>Container dùng nhiều RAM</div>
              {h.containers.map((c: any) => (
                <div key={c.name}><span title={c.name}>{c.name}</span><span>{formatBytes(c.bytes)}</span></div>
              ))}
            </div>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onLogs(h.env, h.host)}>Xem log máy này</button>
        </div>
      ))}
    </div>
  );
};
