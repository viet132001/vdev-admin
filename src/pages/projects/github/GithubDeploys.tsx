import React, { useState } from 'react';
import { Rocket } from 'lucide-react';
import { api, getErrorMessage } from '../../../services/api';
import { useBusy } from '../../tasks/agent';
import { Avatar } from '../shared';
import { formatAgo, formatTime, githubBase } from './util';

const RESULT: Record<string, { label: string; tone: string }> = {
  DEPLOYED: { label: 'Đã deploy', tone: 'badge-success' },
  REJECTED: { label: 'Từ chối', tone: 'badge-danger' },
  CANCELLED: { label: 'Đã huỷ', tone: '' }
};

export const GithubDeploys: React.FC<{ project: any; repo: any; data: any; userId: string; onChanged: () => void }> = ({ project, repo, data, userId, onChanged }) => {
  const { busy, run } = useBusy();
  const [picking, setPicking] = useState(false);
  const base = githubBase(project.id);

  const handle = (id: string, status: string) =>
    run(id, async () => {
      try {
        await api.patch(`${base}/deploys/${id}`, { status });
      } catch (err) {
        alert(getErrorMessage(err, 'Không xử lý được yêu cầu'));
      }
      onChanged();
    });

  const toggleDevops = (id: string) =>
    run('devops', async () => {
      const userIds = data.devops.includes(id) ? data.devops.filter((x: string) => x !== id) : [...data.devops, id];
      try {
        await api.post(`${base}/devops`, { userIds });
        onChanged();
      } catch (err) {
        alert(getErrorMessage(err, 'Không lưu được devops'));
      }
    });

  const devops = project.members.filter((m: any) => data.devops.includes(m.userId));
  const pending = data.pending.filter((d: any) => d.repoId === repo.id);
  const history = data.history.filter((d: any) => d.repoId === repo.id);
  const columns = [
    { target: 'staging', branch: repo.stagingBranch },
    { target: 'main', branch: repo.mainBranch }
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="gh-devops">
        <span>Devops:</span>
        {devops.length === 0 && <b>chưa chọn ai</b>}
        {devops.map((m: any) => (
          <span key={m.userId} className="gh-author"><Avatar name={m.fullName} src={m.avatarFileId} size={20} /> {m.fullName}</span>
        ))}
        {data.canAssignDevops && (
          <button type="button" className="btn btn-ghost btn-sm" aria-expanded={picking} onClick={() => setPicking(!picking)}>
            {picking ? 'Xong' : 'Chọn devops'}
          </button>
        )}
      </div>
      {picking && (
        <div className="gh-box gh-pick">
          {project.members.map((m: any) => (
            <label key={m.userId}>
              <input type="checkbox" checked={data.devops.includes(m.userId)} disabled={busy === 'devops'} onChange={() => toggleDevops(m.userId)} />
              <Avatar name={m.fullName} src={m.avatarFileId} size={20} /> {m.fullName}
            </label>
          ))}
        </div>
      )}

      <div className="gh-columns">
        {columns.map((c) => {
          const items = pending.filter((d: any) => d.target === c.target);
          return (
            <div key={c.target} className="gh-box">
              <div className="gh-box-head">
                <b><Rocket size={13} /> Chờ lên {c.branch}</b>
                <span className="gh-count">{items.length}</span>
              </div>
              {items.length === 0 && <div className="gh-none">Không có gì đang chờ.</div>}
              {items.map((d: any) => (
                <div key={d.id} className="gh-row">
                  <div className="gh-row-main">
                    <div className="gh-deploy-branch">{d.branch}</div>
                    <a className="gh-title" href={d.url} target="_blank" rel="noreferrer">{d.title} #{d.prNumber}</a>
                    <div className="gh-meta">
                      <span className="gh-author">
                        <Avatar name={d.requestedBy?.fullName} src={d.requestedBy?.avatarFileId} size={18} />
                        {d.requestedBy?.fullName || 'Không rõ'}
                      </span>
                      <span title={formatTime(d.createdAt)}>xin {formatAgo(d.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex gap-2" style={{ flexWrap: 'wrap', alignSelf: 'center' }}>
                    {(data.canHandle || d.requestedBy?.id === userId) && (
                      <button className="btn btn-ghost btn-sm" disabled={busy === d.id} onClick={() => handle(d.id, 'CANCELLED')}>Huỷ</button>
                    )}
                    {data.canHandle && (
                      <>
                        <button className="btn btn-secondary btn-sm" disabled={busy === d.id} onClick={() => handle(d.id, 'REJECTED')}>Từ chối</button>
                        <button className="btn btn-primary btn-sm" disabled={busy === d.id} onClick={() => handle(d.id, 'DEPLOYED')}>Đã deploy</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {history.length > 0 && (
        <div className="gh-box">
          <div className="gh-box-head"><b>Lịch sử</b></div>
          {history.map((d: any) => (
            <div key={d.id} className="gh-row">
              <span className={`badge ${RESULT[d.status]?.tone || ''}`}>{RESULT[d.status]?.label || d.status}</span>
              <div className="gh-row-main">
                <a className="gh-title" href={d.url} target="_blank" rel="noreferrer">{d.title} #{d.prNumber}</a>
                <div className="gh-meta">
                  <span className="gh-branch">{d.branch} → {d.targetBranch}</span>
                  <span>xin bởi {d.requestedBy?.fullName || 'không rõ'}</span>
                  <span title={formatTime(d.handledAt)}>{d.handledBy?.fullName} · {formatAgo(d.handledAt)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="gh-hint">Hàng chờ chỉ ghi nhận yêu cầu. Devops tự deploy rồi bấm “Đã deploy”, VDEV không chạy pipeline.</p>
    </div>
  );
};
