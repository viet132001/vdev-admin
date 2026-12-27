// Trình độ của người học: bậc ước lượng, quy đổi TOEIC / IELTS, số từ, chuỗi ngày học, số bài (GET admin/progress)
import React, { useEffect, useState } from 'react';
import { getErrorMessage } from '../../services/api';
import { getProgress, type EnglishProgress } from './englishApi';

const muted: React.CSSProperties = { fontSize: '0.78rem', color: 'var(--text-muted)' };

const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string }> = ({ label, value, hint }) => (
  <div style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', minWidth: 0 }}>
    <div style={muted}>{label}</div>
    <div style={{ fontSize: '1.25rem', fontWeight: 700, margin: '2px 0' }}>{value}</div>
    {hint && <div style={muted}>{hint}</div>}
  </div>
);

// `version` changes whenever days or attempts may have changed, so the numbers follow
export const ProgressCard: React.FC<{ userId: string; version: string }> = ({ userId, version }) => {
  const [progress, setProgress] = useState<EnglishProgress | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    getProgress(userId).then(
      (p) => { if (live) { setProgress(p); setError(''); } },
      (err) => { if (live) setError(getErrorMessage(err, 'Không tải được trình độ')); }
    );
    return () => { live = false; };
  }, [userId, version]);

  if (error) return <div className="card" style={{ ...muted, marginBottom: 16 }}>{error}</div>;
  if (!progress) return null;
  const { level, toeic, ielts, vocabulary, lessons, streak } = progress;
  const levelHint = !level.estimated
    ? 'Chưa nộp bài nào'
    : level.readyForNext
      ? 'Điểm gần đây cao: có thể lên bậc'
      : level.estimated !== level.current
        ? `Đang học ${level.current}, điểm cho thấy nên ôn lại`
        : `Điểm 5 bài gần nhất: ${level.recentScore}`;
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="flex gap-2" style={{ alignItems: 'baseline', marginBottom: 10, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: '1rem', flex: 1 }}>Trình độ</h3>
        <span style={muted}>TOEIC / IELTS quy đổi ước lượng từ bậc CEFR và điểm bài, không thay bài thi thật</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
        <Stat label="Bậc ước lượng" value={level.estimated ?? level.current ?? '—'} hint={levelHint} />
        <Stat label="TOEIC" value={toeic ? `~${toeic.estimate}` : '—'} hint={toeic ? `Bậc này: ${toeic.min}–${toeic.max}` : undefined} />
        <Stat label="IELTS" value={ielts ? `~${ielts.estimate.toFixed(1)}` : '—'} hint={ielts ? `Bậc này: ${ielts.min.toFixed(1)}–${ielts.max.toFixed(1)}` : undefined} />
        <Stat label="Từ vựng đã thuộc" value={vocabulary.known} hint={`Đã học qua ${vocabulary.learned} từ`} />
        <Stat label="Chuỗi ngày học" value={`${streak.current} ngày`} hint={`Dài nhất ${streak.longest} · tổng ${streak.activeDays} ngày`} />
        <Stat label="Bài đã học" value={`${lessons.done}/${lessons.given}`} hint={`${lessons.attempts} lượt nộp`} />
      </div>
    </div>
  );
};
