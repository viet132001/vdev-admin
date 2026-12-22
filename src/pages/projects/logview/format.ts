// Turns a raw log line into the short sentence shown in the list. The raw line stays one click away.

export interface LogEntry { ts: string; line: string; env: string; host: string; source: string; level: string }

export interface LogRow {
  entry: LogEntry;
  tone: 'error' | 'warn' | '';
  /** What happened, without timestamps, ids and other noise */
  text: string;
  /** Who said it: logger, or HTTP status for access logs */
  tag: string;
  /** Last line of a traceback: the reason */
  cause?: string;
  /** Source file and line the traceback points at */
  where?: string;
  /** Identical neighbours folded into this row */
  count: number;
}

// nginx / traefik access log: "METHOD path HTTP/x" status
const ACCESS = /"(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) (\S+) HTTP\/[\d.]+" (\d{3}) /;
// Odoo: date time,ms pid LEVEL db logger: message
const ODOO = /^[\d-]+ [\d:,]+ \d+ (DEBUG|INFO|WARNING|ERROR|CRITICAL) \S+ ([\w.]+): (.*)$/s;
// Leading timestamps written by docker, postgres, etc.
const STAMP = /^\s*\[?\d{4}[-/]\d\d[-/]\d\d[T ]\d\d:\d\d:\d\d(?:[.,]\d+)?(?:Z| ?[+-]\d\d:?\d\d| [A-Z]{3,4}\b)?\]?\s*(?:\[\d+\]\s*)?/;

const wordTone = (text: string): LogRow['tone'] => {
  if (/\b(error|critical|fatal)\b/i.test(text)) return 'error';
  return /\bwarn(ing)?\b/i.test(text) ? 'warn' : '';
};

// "ValueError: ..." or "odoo.exceptions.UserError: ..." at the start of a line
const EXCEPTION = /^([A-Za-z_]\w*(Error|Exception|Warning|Fault|Exit)\b|[a-z_][\w.]*\.[A-Z]\w+(:|$))/;
const FRAME = /File "([^"<]+)", line (\d+)/g;

/** Why a traceback happened and where, preferring the team's own modules over Odoo core */
export function explain(line: string): { cause?: string; where?: string } {
  if (!line.includes('Traceback')) return {};
  const lines = line.split('\n');
  let start = lines.length - 1;
  while (start > 0 && !EXCEPTION.test(lines[start])) start -= 1;
  const cause = start > 0 ? lines.slice(start, start + 3).join(' ').trim().slice(0, 300) : undefined;
  const frames = [...line.matchAll(FRAME)];
  const frame = [...frames].reverse().find((f) => f[1].includes('extra-addons')) || frames[frames.length - 1];
  const where = frame && `${frame[1].replace(/^.*?(extra-addons|dist-packages)\//, '')}:${frame[2]}`;
  return { cause, where };
}

export function toRow(entry: LogEntry): LogRow {
  const access = ACCESS.exec(entry.line);
  if (access) {
    const [, method, path, status] = access;
    const tone = status >= '500' ? 'error' : status >= '400' ? 'warn' : '';
    return { entry, tone, tag: status, text: `${method} ${path.split('?')[0]}`, count: 1 };
  }
  const odoo = ODOO.exec(entry.line);
  if (odoo) {
    const [, level, logger, message] = odoo;
    return { entry, tone: wordTone(level), tag: logger.replace(/^odoo\.(addons\.)?/, ''), text: message.split('\n')[0], count: 1, ...explain(entry.line) };
  }
  return { entry, tone: wordTone(`${entry.level} ${entry.line.slice(0, 120)}`), tag: '', text: entry.line.replace(STAMP, ''), count: 1, ...explain(entry.line) };
}

export function toRows(entries: LogEntry[]): LogRow[] {
  const rows: LogRow[] = [];
  for (const entry of entries) {
    const row = toRow(entry);
    const last = rows[rows.length - 1];
    if (last && last.text === row.text && last.tag === row.tag && last.entry.source === entry.source && last.entry.host === entry.host) {
      last.count += 1;
    } else {
      rows.push(row);
    }
  }
  return rows;
}

/** Same error with different ids counts as one problem. `entries` are newest first. */
export function groupRows(entries: LogEntry[]): LogRow[] {
  const groups = new Map<string, LogRow>();
  for (const entry of entries) {
    const row = toRow(entry);
    const key = `${entry.host}|${entry.source}|${row.tag}|${`${row.text} ${row.cause || ''}`.replace(/\d+/g, '#')}`;
    const seen = groups.get(key);
    if (seen) seen.count += 1;
    else groups.set(key, row);
  }
  return [...groups.values()];
}

const date = (ns: string) => new Date(Number(ns.slice(0, -6)));

export const formatTimeOfDay = (ns: string) => date(ns).toLocaleTimeString('vi-VN');
export const formatDay = (ns: string) => date(ns).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });
