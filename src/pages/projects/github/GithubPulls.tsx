import React, { useEffect, useState } from 'react';
import { GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, Search, X } from 'lucide-react';
import { api, getErrorMessage } from '../../../services/api';
import { ConfirmDialog, type ConfirmState } from '../../tasks/shared';
import { Avatar } from '../shared';
import { Loading, Menu, Pager, StatusIcon } from './common';
import { formatAgo, formatTime, githubBase, personOptionsWith, toQuery, useGithub, type Members, type Person } from './util';

const STATES = [
  { value: '', key: 'all', label: 'Tất cả' },
  { value: 'open', key: 'open', label: 'Đang mở' },
  { value: 'draft', key: 'draft', label: 'Nháp' },
  { value: 'merged', key: 'merged', label: 'Đã merge' },
  { value: 'closed', key: 'closed', label: 'Đã đóng' }
];

const EMPTY = { state: '', q: '', author: '', base: '', ci: '', env: '', module: '', days: '', sort: '' };

const PrIcon: React.FC<{ state: string; draft: boolean }> = ({ state, draft }) => {
  const [Icon, tone, label] = state === 'merged' ? [GitMerge, 'merged', 'Đã merge'] as const
    : state === 'closed' ? [GitPullRequestClosed, 'bad', 'Đã đóng'] as const
    : draft ? [GitPullRequestDraft, 'off', 'Bản nháp'] as const
    : [GitPullRequest, 'ok', 'Đang mở'] as const;
  return <span className={`gh-status ${tone}`} title={label} role="img" aria-label={label}><Icon size={18} /></span>;
};

// Where the PR has got to: dev → staging → main. null = older than the history the backend scans.
// A step that is not there yet can be clicked to ask devops for it.
const Pipeline: React.FC<{
  branches: string[];
  env: (boolean | null)[];
  waiting: string[];
  onRequest?: (target: 'staging' | 'main', branch: string) => void;
}> = ({ branches, env, waiting, onRequest }) => (
  <div className="gh-pipeline">
    {branches.map((branch, i) => {
      const target = i === 1 ? 'staging' as const : i === 2 ? 'main' as const : null;
      const queued = !!target && waiting.includes(target) && !env[i];
      const label = queued ? `⏳ ${branch}` : env[i] === null ? `? ${branch}` : branch;
      const title = env[i] ? `Đã có trên ${branch}` : queued ? `Đang chờ deploy lên ${branch}`
        : env[i] === null ? `Không xác định được (${branch})` : `Chưa có trên ${branch}`;
      return target && onRequest && env[i] === false && !queued ? (
        <button key={branch + i} type="button" title={`${title} · bấm để xin deploy`} onClick={() => onRequest(target, branch)}>+ {branch}</button>
      ) : (
        <span key={branch + i} className={env[i] ? 'on' : queued ? 'wait' : ''} title={title}>{label}</span>
      );
    })}
  </div>
);

