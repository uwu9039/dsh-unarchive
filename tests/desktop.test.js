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
    webServer: { register({path, handler}) {
      assert.ok(!routes.has(path));
      routes.set(path, handler);
      return () => routes.delete(path);
    } },
  };
  apply(ctx, {});
  return {
    async request(path, body) {
      const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
      req.method = body ? 'POST' : 'GET';
      let result;
      await routes.get('/dsh-unarchive/api/' + path)(req, {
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
