(function () {
  'use strict';
  const { $, h, api, msg, clear, header } = UI;
  header('/admin');
  let token = '';
  try { token = sessionStorage.getItem('chainvote.admin') || ''; } catch (_) { /* ignore */ }

  async function refresh() {
    const [info, v] = await Promise.all([api('info'), api('admin/voters', { admin: token })]);
    const stats = $('#stats'); clear(stats);
    [[info.status, 'status'], [info.eligible_voters, 'eligible voters'], [info.credentials_issued, 'credentials issued'],
     [info.votes_confirmed, 'votes in chain'], [info.pending, 'votes pending'], [info.blocks, 'blocks']]
      .forEach(([val, l]) => stats.append(h('div', { class: 'stat' }, h('b', { text: String(val) }), h('span', { text: l }))));
    const body = $('#voters'); clear(body);
    v.voters.forEach((x) => body.append(h('tr', {}, h('td', { class: 'mono', text: x.voter_id }), h('td', { text: x.issued ? 'issued' : 'not yet' }))));
    $('#closeBtn').disabled = info.status !== 'open';
  }

  async function unlock(t) {
    token = t;
    try {
      await refresh();
      try { sessionStorage.setItem('chainvote.admin', token); } catch (_) { /* ignore */ }
      $('#loginCard').hidden = true; $('#panel').hidden = false;
    } catch (e) { msg($('#loginMsg'), 'bad', e.message); }
  }

  $('#loginForm').addEventListener('submit', (ev) => { ev.preventDefault(); unlock($('#tok').value.trim()); });

  $('#addForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const out = $('#addMsg'), box = $('#codeBox');
    try {
      const r = await api('admin/voters', { admin: token, body: { voter_id: $('#newId').value.trim() } });
      box.hidden = false; clear(box);
      box.append('Give this to the voter now. It will not be shown again. ID: ', h('b', { text: r.voter_id }), '  Code: ', h('b', { class: 'mono', text: r.access_code }));
      msg(out, 'ok', 'Voter added.'); $('#newId').value = ''; await refresh();
    } catch (e) { box.hidden = true; msg(out, 'bad', e.message); }
  });

  $('#mineBtn').addEventListener('click', async () => {
    try { const r = await api('admin/mine', { admin: token, body: {} }); msg($('#ctlMsg'), 'ok', r.mined ? 'Mined block #' + r.block + '.' : 'Nothing to mine.'); await refresh(); }
    catch (e) { msg($('#ctlMsg'), 'bad', e.message); }
  });
  $('#closeBtn').addEventListener('click', async () => {
    if (!window.confirm('Close the election? No more votes will be accepted.')) return;
    try { const r = await api('admin/close', { admin: token, body: {} }); msg($('#ctlMsg'), 'ok', 'Election closed in block #' + r.block + '.'); await refresh(); }
    catch (e) { msg($('#ctlMsg'), 'bad', e.message); }
  });
  $('#newForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!window.confirm('Replace the current election and reset all credentials?')) return;
    try {
      await api('admin/election', { admin: token, body: { title: $('#eTitle').value, candidates: $('#eCands').value.split('\n') } });
      msg($('#newMsg'), 'ok', 'New election created.'); await refresh();
    } catch (e) { msg($('#newMsg'), 'bad', e.message); }
  });

  if (token) unlock(token);
})();