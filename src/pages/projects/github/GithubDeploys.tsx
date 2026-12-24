import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { api, getErrorMessage } from '../../../services/api';
import { useBusy } from '../../tasks/agent';
import { ConfirmDialog, type ConfirmState } from '../../tasks/shared';
import { Avatar } from '../shared';
import { Loading, Pipeline } from './common';
import { DeployRequestModal } from './DeployRequestModal';
import { formatAgo, formatTime, githubBase, useGithub, useSaved, type Members } from './util';

// One place for "what still has to go up": people pick PRs and ask, devops deploy and tick them off.
// VDEV only records it and writes the cherry-pick -x commands; it never runs them.

type Tab = 'staging' | 'main' | 'backports';
interface Pick { sha: string; isMerge: boolean }

const FIRST = 10;

const RESULT: Record<string, { label: string; tone: string }> = {
  DEPLOYED: { label: 'Đã deploy', tone: 'badge-success' },
  REJECTED: { label: 'Từ chối', tone: 'badge-danger' }
};

const pickLine = (picks: Pick[]) => {
  // Two PRs can carry the same commit: picking it twice stops with an empty cherry-pick
  const unique = [...new Set(picks.map((p) => p.sha.slice(0, 10)))];
  return `git cherry-pick -x ${picks.some((p) => p.isMerge) ? '-m 1 ' : ''}${unique.join(' ')}`;
};

const branchCommands = (branch: string, from: string, picks: Pick[]) =>
  ['git fetch origin', `git switch -c ${branch} --no-track origin/${from}`, pickLine(picks), `git push -u origin ${branch}`].join('\n');

const Commands: React.FC<{ text: string; note: string }> = ({ text, note }) => {
  const [copied, setCopied] = useState('');
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(text);
  };
  return (
    <div className="gh-commands">
      <pre>{text}</pre>
      <div className="flex align-center justify-between gap-2" style={{ flexWrap: 'wrap' }}>
        <span className="gh-hint">{note}</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
          {copied === text ? <Check size={14} /> : <Copy size={14} />} {copied === text ? 'Đã chép' : 'Chép lệnh'}
        </button>
      </div>
    </div>
  );
};

const Who: React.FC<{ name?: string | null; src?: string | null }> = ({ name, src }) => (
  <span className="gh-person"><Avatar name={name} src={src} size={20} /> {name || 'Không rõ'}</span>
);

/** Ticks or clears a whole group; shows a dash when only part of it is ticked */
const CheckAll: React.FC<{ label: string; all: number[]; value: number[]; onChange: (value: number[]) => void }> = ({ label, all, value, onChange }) => {
  const count = all.filter((n) => value.includes(n)).length;
  const full = count === all.length;
  return (
    <input type="checkbox" aria-label={label} title={full ? 'Bỏ chọn hết' : `Chọn hết ${all.length} PR`} checked={full}
      ref={(el) => { if (el) el.indeterminate = count > 0 && !full; }}
      onChange={() => onChange(full ? value.filter((n) => !all.includes(n)) : [...new Set([...value, ...all])])} />
  );
};

const numbers = (list: number[]) => list.map((n) => `#${n}`).join(', ');

const toggle = (n: number) => (list: number[]) => (list.includes(n) ? list.filter((x) => x !== n) : [...list, n]);

