// dsh-unarchive — client bundle (built artifact, ModuleLoader format).
// Source of truth: ../src/client.js (raw ESM). This file is the built form
// served by the web plugin table: `window.__ModuleLoader__.load({id, factory})`
// with `module.exports` carrying the cordis plugin (`name`/`inject`/`apply`).
window.__ModuleLoader__.load({
	id: "dsh-unarchive",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
/**
 * dsh-unarchive — client half.
 *
 * Pure-DOM UI mirroring the dsh-airbag client architecture end to end: no
 * React, no slots, no portal. A root element is appended to <body> (with the
 * same DOMContentLoaded fallback airbag uses), its own stylesheet is injected
 * into <head>, and every piece of chrome — FAB, corner panel, archive
 * confirmation modal — is built and updated by hand.
 *
 * The optional archive confirmation wraps `ctx.workspaces.archiveSession`
 * (fail-open: any unavailable piece lets native archiving through).
 *
 * Talks to the host half over same-origin HTTP (/dsh-unarchive/api/*).
 */

var name = "dsh-unarchive";

var plugin = {
  name,
  inject: ['timer'],
  apply(ctx) {
    const timer = ctx.get('timer');
    const warn = (...a) => console.error('[dsh-unarchive]', ...a);
    const doc = typeof document !== 'undefined' ? document : null;
    if (!doc) return; // headless surface: nothing to mount (fail-open)

    const API = '/dsh-unarchive/api';

    async function apiJson(path, options) {
      const res = await fetch(API + path, options);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || ('HTTP ' + res.status));
      }
      return res.json();
    }

    // ---- host bridge (the dynamic build replaces this block with host.call) ----
    const api = {
      list: () => apiJson('/archived', { headers: { accept: 'application/json' } }),
      preview: (sessionId) => apiJson('/archived/' + encodeURIComponent(sessionId) + '/preview', { headers: { accept: 'application/json' } }),
      restore: (sessionId) => apiJson('/restore', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId }),
      }),
      restoreAll: (ids) => apiJson('/restore-all', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }),
      }),
      title: (sessionId) => apiJson('/title', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId }),
      }),
      getSettings: () => apiJson('/settings', { headers: { accept: 'application/json' } }),
      setSettings: (patch) => apiJson('/settings', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch),
      }),
    };
    // ---- end host bridge ----

    // Styles mirror the dsh-airbag capsule/panel look: the FAB root is a small
    // fixed box in the bottom-right corner (airbag's own root shape — not a
    // full-screen layer), the corner panel and the confirmation modal are
    // independent fixed elements, light/dark theme via prefers-color-scheme,
    // and a vertical stack when airbag is also mounted.
    const CSS = `
.dua-root {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483000;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 13px; line-height: 1.45; color: #1f2430;
}
@media (prefers-color-scheme: dark) { .dua-root { color: #d6dae3; } }
.dua-root * { box-sizing: border-box; }
.dua-fab {
  display: flex; align-items: center; gap: 6px;
  background: #1f2430; color: #fff; border: none; border-radius: 999px;
  padding: 8px 12px; cursor: pointer;
  box-shadow: 0 4px 14px rgba(20, 30, 60, .28);
  font-size: 13px; line-height: 1.45;
}
.dua-fab:hover { background: #2c3342; }
.dua-fab-active { background: #2c3342; }
.dua-fab[hidden] { display: none; }
body:has([data-airbag-fab]) .dua-root { right: 100px; }
.dua-panel *, .dua-modal * { box-sizing: border-box; }
.dua-panel {
  position: fixed; right: 16px; bottom: 64px; z-index: 2147483001;
  width: 380px; max-width: calc(100vw - 32px);
  max-height: min(560px, calc(100vh - 96px));
  background: #ffffff; border: 1px solid #e2e5ec; border-radius: 12px;
  box-shadow: 0 12px 36px rgba(20, 30, 60, .22);
  display: flex; flex-direction: column; overflow: hidden;
  color: #1f2430;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 13px;
}
.dua-panel[hidden] { display: none; }
@media (prefers-color-scheme: dark) {
  .dua-panel { background: #232936; border-color: #343c4d; color: #d6dae3; }
}
.dua-panel-head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #e8eaf0; flex: none; }
@media (prefers-color-scheme: dark) { .dua-panel-head { border-bottom-color: #343c4d; } }
.dua-panel-title { font-weight: 700; display: flex; align-items: baseline; gap: 6px; }
.dua-panel-count { font-size: 11px; opacity: .6; background: rgba(0,0,0,.06); border-radius: 999px; padding: 1px 8px; }
@media (prefers-color-scheme: dark) { .dua-panel-count { background: rgba(255,255,255,.08); } }
.dua-panel-subtitle { flex: 1; font-size: 12px; opacity: .6; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dua-icon-btn { border: none; background: none; cursor: pointer; color: inherit; opacity: .55; border-radius: 6px; padding: 2px 6px; font-family: inherit; font-size: 14px; }
.dua-icon-btn:hover { opacity: 1; background: rgba(0,0,0,.06); }
@media (prefers-color-scheme: dark) { .dua-icon-btn:hover { background: rgba(255,255,255,.1); } }
.dua-close-btn { flex: none; align-self: center; font-size: 16px; }
.dua-tabs { display: flex; border-bottom: 1px solid #e8eaf0; flex: none; }
@media (prefers-color-scheme: dark) { .dua-tabs { border-bottom-color: #343c4d; } }
.dua-tab { flex: 1; padding: 8px 4px; border: none; background: none; cursor: pointer; font-family: inherit; font-size: 13px; color: inherit; opacity: .6; border-bottom: 2px solid transparent; }
.dua-tab[aria-selected="true"] { opacity: 1; border-bottom-color: #4c7df0; font-weight: 600; }
.dua-feedback { margin: 8px 12px 0; padding: 6px 10px; border-radius: 8px; background: rgba(76,125,240,.1); color: #2e7d32; flex: none; }
@media (prefers-color-scheme: dark) { .dua-feedback { color: #81c784; } }
.dua-search { display: flex; align-items: center; gap: 8px; padding: 10px 12px 4px; flex: none; }
.dua-search[hidden] { display: none; }
.dua-search input { flex: 1; min-width: 0; height: 34px; padding: 5px 9px; font: inherit; color: inherit;
  background: transparent; border: 1px solid #9ba6ba; border-radius: 7px; }
.dua-search input::-webkit-search-cancel-button { display: none; }
.dua-search input:focus-visible { outline: 2px solid #4c7df0; outline-offset: 1px; }
.dua-search input::placeholder { color: currentColor; opacity: .68; }
.dua-search-count { white-space: nowrap; font-size: 12px; font-variant-numeric: tabular-nums; }
.dua-search-clear { flex: none; }
.dua-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 6px 0 8px; }
.dua-actions { padding: 8px 12px 2px; }
.dua-confirm-all { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 6px; }
.dua-confirm-all .dua-btn { padding: 6px 9px; }
@media (max-width: 420px) {
  .dua-panel-subtitle { display: none; }
  .dua-panel-head .dua-close-btn { margin-left: auto; }
}
.dua-group-label { padding: 8px 12px 4px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; opacity: .6; }
.dua-item { border-top: 1px solid #f0f1f5; }
@media (prefers-color-scheme: dark) { .dua-item { border-top-color: #2e3544; } }
.dua-item-row { display: flex; align-items: center; gap: 8px; padding: 8px 12px; }
.dua-item-info { flex: 1; min-width: 0; }
.dua-item-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.dua-item-meta { font-size: 11px; opacity: .6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 2px; }
.dua-preview-toggle { flex: none; }
.dua-restore-btn { flex: none; }
.dua-btn { border: 1px solid #d5d9e2; background: #f6f7fa; color: inherit; border-radius: 8px; padding: 6px 12px; font-family: inherit; font-size: 12px; cursor: pointer; }
.dua-btn:hover { background: #eceef4; }
@media (prefers-color-scheme: dark) {
  .dua-btn { background: #2a3140; border-color: #3a4254; }
  .dua-btn:hover { background: #333b4d; }
}
.dua-btn-primary { background: #4c7df0; border-color: #4c7df0; color: #fff; }
.dua-btn-primary:hover { background: #3d6ae0; }
@media (prefers-color-scheme: dark) {
  .dua-btn-primary { background: #4c7df0; border-color: #4c7df0; color: #fff; }
  .dua-btn-primary:hover { background: #3d6ae0; }
}
.dua-btn:disabled { opacity: .5; cursor: default; }
.dua-preview { padding: 2px 12px 10px; }
.dua-preview-meta { font-size: 11px; opacity: .6; margin: 2px 0; }
.dua-preview-error { color: #d64545; opacity: 1; }
.dua-preview-omit { font-style: italic; }
.dua-preview-msg { margin: 4px 0; padding: 6px 8px; border-radius: 8px; background: #f6f7fa; white-space: pre-wrap; word-break: break-word; }
@media (prefers-color-scheme: dark) { .dua-preview-msg { background: #2a3140; } }
.dua-preview-head { border-left: 2px solid #4c7df0; }
.dua-empty { padding: 28px 12px 4px; text-align: center; }
.dua-empty-hint { padding: 4px 12px 24px; text-align: center; font-size: 12px; opacity: .6; }
.dua-panel-foot { padding: 8px 12px 10px; font-size: 11px; opacity: .6; flex: none; }
.dua-settings-body { min-height: 0; overflow-y: auto; }
.dua-settings { padding: 10px 12px; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
.dua-toggle-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid #f0f1f5; }
@media (prefers-color-scheme: dark) { .dua-toggle-row { border-bottom-color: #2e3544; } }
.dua-toggle-text { flex: 1; min-width: 0; }
.dua-toggle-label { font-weight: 600; }
.dua-toggle-desc { font-size: 12px; opacity: .6; margin-top: 2px; }
.dua-toggle { flex: none; width: 34px; height: 20px; border-radius: 999px; border: 1px solid #d5d9e2; background: #e8eaf0; cursor: pointer; padding: 0; position: relative; transition: background .15s; }
.dua-toggle-knob { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.2); transition: left .15s; }
@media (prefers-color-scheme: dark) { .dua-toggle { background: #3a4254; border-color: #3a4254; } }
.dua-toggle-on { background: #4c7df0; border-color: #4c7df0; }
.dua-toggle-on .dua-toggle-knob { left: 16px; }
.dua-modal { position: fixed; inset: 0; z-index: 2147483002; display: flex; align-items: center; justify-content: center; }
.dua-modal[hidden] { display: none; }
.dua-modal-mask { position: absolute; inset: 0; background: rgba(20, 30, 60, .35); }
.dua-confirm {
  position: relative; z-index: 1; width: 340px; max-width: calc(100vw - 32px);
  background: #ffffff; color: #1f2430; border: 1px solid #e2e5ec;
  border-radius: 12px; box-shadow: 0 12px 36px rgba(20, 30, 60, .22); padding: 16px;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 13px;
}
@media (prefers-color-scheme: dark) { .dua-confirm { background: #232936; border-color: #343c4d; color: #d6dae3; } }
.dua-confirm-title { font-size: 15px; font-weight: 700; }
.dua-confirm-session { margin-top: 8px; font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dua-confirm-body { margin-top: 6px; font-size: 12px; opacity: .7; }
.dua-confirm-actions { margin-top: 14px; display: flex; justify-content: flex-end; gap: 8px; }
.dua-fab {
  height: 34px; padding: 0 12px; gap: 7px; font: 600 12px/1 system-ui, sans-serif;
  color: #315fbd; background: var(--dsw-alias-bg-base, #fff);
  border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
  box-shadow: 0 2px 8px #17274514; border-radius: 12px;
}
.dua-fab:hover, .dua-fab[aria-expanded="true"] { background: #315fbd; color: white; }
.dua-fab:focus-visible { outline: 2px solid #315fbd; outline-offset: 3px; }
@media (prefers-color-scheme: dark) {
  .dua-fab { background: #222936; color: #c2dcff; }
}

.dua-panel {
  width: 398px; border-radius: 18px; box-shadow: 0 12px 42px #14264d24, 0 2px 6px #14264d0a;
  font-family: system-ui, "Microsoft YaHei", sans-serif; line-height: 1.55;
}
.dua-panel-head { padding: 15px 16px 11px; border: 0; font-size: 15px; font-weight: 650; }
.dua-tabs { margin: 0 14px 10px; background: color-mix(in srgb, currentColor 6%, transparent); border: 0; border-radius: 11px; padding: 3px; gap: 3px; }
.dua-tab { border: 0; border-radius: 8px; padding: 6px 4px; opacity: .8; }
.dua-tab[aria-selected="true"] { color: #275ecc; background: #fff; box-shadow: 0 1px 4px #182a501a; }
.dua-panel button:focus-visible { outline: 2px solid #6694f8; outline-offset: 1px; }
.dua-panel button { font-family: inherit; }
@media (prefers-color-scheme: dark) {
  .dua-tab[aria-selected="true"] { color: #bfdaff; background: #39465b; }
}
.dua-empty { font-weight: 600; }
.dua-empty-hint { padding: 6px 22px 30px; }
.dua-item:hover { background: color-mix(in srgb, currentColor 3%, transparent); }

`;

    /** Build one element: className/disabled/hidden/autofocus get native props,
     * `on<Event>` attrs become listeners, everything else is an attribute. */
    function el(tag, attrs = {}, text) {
      const node = doc.createElement(tag);
      for (const [key, value] of Object.entries(attrs)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === 'className') node.className = value;
        else if (key === 'disabled') node.disabled = true;
        else if (key === 'hidden') node.hidden = true;
        else if (key === 'autofocus') node.autofocus = true;
        else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
        else node.setAttribute(key, value === true ? '' : String(value));
      }
      if (text !== undefined) node.textContent = text;
      return node;
    }

    // ---- i18n (own wording; bilingual) ----
    const dicts = {
      zh: {
        fabLabel: '归档',
        tabList: '归档列表',
        tabSettings: '设置',
        panelTitle: '归档会话',
        panelSubtitle: 'Archived sessions',
        close: '关闭',
        empty: '没有已归档的会话',
        emptyHint: '在侧边栏右键点击会话即可归档，之后可在这里恢复。',
        ungrouped: '未分组',
        untitled: '未命名会话 · {id}',
        restore: '恢复',
        restoring: '恢复中…',
        search: '搜索标题、工作区、路径或会话 ID',
        clear: '清空搜索',
        noMatches: '没有匹配的会话',
        restoreMatches: '恢复匹配的 {n} 个会话',
        confirmMatches: '只恢复这 {n} 个匹配会话？',
        matchesDone: '已恢复 {n} 个匹配会话',
        restoreListed: '恢复列表中的 {n} 个会话',
        confirmListed: '仅恢复列表中的 {n} 个会话？',
        listedDone: '已恢复列表中的 {n} 个会话',
        partialList: '仅显示前 500 个归档 ID 中可见的会话',
        unavailable: '暂时无法读取归档，请稍后重试',
        restoreAll: '全部恢复',
        confirmRestoreAll: '确认恢复全部 {n} 个会话？',
        confirm: '确认',
        cancel: '取消',
        preview: '预览',
        collapse: '收起',
        previewLoading: '正在读取预览…',
        previewEmpty: '该会话还没有用户消息。',
        previewUnavailable: '预览不可用（{reason}）',
        previewOmitted: '…（中间 {n} 条消息已省略）',
        statLine: '用户消息 {u} · 助手消息 {a} · 工具调用 {t}',
        lastActivity: '最后活动',
        createdAt: '创建于',
        restoredFeedback: '已恢复：{title}（回到原工作区）',
        restoreFailedFeedback: '恢复失败：{title}（{reason}）',
        restoreAllDone: '已全部恢复 {n} 个会话',
        restoreAllPartial: '已恢复 {n} 个，{m} 个失败（可在列表中重试）',
        loadError: '列表加载失败：{reason}',
        footer: '归档不会删除会话数据',
        settingConfirm: '归档前二次确认',
        settingConfirmDesc: '右键菜单归档时先弹出确认框（默认关闭，与原生行为一致）',
        settingButton: '显示右下角入口',
        settingButtonDesc: '右下角显示“归档”悬浮按钮',
        settingPreview: '启用内容预览',
        settingPreviewDesc: '展开行内预览会话开头与最近消息',
        confirmTitle: 'dsh-unarchive 归档确认',
        confirmBody: '归档不会删除会话，可在右下角 dsh-unarchive 面板中随时恢复。',
        archive: '归档',
      },
      en: {
        fabLabel: 'Archive',
        tabList: 'Archived',
        tabSettings: 'Settings',
        panelTitle: 'Archived sessions',
        panelSubtitle: 'Restore to workspace',
        close: 'Close',
        empty: 'No archived sessions',
        emptyHint: 'Archive from the session context menu: archiving never deletes session data.',
        ungrouped: 'Ungrouped',
        untitled: 'Untitled · {id}',
        restore: 'Restore',
        restoring: 'Restoring…',
        search: 'Title, workspace, path or ID',
        clear: 'Clear search',
        noMatches: 'No matching sessions',
        restoreMatches: 'Restore {n} matches',
        confirmMatches: 'Restore only these {n} matches?',
        matchesDone: 'Restored {n} matching sessions',
        restoreListed: 'Restore {n} listed sessions',
        confirmListed: 'Restore only the {n} listed sessions?',
        listedDone: 'Restored {n} listed sessions',
        partialList: 'Showing available sessions from the first 500 archived IDs',
        unavailable: 'Archive unavailable. Please try again later.',
        restoreAll: 'Restore all',
        confirmRestoreAll: 'Restore all {n} sessions?',
        confirm: 'Confirm',
        cancel: 'Cancel',
        preview: 'Preview',
        collapse: 'Collapse',
        previewLoading: 'Loading preview…',
        previewEmpty: 'This session has no user messages yet.',
        previewUnavailable: 'Preview unavailable ({reason})',
        previewOmitted: '… ({n} messages omitted)',
        statLine: 'User {u} · Assistant {a} · Tools {t}',
        lastActivity: 'Last activity',
        createdAt: 'Created',
        restoredFeedback: 'Restored: {title} (back to its original workspace)',
        restoreFailedFeedback: 'Restore failed: {title} ({reason})',
        restoreAllDone: 'Restored all {n} sessions',
        restoreAllPartial: 'Restored {n}, {m} failed (retry from the list)',
        loadError: 'Failed to load list: {reason}',
        footer: 'Archiving never deletes session data',
        settingConfirm: 'Confirm before archiving',
        settingConfirmDesc: 'Ask before archiving from the context menu (off by default — identical to native behavior)',
        settingButton: 'Show corner entry',
        settingButtonDesc: 'Show the floating “Archive” button at the bottom-right corner',
        settingPreview: 'Enable content preview',
        settingPreviewDesc: 'Expand inline previews of the session opening and recent messages',
        confirmTitle: 'dsh-unarchive archive confirmation',
        confirmBody: 'Archiving does not delete the session — you can restore it anytime from the dsh-unarchive panel at the bottom-right corner.',
        archive: 'Archive',
      },
    };
    const lang = () => {
      try {
        const snap = ctx.get('locale')?.getLocale?.();
        const id = snap?.active || snap?.id || doc.documentElement.lang || navigator.language;
        return /^zh/i.test(id) ? 'zh' : 'en';
      } catch { return 'en'; }
    };
    const t = (key) => {
      const d = dicts[lang()] || dicts.en;
      return d[key] ?? dicts.en[key] ?? key;
    };

    ctx.effect(() => {
      // ---- state ----
      const state = {
        open: false,
        tab: 'list',
        settings: { confirmOnArchive: false, showButton: true, previewEnabled: true },
        confirm: null,       // { sessionId, title, resolve }
        feedback: null,
        feedbackTimer: null,
        phase: 'idle',       // idle | loading | ready | error
        items: [],
        listError: null,
        previews: new Map(), // sessionId -> { phase, data }
        restoring: null,
        busyAll: false,
        pendingIds: null,   // ID snapshot for the current confirmation only
        query: '',
        revision: 0,
        partial: false,
        disposed: false,
      };

      // ---- DOM skeleton (airbag mounting style: small FAB root + independent
      // fixed panel/modal, each appended to <body>) ----
      const styleTag = doc.createElement('style');
      styleTag.dataset.plugin = 'dsh-unarchive';
      styleTag.dataset.pluginCss = 'dsh-unarchive-css';
      styleTag.textContent = CSS;
      doc.head.appendChild(styleTag);

      const root = doc.createElement('div');
      // NOTE: the CSS targets `.dua-root` (class) — a `data-*` attribute alone
      // would leave the capsule in normal document flow (bottom-left, page
      // scroll required). Keep both for debuggability.
      root.className = 'dua-root';
      root.dataset.duaRoot = 'true';

      const fab = el('button', { type: 'button', className: 'dua-fab', title: t('fabLabel'), 'aria-label': t('fabLabel') });
      fab.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 4h18v5H3z M5 9v11h14V9 M10 13h4"/></svg><span class="dua-fab-label"></span>';
      root.append(fab);

      const panel = el('div', { className: 'dua-panel', role: 'region', 'aria-label': t('panelTitle'), hidden: true });

      // Keep the input mounted while results, previews and feedback change.
      // Replacing the input on each keystroke loses focus and interrupts IME composition.
      const chrome = el('div', { className: 'dua-chrome' });
      const search = el('div', { className: 'dua-search', role: 'search' });
      const field = el('input', { type: 'search', autocomplete: 'off', spellcheck: 'false' });
      const count = el('span', { className: 'dua-search-count', role: 'status', 'aria-live': 'polite' });
      const clear = el('button', { type: 'button', className: 'dua-icon-btn dua-search-clear' }, '×');
      const foot = el('div', { className: 'dua-panel-foot' });
      const list = el('div', { className: 'dua-list' });
      search.append(field, count, clear);
      panel.append(chrome, search, list, foot);
      field.addEventListener('input', () => changeFilter(field.value));
      clear.addEventListener('click', () => { changeFilter(''); field.focus(); });

      const modal = el('div', { className: 'dua-modal', hidden: true });
      const modalMask = el('div', { className: 'dua-modal-mask', 'aria-hidden': 'true' });
      const modalBox = el('div', { className: 'dua-confirm' });
      modal.append(modalMask, modalBox);

      const targets = [root, panel, modal];
      let attached = false;
      const attach = () => {
        if (state.disposed) return;
        if (doc.body === null) {
          doc.addEventListener('DOMContentLoaded', attach, { once: true });
          return;
        }
        attached = true;
        doc.body.append(...targets);
      };
      attach();

      // ---- helpers ----
      const fmtTime = (ts) => {
        try { return new Date(ts).toLocaleString(); } catch { return String(ts); }
      };
      const displayTitle = (it) => it.title || t('untitled').replace('{id}', String(it.sessionId).slice(-8));

      const normalized = value => String(value || '').normalize('NFKC').toLowerCase().replaceAll('\\', '/');
      const matches = () => {
        const words = normalized(state.query).trim().split(/\s+/).filter(Boolean);
        if (!words.length) return state.items;
        return state.items.filter(it => {
          const metadata = normalized([displayTitle(it), it.workspaceTitle, it.workspacePath, it.sessionId].join('\n'));
          return words.every(word => metadata.includes(word));
        });
      };

      const changeFilter = value => {
        state.query = value;
        if (field.value !== value) field.value = value;
        state.pendingIds = null;
        list.scrollTop = 0;
        renderList();
      };

      // ---- render ----
      const render = () => {
        if (state.disposed) return;
        fab.setAttribute('aria-expanded', String(state.open));
        fab.title = t('fabLabel');
        fab.setAttribute('aria-label', fab.title);
        panel.setAttribute('aria-label', t('panelTitle'));
        fab.hidden = !state.settings.showButton;
        fab.querySelector('.dua-fab-label').textContent = t('fabLabel');
        fab.classList.toggle('dua-fab-active', state.open);
        panel.hidden = !state.open;
        if (state.open) renderPanel();
        modal.hidden = !state.confirm;
        if (state.confirm) renderModal();
      };

      const renderPanel = () => {
        chrome.replaceChildren();
        const head = el('div', { className: 'dua-panel-head' });
        const title = el('div', { className: 'dua-panel-title' }, t('panelTitle'));
        title.append(el('span', { className: 'dua-panel-count' }, String(state.items.length)));
        head.append(title);
        head.append(el('div', { className: 'dua-panel-subtitle' }, t('panelSubtitle')));
        head.append(el('button', {
          type: 'button', className: 'dua-icon-btn dua-close-btn', title: t('close'), 'aria-label': t('close'),
          onClick: closePanel,
        }, '×'));
        chrome.append(head);

        const tabs = el('div', { className: 'dua-tabs' });
        tabs.append(el('button', {
          type: 'button', role: 'tab', className: 'dua-tab',
          'aria-selected': state.tab === 'list' ? 'true' : 'false',
          onClick: () => { state.tab = 'list'; render(); },
        }, t('tabList')));
        tabs.append(el('button', {
          type: 'button', role: 'tab', className: 'dua-tab',
          'aria-selected': state.tab === 'settings' ? 'true' : 'false',
          onClick: () => { state.pendingIds = null; state.tab = 'settings'; render(); },
        }, t('tabSettings')));
        chrome.append(tabs);
        if (state.feedback) chrome.append(el('div', { className: 'dua-feedback', role: 'status' }, state.feedback));

        const settings = state.tab === 'settings';
        search.hidden = settings || !state.items.length || state.phase !== 'ready';
        field.placeholder = t('search');
        field.setAttribute('aria-label', t('search'));
        clear.title = t('clear');
        clear.setAttribute('aria-label', clear.title);
        foot.textContent = t(!settings && state.partial ? 'partialList' : 'footer');
        list.className = settings ? 'dua-settings-body' : 'dua-list';
        if (settings) list.replaceChildren(renderSettings());
        else renderList();
      };

      const renderList = () => {
        list.replaceChildren();
        const visible = matches();
        const filtered = !!state.query.trim();
        count.textContent = visible.length + ' / ' + state.items.length;
        clear.hidden = !state.query;
        if (state.phase === 'loading') {
          list.append(el('div', { className: 'dua-empty' }, t('previewLoading')));
          return;
        }
        if (state.phase === 'error') {
          const reason = state.listError === 'unavailable' ? t('unavailable') : state.listError;
          list.append(el('div', { className: 'dua-empty' }, t('loadError').replace('{reason}', reason)));
          return;
        }
        if (state.items.length === 0 && state.phase === 'ready') {
          list.append(el('div', { className: 'dua-empty' }, t('empty')));
          list.append(el('div', { className: 'dua-empty-hint' }, t('emptyHint')));
          return;
        }
        if (!visible.length) {
          list.append(el('div', { className: 'dua-empty' }, t('noMatches')));
          return;
        }
        if (visible.length >= 2 && !state.busyAll && !state.restoring) {
          const actions = el('div', { className: 'dua-actions' });
          const pending = state.pendingIds;
          if (pending) {
            const question = t(filtered ? 'confirmMatches' : state.partial ? 'confirmListed' : 'confirmRestoreAll').replace('{n}', String(pending.length));
            const span = el('span', { className: 'dua-confirm-all' });
            span.append(el('span', {}, question));
            span.append(el('button', { type: 'button', className: 'dua-btn dua-btn-primary', onClick: () => restoreAll(pending) }, t('confirm')));
            span.append(el('button', { type: 'button', className: 'dua-btn', onClick: () => { state.pendingIds = null; render(); } }, t('cancel')));
            actions.append(span);
          } else {
            const label = t(filtered ? 'restoreMatches' : state.partial ? 'restoreListed' : 'restoreAll').replace('{n}', String(visible.length));
            actions.append(el('button', {
              type: 'button', className: 'dua-btn',
              onClick: () => { state.pendingIds = visible.map(it => it.sessionId); render(); },
            }, label));
          }
          list.append(actions);
        }
        const groups = new Map();
        for (const it of visible) {
          const key = JSON.stringify([it.workspaceTitle || '', it.workspacePath || '']);
          if (!groups.has(key)) {
            groups.set(key, { label: it.workspaceTitle || it.workspacePath || t('ungrouped'), items: [] });
          }
          groups.get(key).items.push(it);
        }
        for (const g of groups.values()) {
          const group = el('div', { className: 'dua-group' });
          group.append(el('div', { className: 'dua-group-label' }, g.label));
          for (const it of g.items) group.append(renderItem(it));
          list.append(group);
        }
      };

      const renderItem = (it) => {
        const item = el('div', { className: 'dua-item' });
        const row = el('div', { className: 'dua-item-row' });
        const info = el('div', { className: 'dua-item-info' });
        info.append(el('div', { className: 'dua-item-title', title: displayTitle(it) }, displayTitle(it)));
        const meta = [
          it.workspacePath || it.workspaceTitle,
          typeof it.createdAt === 'number' ? t('createdAt') + ' ' + fmtTime(it.createdAt) : '',
        ].filter(Boolean).join(' · ');
        info.append(el('div', { className: 'dua-item-meta', title: meta }, meta));
        row.append(info);
        const pv = state.previews.get(it.sessionId);
        const expanded = !!(pv && pv.phase === 'ready');
        if (state.settings.previewEnabled) row.append(el('button', {
          type: 'button', className: 'dua-icon-btn dua-preview-toggle',
          title: expanded ? t('collapse') : t('preview'),
          'aria-label': expanded ? t('collapse') : t('preview'),
          onClick: () => togglePreview(it.sessionId),
        }, expanded ? '▾' : '▸'));
        row.append(el('button', {
          type: 'button', className: 'dua-btn dua-btn-primary dua-restore-btn',
          disabled: state.busyAll || !!state.restoring,
          onClick: () => restoreOne(it),
        }, state.restoring === it.sessionId ? t('restoring') : t('restore')));
        item.append(row);
        if (state.settings.previewEnabled && pv) item.append(renderPreview(pv.data));
        return item;
      };

      const renderPreview = (data) => {
        const box = el('div', { className: 'dua-preview' });
        if (!data) {
          box.append(el('div', { className: 'dua-preview-meta' }, t('previewLoading')));
          return box;
        }
        if (data.error) {
          const reason = ({ missing: 'missing log', corrupt: 'corrupt log', timeout: 'timeout', unreadable: 'unreadable log' })[data.error.category] || data.error.category;
          box.append(el('div', { className: 'dua-preview-meta dua-preview-error' }, t('previewUnavailable').replace('{reason}', reason)));
          return box;
        }
        const st = data.stats || {};
        if (data.empty) box.append(el('div', { className: 'dua-preview-meta' }, t('previewEmpty')));
        const statText = t('statLine')
          .replace('{u}', String(st.userMessages ?? 0))
          .replace('{a}', String(st.assistantMessages ?? 0))
          .replace('{t}', String(st.toolCalls ?? 0)) +
          (typeof st.lastActivityAt === 'number' ? ' · ' + t('lastActivity') + ' ' + fmtTime(st.lastActivityAt) : '');
        box.append(el('div', { className: 'dua-preview-meta' }, statText));
        for (const m of data.head || []) box.append(el('div', { className: 'dua-preview-msg dua-preview-head' }, m.text));
        if (data.omittedMessages > 0) box.append(el('div', { className: 'dua-preview-meta dua-preview-omit' }, t('previewOmitted').replace('{n}', String(data.omittedMessages))));
        for (const m of data.tail || []) {
          const node = el('div', { className: 'dua-preview-msg' + (m.role === 'assistant' ? ' dua-preview-assistant' : '') }, m.text);
          if (m.role === 'assistant') node.style.opacity = '0.85';
          box.append(node);
        }
        return box;
      };

      const renderSettings = () => {
        const box = el('div', { className: 'dua-settings' });
        box.append(makeToggle('confirmOnArchive', t('settingConfirm'), t('settingConfirmDesc')));
        box.append(makeToggle('showButton', t('settingButton'), t('settingButtonDesc')));
        box.append(makeToggle('previewEnabled', t('settingPreview'), t('settingPreviewDesc')));
        return box;
      };

      const makeToggle = (key, label, desc) => {
        const row = el('div', { className: 'dua-toggle-row' });
        const text = el('div', { className: 'dua-toggle-text' });
        text.append(el('div', { className: 'dua-toggle-label' }, label));
        if (desc) text.append(el('div', { className: 'dua-toggle-desc' }, desc));
        row.append(text);
        const btn = el('button', {
          type: 'button', role: 'switch',
          'aria-checked': state.settings[key] ? 'true' : 'false',
          className: 'dua-toggle' + (state.settings[key] ? ' dua-toggle-on' : ''),
          onClick: () => {
            const next = !state.settings[key];
            state.settings = { ...state.settings, [key]: next };
            if (key === 'previewEnabled' && !next) state.previews.clear();
            api.setSettings({ [key]: next }).catch((e) => warn('settings save failed', e));
            render();
          },
        });
        btn.append(el('span', { className: 'dua-toggle-knob' }));
        row.append(btn);
        return row;
      };

      const renderModal = () => {
        modalBox.textContent = '';
        const c = state.confirm;
        modalBox.append(el('div', { className: 'dua-confirm-title' }, t('confirmTitle')));
        modalBox.append(el('div', { className: 'dua-confirm-session' }, c.title || t('untitled').replace('{id}', String(c.sessionId).slice(-8))));
        modalBox.append(el('div', { className: 'dua-confirm-body' }, t('confirmBody')));
        const actions = el('div', { className: 'dua-confirm-actions' });
        actions.append(el('button', { type: 'button', className: 'dua-btn', autofocus: true, onClick: () => finishConfirm(false) }, t('cancel')));
        actions.append(el('button', { type: 'button', className: 'dua-btn dua-btn-primary', onClick: () => finishConfirm(true) }, t('archive')));
        modalBox.append(actions);
      };

      // ---- actions ----
      const loadList = () => {
        const revision = ++state.revision;
        state.pendingIds = null;
        state.phase = 'loading';
        state.partial = false;
        render();
        api.list().then((res) => {
          if (state.disposed || state.revision !== revision) return;
          const r = res || {};
          if (r.error) throw new Error(r.error);
          state.phase = r.unavailable ? 'error' : 'ready';
          state.partial = !!r.partial;
          state.items = Array.isArray(r.items) ? r.items : [];
          state.listError = r.unavailable ? 'unavailable' : null;
          render();
        }).catch((e) => {
          if (state.disposed || state.revision !== revision) return;
          state.phase = 'error';
          state.items = [];
          state.listError = String((e && e.message) || e);
          render();
        });
      };

      const togglePreview = (sessionId) => {
        if (!state.settings.previewEnabled) return;
        const pv = state.previews.get(sessionId);
        if (pv && pv.phase === 'ready') {
          state.previews.delete(sessionId);
          render();
          return;
        }
        const pending = { phase: 'loading', data: null };
        state.previews.set(sessionId, pending);
        render();
        api.preview(sessionId).then((res) => {
          if (state.disposed || state.previews.get(sessionId) !== pending) return;
          state.previews.set(sessionId, { phase: 'ready', data: res || {} });
          render();
        }).catch((e) => {
          if (state.disposed || state.previews.get(sessionId) !== pending) return;
          state.previews.set(sessionId, { phase: 'ready', data: { error: { category: 'unreadable', message: String((e && e.message) || e) } } });
          render();
        });
      };

      const restoreOne = (it) => {
        if (!state.open || state.disposed || state.busyAll || state.restoring || state.phase !== 'ready' ||
            state.tab !== 'list' || !matches().includes(it)) return;
        state.pendingIds = null;
        state.restoring = it.sessionId;
        render();
        api.restore(it.sessionId).then((res) => {
          if (state.disposed) return;
          state.restoring = null;
          const ok = res && res.ok;
          setFeedback(ok
            ? t('restoredFeedback').replace('{title}', displayTitle(it))
            : t('restoreFailedFeedback').replace('{title}', displayTitle(it)).replace('{reason}', (res && res.message) || 'unknown'));
          if (ok) loadList();
          else render();
        }).catch((e) => {
          if (state.disposed) return;
          state.restoring = null;
          setFeedback(t('restoreFailedFeedback').replace('{title}', displayTitle(it)).replace('{reason}', String((e && e.message) || e)));
          render();
        });
      };

      const restoreAll = ids => {
        if (state.disposed || state.busyAll || state.restoring || state.phase !== 'ready' ||
            !state.open || state.tab !== 'list' || !ids || ids !== state.pendingIds) return;
        const visible = matches();
        if (ids.length < 2 || ids.length !== visible.length || ids.some((id, i) => id !== visible[i].sessionId)) {
          state.pendingIds = null;
          render();
          return;
        }
        const doneKey = state.query.trim() ? 'matchesDone' : state.partial ? 'listedDone' : 'restoreAllDone';
        state.busyAll = true;
        state.pendingIds = null;
        render();
        api.restoreAll(ids).then((res) => {
          if (state.disposed) return;
          state.busyAll = false;
          const r = res || {};
          if (r.error) throw new Error(r.error);
          const n = typeof r.restored === 'number' ? r.restored : 0;
          const failed = Array.isArray(r.failed) ? r.failed : [];
          setFeedback(failed.length
            ? t('restoreAllPartial').replace('{n}', String(n)).replace('{m}', String(failed.length))
            : t(doneKey).replace('{n}', String(n)));
          loadList();
        }).catch((e) => {
          if (state.disposed) return;
          state.busyAll = false;
          setFeedback(String((e && e.message) || e));
          render();
        });
      };

      const setFeedback = (text) => {
        state.feedback = text;
        if (state.feedbackTimer) clearTimeout(state.feedbackTimer);
        const clear = () => { state.feedback = null; if (!state.disposed) render(); };
        state.feedbackTimer = (timer && typeof timer.timeout === 'function')
          ? timer.timeout(clear, 4000)
          : setTimeout(clear, 4000);
        render();
      };

      const finishConfirm = (allowed) => {
        const resolve = state.confirm && state.confirm.resolve;
        state.confirm = null;
        render();
        if (resolve) resolve(allowed);
      };

      // ---- events ----
      const closePanel = () => {
        if (!state.open) return;
        state.open = false;
        state.pendingIds = null;
        state.previews.clear();
        state.query = field.value = '';
        render();
      };
      doc.addEventListener('dsh-airbag:open', closePanel);
      fab.addEventListener('click', () => {
        if (state.open) return closePanel();
        state.open = true;
        doc.dispatchEvent(new Event('dsh-unarchive:open'));
        state.tab = 'list';
        loadList();
      });
      modalMask.addEventListener('click', () => finishConfirm(false));
      const onKey = (e) => {
        if (!e || e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
        if (state.confirm) finishConfirm(false);
        else if (state.open && state.pendingIds) {
          state.pendingIds = null;
          render();
        } else if (state.open && state.tab === 'list' && state.query) {
          changeFilter('');
          field.focus();
        } else if (state.open) closePanel();
        else return;
        e.preventDefault();
      };
      doc.addEventListener('keydown', onKey);
      const onLocale = () => render();
      ctx.on('locale/change', onLocale);

      // ---- settings bootstrap ----
      api.getSettings().then((s) => {
        if (state.disposed || !s || typeof s !== 'object') return;
        state.settings = {
          confirmOnArchive: typeof s.confirmOnArchive === 'boolean' ? s.confirmOnArchive : state.settings.confirmOnArchive,
          showButton: typeof s.showButton === 'boolean' ? s.showButton : state.settings.showButton,
          previewEnabled: typeof s.previewEnabled === 'boolean' ? s.previewEnabled : state.settings.previewEnabled,
        };
        render();
      }).catch((e) => warn('settings load failed (using defaults)', e));

      // ---- archive guard: wrap workspaces.archiveSession (fail-open) ----
      // The workspaces service may not be provided yet when this entry applies
      // (the Loader mounts entries concurrently), so keep retrying until it
      // arrives. An unanswered confirmation expires without archiving.
      // NOTE: ctx.effect(cb) RUNS cb immediately and treats cb's RETURN value
      // as the dispose-time cleanup. The restore must be RETURNED from the
      // effect, never executed inline — an inline restore uninstalls the
      // wrapper the moment it is installed, so confirmation never appears.
      const MARK = '__dshUnarchiveGuard';
      const installGuard = () => {
        const workspaces = ctx.get('workspaces');
        if (!workspaces || typeof workspaces.archiveSession !== 'function') return false;
        if (workspaces[MARK]) return true; // already wrapped by this instance
        const original = workspaces.archiveSession;
        const next = async (sessionId, ...options) => {
          if (!state.settings.confirmOnArchive) return original.call(workspaces, sessionId, ...options);
          if (state.confirm) finishConfirm(false);
          const ask = () => new Promise((resolve) => {
            state.confirm = { sessionId, title: null, resolve };
            render();
            api.title(sessionId).then((res) => {
              const c = state.confirm;
              if (c && c.sessionId === sessionId && res && typeof res.title === 'string') {
                state.confirm = { ...c, title: res.title };
                render();
              }
            }).catch(() => { /* keep id suffix fallback */ });
          });
          const timeout = setTimeout(() => finishConfirm(false), 60000);
          const allowed = await ask().finally(() => clearTimeout(timeout));
          if (!allowed || state.disposed) return;
          return original.call(workspaces, sessionId, ...options);
        };
        try {
          workspaces[MARK] = { original, next };
          try {
            workspaces.archiveSession = next;
            if (workspaces.archiveSession !== next) throw new Error('assignment ignored');
          } catch {
            // Sealed/frozen service object: fall back to a configurable redefinition.
            Object.defineProperty(workspaces, 'archiveSession', { value: next, writable: true, configurable: true });
            if (workspaces.archiveSession !== next) throw new Error('redefinition ignored');
          }
        } catch {
          try { delete workspaces[MARK]; } catch { /* ignore */ }
          warn('archive guard unavailable: workspaces.archiveSession is not replaceable (confirmation disabled, archiving unchanged)');
          return true; // fail-open: never block archiving
        }
        // Restore the original method only when this plugin unloads.
        ctx.effect(() => () => {
          const rec = workspaces[MARK];
          if (rec && rec.next === next) {
            try { if (workspaces.archiveSession === next) workspaces.archiveSession = rec.original; } catch { /* best effort */ }
            delete workspaces[MARK];
          }
        });
        return true;
      };
      if (!installGuard()) {
        const iv = setInterval(() => { if (installGuard()) clearInterval(iv); }, 1000);
        ctx.effect(() => () => clearInterval(iv));
      }

      console.log('[dsh-unarchive] client ready');

      // ---- dispose ----
      return () => {
        state.disposed = true;
        state.confirm?.resolve(false);
        state.confirm = null;
        if (state.feedbackTimer) clearTimeout(state.feedbackTimer);
        doc.removeEventListener('keydown', onKey);
        ctx.off('locale/change', onLocale);
        doc.removeEventListener('DOMContentLoaded', attach);
        doc.removeEventListener('dsh-airbag:open', closePanel);
        if (attached) targets.forEach((node) => node.remove());
        styleTag.remove();
      };
    });
  },
};
		exports.name = plugin.name;
		exports.inject = plugin.inject;
		exports.apply = plugin.apply;
		return module.exports;
	}
});
