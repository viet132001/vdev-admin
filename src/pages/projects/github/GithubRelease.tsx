import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Loading } from './common';
import { formatAgo, githubBase, useGithub } from './util';

// What is waiting to be promoted, and the cherry-pick -x commands to do it by hand. Read-only.

type Tab = 'uat' | 'prod' | 'backports';

const short = (sha: string) => sha.slice(0, 10);

const pickLine = (picks: { sha: string; isMerge: boolean }[]) => {
  // Two PRs can carry the same commit: picking it twice stops with an empty cherry-pick
  const unique = [...new Set(picks.map((p) => short(p.sha)))];
  return `git cherry-pick -x ${picks.some((p) => p.isMerge) ? '-m 1 ' : ''}${unique.join(' ')}`;
};

const branchCommands = (branch: string, from: string, picks: { sha: string; isMerge: boolean }[]) =>
  ['git fetch origin', `git switch -c ${branch} --no-track origin/${from}`, pickLine(picks), `git push -u origin ${branch}`].join('\n');

const Commands: React.FC<{ text: string; note: string }> = ({ text, note }) => {
  const [copied, setCopied] = useState('');
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(text);
  };
  return (
    <div className="gh-box">
      <div className="gh-box-head">
        <b>Lệnh để bạn tự chạy</b>
        <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
          {copied === text ? <Check size={13} /> : <Copy size={13} />} {copied === text ? 'Đã chép' : 'Chép'}
        </button>
      </div>
      <pre className="gh-release-cmd">{text}</pre>
      <div className="gh-meta gh-release-note">{note}</div>
    </div>
  );
};

export const GithubRelease: React.FC<{ projectId: string; repo: any; tick: number }> = ({ projectId, repo, tick }) => {
  const [tab, setTab] = useState<Tab>('uat');
  const [picked, setPicked] = useState<number[]>([]);
  const { data, error, stale } = useGithub<any>(`${githubBase(projectId)}/repos/${repo.id}/release`, tick);
  if (!data) return <Loading error={error} />;

  const { branches } = data;
  const items: any[] = tab === 'backports' ? data.backports : data[tab].items;
  // Already in an open release PR: picking it again would conflict
  const free = items.filter((i) => !i.pendingIn);
  const selected = free.filter((i) => picked.includes(i.number));
  const chosen = new Set(selected.map((i) => i.number));
  const missed: number[] = [...new Set<number>(selected.flatMap((i) => i.dependsOn || []))].filter((n) => !chosen.has(n));
  const target = tab === 'uat' ? branches.staging : branches.main;

  const tabs: { value: Tab; label: string }[] = [
    { value: 'uat', label: `Chờ lên UAT (${data.uat.items.length})` },
    { value: 'prod', label: `Chờ lên Prod (${data.prod.items.length})` },
    { value: 'backports', label: `Hotfix chưa bù (${data.backports.length})` }
  ];

  return (
    <div className={`flex flex-col gap-3 gh-rows ${stale ? 'stale' : ''}`}>
      {error && <div className="alert-banner alert-banner-danger">{error}</div>}
      <div className="tw-segmented">
        {tabs.map((t) => (
          <button key={t.value} type="button" className={tab === t.value ? 'active' : ''} onClick={() => { setTab(t.value); setPicked([]); }}>{t.label}</button>
        ))}
      </div>

      <div className="gh-box">
        <div className="gh-box-head">
          <b>{tab === 'backports' ? 'Hotfix còn thiếu ở nhánh dưới' : `Đã vào ${branches.dev}, chưa có trên ${target} (cũ trước)`}</b>
          {tab !== 'backports' && free.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(selected.length === free.length ? [] : free.map((i) => i.number))}>
              {selected.length === free.length ? 'Bỏ chọn' : 'Chọn hết'}
            </button>
          )}
        </div>
        {items.length === 0 && <div className="gh-none">Không còn gì đang chờ.</div>}
        {items.map((i) => (
          <label key={i.number} className="gh-row gh-release-row">
            {tab !== 'backports' && (
              <input type="checkbox" checked={chosen.has(i.number)} disabled={!!i.pendingIn}
                onChange={() => setPicked((p) => (p.includes(i.number) ? p.filter((n) => n !== i.number) : [...p, i.number]))} />
            )}
            <span className="gh-row-main">
              <a className="gh-title" href={i.url} target="_blank" rel="noreferrer">{i.title}</a>
              <span className="gh-meta">
                <span>#{i.number}</span><span>{i.author}</span><span>merge {formatAgo(i.mergedAt)}</span>
                {i.modules?.length > 0 && <span>{i.modules.join(', ')}</span>}
                {i.pendingIn && <a href={i.pendingIn.url} target="_blank" rel="noreferrer">đang nằm trong #{i.pendingIn.number}</a>}
                {i.dependsOn?.length > 0 && <span className="gh-warn">cùng module với {i.dependsOn.map((n: number) => `#${n}`).join(', ')} đang chờ</span>}
                {i.partial && <span className="gh-warn">mới có {i.partial} commit trên {branches.staging}, kiểm lại trước khi chép lệnh</span>}
                {i.missing && <span className="gh-warn">vào {i.base}, thiếu ở {i.missing.join(', ')}</span>}
              </span>
            </span>
          </label>
        ))}
      </div>

      {missed.length > 0 && (
        <div className="alert-banner gh-warn">
          Chưa chọn {missed.map((n) => `#${n}`).join(', ')}: cùng module và merge trước mục bạn chọn, cherry-pick có thể xung đột.
        </div>
      )}
      {tab !== 'backports' && selected.length > 0 && (
        <Commands text={branchCommands(data[tab].nextBranch, target, selected.flatMap((i) => i.picks))}
          note={`Xong thì mở PR ${data[tab].nextBranch} → ${target}, merge bằng "Create a merge commit" (không squash).${tab === 'prod' ? ' Phần Prod do người phát hành chính duyệt và chạy.' : ''}`} />
      )}
      {tab === 'backports' && data.backports.map((i: any) => (
        <Commands key={i.number} note={`#${i.number}: mỗi nhánh một PR.`}
          text={i.missing.map((branch: string) => branchCommands(`bu/pr-${i.number}-${branch}`, branch, [i])).join('\n\n')} />
      ))}

      {(data.unknown > 0 || data.limited) && (
        <div className="gh-meta">
          {data.unknown > 0 && `${data.unknown} PR cũ hơn phần lịch sử đã quét nên không liệt kê. `}
          {data.limited && 'Chỉ xét các PR gần đây.'}
        </div>
      )}
      <div className="gh-meta">VDEV chỉ đọc GitHub. Commit đưa lên mà không dùng cherry-pick -x (và đổi tiêu đề) sẽ vẫn bị tính là đang chờ.</div>
    </div>
  );
};
