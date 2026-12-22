import React from 'react';

export const Loading: React.FC<{ error: string }> = ({ error }) =>
  error
    ? <div className="alert-banner alert-banner-danger">{error}</div>
    : <div className="loading-container"><span className="spinner" /> Đang tải...</div>;

const STATE: Record<string, { label: string; tone: string }> = {
  success: { label: 'Thành công', tone: 'badge-success' },
  failure: { label: 'Lỗi', tone: 'badge-danger' },
  timed_out: { label: 'Quá giờ', tone: 'badge-danger' },
  startup_failure: { label: 'Không chạy được', tone: 'badge-danger' },
  action_required: { label: 'Chờ thao tác', tone: 'badge-warning' },
  pending: { label: 'Đang chạy', tone: 'badge-warning' },
  in_progress: { label: 'Đang chạy', tone: 'badge-warning' },
  queued: { label: 'Đang chờ', tone: 'badge-warning' },
  waiting: { label: 'Đang chờ', tone: 'badge-warning' },
  cancelled: { label: 'Đã huỷ', tone: '' },
  skipped: { label: 'Bỏ qua', tone: '' },
  neutral: { label: 'Bỏ qua', tone: '' },
  none: { label: 'Không có CI', tone: '' },
  unknown: { label: 'Không rõ', tone: '' }
};

export const StateBadge: React.FC<{ status?: string | null; conclusion?: string | null }> = ({ status, conclusion }) => {
  const value = conclusion || status || 'unknown';
  const meta = STATE[value] || { label: value, tone: '' };
  return <span className={`badge ${meta.tone}`}>{meta.label}</span>;
};

export const Pager: React.FC<{ page: number; hasMore: boolean; onPage: (page: number) => void }> = ({ page, hasMore, onPage }) =>
  page === 1 && !hasMore ? null : (
    <div className="flex align-center gap-2" style={{ justifyContent: 'flex-end' }}>
      <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => onPage(page - 1)}>Trang trước</button>
      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Trang {page}</span>
      <button className="btn btn-secondary btn-sm" disabled={!hasMore} onClick={() => onPage(page + 1)}>Trang sau</button>
    </div>
  );
