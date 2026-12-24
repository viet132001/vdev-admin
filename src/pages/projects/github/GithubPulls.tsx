import React, { useEffect, useState } from 'react';
import { GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, Search, X } from 'lucide-react';
import { Avatar } from '../shared';
import { Loading, Menu, Pager, Pipeline, StatusIcon } from './common';
import { DeployRequestModal } from './DeployRequestModal';
import { formatAgo, formatTime, githubBase, ME, personOptionsWith, toQuery, useGithub, useSaved, type Members, type Person } from './util';

// One row of choices for the question people come with: "what is still not up?"
const STAGES = {
  all: { count: 'all', query: {} },
  open: { count: 'open', query: { state: 'open' } },
  staging: { count: 'outStaging', query: { state: 'merged', env: 'out:staging' } },
  main: { count: 'outMain', query: { state: 'merged', env: 'out:main' } }
} as const;
type Stage = keyof typeof STAGES;

const PrIcon: React.FC<{ state: string; draft: boolean }> = ({ state, draft }) => {
  const [Icon, tone, label] = state === 'merged' ? [GitMerge, 'merged', 'Đã merge'] as const
    : state === 'closed' ? [GitPullRequestClosed, 'bad', 'Đã đóng'] as const
    : draft ? [GitPullRequestDraft, 'off', 'Bản nháp'] as const
    : [GitPullRequest, 'ok', 'Đang mở'] as const;
  return <span className={`gh-status ${tone}`} title={label} role="img" aria-label={label}><Icon size={20} /></span>;
};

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
  const [asking, setAsking] = useState<{ pull: any; target: 'staging' | 'main' } | null>(null);
  const [savedStage, setStage] = useSaved<Stage>('pulls.stage', 'all');
  const stage = STAGES[savedStage] ? savedStage : 'all';
  const [author, setAuthor] = useSaved<string>('pulls.author', ME);
  const [ciFailed, setCiFailed] = useSaved<boolean>('pulls.ci', false);
  const [module, setModule] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  // Every filter change goes back to the first page
  const change = (apply: () => void) => { apply(); setPage(1); };
  const authorLogin = author === ME ? myLogin : author;

  // Searching calls GitHub, so wait until typing pauses
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search.trim() === q) return;
      setQ(search.trim());
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [search, q]);

  const urlOf = (n: number) => `${githubBase(projectId)}/repos/${repo.id}/pulls?${toQuery({ ...STAGES[stage].query, author: authorLogin, ci: ciFailed ? 'failure' : '', module, q, page: n })}`;
  const { data, error, stale } = useGithub<any>(urlOf(page), tick);

  const branches: string[] = [repo.devBranch, repo.stagingBranch, repo.mainBranch];
  const stages: { value: Stage; label: string }[] = [
    { value: 'all', label: 'Tất cả' }, { value: 'open', label: 'Đang mở' },
    { value: 'staging', label: `Chưa lên ${repo.stagingBranch}` }, { value: 'main', label: `Chưa lên ${repo.mainBranch}` }
  ];
  const authors: Person[] = data?.facets?.authors || [];
  const mine = !!myLogin && authorLogin === myLogin;

  return (
    <div className="flex flex-col gap-3">
      <div className="gh-search">
        <Search size={15} />
        <input className="form-input" value={search} aria-label="Tìm PR" placeholder="Tìm theo tiêu đề, người đăng, nhánh, #số"
          onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="gh-box">
        <div className="gh-box-head">
          <div className="gh-states">
            {stages.map((s) => (
              <button key={s.value} type="button" className={stage === s.value ? 'active' : ''} onClick={() => change(() => setStage(s.value))}>
                {s.label}
                {data?.counts && <em>{data.counts[STAGES[s.value].count]}{data.limited ? '+' : ''}</em>}
              </button>
            ))}
          </div>
          <div className="gh-menus">
            {module && <button type="button" className="gh-mine active" title="Bỏ lọc module" onClick={() => change(() => setModule(''))}>{module} <X size={12} /></button>}
            <button type="button" className={`gh-mine ${ciFailed ? 'active' : ''}`} aria-pressed={ciFailed}
              onClick={() => change(() => setCiFailed(!ciFailed))}>CI lỗi</button>
            {myLogin && (
              <button type="button" className={`gh-mine ${mine ? 'active' : ''}`} aria-pressed={mine}
                onClick={() => change(() => setAuthor(mine ? '' : ME))}>Của tôi</button>
            )}
            <Menu label="Người đăng" value={mine ? '' : authorLogin} onChange={(v) => change(() => setAuthor(v))} options={personOptionsWith(authors, members)} />
          </div>
        </div>

        {error && <div className="alert-banner alert-banner-danger">{error}</div>}
        {!data ? (!error && <Loading error="" />) : (
          <div className={`gh-rows ${stale && !error ? 'stale' : ''}`}>
            {data.items.length === 0 && <div className="gh-none">{mine ? 'Bạn không có PR nào ở đây. Bấm “Của tôi” để xem của mọi người.' : 'Không có pull request nào khớp bộ lọc.'}</div>}
            {data.items.map((p: any) => {
              const name = members.get(p.author?.toLowerCase())?.fullName || p.authorName || p.author;
              const when = p.state === 'merged' ? ['merge', p.mergedAt] : ['cập nhật', p.updatedAt];
              return (
                <div key={p.number} className="gh-row">
                  <PrIcon state={p.state} draft={p.draft} />
                  <div className="gh-row-main">
                    <div className="gh-row-title">
                      <a className="gh-title" title={`${p.head} → ${p.base}`} href={p.url} target="_blank" rel="noreferrer">{p.title}</a>
                      {p.ci !== 'none' && <StatusIcon status={p.ci} size={16} />}
                      {p.modules.slice(0, 3).map((m: string) => (
                        <button key={m} type="button" className="gh-label" title={`Lọc module ${m}`} onClick={() => change(() => setModule(m))}>{m}</button>
                      ))}
                      {p.modules.length > 3 && <span className="gh-label" title={p.modules.slice(3).join(', ')}>+{p.modules.length - 3}</span>}
                    </div>
                    <div className="gh-meta">
                      <span>#{p.number}</span>
                      <button type="button" className="gh-author" title={`Lọc PR của @${p.author}`} onClick={() => change(() => setAuthor(p.author || ''))}>
                        <Avatar name={name} src={p.avatarUrl} size={20} />
                        {name || 'Không rõ'}
                      </button>
                      <span title={formatTime(when[1])}>{when[0]} {formatAgo(when[1])}</span>
                      {p.dependsOn.length > 0 && (
                        <span className="gh-warn" title={`Sửa chung module và merge trước nhưng chưa lên staging. Nên đưa lên cùng lượt để tránh conflict: ${p.dependsOn.map((n: number) => `#${n}`).join(', ')}`}>
                          Chung module với {p.dependsOn.slice(0, 3).map((n: number) => `#${n}`).join(', ')}{p.dependsOn.length > 3 && ` và ${p.dependsOn.length - 3} PR khác`}
                        </span>
                      )}
                    </div>
                  </div>
                  <Pipeline branches={branches} env={[p.env.dev, p.env.staging, p.env.main]}
                    waiting={pending.filter((d) => d.repoId === repo.id && d.prNumber === p.number).map((d) => d.target)}
                    onRequest={canRequest && p.state !== 'closed' ? (target) => setAsking({ pull: p, target }) : undefined} />
                </div>
              );
            })}
          </div>
        )}
      </div>
      {data && <Pager page={page} hasMore={data.hasMore} next={urlOf(page + 1)} onPage={setPage} />}
      {asking && (
        <DeployRequestModal projectId={projectId} repo={repo} target={asking.target} onClose={() => setAsking(null)}
          pulls={[{ ...asking.pull, onStaging: asking.pull.env.staging }]}
          onSent={() => { setAsking(null); onChanged(); }} />
      )}
    </div>
  );
};
