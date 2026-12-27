// Set a first password (an account made with Google has none, so it can't sign in to the vdev-english app) or change it.
import React, { useState } from 'react';
import { api, getErrorMessage } from '../services/api';

const MIN = 6;

export const PasswordForm: React.FC<{ hasPassword: boolean; onDone: () => Promise<void> | void }> = ({ hasPassword, onDone }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (next.length < MIN) return setError(`Mật khẩu mới tối thiểu ${MIN} ký tự`);
    if (next !== again) return setError('Hai lần nhập mật khẩu mới không khớp');
    setSaving(true);
    setError('');
    try {
      await api.patch('/api/auth/password', { ...(hasPassword ? { currentPassword: current } : {}), newPassword: next });
      setDone(hasPassword ? 'Đã đổi mật khẩu.' : 'Đã đặt mật khẩu. Giờ đăng nhập được app VDEV English bằng email này.');
      setCurrent('');
      setNext('');
      setAgain('');
      await onDone();
    } catch (err) {
      setError(getErrorMessage(err, 'Không lưu được mật khẩu'));
    } finally {
      setSaving(false);
    }
  };

  const change = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { setter(e.target.value); setError(''); setDone(''); };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      {!hasPassword && (
        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Tài khoản đăng nhập bằng Google chưa có mật khẩu. Đặt mật khẩu để đăng nhập app VDEV English bằng email này; đăng nhập Google vẫn dùng được như cũ.
        </p>
      )}
      {hasPassword && <input type="password" className="form-input" placeholder="Mật khẩu hiện tại" autoComplete="current-password" value={current} onChange={change(setCurrent)} required />}
      <input type="password" className="form-input" placeholder={`Mật khẩu mới (tối thiểu ${MIN} ký tự)`} autoComplete="new-password" value={next} onChange={change(setNext)} required minLength={MIN} maxLength={128} />
      <input type="password" className="form-input" placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" value={again} onChange={change(setAgain)} required />
      <div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !next || !again || (hasPassword && !current)}>
          {saving ? 'Đang lưu...' : hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}
        </button>
      </div>
      {error && <div style={{ color: 'var(--danger)', fontSize: '0.8rem' }}>{error}</div>}
      {done && !error && <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{done}</div>}
    </form>
  );
};
