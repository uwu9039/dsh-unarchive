import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { parseHTML } from 'linkedom';
import plugin from '../src/client.js';

const sessions = [
  { sessionId: 'log-A', title: 'Draft v2', workspaceTitle: 'Notes', workspacePath: 'D:\\笔记', createdAt: 3000 },
  { sessionId: 'log-B', title: 'Draft v1', workspaceTitle: 'Tools', workspacePath: '/work/tools', createdAt: 2000 },
  { sessionId: 'log-C', title: 'Draft v1', workspaceTitle: 'Notes', workspacePath: 'D:\\笔记', createdAt: 1000 },
];

async function mount(t, { items = sessions, settings = {}, locale = 'en', request, workspaces } = {}) {
  const { document, Event } = parseHTML('<html><head></head><body></body></html>');
  const requests = [];
  const cleanups = [];
  const listeners = new Map();
  const services = {
    locale: { getLocale: () => ({ active: locale }) },
    workspaces: workspaces ?? { archiveSession: async () => {} },
  };
  const globals = new Map(['document', 'Event'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, { document, Event });
  t.mock.method(globalThis, 'fetch', async (path, options = {}) => {
    const url = path.replace('/dsh-unarchive/api/', '');
    const body = options.body && JSON.parse(options.body);
    requests.push({ url, body });
    const fallback = url === 'settings' ? settings : url === 'archived' ? { items } : {};
    const data = await request?.(url, body);
    return { ok: true, json: () => data ?? fallback };
  });
  t.after(() => {
    for (const dispose of cleanups.reverse()) dispose();
    for (const [key, descriptor] of globals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    assert.equal(listeners.size, 0);
    assert.equal(document.querySelector('.dua-panel'), null);
  });
  plugin.apply({
    get: key => services[key],
    on: (key, fn) => { listeners.set(key, fn); return () => listeners.delete(key); },
    effect: fn => { const dispose = fn(); if (dispose) cleanups.push(dispose); },
  });
  const one = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const input = value => {
    const field = one('.dua-search input');
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  one('.dua-fab').click();
  await tick();
  return { one, all, input, requests, document, Event };
}

test('Cordis can proxy a method on every read without breaking confirmation or cleanup', async t => {
  const calls = [];
  const service = Object.create({
    async archiveSession(...args) { calls.push(args); },
  });
  const workspaces = new Proxy(service, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      return typeof value === 'function' ? new Proxy(value, {}) : value;
    },
  });
  const { one } = await mount(t, { workspaces, settings: { confirmOnArchive: true } });
  t.after(() => assert.equal(Object.hasOwn(service, 'archiveSession'), false));
  const canceled = workspaces.archiveSession('log-A');
  one('.dua-modal .dua-btn').click();
  await assert.rejects(canceled, { name: 'AbortError' });
  assert.deepEqual(calls, []);
  const options = { stopActivity: true };
  const confirmed = workspaces.archiveSession('log-B', options);
  one('.dua-modal .dua-btn-primary').click();
  await confirmed;
  assert.deepEqual(calls, [['log-B', options]]);
});

test('unloading leaves a later archive wrapper in place', async t => {
  const replacement = async () => {};
  const workspaces = { archiveSession: async () => {} };
  await mount(t, { workspaces });
  t.after(() => assert.equal(workspaces.archiveSession, replacement));
  workspaces.archiveSession = replacement;
});

test('interleaved sessions stay in the correct workspace and preserve their order', async t => {
  const { all } = await mount(t);
  const groups = all('.dua-group').map(group => [
    group.querySelector('.dua-group-label').textContent,
    ...[...group.querySelectorAll('.dua-item-title')].map(node => node.textContent),
  ]);
  assert.deepEqual(groups, [['Notes', 'Draft v2', 'Draft v1'], ['Tools', 'Draft v1']]);
  assert.match(all('.dua-item-meta')[0].textContent, /^D:\\笔记 · /);
});

test('workspaces with the same display name and different paths stay separate', async t => {
  const other = { ...sessions[1], workspaceTitle: 'Notes' };
  const { all } = await mount(t, { items: [sessions[0], other] });
  assert.equal(all('.dua-group').length, 2);
});

test('identically named workspaces with the same directory keep separate 0.4 IDs', async t => {
  const items = sessions.map((s, i) => ({ ...s, workspaceId: i === 1 ? 'b' : 'a',
    workspaceTitle: 'Project', workspacePath: '/project' }));
  const { all } = await mount(t, { items });
  assert.deepEqual(all('.dua-group').map(group => group.querySelectorAll('.dua-item').length), [2, 1]);
});

test('the preview setting removes the control as well as the content', async t => {
  const { one, requests } = await mount(t, { settings: { previewEnabled: false } });
  assert.equal(one('.dua-preview-toggle') === null, true);
  assert.deepEqual(requests.map(r => r.url), ['settings', 'archived']);
});

test('search combines metadata fields and never fetches a preview', async t => {
  const { one, all, input, requests } = await mount(t);
  const field = one('.dua-search input');
  input('  D:/笔记   DRAFT  ');
  assert.equal(one('.dua-search-count').textContent, '2 / 3');
  assert.deepEqual(all('.dua-item-title').map(n => n.textContent), ['Draft v2', 'Draft v1']);
  input('notes ＬＯＧ-Ｃ');
  assert.ok(one('.dua-search input') === field);
  assert.equal(one('.dua-item-title').textContent, 'Draft v1');
  assert.equal(all('.dua-actions').length, 0);
  input('missing item');
  assert.equal(all('.dua-item').length, 0);
  assert.match(one('.dua-empty').textContent, /No matching/);
  one('.dua-search-clear').click();
  assert.equal(field.value, '');
  assert.equal(all('.dua-item').length, 3);
  assert.deepEqual(requests.map(r => r.url), ['settings', 'archived']);
});

test('filtered restore sends only the IDs on the confirmed list, once', async t => {
  let items = sessions;
  const { one, all, input, requests } = await mount(t, {
    locale: 'zh-CN',
    request: (url, body) => {
      if (url === 'archived') return { items };
      if (url === 'restore-all') {
        items = items.filter(it => !body.ids.includes(it.sessionId));
        return { restored: body.ids.length, failed: [] };
      }
    },
  });
  input('笔记');
  assert.match(one('.dua-actions button').textContent, /匹配的 2/);
  one('.dua-actions button').click();
  assert.match(one('.dua-confirm-all').textContent, /只恢复这 2/);
  const confirm = one('.dua-confirm-all .dua-btn-primary');
  confirm.click();
  confirm.click();
  assert.ok(all('.dua-restore-btn').every(btn => btn.disabled));
  await tick();
  assert.deepEqual(requests.filter(r => r.url === 'restore-all'), [
    { url: 'restore-all', body: { ids: ['log-A', 'log-C'] } },
  ]);
  assert.equal(one('.dua-search input').value, '笔记');
  assert.equal(all('.dua-item').length, 0);
  one('.dua-search-clear').click();
  assert.equal(all('.dua-item').length, 1);
  assert.equal(one('.dua-group-label').textContent, 'Tools');
});

test('changing filters invalidates a pending confirmation, even for equal result counts', async t => {
  const { one, input, requests } = await mount(t);
  input('Notes');
  one('.dua-actions button').click();
  const stale = one('.dua-confirm-all .dua-btn-primary');
  input('v1');
  assert.equal(one('.dua-confirm-all') === null, true);
  one('.dua-actions button').click();
  stale.click();
  assert.equal(requests.filter(r => r.url === 'restore-all').length, 0);
  one('.dua-confirm-all .dua-btn-primary').click();
  assert.deepEqual(requests.at(-1).body, { ids: ['log-B', 'log-C'] });
  await tick();
});

test('Escape cancels confirmation, then clears the filter, then closes the panel', async t => {
  const { one, input, document, Event, requests } = await mount(t);
  const escape = () => document.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  input('Notes');
  one('.dua-actions button').click();
  escape();
  assert.equal(one('.dua-confirm-all') === null, true);
  assert.equal(one('.dua-search input').value, 'Notes');
  escape();
  assert.equal(one('.dua-search input').value, '');
  assert.equal(one('.dua-panel').hidden, false);
  escape();
  assert.equal(one('.dua-panel').hidden, true);
  assert.equal(requests.filter(r => r.url.startsWith('restore')).length, 0);
});

test('settings, closing and single restore all dismiss a bulk confirmation', async t => {
  const { one, all, input, requests } = await mount(t, {
    request: url => url === 'restore' ? { ok: true } : undefined,
  });
  input('Notes');
  one('.dua-actions button').click();
  all('.dua-tab')[1].click();
  all('.dua-tab')[0].click();
  assert.equal(one('.dua-confirm-all') === null, true);
  one('.dua-actions button').click();
  one('.dua-restore-btn').click();
  assert.equal(one('.dua-confirm-all') === null, true);
  await tick();
  one('.dua-actions button').click();
  one('.dua-close-btn').click();
  one('.dua-fab').click();
  await tick();
  assert.equal(one('.dua-search input').value, '');
  assert.equal(one('.dua-confirm-all') === null, true);
  assert.equal(requests.filter(r => r.url === 'restore-all').length, 0);
  assert.deepEqual(requests.find(r => r.url === 'restore').body, { sessionId: 'log-A' });
});

test('a late response from a previous open cannot replace the new list', async t => {
  let resolve, calls = 0;
  const stale = new Promise(done => { resolve = done; });
  const { one, all } = await mount(t, {
    request: url => url !== 'archived' ? undefined : ++calls === 1 ? stale : { items: [sessions[1]] },
  });
  one('.dua-fab').click();
  one('.dua-fab').click();
  await tick();
  resolve({ items: sessions });
  await tick();
  assert.equal(all('.dua-item').length, 1);
  assert.equal(one('.dua-group-label').textContent, 'Tools');
});

test('unavailable archives and a truncated list are distinct from an empty archive', async t => {
  let calls = 0;
  const { one } = await mount(t, {
    request: url => url !== 'archived' ? undefined : ++calls === 1 ? { unavailable: true } : { items: sessions, partial: true },
  });
  assert.match(one('.dua-empty').textContent, /unavailable/);
  one('.dua-fab').click();
  one('.dua-fab').click();
  await tick();
  assert.match(one('.dua-panel-foot').textContent, /first 500/);
  assert.equal(one('.dua-actions button').textContent, 'Restore 3 listed sessions');
  one('.dua-actions button').click();
  assert.match(one('.dua-confirm-all').textContent, /only the 3 listed sessions/);
});

test('a preview that resolves after closing the panel cannot repopulate it', async t => {
  let finish;
  const slowPreview = new Promise(resolve => { finish = resolve; });
  const { one, all } = await mount(t, {
    request: url => url.endsWith('/preview') ? slowPreview : undefined,
  });
  one('.dua-preview-toggle').click();
  one('.dua-close-btn').click();
  one('.dua-fab').click();
  finish({ head: [{ text: 'obsolete content' }] });
  await tick();
  assert.equal(all('.dua-preview-msg').length, 0);
});

test('unfiltered restore keeps the original confirmation and reports partial failures', async t => {
  const { one, requests } = await mount(t, {
    request: url => url === 'restore-all' ? { restored: 2, failed: [{ sessionId: 'log-B' }] } : undefined,
  });
  assert.equal(one('.dua-actions button').textContent, 'Restore all');
  one('.dua-actions button').click();
  assert.match(one('.dua-confirm-all').textContent, /Restore all 3/);
  one('.dua-confirm-all .dua-btn-primary').click();
  await tick();
  assert.deepEqual(requests.find(r => r.url === 'restore-all').body, { ids: ['log-A', 'log-B', 'log-C'] });
  assert.match(one('.dua-feedback').textContent, /2, 1 failed/);
});
