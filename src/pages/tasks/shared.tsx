import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChartGantt, List, SquareKanban, Table, AlertCircle } from 'lucide-react';

// Colors are CSS variables so they follow light / dark mode; only "done" and "urgent" carry a hue
export const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Chờ xử lý', color: 'var(--text-muted)' },
  { value: 'IN_PROGRESS', label: 'Đang làm', color: 'var(--text-main)' },
  { value: 'TESTING', label: 'Chờ test', color: 'var(--warning)' },
  { value: 'IN_REVIEW', label: 'Chờ review', color: 'var(--warning)' },
  { value: 'COMPLETED', label: 'Done', color: 'var(--success)' },
  { value: 'CANCELLED', label: 'Đã hủy', color: 'var(--text-muted)' }
];

export const PRIORITY_OPTIONS = [
  { value: 'NONE', label: 'Không', color: 'var(--text-muted)' },
  { value: 'LOW', label: 'Thấp', color: 'var(--text-muted)' },
  { value: 'MEDIUM', label: 'Trung bình', color: 'var(--text-main)' },
  { value: 'HIGH', label: 'Cao', color: 'var(--warning)' },
  { value: 'URGENT', label: 'Khẩn cấp', color: 'var(--danger)' }
];

export const VIEW_TYPES = [
  { value: 'BOARD', label: 'Bảng', icon: SquareKanban },
  { value: 'LIST', label: 'Danh sách', icon: List },
  { value: 'TABLE', label: 'Bảng tính', icon: Table },
  { value: 'CALENDAR', label: 'Lịch', icon: CalendarDays },
  { value: 'TIMELINE', label: 'Dòng thời gian', icon: ChartGantt }
];

// Muted swatches for tags / columns / projects; grays first
export const COLOR_PRESETS = ['#71717a', '#a1a1aa', '#3f3f46', '#15803d', '#1d4ed8', '#b45309', '#b91c1c', '#7e22ce', '#0e7490', '#be185d'];

// Inbox has no columns/views on the server, so it gets fixed client-side views
export const INBOX_VIEWS = [
  { id: 'inbox-list', name: 'Danh sách', type: 'LIST', config: null },
  { id: 'inbox-table', name: 'Bảng tính', type: 'TABLE', config: null },
  { id: 'inbox-calendar', name: 'Lịch', type: 'CALENDAR', config: null }
];

export const statusMeta = (status: string) => STATUS_OPTIONS.find((s) => s.value === status) || STATUS_OPTIONS[0];
export const priorityMeta = (priority: string) => PRIORITY_OPTIONS.find((p) => p.value === priority) || PRIORITY_OPTIONS[0];

export const formatDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '');

// ISO -> value for <input type="date">
export const toDateInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const ymd = (d: Date) => toDateInput(d.toISOString());

export const isOverdue = (task: any) =>
  !!task.deadline && task.status !== 'COMPLETED' && task.status !== 'CANCELLED' && new Date(task.deadline).getTime() < new Date().setHours(0, 0, 0, 0);

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const meta = statusMeta(status);
  return (
    <span className="tw-tag neutral" style={{ color: meta.color }}>
      <span className="tw-column-dot" style={{ backgroundColor: meta.color, width: 6, height: 6 }} />
      {meta.label}
    </span>
  );
};

export const PriorityBadge: React.FC<{ priority: string }> = ({ priority }) => {
  if (!priority || priority === 'NONE') return null;
  const meta = priorityMeta(priority);
  return <span className="tw-tag neutral" style={{ color: meta.color }}>{meta.label}</span>;
};

