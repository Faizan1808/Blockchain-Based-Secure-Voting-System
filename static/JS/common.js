/* Shared helpers: API calls, DOM helpers, and the page header. No inline scripts (CSP). */
(function () {
  'use strict';
  const $ = (sel, el) => (el || document).querySelector(sel);
  const short = (h) => (h ? h.slice(0, 10) + '…' + h.slice(-6) : '');

  async function api(path, opts) {
    opts = opts || {};
    const headers = { Accept: 'application/json' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (opts.admin) headers['X-Admin-Token'] = opts.admin;
    let res;
    try {
      res = await fetch('/api/' + path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers, body: opts.body && JSON.stringify(opts.body) });
    } catch (_) { throw new Error('Cannot reach the server. Is it running?'); }
    let data = {};
    try { data = await res.json(); } catch (_) { /* non-JSON error */ }
    if (!res.ok) { const e = new Error(data.error || 'Request failed (' + res.status + ')'); e.code = data.code; throw e; }
    return data;
  }

  /** Build an element safely (textContent only, never innerHTML, so chain data cannot inject markup). */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else el.setAttribute(k, v);
    }
    kids.flat().forEach((c) => { if (c != null) el.append(c.nodeType ? c : document.createTextNode(c)); });
    return el;
  }

  function msg(el, kind, text) { el.className = 'msg ' + kind; el.textContent = text; }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  function store(key, value) {
    try { if (value === undefined) return JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* storage blocked */ }
    return null;
  }
  function unstore(key) { try { localStorage.removeItem(key); } catch (_) { /* ignore */ } }

  function header(active) {
    const top = $('#top');
    const links = [
      ['/', 'Vote'],
      ['/verify', 'Audit'],
      ['/admin', 'Admin']
    ];
    top.append(h('div', { class: 'top-in' },
      h('div', { class: 'brand' }, 'ChainVote', h('small', { text: 'Blockchain voting demo · private chain' })),
      h('nav', { 'aria-label': 'Main' }, links.map(([href, label]) => {
        const a = h('a', { href, text: label });
        if (href === active) a.setAttribute('aria-current', 'page');
        return a;
      }))));
  }

  window.UI = { $, short, api, h, msg, clear, store, unstore, header };
})();