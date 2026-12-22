import React, { useEffect, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { Avatar } from '../shared';
import { FilterPanel, FilterSelect, Loading, Pager, PeopleChips, StateBadge, type Person } from './common';
import { formatAgo, formatTime, githubBase, toQuery, useGithub } from './util';

const STATES = [
  { value: '', label: 'Tất cả' },
  { value: 'open', label: 'Đang mở' },
  { value: 'draft', label: 'Nháp' },
  { value: 'merged', label: 'Đã merge' },
  { value: 'closed', label: 'Đã đóng' }
];

const PR_STATE: Record<string, { label: string; tone: string }> = {
  open: { label: 'Đang mở', tone: 'badge-warning' },
  merged: { label: 'Đã merge', tone: 'badge-success' },
  closed: { label: 'Đã đóng', tone: '' }
};

const EMPTY = { state: '', q: '', author: '', base: '', ci: '', env: '', module: '', days: '', sort: '' };

// null = the PR is older than the commit history the backend scans
const EnvStep: React.FC<{ branch: string; on: boolean | null }> = ({ branch, on }) => (
  <span className={`gh-env ${on ? 'on' : ''}`}
    title={on ? `Đã có trên ${branch}` : on === null ? `Không xác định được (${branch})` : `Chưa có trên ${branch}`}>
    {on ? '✓' : on === null ? '?' : '○'} {branch}
  </span>
);

export const GithubPulls: React.FC<{ projectId: string; repo: any; tick: number }> = ({ projectId, repo, tick }) => {
  const [filters, setFilters] = useState(EMPTY);
  const [search, setSearch] = useState('');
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

  const branches = [repo.devBranch, repo.stagingBranch, repo.mainBranch];
  const envOptions = (['dev', 'staging', 'main'] as const).flatMap((key, i) => [
    { value: `out:${key}`, label: `Chưa lên ${branches[i]}` },
    { value: `in:${key}`, label: `Đã lên ${branches[i]}` }
  ]);
  const authors: Person[] = data?.facets?.authors || [];
  const bases: string[] = data?.facets?.bases || [];
  // Keep the chosen module selectable even when the current results have none
  const modules: string[] = Array.from(new Set<string>([...(data?.facets?.modules || []), filters.module].filter(Boolean)));
  const filtered = Object.values(filters).some(Boolean) || !!search;
  const clear = () => { setFilters(EMPTY); setSearch(''); setPage(1); };

  return (
    <div className="flex flex-col gap-3">
      <div className="card gh-toolbar">
        <div className="gh-toolbar-row">
          <div className="gh-search">
            <Search size={15} />
            <input className="form-input" value={search} aria-label="Tìm PR" placeholder="Tìm theo tiêu đề, người đăng, nhánh, #số"
              onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="tw-segmented gh-states">
            {STATES.map((s) => (
              <button key={s.value} type="button" className={filters.state === s.value ? 'active' : ''} onClick={() => set('state', s.value)}>{s.label}</button>
            ))}
          </div>
        </div>
        <FilterPanel count={[filters.author, filters.base, filters.env, filters.ci, filters.module, filters.days, filters.sort].filter(Boolean).length}>
          <FilterSelect label="Người đăng" value={filters.author} onChange={(v) => set('author', v)}
            options={authors.map((a) => ({ value: a.login, label: a.name ? `${a.name} (@${a.login})` : a.login }))} />
          <FilterSelect label="Nhánh đích" value={filters.base} onChange={(v) => set('base', v)} options={bases.map((b) => ({ value: b, label: b }))} />
          <FilterSelect label="Môi trường" value={filters.env} onChange={(v) => set('env', v)} options={envOptions} />
          <FilterSelect label="CI" value={filters.ci} onChange={(v) => set('ci', v)} options={[
            { value: 'success', label: 'Thành công' }, { value: 'failure', label: 'Lỗi' },
            { value: 'pending', label: 'Đang chạy' }, { value: 'none', label: 'Không có CI' }
          ]} />
          {modules.length > 0 && (
            <FilterSelect label="Module" value={filters.module} onChange={(v) => set('module', v)} options={modules.map((m) => ({ value: m, label: m }))} />
          )}
          <FilterSelect label="Cập nhật" value={filters.days} onChange={(v) => set('days', v)} options={[
            { value: '1', label: '24 giờ qua' }, { value: '7', label: '7 ngày qua' }, { value: '30', label: '30 ngày qua' }, { value: '90', label: '90 ngày qua' }
          ]} />
          <FilterSelect label="Sắp xếp" value={filters.sort} onChange={(v) => set('sort', v)} options={[{ value: 'created', label: 'Mới tạo trước' }]} />
        </FilterPanel>
        <PeopleChips people={authors} value={filters.author} onChange={(v) => set('author', v)} />
      </div>

      {!data ? <Loading error={error} /> : (
        <>
          {error && <div className="alert-banner alert-banner-danger">{error}</div>}
          <div className="gh-summary">
            <span>{stale && !error ? 'Đang lọc...' : `${data.total} pull request`}{data.limited ? ' · chỉ xét các PR mới nhất' : ''}</span>
            {filtered && <button type="button" className="btn btn-ghost btn-sm" onClick={clear}><X size={14} /> Xoá bộ lọc</button>}
          </div>
          <div className={`card gh-list ${stale ? 'stale' : ''}`}>
            {data.items.length === 0 && <div className="gh-none">Không có PR nào khớp bộ lọc.</div>}
            {data.items.map((p: any) => (
              <div key={p.number} className="gh-item">
                <Avatar name={p.authorName || p.author} src={p.avatarUrl} size={36} title={p.author ? `@${p.author}` : 'Không rõ'} />
                <div className="gh-item-main">
                  <a className="gh-title" href={p.url} target="_blank" rel="noreferrer">{p.title} <span>#{p.number}</span></a>
                  <div className="gh-meta">
                    <b>{p.authorName || p.author || 'Không rõ'}</b>
                    {p.authorName && <span>@{p.author}</span>}
                    <span title={formatTime(p.updatedAt)}>cập nhật {formatAgo(p.updatedAt)}</span>
                    <span className="gh-branch">{p.head} <ArrowRight size={11} /> {p.base}</span>
                  </div>
                  <div className="gh-tags">
                    <span className={`badge ${p.draft && p.state === 'open' ? '' : PR_STATE[p.state]?.tone || ''}`}>
                      {p.draft && p.state === 'open' ? 'Bản nháp' : PR_STATE[p.state]?.label || p.state}
                    </span>
                    <StateBadge status={p.ci} />
                    {p.modules.map((m: string) => <span key={m} className="tw-tag neutral">{m}</span>)}
                    {p.dependsOn.length > 0 && (
                      <span className="badge badge-warning" title="PR merge trước, đụng cùng module và chưa lên staging">
                        Nên đưa lên cùng {p.dependsOn.map((n: number) => `#${n}`).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="gh-envs">
                  <EnvStep branch={repo.devBranch} on={p.env.dev} />
                  <EnvStep branch={repo.stagingBranch} on={p.env.staging} />
                  <EnvStep branch={repo.mainBranch} on={p.env.main} />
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
