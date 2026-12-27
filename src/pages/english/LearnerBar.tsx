// Whose lessons the page shows: each account has its own days. A new learner is any account found by email or name.
import React, { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { getErrorMessage } from '../../services/api';
import { searchUsers, type Learner } from './englishApi';

interface Props {
  learners: Learner[];
  value: string;
  selfId: string;
  onChange: (id: string) => void;
  onAdd: (user: { id: string; email: string; fullName: string }) => void;
}

const label = (l: { email: string; fullName: string }) => (l.fullName ? `${l.fullName} (${l.email})` : l.email);

export const LearnerBar: React.FC<Props> = ({ learners, value, selfId, onChange, onAdd }) => {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ id: string; email: string; fullName: string }[]>([]);
  const current = learners.find((l) => l.id === value);

  useEffect(() => {
    if (!adding || query.trim().length < 2) { setFound([]); return; }
    let stale = false;
    const timer = setTimeout(() => {
      searchUsers(query.trim())
        .then((users) => { if (!stale) setFound(users.filter((u) => !learners.some((l) => l.id === u.id))); })
        .catch((err) => { if (!stale) alert(getErrorMessage(err, 'Không tìm được tài khoản')); });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [adding, query, learners]);

  return (
    <div className="card flex flex-col gap-2" style={{ marginBottom: 16 }}>
      <div className="flex gap-2" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="form-label" style={{ margin: 0 }}>Người học</label>
        <select className="form-input" style={{ flex: 1, minWidth: 220 }} value={value} onChange={(e) => onChange(e.target.value)}>
          {learners.map((l) => (
            <option key={l.id} value={l.id}>{label(l)}{l.id === selfId ? ' · bạn' : ''} · {l.days} bài</option>
          ))}
        </select>
        <button className="btn btn-secondary btn-sm" onClick={() => { setAdding(!adding); setQuery(''); }}>
          {adding ? <X size={14} /> : <UserPlus size={14} />} {adding ? 'Đóng' : 'Thêm người học'}
        </button>
      </div>
      {adding && (
        <div className="flex flex-col gap-1">
          <input autoFocus className="form-input" placeholder="Tìm tài khoản theo email hoặc tên" value={query} onChange={(e) => setQuery(e.target.value)} />
          {found.map((u) => (
            <button key={u.id} className="btn btn-secondary btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { onAdd(u); setAdding(false); setQuery(''); }}>
              {label(u)}
            </button>
          ))}
          {query.trim().length >= 2 && !found.length && <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Không thấy tài khoản nào (hoặc họ đã có trong danh sách).</span>}
        </div>
      )}
      {current && !current.hasPassword && (
        <span style={{ fontSize: '0.8rem', color: 'var(--warning)' }}>
          Tài khoản này chưa có mật khẩu (đăng nhập bằng Google) nên chưa vào được app. Nhắc họ đăng nhập trang này, mở Cài đặt → Đặt mật khẩu.
        </span>
      )}
    </div>
  );
};
