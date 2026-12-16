import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, X } from 'lucide-react';
import { api, getErrorMessage } from '../services/api';
import { TEAM_LIVE_EVENT } from '../pages/projects/live';
import { Avatar, teamStatusMeta } from '../pages/projects/shared';

// Notifications about team tasks assigned to or created by the user (contract: src/doc/team-projects-api.md section 11)

const POLL_MS = 30_000;

/** Unread count, refreshed by light polling, on tab focus and right after a live project event */
export const useUnreadNotifications = (enabled: boolean) => {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!enabled) { setUnread(0); return; }
    let stopped = false;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      api.get('/api/team-notifications/unread-count', { noCache: true })
        .then((data) => { if (!stopped) setUnread(data.unreadCount); })
        .catch(() => { /* a failed background check is not worth an alert */ });
    };
    check();
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener(TEAM_LIVE_EVENT, check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener(TEAM_LIVE_EVENT, check);
    };
  }, [enabled]);
  return [unread, setUnread] as const;
};

export const NotificationButton: React.FC<{ unread: number; onClick: () => void }> = ({ unread, onClick }) => (
  <button type="button" className="hamburger-btn nt-bell" onClick={onClick} title="Thông báo"
    aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}>
    <Bell size={18} />
    {unread > 0 && <span className="nt-count">{unread > 99 ? '99+' : unread}</span>}
  </button>
);

const ago = (iso: string) => {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ trước`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 1440)} ngày trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
};

const what = (n: any) => {
  if (n.type === 'ASSIGNED') return 'đã giao task cho bạn';
  if (n.type === 'COMMENT') return 'đã bình luận task của bạn';
  if (n.type === 'REPLY') return 'đã trả lời bình luận của bạn';
  if (n.type === 'REACTION') return `đã thả ${n.emoji} vào bình luận của bạn`;
  return <>đã chuyển task của bạn sang <b>{teamStatusMeta(n.status).label}</b></>;
};

const plain = (markdown: string) => markdown.replace(/!\[[^\]]*\]\([^)]*\)?/g, '[ảnh]');

export const NotificationPanel: React.FC<{ unread: number; onUnread: (count: number) => void; onClose: () => void }> = ({ unread, onUnread, onClose }) => {
  const navigate = useNavigate();
  const [items, setItems] = useState<any[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  const load = useCallback(async (after?: string) => {
    try {
      const data = await api.get(`/api/team-notifications?limit=30${after ? `&cursor=${after}` : ''}`, { noCache: true });
      setItems((prev) => (after ? [...(prev || []), ...data.items] : data.items));
      setCursor(data.nextCursor);
      onUnread(data.unreadCount);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Không tải được thông báo'));
    }
  }, [onUnread]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // The bell toggles the panel itself
      if (!panel.current?.contains(target) && !target.closest('.nt-bell')) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [onClose]);

  const markRead = async (ids?: string[]) => {
    try {
      const data = await api.post('/api/team-notifications/read', ids ? { ids } : {});
      const now = new Date().toISOString();
      setItems((prev) => prev && prev.map((n) => (!ids || ids.includes(n.id) ? { ...n, readAt: n.readAt || now } : n)));
      onUnread(data.unreadCount);
    } catch (err) {
      alert(getErrorMessage(err, 'Không đánh dấu đã đọc được'));
    }
  };

  const open = (n: any) => {
    if (!n.readAt) markRead([n.id]);
    navigate(`/projects?project=${n.project.key}&tab=tasks&task=${n.task.key}`);
    onClose();
  };

  return (
    <div className="nt-panel" ref={panel} role="dialog" aria-label="Thông báo">
      <div className="nt-head">
        <b>Thông báo</b>
        <div className="flex align-center gap-1">
          {unread > 0 && <button type="button" className="btn btn-secondary btn-sm" onClick={() => markRead()}><CheckCheck size={14} /> Đọc tất cả</button>}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng"><X size={16} /></button>
        </div>
      </div>
      <div className="nt-list">
        {error && <div className="nt-empty">{error}</div>}
        {!items && !error && <div className="nt-empty">Đang tải...</div>}
        {items?.length === 0 && <div className="nt-empty">Chưa có thông báo. Khi có người giao task, bình luận, trả lời bạn hoặc đổi trạng thái task của bạn, thông báo sẽ hiện ở đây.</div>}
        {items?.map((n) => (
          <button type="button" key={n.id} className={`nt-item ${n.readAt ? '' : 'unread'}`} onClick={() => open(n)}>
            <Avatar name={n.actor.fullName} src={n.actor.avatarFileId} size={28} />
            <span className="nt-body">
              <span><b>{n.actor.fullName || 'Hệ thống'}</b>{n.via === 'MCP' && ' (qua Claude)'} {what(n)}</span>
              <span className="nt-task"><span className="pj-task-key">{n.task.key}</span> {n.task.title}</span>
              {n.excerpt && <span className="nt-excerpt">{plain(n.excerpt)}</span>}
              <span className="nt-time">{ago(n.createdAt)} · {n.project.name}</span>
            </span>
            {!n.readAt && <span className="nt-dot" aria-label="Chưa đọc" />}
          </button>
        ))}
        {cursor && (
          <button type="button" className="btn btn-secondary btn-sm" style={{ margin: 8 }} disabled={loadingMore}
            onClick={async () => { setLoadingMore(true); await load(cursor); setLoadingMore(false); }}>Xem thêm</button>
        )}
      </div>
    </div>
  );
};
