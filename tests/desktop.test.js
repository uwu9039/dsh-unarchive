import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { apply } from '../src/index.js';

function setup(registry) {
  const routes = new Map(), cleanups = [];
  const ctx = {
    get: key => key === 'workspaceRegistry' ? registry : undefined,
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
    async post(path, body) {
      const req = Readable.from([Buffer.from(JSON.stringify(body))]);
      req.method = 'POST';
      let result;
      await routes.get('/dsh-unarchive/api/' + path)(req, {
        writeHead: status => assert.equal(status, 200),
        end: payload => { result = JSON.parse(payload); },
      });
      return result;
    },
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
