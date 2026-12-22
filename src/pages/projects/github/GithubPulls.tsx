import React, { useState } from 'react';
import { Loading, Pager, StateBadge } from './common';
import { formatTime, githubBase, useGithub } from './util';

const PR_STATE: Record<string, { label: string; tone: string }> = {
  open: { label: 'Đang mở', tone: 'badge-warning' },
  merged: { label: 'Đã merge', tone: 'badge-success' },
  closed: { label: 'Đã đóng', tone: '' }
};

// null = the PR is older than the commit history the backend scans
const EnvBadge: React.FC<{ branch: string; on: boolean | null }> = ({ branch, on }) => (
  <span
    className={`badge ${on ? 'badge-success' : ''}`}
    style={on ? undefined : { color: 'var(--text-muted)' }}
    title={on ? `Đã có trên ${branch}` : on === null ? `Không xác định được (${branch})` : `Chưa có trên ${branch}`}
  >
    {on ? '✓' : on === null ? '?' : '–'} {branch}
  </span>
);

export const GithubPulls: React.FC<{ projectId: string; repo: any; tick: number }> = ({ projectId, repo, tick }) => {
  const [state, setState] = useState('all');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data, error } = useGithub<any>(`${githubBase(projectId)}/repos/${repo.id}/pulls?state=${state}&page=${page}`, tick);

  const needle = search.trim().toLowerCase();
  const items = (data?.items || []).filter((p: any) =>
    !needle || [p.title, p.head, p.author, `#${p.number}`, ...p.modules].some((v) => String(v || '').toLowerCase().includes(needle)));

  return (
    <div className="flex flex-col gap-3">
      <div className="pj-form-row">
        <select className="form-input" style={{ width: 'auto' }} value={state} aria-label="Trạng thái PR"
          onChange={(e) => { setState(e.target.value); setPage(1); }}>
          <option value="all">Tất cả</option>
          <option value="open">Đang mở</option>
          <option value="closed">Đã đóng / merge</option>
        </select>
        <input className="form-input" style={{ flex: 1, minWidth: 180 }} value={search} aria-label="Tìm PR"
          placeholder="Lọc trong trang: tiêu đề, tác giả, nhánh, module" onChange={(e) => setSearch(e.target.value)} />
      </div>

      {!data ? <Loading error={error} /> : (
        <>
          {error && <div className="alert-banner alert-banner-danger">{error}</div>}
          <div className="card">
            {items.length === 0 && <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Không có PR nào.</div>}
            {items.map((p: any) => (
              <div key={p.number} className="pj-row">
                <div className="flex flex-col gap-1" style={{ flex: '1 1 320px', minWidth: 0 }}>
                  <a className="tw-md-link" href={p.url} target="_blank" rel="noreferrer" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                    #{p.number} {p.title}
                  </a>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', overflowWrap: 'anywhere' }}>
                    {p.author || 'Không rõ'} · {p.head} → {p.base} · cập nhật {formatTime(p.updatedAt)}
                  </span>
                  {(p.modules.length > 0 || p.dependsOn.length > 0) && (
                    <div className="flex gap-1" style={{ flexWrap: 'wrap' }}>
                      {p.modules.map((m: string) => <span key={m} className="tw-tag neutral">{m}</span>)}
                      {p.dependsOn.length > 0 && (
                        <span className="badge badge-warning" title="PR merge trước, đụng cùng module và chưa lên staging">
                          Nên đưa lên cùng {p.dependsOn.map((n: number) => `#${n}`).join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex align-center gap-1" style={{ flexWrap: 'wrap' }}>
                  <span className={`badge ${PR_STATE[p.state]?.tone || ''}`}>{p.draft ? 'Bản nháp' : PR_STATE[p.state]?.label || p.state}</span>
                  <StateBadge status={p.ci} />
                  <EnvBadge branch={repo.devBranch} on={p.env.dev} />
                  <EnvBadge branch={repo.stagingBranch} on={p.env.staging} />
                  <EnvBadge branch={repo.mainBranch} on={p.env.main} />
                </div>
              </div>
            ))}
          </div>
          <Pager page={page} hasMore={data.hasMore} onPage={setPage} />
        </>
      )}
    </div>
  );
};
