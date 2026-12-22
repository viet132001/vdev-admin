import React, { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../../../services/api';

// Mirrors the Grafana "CI/CD" dashboard: GitHub Actions figures and deploy events

const REFRESH_MS = 30_000;
const DEPLOY_EVENT = /🚀|✅ Deploy|❌|⏪/u;

const duration = (seconds?: number) =>
  seconds === undefined ? '—' : seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

export const CiPanel: React.FC<{ base: string; minutes: number; ready: boolean; onCiLogs: () => void }> = ({ base, minutes, ready, onCiLogs }) => {
  const [ci, setCi] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await api.get(`${base}/ci`, { noCache: true });
      setCi(result.ci);
      setError('');
      const deploy = await api.get(`${base}?env=staging&source=deploy&minutes=${minutes}`, { noCache: true });
      setEvents(deploy.entries.filter((e: any) => DEPLOY_EVENT.test(e.line)).slice(0, 30));
    } catch (err) {
      setError(getErrorMessage(err, 'Không đọc được số liệu CI'));
    }
  }, [base, minutes]);

  useEffect(() => {
    if (!ready) return;
    load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [ready, load]);

  if (!ci) return <div className="lv-note">{error || (ready ? 'Đang lấy số liệu CI...' : '')}</div>;

  return (
    <div className="flex flex-col gap-3">
      {error && <div className="lv-note">{error}</div>}

      <div className="lv-panel-title">Run gần nhất</div>
      <div className="lv-hosts">
        {ci.runs.map((r: any) => (
          <div key={`${r.workflow}|${r.event}|${r.branch}`} className="lv-host lv-run">
            <span>{r.workflow} · {r.event} · {r.branch}</span>
            <b className={r.ok ? 'lv-ok' : 'lv-fail'}>{r.ok === undefined ? '—' : r.ok ? 'Đạt' : 'Lỗi'}</b>
            <span className="lv-note">Chạy {duration(r.seconds)}</span>
          </div>
        ))}
        {!ci.runs.length && <div className="lv-note">Chưa có run nào.</div>}
      </div>

      <div className="lv-panel-title">100 run gần nhất</div>
      {ci.workflows.map((w: any) => {
        const total = w.success + w.failure + w.other;
        return (
          <div key={w.workflow} className="lv-host">
            <div className="flex align-center justify-between gap-2" style={{ flexWrap: 'wrap' }}>
              <b>{w.workflow}</b>
              <span className="lv-note">
                {w.success} đạt · {w.failure} lỗi · {w.other} khác · đang chạy/chờ {w.running}
                {w.running > 0 && ` (lâu nhất ${duration(w.oldestSeconds)})`}
              </span>
            </div>
            <div className="lv-split">
              {total > 0 && (['success', 'failure', 'other'] as const).map((k) => (
                <span key={k} className={k} style={{ width: `${(w[k] / total) * 100}%` }} />
              ))}
            </div>
          </div>
        );
      })}

      <div className="lv-panel-title">Sự kiện deploy staging-test</div>
      {events.length ? (
        <div className="lv-list">
          {events.map((e, i) => (
            <div key={`${e.ts}-${i}`} className="lv-row">
              <span className="lv-time">{new Date(Number(e.ts.slice(0, -6))).toLocaleString('vi-VN')}</span>
              <span className="lv-source">{e.host}</span>
              <span className="lv-line">{e.line}</span>
            </div>
          ))}
        </div>
      ) : <div className="lv-note">Không có sự kiện deploy trong khoảng thời gian đã chọn.</div>}

      <button type="button" className="btn btn-secondary btn-sm lv-more" onClick={onCiLogs}>Xem log máy CI</button>
    </div>
  );
};
