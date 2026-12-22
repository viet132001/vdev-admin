import React, { useState } from 'react';
import { ExternalLink, GitBranch } from 'lucide-react';
import { hasRole, useAuth } from '../../context/AuthContext';
import { roleAtLeast, type ProjectTabProps } from './shared';
import { Loading } from './github/common';
import { githubBase, useGithub, type Members } from './github/util';
import { GithubAccounts } from './github/GithubAccounts';
import { GithubRelease } from './github/GithubRelease';
import { GithubBranches } from './github/GithubBranches';
import { GithubPulls } from './github/GithubPulls';
import { GithubRuns } from './github/GithubRuns';
import { GithubRepos } from './github/GithubRepos';
import { GithubDeploys } from './github/GithubDeploys';

export const ProjectGithub: React.FC<ProjectTabProps & { githubTick: number }> = ({ project, githubTick }) => {
  const { user } = useAuth();
  // UI convenience only: the backend enforces who may configure and read logs
  const isAdmin = hasRole(user, 'ADMIN');
  // Only GitHub events reload this tab; task or comment changes must not call GitHub again
  const tick = githubTick;
  const accounts = useGithub<any>(`${githubBase(project.id)}/accounts`, tick);
  const [linking, setLinking] = useState(false);
  const { data: repos, error, reload } = useGithub<any[]>(`${githubBase(project.id)}/repos`, tick);
  const [repoId, setRepoId] = useState('');
  const deploys = useGithub<any>(`${githubBase(project.id)}/deploys`, tick);
  const [view, setView] = useState<'pulls' | 'release' | 'runs' | 'branches' | 'deploys' | 'repos'>('pulls');

  if (!repos) return <Loading error={error} />;
  const repo = repos.find((r) => r.id === repoId) || repos[0];

  if (!repo) {
    return isAdmin
      ? <GithubRepos project={project} repos={repos} onChanged={reload} />
      : (
        <div className="empty-state">
          <GitBranch size={32} className="empty-state-icon" />
          <div style={{ fontWeight: 600 }}>Chưa gắn repo GitHub</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Nhờ quản trị viên (ADMIN) gắn repo cho dự án.</div>
        </div>
      );
  }

  const waiting = (deploys.data?.pending || []).filter((d: any) => d.repoId === repo.id).length;
  const views = [
    { value: 'pulls' as const, label: 'Pull request' },
    { value: 'release' as const, label: 'Phát hành' },
    { value: 'runs' as const, label: 'Build & test' },
    { value: 'branches' as const, label: 'Phiên bản' },
    { value: 'deploys' as const, label: waiting ? `Chờ deploy (${waiting})` : 'Chờ deploy' },
    ...(isAdmin ? [{ value: 'repos' as const, label: 'Cấu hình' }] : [])
  ];

  const members: Members = new Map((accounts.data?.items || [])
    .filter((m: any) => m.githubLogin).map((m: any) => [m.githubLogin, m]));
  const myLogin: string = accounts.data?.items.find((m: any) => m.userId === user?.id)?.githubLogin || '';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex align-center justify-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="tw-segmented">
          {views.map((v) => (
            <button key={v.value} type="button" className={view === v.value ? 'active' : ''} onClick={() => setView(v.value)}>{v.label}</button>
          ))}
        </div>
        {view !== 'repos' && repos.length > 1 && (
          <select className="form-input" style={{ width: 'auto' }} value={repo.id} aria-label="Repo" onChange={(e) => setRepoId(e.target.value)}>
            {repos.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
          </select>
        )}
      </div>
      <div className="flex align-center justify-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <a className="gh-repo" href={repo.htmlUrl} target="_blank" rel="noreferrer">
          <GitBranch size={14} /> {repo.fullName} <ExternalLink size={12} />
        </a>
        {accounts.data && (
          <button type="button" className="btn btn-ghost btn-sm" aria-expanded={linking} onClick={() => setLinking(!linking)}>
            {linking ? 'Đóng' : myLogin ? `GitHub của tôi: @${myLogin}` : 'Liên kết GitHub của tôi'}
          </button>
        )}
      </div>
      {linking && accounts.data && <GithubAccounts projectId={project.id} data={accounts.data} userId={user?.id || ''} onChanged={accounts.reload} />}
      {/* key: filters and paging start over when the repo changes */}
      {view === 'pulls' && <GithubPulls key={repo.id} projectId={project.id} repo={repo} tick={tick}
        members={members} myLogin={myLogin} pending={deploys.data?.pending || []} canRequest={!!deploys.data?.canRequest} onChanged={deploys.reload} />}
      {view === 'release' && <GithubRelease key={repo.id} projectId={project.id} repo={repo} tick={tick} />}
      {view === 'runs' && <GithubRuns key={repo.id} projectId={project.id} repo={repo} tick={tick} members={members} myLogin={myLogin} canReadLogs={roleAtLeast(project.myRole, 'MEMBER')} />}
      {view === 'branches' && <GithubBranches key={repo.id} projectId={project.id} repo={repo} tick={tick} members={members} />}
      {view === 'deploys' && (deploys.data
        ? <GithubDeploys project={project} repo={repo} data={deploys.data} userId={user?.id || ''} onChanged={deploys.reload} />
        : <Loading error={deploys.error} />)}
      {view === 'repos' && <GithubRepos project={project} repos={repos} onChanged={reload} />}
    </div>
  );
};
