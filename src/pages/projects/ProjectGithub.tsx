import React, { useState } from 'react';
import { ExternalLink, GitBranch } from 'lucide-react';
import { hasRole, useAuth } from '../../context/AuthContext';
import { roleAtLeast, type ProjectTabProps } from './shared';
import { Loading } from './github/common';
import { githubBase, useGithub } from './github/util';
import { GithubPulls } from './github/GithubPulls';
import { GithubRuns } from './github/GithubRuns';
import { GithubRepos } from './github/GithubRepos';
import { GithubDeploys } from './github/GithubDeploys';

export const ProjectGithub: React.FC<ProjectTabProps & { githubTick: number }> = ({ project, version, githubTick }) => {
  const { user } = useAuth();
  // UI convenience only: the backend enforces who may configure and read logs
  const isAdmin = hasRole(user, 'ADMIN');
  const tick = version + githubTick;
  const { data: repos, error, reload } = useGithub<any[]>(`${githubBase(project.id)}/repos`, tick);
  const [repoId, setRepoId] = useState('');
  const deploys = useGithub<any>(`${githubBase(project.id)}/deploys`, tick);
  const [view, setView] = useState<'pulls' | 'runs' | 'deploys' | 'repos'>('pulls');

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
    { value: 'runs' as const, label: 'Actions' },
    { value: 'deploys' as const, label: waiting ? `Chờ deploy (${waiting})` : 'Chờ deploy' },
    ...(isAdmin ? [{ value: 'repos' as const, label: 'Cấu hình' }] : [])
  ];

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
      <a className="gh-repo" href={repo.htmlUrl} target="_blank" rel="noreferrer">
        <GitBranch size={14} /> {repo.fullName} <ExternalLink size={12} />
      </a>
      {/* key: filters and paging start over when the repo changes */}
      {view === 'pulls' && <GithubPulls key={repo.id} projectId={project.id} repo={repo} tick={tick}
        pending={deploys.data?.pending || []} canRequest={!!deploys.data?.canRequest} onChanged={deploys.reload} />}
      {view === 'runs' && <GithubRuns key={repo.id} projectId={project.id} repo={repo} tick={tick} canReadLogs={roleAtLeast(project.myRole, 'MEMBER')} />}
      {view === 'deploys' && (deploys.data
        ? <GithubDeploys project={project} repo={repo} data={deploys.data} userId={user?.id || ''} onChanged={deploys.reload} />
        : <Loading error={deploys.error} />)}
      {view === 'repos' && <GithubRepos project={project} repos={repos} onChanged={reload} />}
    </div>
  );
};