export const TagChip: React.FC<{ tag: any; onRemove?: () => void }> = ({ tag, onRemove }) => (
  <span className="tw-tag neutral" style={{ color: 'var(--text-main)' }}>
    <span className="tw-column-dot" style={{ backgroundColor: tag.color || 'var(--text-muted)', width: 6, height: 6 }} />
    {tag.name}
    {onRemove && (
      <button type="button" onClick={onRemove} style={{ border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', padding: 0, lineHeight: 1 }}>×</button>
    )}
  </span>
);

// Small anchored menu that closes on outside click
export const Popover: React.FC<{ onClose: () => void; children: React.ReactNode; style?: React.CSSProperties }> = ({ onClose, children, style }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);
  return <div ref={ref} className="tw-popover" style={style} onClick={(e) => e.stopPropagation()}>{children}</div>;
};

export interface ConfirmState {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  // For actions that destroy nothing; the default stays the red delete look
  tone?: 'primary';
  action: () => Promise<void> | void;
}

export const ConfirmDialog: React.FC<{ state: ConfirmState | null; onClose: () => void }> = ({ state, onClose }) => {
  const [busy, setBusy] = useState(false);
  useEffect(() => { setBusy(false); }, [state]);
  if (!state) return null;
  return (
    <div className="modal-overlay" style={{ zIndex: 120 }}>
      <div className="modal-content" style={{ maxWidth: '420px' }}>
        <div className="modal-header" style={{ borderBottom: 'none', paddingBottom: 0 }}>
          <div className="flex align-center gap-2" style={{ color: state.tone ? 'var(--text-main)' : 'var(--danger)' }}>
            <AlertCircle size={20} />
            <h3 style={{ margin: 0 }}>{state.title}</h3>
          </div>
        </div>
        <div className="modal-body" style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>{state.message}</div>
        <div className="modal-footer" style={{ borderTop: 'none', backgroundColor: 'transparent' }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Hủy</button>
          <button
            className={`btn ${state.tone ? 'btn-primary' : 'btn-danger'}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              try {
                await state.action();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? (
              <><span className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} /> Đang xử lý...</>
            ) : (
              state.confirmLabel || 'Đồng ý'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Rollback code of a task / a whole plan: the runner puts the files back the way they were before
 * Claude, then the task(s) move to "Cần làm" or "Hủy".
 */
export const RollbackDialog: React.FC<{
  scope: 'task' | 'plan';
  /** Git flow: the code is on task branches / PRs, so rollback closes them instead of restoring files */
  gitFlow?: boolean;
  onClose: () => void;
  onSubmit: (then: 'PENDING' | 'CANCELLED') => Promise<void>;
}> = ({ scope, gitFlow = false, onClose, onSubmit }) => {
  const [then, setThen] = useState<'PENDING' | 'CANCELLED'>('PENDING');
  const [busy, setBusy] = useState(false);
  const what = scope === 'task' ? 'task này' : 'mọi task của kế hoạch';
  return (
    <div className="modal-overlay" style={{ zIndex: 120 }}>
      <div className="modal-content" style={{ maxWidth: '460px' }}>
        <div className="modal-header" style={{ borderBottom: 'none', paddingBottom: 0 }}>
          <div className="flex align-center gap-2" style={{ color: 'var(--danger)' }}>
            <AlertCircle size={20} />
            <h3 style={{ margin: 0 }}>{gitFlow ? (scope === 'task' ? 'Đóng PR & hủy thay đổi của task' : 'Đóng PR & hủy cả kế hoạch') : scope === 'task' ? 'Rollback code của task' : 'Rollback cả kế hoạch'}</h3>
          </div>
        </div>
        <div className="modal-body flex flex-col gap-3" style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          {gitFlow ? (
            <span>
              Máy chạy sẽ đóng pull request và xoá nhánh của {what} (trên máy và trên GitHub). Nhánh gốc không bị đụng tới — chưa merge thì code chưa vào đâu cả.
              Task làm từ trước khi có git flow thì vẫn được trả file như cũ.
            </span>
          ) : (
            <span>
              Máy chạy sẽ trả mọi file {what} đã sửa về như trước khi Claude làm (kể cả phần bạn đã commit, nếu có — thay đổi nằm trong thư mục làm việc, bạn tự commit lại).
              Nếu file nào đã bị sửa tiếp sau đó (task khác hoặc sửa tay) thì dừng, không đụng file nào và báo danh sách.
            </span>
          )}
          <div className="flex flex-col gap-2" style={{ color: 'var(--text-main)' }}>
            <label className="flex align-center gap-2"><input type="radio" checked={then === 'PENDING'} onChange={() => setThen('PENDING')} /> Sau đó đưa về <b>Cần làm</b> (làm lại sau)</label>
            <label className="flex align-center gap-2"><input type="radio" checked={then === 'CANCELLED'} onChange={() => setThen('CANCELLED')} /> Sau đó <b>Hủy</b>{scope === 'plan' ? ' cả kế hoạch' : ' task'}</label>
          </div>
        </div>
        <div className="modal-footer" style={{ borderTop: 'none', backgroundColor: 'transparent' }}>
          <button className="btn btn-secondary" onClick={onClose}>Hủy</button>
          <button
            className="btn btn-danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSubmit(then);
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Đang gửi...' : 'Rollback'}
          </button>
        </div>
      </div>
    </div>
  );
};

// Client-side filters shared by every view (board data is not paginated, so it is filtered here)
export interface TaskFilters {
  keyword: string;
  priority: string;
  tagId: string;
}

export const matchesFilters = (task: any, f: TaskFilters) => {
  if (f.keyword && !`${task.title} ${task.description || ''}`.toLowerCase().includes(f.keyword.toLowerCase())) return false;
  if (f.priority && task.priority !== f.priority) return false;
  if (f.tagId && !(task.tags || []).some((t: any) => t.id === f.tagId)) return false;
  return true;
};

export const filtersToQuery = (f: TaskFilters) => {
  const params = new URLSearchParams();
  if (f.keyword) params.set('keyword', f.keyword);
  if (f.priority) params.set('priority', f.priority);
  if (f.tagId) params.set('tagId', f.tagId);
  return params;
};

// Task title that wraps instead of scrolling sideways; Enter saves (blur) rather than inserting a newline
export const TitleInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  disabled?: boolean;
  placeholder?: string;
  style?: React.CSSProperties;
}> = ({ value, onChange, onBlur, disabled, placeholder, style }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
    fit();
    // Width changes (drawer resize, window resize) change the line count too
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      className="tw-title-input"
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      style={style}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onBlur={onBlur}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
    />
  );
};
