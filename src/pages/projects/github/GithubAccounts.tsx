import React from 'react';
import { api, getErrorMessage } from '../../../services/api';
import { useBusy } from '../../tasks/agent';
import { Avatar } from '../shared';
import { Menu } from './common';
import { githubBase } from './util';

// Which GitHub user each member is. Self-declared: used for names and the "mine" filter only.
export const GithubAccounts: React.FC<{ projectId: string; data: any; userId: string; onChanged: () => void }> = ({ projectId, data, userId, onChanged }) => {
  const { busy, run } = useBusy();

  const save = (memberId: string, login: string) =>
    run(memberId, async () => {
      try {
        await api.patch(`${githubBase(projectId)}/accounts/${memberId}`, { login: login || null });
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
        // A login linked to someone else cannot be picked twice
        const taken = new Set(data.items.filter((o: any) => o.userId !== m.userId).map((o: any) => o.githubLogin));
        const options = (data.people || [])
          .filter((p: any) => !taken.has(p.login.toLowerCase()))
          .map((p: any) => ({ value: p.login.toLowerCase(), label: p.name || p.login, hint: `@${p.login}`, person: p }));
        if (m.githubLogin && !options.some((o: any) => o.value === m.githubLogin)) {
          options.unshift({ value: m.githubLogin, label: m.githubLogin, hint: `@${m.githubLogin}`, person: { login: m.githubLogin, name: null, avatarUrl: `https://github.com/${m.githubLogin}.png?size=48` } });
        }
        return (
          <div key={m.userId} className="gh-row gh-account">
            <Avatar name={m.fullName} src={m.githubLogin ? `https://github.com/${m.githubLogin}.png?size=48` : m.avatarFileId} size={24} />
            <span className="gh-row-main">{m.fullName}{m.userId === userId && ' (bạn)'}</span>
            {editable ? (
              <fieldset className="gh-account-pick" disabled={busy === m.userId}>
                <Menu label="Chọn tài khoản GitHub" title="Chọn lại người đang chọn để gỡ" value={m.githubLogin || ''}
                  options={options} onChange={(login) => save(m.userId, login)} />
              </fieldset>
            ) : (
              <span className="gh-meta">{m.githubLogin ? `@${m.githubLogin}` : 'chưa liên kết'}</span>
            )}
          </div>
        );
      })}
    </div>
  );
};
