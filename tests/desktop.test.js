import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { apply } from '../src/index.js';

function setup(registry, query) {
  const routes = new Map(), cleanups = [];
  const ctx = {
    get: key => key === 'workspaceRegistry' ? registry : key === 'sessionQuery' ? query : undefined,
    inject: (_, activate) => activate(ctx),
    effect: fn => cleanups.push(fn()),
    webServer: { register({kind, path, handler}) {
      const key = kind + ':' + path;
      assert.ok(!routes.has(key));
      routes.set(key, { kind, path, handler });
      return () => routes.delete(key);
    } },
  };
  apply(ctx, {});
  return {
    async request(path, body) {
      const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
      req.method = body ? 'POST' : 'GET';
      let result;
      req.url = '/dsh-unarchive/api/' + path;
      const pathname = req.url.split('?')[0];
      const route = routes.get('exact:' + pathname) ?? [...routes.values()].find(entry =>
        entry.kind === 'prefix' && (pathname === entry.path || pathname.startsWith(entry.path + '/')));
      assert.ok(route, 'no DSH route for ' + pathname);
      await route.handler(req, {
        writeHead: status => assert.equal(status, 200),
        end: payload => { result = JSON.parse(payload); },
      });
      return result;
    },
    post(path, body) { return this.request(path, body); },
    dispose() { cleanups.forEach(fn => fn()); assert.equal(routes.size, 0); },
  };
}
test('desktop restore uses native operation, isolates failures and unregisters routes', async () => {
  const calls = [];
  const app = setup({
    async unarchiveSession(id) { calls.push(id); if (id === 'bad') throw Error('failed'); },
    enqueueOperation() { calls.push('legacy'); },
    requireState() {}, setState() {},
  });
  const result = await app.post('restore-all', {ids: ['one', 'bad', 'two']});
  assert.equal(result.restored, 2);
  assert.equal(result.failed[0].sessionId, 'bad');
  assert.deepEqual(calls, ['one', 'bad', 'two']);
  app.dispose();
});
test('legacy fallback preserves other registry state', async () => {
  let state = { archivedSessionIds: ['one','two'], pinnedSessionIds: ['three'] };
  const app = setup({enqueueOperation: fn => fn(), requireState: () => state, setState: x => { state = x; }});
  assert.deepEqual(await app.post('restore', {sessionId:'two'}), {ok:true});
  assert.deepEqual(state, {archivedSessionIds:['one'], pinnedSessionIds:['three']});
  app.dispose();
});
test('archive reports whether any IDs were omitted by the list cap', async () => {
  const ids = Array.from({ length: 501 }, (_, i) => String(i));
  const app = setup({ archivedSessionIds: ids, list: () => [] }, {
    listSessions: async () => ids.map(id => ({ header: { id } })),
    readTitleSnapshots: async () => [],
  });
  const limited = await app.request('archived');
  assert.equal(limited.partial, true);
  assert.equal(limited.items.length, 500);
  ids.pop();
  const complete = await app.request('archived');
  assert.equal(complete.partial, false);
  assert.equal(complete.items.length, 500);
  app.dispose();
});

test('0.3 paths and 0.4 default environments retain workspace identity even when one is unavailable', async () => {
  const ids = ['old', 'missing', 'local', 'other'];
  const registry = {
    archivedSessionIds: ids,
    list: () => [
      { id: 'legacy', title: 'Project', path: '/project', sessionIds: ['old'] },
      { id: 'remote', title: 'Remote', defaultEnvironmentId: 'gone', sessionIds: ['missing'] },
      { id: 'new', title: 'Project', defaultEnvironmentId: 'here', sessionIds: ['local'] },
    ],
    environments: {
      mainDirectory(id) {
        if (id === 'gone') throw Error('no directory');
        return id === 'here' ? '/project' : undefined;
      },
    },
  };
  const app = setup(registry, {
    listSessions: async () => ids.map(id => ({ header: { id } })),
    readTitleSnapshots: async () => [],
  });
  const { items } = await app.request('archived');
  assert.deepEqual(items.map(item => [item.workspaceId, item.workspaceTitle, item.workspacePath]), [
    ['legacy', 'Project', '/project'], ['remote', 'Remote', null],
    ['new', 'Project', '/project'], [null, null, null],
  ]);
  app.dispose();
});

test('preview matches a DSH path segment, decodes once and works without a timer service', async () => {
  const seen = [];
  const app = setup({}, {
    async readSurface(id) {
      seen.push(id);
      return { events: [
        { time: 1, type: 'user/message', data: { content: [{ type: 'text', text: 'Hello' }] } },
        { time: 2, type: 'assistant/message', data: { content: [{ type: 'text', text: 'Hi' }] } },
      ] };
    },
  });
  const result = await app.request('archived/example%20session/preview?lang=en');
  assert.equal(result.error, null);
  assert.equal(result.head[0].text, 'Hello');
  assert.equal(result.tail.at(-1).text, 'Hi');
  await app.request('archived/example%20session/preview');
  assert.deepEqual(seen, ['example session']);
  app.dispose();
});

test('DSH assistant messages use nested content without exposing tool arguments or reasoning', async () => {
  const app = setup({}, {
    async readSurface() {
      return { events: [
        { time: 1, type: 'user/message', data: { content: [{ type: 'text', text: 'Question' }] } },
        { time: 2, type: 'assistant/message', data: { turn: 1, step: 1, message: { content: [
          { type: 'reasoning', text: 'hidden' },
          { type: 'text', text: 'Answer' },
          { type: 'tool-call', arguments: { value: 'hidden' } },
        ] } } },
      ] };
    },
  });
  const result = await app.request('archived/current/preview');
  assert.deepEqual(result.tail.map(m => m.text), ['Question', 'Answer']);
  assert.equal(result.stats.toolCalls, 1);
  assert.equal(JSON.stringify(result).includes('hidden'), false);
  app.dispose();
});

test('preview deadline bounds a stalled session read', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const app = setup({}, { readSurface: () => new Promise(() => {}) });
  const pending = app.request('archived/slow/preview');
  t.mock.timers.tick(4000);
  assert.equal((await pending).error.category, 'timeout');
  app.dispose();
});
