import React, { useState } from 'react';
import { api, getErrorMessage } from '../../../services/api';
import { useBusy } from '../../tasks/agent';
import { Avatar } from '../shared';
import { githubBase } from './util';

// Which GitHub user each member is. Self-declared: used for names and the "mine" filter only.
export const GithubAccounts: React.FC<{ projectId: string; data: any; userId: string; onChanged: () => void }> = ({ projectId, data, userId, onChanged }) => {
  const { busy, run } = useBusy();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const save = (memberId: string, login: string) =>
    run(memberId, async () => {
      try {
        await api.patch(`${githubBase(projectId)}/accounts/${memberId}`, { login: login.trim() || null });
        setDrafts(({ [memberId]: _, ...rest }) => rest);
        onChanged();
      } catch (err) {
        alert(getErrorMessage(err, 'Không lưu được tài khoản GitHub'));
      }
    });

  // Own row first: that is what most people come here to set
  const items = [...data.items].sort((a: any, b: any) => Number(b.userId === userId) - Number(a.userId === userId));

  return (
    <div className="gh-box">
      <div className="gh-box-head"><b>Tài khoản GitHub của thành viên</b></div>
      {items.map((m: any) => {
        const editable = m.userId === userId || data.canEditAll;
        const value = drafts[m.userId] ?? m.githubLogin ?? '';
        return (
          <form key={m.userId} className="gh-row gh-account" onSubmit={(e) => { e.preventDefault(); save(m.userId, value); }}>
            <Avatar name={m.fullName} src={m.githubLogin ? `https://github.com/${m.githubLogin}.png?size=48` : m.avatarFileId} size={24} />
            <span className="gh-row-main">{m.fullName}{m.userId === userId && ' (bạn)'}</span>
            {editable ? (
              <>
                <input className="form-input" value={value} placeholder="username GitHub" aria-label={`GitHub của ${m.fullName}`}
                  onChange={(e) => setDrafts((d) => ({ ...d, [m.userId]: e.target.value }))} />
                <button type="submit" className="btn btn-secondary btn-sm" disabled={busy === m.userId || value === (m.githubLogin ?? '')}>Lưu</button>
              </>
            ) : (
              <span className="gh-meta">{m.githubLogin ? `@${m.githubLogin}` : 'chưa liên kết'}</span>
            )}
          </form>
        );
      })}
    </div>
  );
};
