import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, X } from 'lucide-react';
import { Avatar } from '../shared';
import { Loading, Menu, Pager, StatusIcon } from './common';
import { formatAgo, formatDuration, formatTime, githubBase, ME, personOptionsWith, toQuery, useGithub, useSaved, type Members, type Person } from './util';

interface LogTarget { jobId: number; step?: number; title: string }

const LogModal: React.FC<{ base: string; target: LogTarget; onClose: () => void }> = ({ base, target, onClose }) => {
  const { data, error } = useGithub<{ text: string }>(
    `${base}/jobs/${target.jobId}/logs${target.step ? `?step=${target.step}` : ''}`, 0);
  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: 960 }}>
        <div className="modal-header">
          <h3 style={{ margin: 0, fontSize: '1rem', overflowWrap: 'anywhere' }}>{target.title}</h3>
          <button type="button" className="icon-btn" title="Đóng" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          {!data ? <Loading error={error} /> : (
            <pre className="tw-code-block" style={{ maxHeight: '65vh', overflow: 'auto', margin: 0, fontSize: '0.75rem', whiteSpace: 'pre' }}>
              {data.text || 'Không có dòng log nào.'}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};

const QUIET = new Set(['success', 'neutral', 'cancelled']);
// GitHub's own housekeeping steps only matter when they fail; the full job log still has them
const HOUSEKEEPING = /^(Set up job|Complete job|Post )/;
const worthShowing = (step: any) =>
  step.conclusion !== 'skipped' && (step.conclusion === 'failure' || !HOUSEKEEPING.test(step.name));

const STATES = [
  { value: '', label: 'Tất cả' },
  { value: 'failure', label: 'Lỗi' },
  { value: 'in_progress', label: 'Đang chạy' },
  { value: 'success', label: 'Thành công' }
];

const Jobs: React.FC<{ base: string; runId: number; tick: number; canReadLogs: boolean; onLog: (t: LogTarget) => void }> = ({ base, runId, tick, canReadLogs, onLog }) => {
  const { data, error } = useGithub<any[]>(`${base}/runs/${runId}/jobs`, tick);
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  if (!data) return <Loading error={error} />;
  const ran = data.filter((job) => job.conclusion !== 'skipped');
  const skipped = data.filter((job) => job.conclusion === 'skipped');
  return (
    <div className="gh-jobs">
      {ran.map((job) => {
        const done = job.status === 'completed';
        // Failed or still running is what people open a run for
        const open = toggled[job.id] ?? !(done && QUIET.has(job.conclusion));
        return (
          <div key={job.id}>
            <div className="gh-job">
              <button type="button" className="gh-job-name" aria-expanded={open} onClick={() => setToggled((t) => ({ ...t, [job.id]: !open }))}>
                {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <StatusIcon status={job.status} conclusion={job.conclusion} />
                <span>{job.name}</span>
              </button>
              <span>{done ? formatDuration(job.durationSec) : `${job.progress.done}/${job.progress.total} bước`}</span>
              {canReadLogs && done && (
                <button type="button" className="gh-log" onClick={() => onLog({ jobId: job.id, title: job.name })}>Xem log</button>
              )}
            </div>
            {open && job.steps.filter(worthShowing).map((step: any) => (
              <div key={step.number} className="gh-step">
                <StatusIcon status={step.status} conclusion={step.conclusion} size={14} />
                <span className="gh-step-name">{step.name.replace(/@[0-9a-f]{40}$/, '')}</span>
                <span>{formatDuration(step.durationSec)}</span>
                {canReadLogs && done && step.startedAt && (
                  <button type="button" className="gh-log" onClick={() => onLog({ jobId: job.id, step: step.number, title: `${job.name} · ${step.name}` })}>Xem log</button>
                )}
              </div>
            ))}
          </div>
        );
      })}
      {skipped.length > 0 && <div className="gh-job-skipped">Bỏ qua: {skipped.map((job) => job.name).join(', ')}</div>}
    </div>
  );
};

export const GithubRuns: React.FC<{ projectId: string; repo: any; tick: number; members: Members; myLogin: string; canReadLogs: boolean }> = ({ projectId, repo, tick, members, myLogin, canReadLogs }) => {
  const [savedStatus, setStatus] = useSaved<string>('runs.status', '');
  const status = STATES.some((s) => s.value === savedStatus) ? savedStatus : '';
  const [actor, setActor] = useSaved<string>('runs.actor', ME);
  const [branch, setBranch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [log, setLog] = useState<LogTarget | null>(null);
  const base = `${githubBase(projectId)}/repos/${repo.id}`;
  const actorLogin = actor === ME ? myLogin : actor;
  const mine = !!myLogin && actorLogin === myLogin;
  const urlOf = (n: number) => `${base}/runs?${toQuery({ status, actor: actorLogin, branch, page: n })}`;
  const { data, error, stale } = useGithub<any>(urlOf(page), tick);
  // Every filter change goes back to the first page
  const change = (apply: () => void) => { apply(); setPage(1); setOpen(null); };
  const actors: Person[] = data?.facets?.actors || [];
  const branches = Array.from(new Set<string>([repo.devBranch, repo.stagingBranch, repo.mainBranch]));

  return (
    <div className="flex flex-col gap-3">
      <div className="gh-box">
        <div className="gh-box-head">
          <div className="gh-states">
            {STATES.map((s) => (
              <button key={s.value} type="button" className={status === s.value ? 'active' : ''} onClick={() => change(() => setStatus(s.value))}>{s.label}</button>
            ))}
          </div>
          <div className="gh-menus">
            {myLogin && (
              <button type="button" className={`gh-mine ${mine ? 'active' : ''}`} aria-pressed={mine}
                onClick={() => change(() => setActor(mine ? '' : ME))}>Của tôi</button>
            )}
            <Menu label="Người chạy" value={mine ? '' : actorLogin} onChange={(v) => change(() => setActor(v))} options={personOptionsWith(actors, members)} />
            <Menu label="Nhánh" value={branch} onChange={(v) => change(() => setBranch(v))} options={branches.map((b) => ({ value: b, label: b }))} />
          </div>
        </div>

        {error && <div className="alert-banner alert-banner-danger">{error}</div>}
        {!data ? (!error && <Loading error="" />) : (
          <div className={`gh-rows ${stale && !error ? 'stale' : ''}`}>
            {data.items.length === 0 && <div className="gh-none">{mine ? 'Bạn không có lượt chạy nào ở đây. Bấm “Của tôi” để xem của mọi người.' : 'Không có lượt chạy nào khớp bộ lọc.'}</div>}
            {data.items.map((run: any) => (
              <div key={run.id} className="gh-row">
                <StatusIcon status={run.status} conclusion={run.conclusion} size={20} />
                <div className="gh-row-main">
                  <div className="gh-row-title">
                    <button type="button" className="gh-title" aria-expanded={open === run.id} onClick={() => setOpen(open === run.id ? null : run.id)}>
                      {run.title}
                    </button>
                    <span className="gh-label ref">{run.branch}</span>
                  </div>
                  <div className="gh-meta">
                    <span>{run.name}</span>
                    <button type="button" className="gh-author" title={`Lọc lượt chạy của @${run.actor}`} onClick={() => change(() => setActor(run.actor || ''))}>
                      <Avatar name={members.get(run.actor?.toLowerCase())?.fullName || run.actorName || run.actor} src={run.avatarUrl} size={20} />
                      {members.get(run.actor?.toLowerCase())?.fullName || run.actorName || run.actor}
                    </button>
                    <span title={formatTime(run.startedAt)}>{formatAgo(run.startedAt)}</span>
                    <span>{formatDuration(run.durationSec)}</span>
                  </div>
                </div>
                <a className="icon-btn" href={run.url} target="_blank" rel="noreferrer" title="Mở trên GitHub"><ExternalLink size={16} /></a>
                {open === run.id && <Jobs base={base} runId={run.id} tick={tick} canReadLogs={canReadLogs} onLog={setLog} />}
              </div>
            ))}
          </div>
        )}
      </div>
      {data && <Pager page={page} hasMore={data.hasMore} next={urlOf(page + 1)} onPage={(p) => { setPage(p); setOpen(null); }} />}
      {log && <LogModal base={base} target={log} onClose={() => setLog(null)} />}
    </div>
  );
};
