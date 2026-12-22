import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, ChevronDown, CircleDot, CircleSlash, Loader2, MinusCircle, Search, XCircle } from 'lucide-react';
import { Avatar } from '../shared';
import type { MenuOption } from './util';

export const Loading: React.FC<{ error: string }> = ({ error }) =>
  error
    ? <div className="alert-banner alert-banner-danger">{error}</div>
    : <div className="loading-container"><span className="spinner" /> Đang tải...</div>;

const STATUS: Record<string, { label: string; tone: string; Icon: typeof Check }> = {
  success: { label: 'Thành công', tone: 'ok', Icon: CheckCircle2 },
  failure: { label: 'Lỗi', tone: 'bad', Icon: XCircle },
  timed_out: { label: 'Quá giờ', tone: 'bad', Icon: XCircle },
  startup_failure: { label: 'Không chạy được', tone: 'bad', Icon: XCircle },
  action_required: { label: 'Chờ thao tác', tone: 'wait', Icon: CircleDot },
  pending: { label: 'Đang chạy', tone: 'wait', Icon: Loader2 },
  in_progress: { label: 'Đang chạy', tone: 'wait', Icon: Loader2 },
  queued: { label: 'Đang chờ', tone: 'wait', Icon: CircleDot },
  waiting: { label: 'Đang chờ', tone: 'wait', Icon: CircleDot },
  cancelled: { label: 'Đã huỷ', tone: 'off', Icon: CircleSlash },
  skipped: { label: 'Bỏ qua', tone: 'off', Icon: CircleSlash },
  neutral: { label: 'Bỏ qua', tone: 'off', Icon: CircleSlash },
  none: { label: 'Không có CI', tone: 'off', Icon: MinusCircle },
  unknown: { label: 'Không rõ CI', tone: 'off', Icon: MinusCircle }
};

export const StatusIcon: React.FC<{ status?: string | null; conclusion?: string | null; size?: number }> = ({ status, conclusion, size = 16 }) => {
  const value = conclusion || status || 'unknown';
  const meta = STATUS[value] || { label: value, tone: 'off', Icon: CircleDot };
  return (
    <span className={`gh-status ${meta.tone}`} title={meta.label} role="img" aria-label={meta.label}>
      <meta.Icon size={size} className={meta.Icon === Loader2 ? 'spin' : undefined} />
    </span>
  );
};

export const Pager: React.FC<{ page: number; hasMore: boolean; onPage: (page: number) => void }> = ({ page, hasMore, onPage }) =>
  page === 1 && !hasMore ? null : (
    <div className="flex align-center gap-2" style={{ justifyContent: 'center' }}>
      <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => onPage(page - 1)}>Trang trước</button>
      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Trang {page}</span>
      <button className="btn btn-secondary btn-sm" disabled={!hasMore} onClick={() => onPage(page + 1)}>Trang sau</button>
    </div>
  );

/** GitHub-style header filter: searchable, with pictures. Picking the current value again clears it. */
export const Menu: React.FC<{ label: string; value: string; options: MenuOption[]; onChange: (value: string) => void; title?: string }> = ({ label, value, options, onChange, title }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  // Open towards whichever side has room for the 260px list
  const [alignRight, setAlignRight] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    const outside = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const needle = search.trim().toLowerCase();
  const shown = options.filter((o) => !needle || `${o.label} ${o.hint || ''}`.toLowerCase().includes(needle));

  return (
    <div className="gh-menu" ref={ref}>
      <button type="button" className={`gh-menu-button ${value ? 'on' : ''}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => {
        setAlignRight((ref.current?.getBoundingClientRect().left || 0) + 270 > window.innerWidth);
        setOpen(!open);
      }}>
        {selected?.person && <Avatar name={selected.label} src={selected.person.avatarUrl} size={18} />}
        <span>{selected ? selected.label : label}</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className={`gh-menu-pop ${alignRight ? 'right' : ''}`}>
          <div className="gh-menu-title">{title || `Lọc theo ${label.toLowerCase()}`}</div>
          {options.length > 7 && (
            <div className="gh-search">
              <Search size={14} />
              <input className="form-input" autoFocus value={search} placeholder="Tìm..." aria-label={`Tìm ${label}`} onChange={(e) => setSearch(e.target.value)} />
            </div>
          )}
          <div className="gh-menu-list" role="listbox">
            {shown.map((o) => (
              <button key={o.value} type="button" role="option" aria-selected={o.value === value} className="gh-menu-item"
                onClick={() => { onChange(o.value === value ? '' : o.value); setOpen(false); }}>
                <Check size={14} style={{ visibility: o.value === value ? 'visible' : 'hidden', flexShrink: 0 }} />
                {o.person && <Avatar name={o.label} src={o.person.avatarUrl} size={22} />}
                <span className="gh-menu-label">{o.label}{o.hint && <small>{o.hint}</small>}</span>
              </button>
            ))}
            {shown.length === 0 && <div className="gh-menu-empty">Không có lựa chọn nào.</div>}
          </div>
        </div>
      )}
    </div>
  );
};