export const GithubDeploys: React.FC<{
  project: any; repo: any; data: any; tick: number; members: Members; myLogin: string; userId: string; onChanged: () => void;
}> = ({ project, repo, data, tick, members, myLogin, userId, onChanged }) => {
  const { busy, run } = useBusy();
  const [tab, setTab] = useSaved<Tab>('deploy.tab', 'staging');
  const [onlyMine, setOnlyMine] = useSaved<boolean>('deploy.mine', true);
  // PRs ticked in the "not up yet" list, and in the queue
  const [picked, setPicked] = useState<number[]>([]);
  const [taking, setTaking] = useState<number[]>([]);
  const [all, setAll] = useState(false);
  const [showCommands, setShowCommands] = useState(false);
  const [asking, setAsking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const base = githubBase(project.id);
  const release = useGithub<any>(`${base}/repos/${repo.id}/release`, tick);

  const part = tab === 'main' ? 'prod' : 'uat';
  const branch = tab === 'main' ? repo.mainBranch : repo.stagingBranch;
  const branches = [repo.devBranch, repo.stagingBranch, repo.mainBranch];
  const env = tab === 'main' ? [true, true, false] : [true, false, false];
  const mine = onlyMine && !!myLogin;
  const queue: any[] = data.pending.filter((d: any) => d.repoId === repo.id && d.target === tab);
  const queued = new Set(queue.map((d) => d.prNumber));
  const items: any[] = tab === 'backports' ? [] : release.data?.[part].items || [];
  const backports: any[] = release.data?.backports || [];
  const open = items.filter((i) => !queued.has(i.number));
  const waiting = open.filter((i) => !mine || i.author?.toLowerCase() === myLogin.toLowerCase());
  const shown = all ? waiting : waiting.slice(0, FIRST);
  // Already in an open release PR: picking it again would conflict
  const pickable = waiting.filter((i) => !i.pendingIn);
  const selected = pickable.filter((i) => picked.includes(i.number));
  // Devops act on every request, everyone else only on their own
  const isOwn = (d: any) => d.requestedBy?.id === userId;
  const actionable = queue.filter((d) => data.canHandle || isOwn(d));
  const taken = actionable.filter((d) => taking.includes(d.prNumber));
  const toPick = items.filter((i) => taking.includes(i.number) && queued.has(i.number) && !i.pendingIn);
  const picking = new Set(toPick.map((i) => i.number));
  const missed = [...new Set<number>(toPick.flatMap((i) => i.dependsOn || []))].filter((n) => !picking.has(n));
  const noCommand = taken.filter((d) => !picking.has(d.prNumber)).map((d) => d.prNumber);
  const devops = project.members.filter((m: any) => data.devops.includes(m.userId));
  // A withdrawn request never deployed anything: listing it only buries the real ones
  const history = data.history.filter((d: any) => d.repoId === repo.id && d.status !== 'CANCELLED');

  // person → their requests → the PRs of each request
  const people: { user: any; requests: any[][] }[] = [];
  for (const d of queue) {
    let person = people.find((p) => p.user?.id === d.requestedBy?.id);
    if (!person) people.push(person = { user: d.requestedBy, requests: [] });
    const request = person.requests.find((r) => r[0].batchId === d.batchId);
    if (request) request.push(d);
    else person.requests.push([d]);
  }

  const show = (value: Tab) => { setTab(value); setPicked([]); setTaking([]); setAll(false); setShowCommands(false); };
  const memberOf = (login: string) => members.get(login?.toLowerCase());
  const photoOf = (user: any) => user?.avatarFileId || [...members.values()].find((m) => m.userId === user?.id)?.photo;
  const author = (i: any) => <Who name={memberOf(i.author)?.fullName || i.authorName || i.author} src={i.avatarUrl} />;

  const handle = (rows: any[], status: string) =>
    run('handle', async () => {
      const failed: string[] = [];
      for (const d of rows) {
        try {
          await api.patch(`${base}/deploys/${d.id}`, { status });
        } catch (err) {
          failed.push(`#${d.prNumber}: ${getErrorMessage(err, 'không xử lý được')}`);
        }
      }
      setTaking([]);
      setShowCommands(false);
      onChanged();
      if (failed.length) alert(failed.join('\n'));
    });

  const turnDown = (rows: any[]) => {
    const own = rows.every(isOwn);
    const status = own ? 'CANCELLED' : 'REJECTED';
    if (rows.length === 1) return handle(rows, status);
    setConfirm({
      title: own ? `Huỷ ${rows.length} yêu cầu?` : `Từ chối ${rows.length} yêu cầu?`,
      message: own ? 'Các PR này trở lại danh sách chưa lên, xin lại lúc nào cũng được.' : 'Người xin phải gửi lại nếu vẫn muốn đưa lên.',
      confirmLabel: own ? 'Huỷ yêu cầu' : 'Từ chối',
      action: () => handle(rows, status)
    });
  };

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

  return (
    <div className="flex flex-col gap-3">
      <div className="flex align-center justify-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="gh-states">
          <button type="button" className={tab === 'staging' ? 'active' : ''} onClick={() => show('staging')}>Lên {repo.stagingBranch} (UAT)</button>
          <button type="button" className={tab === 'main' ? 'active' : ''} onClick={() => show('main')}>Lên {repo.mainBranch} (Prod)</button>
          {(backports.length > 0 || tab === 'backports') && (
            <button type="button" className={tab === 'backports' ? 'active' : ''} onClick={() => show('backports')}>Hotfix chưa bù <em>{backports.length}</em></button>
          )}
        </div>
        <div className="gh-devops">
          <span>Người deploy:</span>
          {devops.length === 0 && <span>chưa chọn</span>}
          {devops.map((m: any) => <Who key={m.userId} name={m.fullName} src={photoOf({ id: m.userId, avatarFileId: m.avatarFileId })} />)}
          {data.canAssignDevops && (
            <button type="button" className="gh-mine" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{choosing ? 'Xong' : 'Đổi'}</button>
          )}
        </div>
      </div>
      {choosing && (
        <div className="gh-box gh-pick">
          {project.members.map((m: any) => (
            <label key={m.userId}>
              <input type="checkbox" checked={data.devops.includes(m.userId)} disabled={busy === 'devops'} onChange={() => toggleDevops(m.userId)} />
              <Who name={m.fullName} src={photoOf({ id: m.userId, avatarFileId: m.avatarFileId })} />
            </label>
          ))}
        </div>
      )}

      {tab !== 'backports' && (
        <div className="gh-box">
          <div className="gh-box-head">
            <b className="gh-all">
              {actionable.length > 0 && <CheckAll label="Chọn hết yêu cầu" all={actionable.map((d) => d.prNumber)} value={taking} onChange={setTaking} />}
              {taken.length ? `Đã chọn ${taken.length}/${actionable.length}` : <>Đang xin deploy <span className="gh-count">{people.length} người</span></>}
            </b>
            {taken.length > 0 && (
              <div className="gh-menus">
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy === 'handle'} onClick={() => turnDown(taken)}>{taken.every(isOwn) ? 'Huỷ yêu cầu' : 'Từ chối'}</button>
                {data.canHandle && (
                  <>
                    <button type="button" className="btn btn-ghost btn-sm" aria-expanded={showCommands} disabled={!release.data} onClick={() => setShowCommands(!showCommands)}>Lệnh cherry-pick</button>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy === 'handle'} onClick={() => handle(taken, 'DEPLOYED')}>Đã deploy</button>
                  </>
                )}
              </div>
            )}
          </div>
          {showCommands && data.canHandle && taken.length > 0 && release.data && (
            <>
              {missed.length > 0 && <div className="gh-commands gh-warn">Còn thiếu {numbers(missed)}: sửa chung module và merge trước, bỏ sót dễ bị conflict.</div>}
              {noCommand.length > 0 && <div className="gh-commands gh-warn">Lệnh không gồm {numbers(noCommand)}: chưa merge vào {repo.devBranch}, đã có trên {branch} hoặc đang nằm trong PR release khác.</div>}
              {toPick.length > 0 && (
                <Commands text={branchCommands(release.data[part].nextBranch, branch, toPick.flatMap((i) => i.picks))}
                  note={`Chạy xong thì mở PR vào ${branch}, merge bằng "Create a merge commit".`} />
              )}
            </>
          )}
          {queue.length === 0 && <div className="gh-none">Chưa ai xin. Chọn PR ở danh sách dưới rồi bấm “Xin deploy”.</div>}
          {people.map(({ user, requests }) => (
            <details key={user?.id || '?'} className="gh-asker" open>
              <summary>
                {(data.canHandle || user?.id === userId) && (
                  <CheckAll label={`Chọn hết của ${user?.fullName || 'người này'}`} all={requests.flat().map((d) => d.prNumber)} value={taking} onChange={setTaking} />
                )}
                <Avatar name={user?.fullName} src={photoOf(user)} size={28} />
                <b>{user?.fullName || 'Không rõ'}</b>
                <span className="gh-count">{requests.flat().length} PR</span>
              </summary>
              {requests.map((rows) => (
                <div key={rows[0].batchId} className="gh-request">
                  <div className="gh-meta" title={formatTime(rows[0].createdAt)}>Xin {formatAgo(rows[0].createdAt)}</div>
                  {rows[0].note && <div className="gh-note">{rows[0].note}</div>}
                  {rows.map((d) => {
                    const known = items.some((i) => i.number === d.prNumber);
                    return (
                      <div key={d.id} className="gh-request-pr">
                        {(data.canHandle || isOwn(d)) && (
                          <input type="checkbox" aria-label={`Chọn #${d.prNumber}`} checked={taking.includes(d.prNumber)} onChange={() => setTaking(toggle(d.prNumber))} />
                        )}
                        <a className="gh-title" title={d.branch} href={d.url} target="_blank" rel="noreferrer">{d.title} <span>#{d.prNumber}</span></a>
                        {known && <Pipeline branches={branches} env={env} waiting={[tab]} />}
                        {(data.canHandle || isOwn(d)) && (
                          <button type="button" className="gh-mine" disabled={busy === 'handle'} onClick={() => turnDown([d])}>{isOwn(d) ? 'Huỷ' : 'Từ chối'}</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </details>
          ))}
        </div>
      )}

      {release.error && <div className="alert-banner alert-banner-danger">{release.error}</div>}
      {!release.data ? (!release.error && <Loading error="" />) : tab === 'backports' ? (
        <div className="gh-box">
          <div className="gh-box-head"><b>Hotfix còn thiếu ở nhánh dưới</b></div>
          {backports.length === 0 && <div className="gh-none">Không còn hotfix nào thiếu.</div>}
          {backports.map((i) => (
            <div key={i.number} className="gh-row">
              <div className="gh-row-main">
                <a className="gh-title" href={i.url} target="_blank" rel="noreferrer">{i.title}</a>
                <div className="gh-meta">
                  <span>#{i.number}</span>{author(i)}
                  <span className="gh-warn">đã vào {i.base}, thiếu ở {i.missing.join(', ')}</span>
                </div>
                <Commands note="Mỗi nhánh một PR."
                  text={i.missing.map((b: string) => branchCommands(`bu/pr-${i.number}-${b}`, b, [i])).join('\n\n')} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={`gh-box gh-rows ${release.stale ? 'stale' : ''}`}>
          <div className="gh-box-head gh-sticky">
            <b className="gh-all">
              {data.canRequest && pickable.length > 0 && (
                <CheckAll label="Chọn hết" all={pickable.map((i) => i.number)} value={picked} onChange={setPicked} />
              )}
              {selected.length ? `Đã chọn ${selected.length}/${pickable.length}` : <>Chưa lên {branch} <span className="gh-count">{waiting.length}</span></>}
            </b>
            <div className="gh-menus">
              {selected.length > 0 ? (
                <>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked([])}>Bỏ chọn</button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setAsking(true)}>Xin deploy</button>
                </>
              ) : myLogin && (
                <button type="button" className={`gh-mine ${mine ? 'active' : ''}`} aria-pressed={mine} onClick={() => setOnlyMine(!onlyMine)}>Của tôi</button>
              )}
            </div>
          </div>
          {waiting.length === 0 && (
            <div className="gh-none">
              {mine && open.length > 0 ? 'Bạn không có PR nào ở đây. Bấm “Của tôi” để xem của mọi người.' : `Không còn PR nào chờ lên ${branch}.`}
            </div>
          )}
          {shown.map((i) => (
            <label key={i.number} className={`gh-row ${data.canRequest ? 'gh-release-row' : ''}`}>
              {data.canRequest && (
                <input type="checkbox" checked={!i.pendingIn && picked.includes(i.number)} disabled={!!i.pendingIn} onChange={() => setPicked(toggle(i.number))} />
              )}
              <span className="gh-row-main">
                <a className="gh-title" title={i.modules?.join(', ')} href={i.url} target="_blank" rel="noreferrer">{i.title}</a>
                <span className="gh-meta">
                  <span>#{i.number}</span>{author(i)}<span>merge {formatAgo(i.mergedAt)}</span>
                  {i.pendingIn && <a href={i.pendingIn.url} target="_blank" rel="noreferrer">đang nằm trong PR #{i.pendingIn.number}</a>}
                  {i.dependsOn?.length > 0 && (
                    <span className="gh-warn" title={`Sửa chung module và merge trước: ${numbers(i.dependsOn)}. Đưa lên cùng lượt để tránh conflict.`}>
                      chung module với {numbers(i.dependsOn.slice(0, 2))}{i.dependsOn.length > 2 && ` và ${i.dependsOn.length - 2} PR khác`}
                    </span>
                  )}
                  {i.partial && <span className="gh-warn">mới lên {i.partial} commit, cần kiểm lại</span>}
                </span>
              </span>
              <Pipeline branches={branches} env={env} waiting={[]} />
            </label>
          ))}
          {waiting.length > FIRST && (
            <button type="button" className="gh-more" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm ${waiting.length - FIRST} PR`}</button>
          )}
        </div>
      )}
      {release.data && (release.data.unknown > 0 || release.data.limited) && (
        <p className="gh-hint">
          {release.data.unknown > 0 ? `Không xét ${release.data.unknown} PR quá cũ.` : 'Chỉ xét các PR gần đây.'}
        </p>
      )}

      {history.length > 0 && (
        <details className="gh-box gh-history">
          <summary>Lịch sử deploy <span className="gh-count">{history.length}</span></summary>
          {history.map((d: any) => (
            <div key={d.id} className="gh-row">
              <span className={`badge ${RESULT[d.status]?.tone || ''}`}>{RESULT[d.status]?.label || d.status}</span>
              <div className="gh-row-main">
                <a className="gh-title" title={d.note || d.branch} href={d.url} target="_blank" rel="noreferrer">{d.title}</a>
                <div className="gh-meta">
                  <span>#{d.prNumber} lên {d.targetBranch}</span>
                  <span className="gh-person"><Who name={d.requestedBy?.fullName} src={photoOf(d.requestedBy)} /> xin</span>
                  <span className="gh-person" title={formatTime(d.handledAt)}><Who name={d.handledBy?.fullName} src={photoOf(d.handledBy)} /> xử lý {formatAgo(d.handledAt)}</span>
                </div>
              </div>
            </div>
          ))}
        </details>
      )}
      <p className="gh-hint">Trạng thái đọc từ commit trên GitHub. Có trên {repo.stagingBranch} nghĩa là sẵn sàng cho UAT, máy UAT cập nhật khi người deploy chạy.</p>

      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
      {asking && tab !== 'backports' && (
        <DeployRequestModal projectId={project.id} repo={repo} target={tab} onClose={() => setAsking(false)}
          pulls={selected.map((i) => ({ number: i.number, title: i.title, url: i.url, modules: i.modules || [], dependsOn: i.dependsOn || [], onStaging: tab === 'main' }))}
          onSent={() => { setAsking(false); setPicked([]); onChanged(); }} />
      )}
    </div>
  );
};
