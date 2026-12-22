import React from 'react';

export const formatClock = (ms: number, withDay = false) =>
  new Date(ms).toLocaleString('vi-VN', withDay
    ? { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }
    : { hour: '2-digit', minute: '2-digit' });

/** Number of log lines over time, stacked by level */
export const LogHistogram: React.FC<{ buckets: any[] }> = ({ buckets }) => {
  const max = Math.max(1, ...buckets.map((b) => b.error + b.warn + b.other));
  const sum = (key: string) => buckets.reduce((total, b) => total + b[key], 0);
  const first = Number(buckets[0].t);
  const last = Number(buckets[buckets.length - 1].t);
  const withDay = last - first > 20 * 3600_000;

  return (
    <div className="lv-chart">
      <div className="lv-legend">
        <span><i className="error" /> Lỗi {sum('error').toLocaleString('vi-VN')}</span>
        <span><i className="warn" /> Cảnh báo {sum('warn').toLocaleString('vi-VN')}</span>
        <span><i className="other" /> Khác {sum('other').toLocaleString('vi-VN')}</span>
      </div>
      <div className="lv-bars">
        {buckets.map((b) => (
          <div key={b.t} className="lv-col" title={`${formatClock(Number(b.t), true)}\nLỗi ${b.error} · Cảnh báo ${b.warn} · Khác ${b.other}`}>
            {(['error', 'warn', 'other'] as const).map((level) => b[level] > 0 && (
              <span key={level} className={level} style={{ height: `${(b[level] / max) * 100}%` }} />
            ))}
          </div>
        ))}
      </div>
      <div className="lv-axis"><span>{formatClock(first, withDay)}</span><span>{formatClock(last, withDay)}</span></div>
    </div>
  );
};
