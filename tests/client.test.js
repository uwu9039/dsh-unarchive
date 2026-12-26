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

async function mount(t, { items = sessions, settings = {}, locale = 'en', request } = {}) {
  const { document, Event } = parseHTML('<html><head></head><body></body></html>');
  const requests = [];
  const cleanups = [];
  const listeners = new Map();
  const services = {
    locale: { getLocale: () => ({ active: locale }) },
    workspaces: { archiveSession: async () => {} },
    timer: { timeout: () => null },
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
    assert.equal(document.querySelector('.dua-panel'), null);
  });
  plugin.apply({
    get: key => services[key],
    on: (key, fn) => listeners.set(key, fn),
    off: key => listeners.delete(key),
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

test('the preview setting removes the control as well as the content', async t => {
  const { one, requests } = await mount(t, { settings: { previewEnabled: false } });
  assert.equal(one('.dua-preview-toggle') === null, true);
  assert.deepEqual(requests.map(r => r.url), ['settings', 'archived']);
});
