import React, { useEffect, useState } from 'react';
import { GitBranch, Search, Tag } from 'lucide-react';
import { Avatar } from '../shared';
import { Loading, Pager } from './common';
import { formatAgo, formatTime, githubBase, toQuery, useGithub, type Members } from './util';

export const GithubBranches: React.FC<{ projectId: string; repo: any; tick: number; members: Members }> = ({ projectId, repo, tick, members }) => {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  // Searching calls GitHub, so wait until typing pauses
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search.trim() === q) return;
      setQ(search.trim());
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [search, q]);

  const { data, error, stale } = useGithub<any>(`${githubBase(projectId)}/repos/${repo.id}/branches?${toQuery({ q, page })}`, tick);

  return (
    <div className="flex flex-col gap-3">
      <div className="gh-search">
        <Search size={15} />
        <input className="form-input" value={search} aria-label="Tìm nhánh" placeholder="Tìm theo tên nhánh"
          onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="gh-box">
        <div className="gh-box-head">
          <b>Phiên bản các nhánh</b>
          {data && <span className="gh-count">{data.total}{data.limited ? '+' : ''}</span>}
        </div>
        {error && <div className="alert-banner alert-banner-danger">{error}</div>}
        {!data ? (!error && <Loading error="" />) : (
          <div className={`gh-rows ${stale && !error ? 'stale' : ''}`}>
            {data.items.length === 0 && <div className="gh-none">Không có nhánh nào khớp.</div>}
            {data.items.map((b: any) => {
              const name = members.get(b.author?.toLowerCase())?.fullName || b.authorName || b.author || 'Không rõ';
              return (
                <div key={b.name} className="gh-row">
                  <span className={`gh-status ${b.isEnv ? 'ok' : 'off'}`}><GitBranch size={16} /></span>
                  <div className="gh-row-main">
                    <div className="gh-row-title">
                      <b className="gh-deploy-branch">{b.name}</b>
                      <a className="gh-label" href={b.url} target="_blank" rel="noreferrer" title="Xem commit mới nhất">{b.sha.slice(0, 7)}</a>
                      {b.tags.map((t: string) => <span key={t} className="gh-label"><Tag size={10} /> {t}</span>)}
                      {b.pull && <a className="gh-label" href={b.pull.url} target="_blank" rel="noreferrer">PR #{b.pull.number}</a>}
                    </div>
                    <div className="gh-meta">
                      <span className="gh-author"><Avatar name={name} src={b.avatarUrl} size={18} /> {name}</span>
                      <span title={formatTime(b.updatedAt)}>{formatAgo(b.updatedAt)}</span>
                      <span className="gh-branch">{b.message}</span>
                    </div>
                  </div>
                  {b.name !== data.mainBranch && b.ahead !== null && (
                    <span className="gh-diff" title={`So với ${data.mainBranch}`}>
                      {b.ahead === 0 && b.behind === 0 ? `Trùng ${data.mainBranch}` : <>
                        <span className={b.ahead ? 'ahead' : ''}>↑ {b.ahead} trước</span>
                        <span className={b.behind ? 'behind' : ''}>↓ {b.behind} sau</span>
                      </>}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {data && <Pager page={page} hasMore={data.hasMore} onPage={setPage} />}
    </div>
  );
};
