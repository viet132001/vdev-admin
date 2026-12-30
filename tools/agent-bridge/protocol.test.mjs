import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claudeArgs, codexArgs, deniedFor, isAllowed, parseClaude, parseCodex, readRequest, toolsFor } from './protocol.mjs';

const ID = '01a2c540-49b7-7513-b605-2e8e3208609a';

test('read-only mode never offers a tool that changes data', () => {
  assert.ok(!toolsFor(false).some((t) => /^(create|update|save|add|set|link|unlink|request|handle|attach|confirm)/.test(t)));
  assert.ok(toolsFor(true).includes('update_task'));
  assert.ok(deniedFor(false).includes('update_task') && !deniedFor(true).includes('update_task'));
  for (const write of [true, false]) assert.ok(!toolsFor(write).some((t) => deniedFor(write).includes(t)));
  for (const t of ['request_deploy', 'handle_deploy', 'set_deployers']) assert.ok(!toolsFor(true).includes(t));
});

test('no built-in tools and no message or token on the command line', () => {
  const claude = claudeArgs({ sessionId: ID, write: false, hasToken: true });
  assert.equal(claude[claude.indexOf('--tools') + 1], '');
  assert.equal(claude[claude.indexOf('--resume') + 1], ID);
  assert.ok(claude.join(' ').includes('Bearer ${VDEV_MCP_TOKEN}'));
  const codex = codexArgs({ sessionId: ID, write: false, hasToken: true });
  assert.deepEqual(codex.slice(0, 2), ['exec', 'resume']);
  assert.deepEqual(codex.slice(-2), [ID, '-']);
  assert.ok(codex.includes('--ignore-user-config'));
});

test('only our pages on a local host name get in', () => {
  const origins = ['http://localhost:5173'];
  assert.ok(isAllowed({ host: 'localhost:4610', origin: 'http://localhost:5173' }, origins));
  assert.ok(!isAllowed({ host: 'localhost:4610', origin: 'https://evil.example' }, origins));
  assert.ok(!isAllowed({ host: 'localhost:4610' }, origins));
  assert.ok(!isAllowed({ host: 'evil.example:4610', origin: 'http://localhost:5173' }, origins));
});

test('rejects bad requests', () => {
  assert.throws(() => readRequest({ agent: 'bash', message: 'x' }));
  assert.throws(() => readRequest({ agent: 'claude', message: '  ' }));
  assert.throws(() => readRequest({ agent: 'claude', message: 'x', sessionId: '--dangerously-skip-permissions' }));
  assert.equal(readRequest({ agent: 'claude', message: 'x', write: 'yes' }).write, false);
});

test('reads Claude and Codex output', () => {
  assert.deepEqual(parseClaude({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Chào' } } }), [{ type: 'text', delta: 'Chào' }]);
  assert.deepEqual(parseClaude({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'tool_use', name: 'mcp__vdev__list_tasks' } } }), [{ type: 'tool', name: 'list_tasks' }]);
  assert.deepEqual(parseClaude({ type: 'result', is_error: true, result: 'hết hạn mức' }), [{ type: 'error', message: 'hết hạn mức' }]);
  assert.deepEqual(parseCodex({ type: 'item.completed', item: { type: 'agent_message', text: 'hi' } }), [{ type: 'block' }, { type: 'text', delta: 'hi' }]);
  assert.deepEqual(parseCodex({ type: 'turn.failed', error: { message: '{"error":{"message":"no model"}}' } }), [{ type: 'error', message: 'no model' }]);
});