export const GithubPulls: React.FC<{
  projectId: string;
  repo: any;
  tick: number;
  members: Members;
  myLogin: string;
  pending: any[];
  canRequest: boolean;
  onChanged: () => void;
}> = ({ projectId, repo, tick, members, myLogin, pending, canRequest, onChanged }) => {
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const requestDeploy = (p: any, target: 'staging' | 'main', branch: string) =>
    setConfirm({
      title: `Xin deploy lên ${branch}`,
      message: <>Đưa nhánh <b>{p.head}</b> (#{p.number} {p.title}) vào hàng chờ deploy lên <b>{branch}</b>?</>,
      confirmLabel: 'Đưa vào hàng chờ',
      tone: 'primary',
      action: async () => {
        try {
          await api.post(`${githubBase(projectId)}/repos/${repo.id}/deploys`, { prNumber: p.number, target });
          onChanged();
        } catch (err) {
          alert(getErrorMessage(err, 'Không gửi được yêu cầu deploy'));
        }
        setConfirm(null);
      }
    });
  const [filters, setFilters] = useState(EMPTY);
  const [search, setSearch] = useState('');
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(1);
  const set = (key: keyof typeof EMPTY, value: string) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1); };

  // Searching calls GitHub, so wait until typing pauses
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search.trim() === filters.q) return;
      setFilters((f) => ({ ...f, q: search.trim() }));
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [search, filters.q]);

  const { data, error, stale } = useGithub<any>(`${githubBase(projectId)}/repos/${repo.id}/pulls?${toQuery({ ...filters, page })}`, tick);

  const branches: string[] = [repo.devBranch, repo.stagingBranch, repo.mainBranch];
  const envOptions = (['dev', 'staging', 'main'] as const).flatMap((key, i) => [
    { value: `out:${key}`, label: `Chưa lên ${branches[i]}` },
    { value: `in:${key}`, label: `Đã lên ${branches[i]}` }
  ]);
  const authors: Person[] = data?.facets?.authors || [];
  const bases: string[] = data?.facets?.bases || [];
  // Keep the chosen module selectable even when the current results have none
  const modules: string[] = Array.from(new Set<string>([...(data?.facets?.modules || []), filters.module].filter(Boolean)));
  const filtered = Object.values(filters).some(Boolean) || !!search;
  // The backend compares logins exactly, so use GitHub's own capitalisation when we know it
  const mine = authors.find((a) => a.login.toLowerCase() === myLogin)?.login || myLogin;
  // A filter in use must stay visible
  const showMore = more || [filters.env, filters.base, filters.module, filters.days, filters.sort].some(Boolean);
  const clear = () => { setFilters(EMPTY); setSearch(''); setPage(1); };

  return (
    <div className="flex flex-col gap-3">
      <div className="gh-search">
        <Search size={15} />
        <input className="form-input" value={search} aria-label="Tìm PR" placeholder="Tìm theo tiêu đề, người đăng, nhánh, #số"
          onChange={(e) => setSearch(e.target.value)} />
      </div>
      {filtered && <button type="button" className="gh-clear" onClick={clear}><X size={14} /> Xoá bộ lọc và tìm kiếm</button>}

      <div className="gh-box">
        <div className="gh-box-head">
          <div className="gh-states">
            {STATES.map((s) => (
              <button key={s.key} type="button" className={filters.state === s.value ? 'active' : ''} onClick={() => set('state', s.value)}>
                {s.label}
                {data?.counts && <em>{data.counts[s.key]}{data.limited ? '+' : ''}</em>}
              </button>
            ))}
          </div>
          <div className="gh-menus">
            {myLogin && (
              <button type="button" className={`gh-mine ${filters.author === mine ? 'active' : ''}`} aria-pressed={filters.author === mine}
                onClick={() => set('author', filters.author === mine ? '' : mine)}>Của tôi</button>
            )}
            <Menu label="Người đăng" value={filters.author} onChange={(v) => set('author', v)} options={personOptionsWith(authors, members)} />
            <button type="button" className={`gh-mine ${filters.ci === 'failure' ? 'active' : ''}`} aria-pressed={filters.ci === 'failure'}
              onClick={() => set('ci', filters.ci === 'failure' ? '' : 'failure')}>CI lỗi</button>
            <button type="button" className="gh-mine" aria-expanded={showMore} onClick={() => setMore(!showMore)}>{showMore ? 'Ẩn bớt' : 'Lọc thêm'}</button>
            {showMore && <>
            <Menu label="Môi trường" value={filters.env} onChange={(v) => set('env', v)} options={envOptions} />
            <Menu label="CI" value={filters.ci} onChange={(v) => set('ci', v)} options={[
              { value: 'success', label: 'CI thành công' }, { value: 'failure', label: 'CI lỗi' },
              { value: 'pending', label: 'CI đang chạy' }, { value: 'none', label: 'Không có CI' }
            ]} />
            <Menu label="Nhánh đích" value={filters.base} onChange={(v) => set('base', v)} options={bases.map((b) => ({ value: b, label: b }))} />
            {modules.length > 0 && (
              <Menu label="Module" value={filters.module} onChange={(v) => set('module', v)} options={modules.map((m) => ({ value: m, label: m }))} />
            )}
            <Menu label="Thời gian" value={filters.days} onChange={(v) => set('days', v)} options={[
              { value: '1', label: '24 giờ qua' }, { value: '7', label: '7 ngày qua' }, { value: '30', label: '30 ngày qua' }, { value: '90', label: '90 ngày qua' }
            ]} />
            <Menu label="Sắp xếp" value={filters.sort} onChange={(v) => set('sort', v)} options={[{ value: 'created', label: 'Mới tạo trước' }]} />
            </>}
          </div>
        </div>

        {error && <div className="alert-banner alert-banner-danger">{error}</div>}
        {!data ? (!error && <Loading error="" />) : (
          <div className={`gh-rows ${stale && !error ? 'stale' : ''}`}>
            {data.items.length === 0 && <div className="gh-none">Không có pull request nào khớp bộ lọc.</div>}
            {data.items.map((p: any) => {
              const author = members.get(p.author?.toLowerCase())?.fullName || p.authorName || p.author;
              const when = p.state === 'merged' ? ['merge', p.mergedAt] : ['cập nhật', p.updatedAt];
              return (
                <div key={p.number} className="gh-row">
                  <PrIcon state={p.state} draft={p.draft} />
                  <div className="gh-row-main">
                    <div className="gh-row-title">
                      <a className="gh-title" title={`${p.head} → ${p.base}`} href={p.url} target="_blank" rel="noreferrer">{p.title}</a>
                      {p.ci !== 'none' && <StatusIcon status={p.ci} size={14} />}
                      {p.modules.map((m: string) => (
                        <button key={m} type="button" className="gh-label" title={`Lọc module ${m}`} onClick={() => set('module', m)}>{m}</button>
                      ))}
                    </div>
                    <div className="gh-meta">
                      <span>#{p.number}</span>
                      <button type="button" className="gh-author" title={`Lọc PR của @${p.author}`} onClick={() => set('author', p.author || '')}>
                        <Avatar name={author} src={p.avatarUrl} size={18} />
                        {author || 'Không rõ'}
                      </button>
                      <span title={formatTime(when[1])}>{when[0]} {formatAgo(when[1])}</span>
                      {p.dependsOn.length > 0 && (
                        <span className="gh-warn" title={`PR merge trước, đụng cùng module và chưa lên staging: ${p.dependsOn.map((n: number) => `#${n}`).join(', ')}`}>
                          Nên đưa lên cùng {p.dependsOn.slice(0, 3).map((n: number) => `#${n}`).join(', ')}{p.dependsOn.length > 3 && ` và ${p.dependsOn.length - 3} PR khác`}
                        </span>
                      )}
                    </div>
                  </div>
                  <Pipeline branches={branches} env={[p.env.dev, p.env.staging, p.env.main]}
                    waiting={pending.filter((d) => d.repoId === repo.id && d.prNumber === p.number).map((d) => d.target)}
                    onRequest={canRequest && p.state !== 'closed' ? (target, branch) => requestDeploy(p, target, branch) : undefined} />
                </div>
              );
            })}
          </div>
        )}
      </div>
      {data && <Pager page={page} hasMore={data.hasMore} onPage={setPage} />}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
};
