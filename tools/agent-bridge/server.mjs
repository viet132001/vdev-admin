// Local bridge between the "AI Agent" page and the Claude Code / Codex already signed in on this machine.
// No dependencies: `pnpm agent`. Listens on 127.0.0.1 only. See README.md.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { claudeArgs, codexArgs, isAllowed, parsers, readRequest } from './protocol.mjs';

const PORT = Number(process.env.AGENT_BRIDGE_PORT) || 4610;
const ORIGINS = (process.env.AGENT_BRIDGE_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,https://viet132001.github.io').split(',').map((s) => s.trim());
const MODELS = { claude: process.env.AGENT_CLAUDE_MODEL, codex: process.env.AGENT_CODEX_MODEL };
const AVATAR = process.env.AGENT_AVATAR || join(dirname(fileURLToPath(import.meta.url)), 'avatar', 'avatar.glb');
const TURN_MS = 5 * 60 * 1000;
// An empty folder: no CLAUDE.md, .env or source code for the agent to pick up
const WORK_DIR = join(tmpdir(), 'vdev-agent-bridge');
mkdirSync(WORK_DIR, { recursive: true });

// npm installs .cmd shims on Windows, which only start through a shell; go to the real program instead
const findCli = (name, inPackage) => {
  for (const dir of [...(process.env.PATH || '').split(delimiter), join(homedir(), '.local', 'bin')]) {
    if (!dir) continue;
    const file = join(dir, 'node_modules', ...inPackage);
    if (existsSync(file)) return file.endsWith('.js') ? [process.execPath, file] : [file];
    const plain = join(dir, process.platform === 'win32' ? `${name}.exe` : name);
    if (existsSync(plain)) return [plain];
  }
  return null;
};
const CLI = {
  claude: findCli('claude', ['@anthropic-ai', 'claude-code', 'bin', 'claude.exe']),
  codex: findCli('codex', ['@openai', 'codex', 'bin', 'codex.js'])
};

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

const readBody = async (req) => {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 200_000) throw new Error('Nội dung quá lớn');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
};

const stop = (child) => {
  if (child.exitCode !== null || child.signalCode) return;
  // Codex runs as node → native binary: on Windows killing the parent alone leaves the child working
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
  else child.kill('SIGTERM');
};

const chat = (request, res) => {
  const { agent, message } = request;
  const cli = CLI[agent];
  if (!cli) return json(res, 503, { message: `Chưa cài ${agent === 'claude' ? 'Claude Code' : 'Codex'} trên máy này` });
  const options = { ...request, model: MODELS[agent], hasToken: !!process.env.VDEV_MCP_TOKEN };
  const args = agent === 'claude' ? claudeArgs(options) : codexArgs(options);

  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
  const send = (event) => { if (!res.writableEnded) res.write(`${JSON.stringify(event)}\n`); };
  const child = spawn(cli[0], [...cli.slice(1), ...args], {
    cwd: WORK_DIR,
    // Wait for the MCP server before the first answer, and skip the account's claude.ai connectors
    env: { ...process.env, MCP_CONNECTION_NONBLOCKING: 'false', ENABLE_CLAUDEAI_MCP_SERVERS: 'false' },
    windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
  });
  let finished = false;
  let stderr = '';
  const end = (event) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    send(event);
    res.end();
  };
  const timer = setTimeout(() => { end({ type: 'error', message: 'Quá 5 phút chưa xong, đã dừng' }); stop(child); }, TURN_MS);

  if (agent === 'codex') send({ type: 'mcp', connected: options.hasToken });
  createInterface({ input: child.stdout }).on('line', (line) => {
    let parsed;
    try { parsed = JSON.parse(line); } catch { return; }
    for (const event of parsers[agent](parsed)) {
      if (event.type === 'done' || event.type === 'error') end(event); else send(event);
    }
  });
  child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-2000); });
  child.on('error', (err) => end({ type: 'error', message: err.message }));
  child.on('close', (code) => {
    if (!finished && stderr) console.error(stderr);
    end({ type: 'error', message: `${agent} dừng giữa chừng (mã ${code}), xem cửa sổ chạy cầu nối` });
  });
  // The page pressed Stop or was closed
  res.on('close', () => { finished = true; clearTimeout(timer); stop(child); });
  child.stdin.on('error', () => { /* it exited early; 'close' reports it */ });
  child.stdin.end(message);
};

createServer(async (req, res) => {
  const { origin, host } = req.headers;
  if (!isAllowed({ host, origin }, ORIGINS)) return json(res, 403, { message: 'Trang này không được phép gọi cầu nối' });
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600'
    });
    return res.end();
  }
  try {
    if (req.method === 'GET' && req.url === '/health') {
      return json(res, 200, { agents: { claude: !!CLI.claude, codex: !!CLI.codex }, avatar: existsSync(AVATAR), token: !!process.env.VDEV_MCP_TOKEN });
    }
    if (req.method === 'GET' && req.url === '/avatar') {
      if (!existsSync(AVATAR)) return json(res, 404, { message: 'Chưa có file avatar.glb' });
      res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': statSync(AVATAR).size, 'Cache-Control': 'no-cache' });
      return createReadStream(AVATAR).pipe(res);
    }
    if (req.method === 'POST' && req.url === '/chat') return chat(readRequest(await readBody(req)), res);
    json(res, 404, { message: 'Không có đường dẫn này' });
  } catch (err) {
    json(res, 400, { message: err.message });
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Cầu nối AI Agent: http://localhost:${PORT}`);
  console.log(`Claude Code: ${CLI.claude ? 'có' : 'chưa cài'} · Codex: ${CLI.codex ? 'có' : 'chưa cài'} · Nhân vật: ${existsSync(AVATAR) ? 'có' : 'thiếu avatar.glb'}`);
  if (!process.env.VDEV_MCP_TOKEN) console.log('Chưa có VDEV_MCP_TOKEN: Claude dùng MCP đã thêm bằng `claude mcp add`, Codex chưa đọc được dự án.');
});
