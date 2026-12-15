'use strict';
const $ = id => document.getElementById(id);
const STORE = 'https://dpaste.com/', NAME = 'Raid Effort for WoW Forever';
let worker, docs = [], raw = [], current = null, links = {}, started = 0, from = .08, source = 'log';

/* ---------- reading the raid ---------- */
function show(id) { for (const x of ['home', 'view']) $(x).hidden = x !== id; }
function busy(text, p) {
  $('drop').hidden = text != null; $('busy').hidden = text == null;
  if (text != null) { $('what').textContent = text; $('fill').style.width = p * 100 + '%'; $('error').hidden = true; $('choose').hidden = true; }
}
function fail(text) { busy(null); $('error').textContent = text; $('error').hidden = false; show('home'); }

function getWorker() {
  if (worker) return worker;
  worker = new Worker('worker.js?v=266e4c2d');
  worker.onerror = () => { worker = null; fail('The app could not start. Check your connection and reload the page.'); };
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'ready' && started) busy(`Reading the ${source}`, from);
    if (m.type === 'progress') busy(`Reading the ${source}`, from + m.p / 100 * (.8 - from));
    if (m.type === 'stage') busy(`Comparing the raiders of ${m.zone}` + (m.of > 1 ? ` (${m.n} of ${m.of})` : ''), .8 + .18 * (m.n - .5) / m.of);
    if (m.type === 'error') { started = 0; if (m.text.startsWith('The app')) worker = null; fail(m.text); }
    if (m.type === 'done') finished(m.docs);
  };
  return worker;
}
function start(file) {
  if (!file || started) return;
  started = 1; links = {}; from = .08; source = 'log';
  busy('Starting up. The first time takes a little longer.', .03);
  getWorker().postMessage({ log: file });
}
function askSignIn(code) {
  message('Sign in to Warcraft Logs', 'Warcraft Logs only gives reports to people who are signed in. You sign in on their own site, press Authorize, and come straight back here. A free account is enough, and this app never sees your password.',
    null, () => WCL.signIn(code).catch(() => message('Sign in to Warcraft Logs', 'The sign-in page could not be opened. Reload this page and try again.')), 'Sign in');
}
async function startReport(code) {
  if (started) return;
  if (!WCL.token()) return askSignIn(code);
  started = 1; links = {}; from = .45; source = 'report';
  getWorker();                                    // starts up while the report loads
  busy('Loading the report from Warcraft Logs', .03);
  try {
    const file = await REPORT.load(code, p => busy('Loading the report from Warcraft Logs', .03 + p * .42));
    if (started) getWorker().postMessage({ log: file });
  } catch (e) { started = 0; fail(e.message); if (!WCL.token()) askSignIn(code); }
  $('signout').hidden = !WCL.token();
}
function finished(texts) {
  started = 0; busy(null);
  raw = texts; docs = texts.map(t => check(JSON.parse(t)));
  if (!docs.length) return fail(source === 'report' ? 'No raid or dungeon with boss fights was found in this report.' : 'No boss fight was found in this log. Choose the log from the raid itself; the biggest file is usually the right one.');
  if (docs.length === 1) return open(0);
  $('choose').replaceChildren('This log has more than one raid. Which one do you want to see?', ...docs.map((d, n) => {
    const b = document.createElement('button'); b.textContent = d.title + ', ' + d.when; b.onclick = () => open(n); return b;
  }));
  $('choose').hidden = false;
}
function open(n) { current = n; show('view'); render(docs[n]); $('share').hidden = false; $('back').textContent = docs.length > 1 ? 'Back' : 'New raid'; }

/* ---------- the raid ---------- */
// A shared raid comes from the internet: accept only the exact shape, and show every value as plain text.
const COLOR = { Druid: '#ff7d0a', Hunter: '#abd473', Mage: '#69ccf0', Paladin: '#f58cba', Priest: '#ffffff', Rogue: '#fff569', Shaman: '#4f9bff', Warlock: '#a79be0', Warrior: '#c79c6e' };
const ROLES = { Tanks: 'tank', Healers: 'healer', Melee: 'melee', Ranged: 'ranged' };
const num = x => Number.isFinite(+x) ? Math.max(-1, Math.min(1e12, +x)) : 0, str = (x, n = 120) => String(x ?? '').slice(0, n);
function check(d) {
  if (!d || d.app !== 'RaidEffort' || !Array.isArray(d.pulls) || !Array.isArray(d.people)) throw new Error(d && d.app === 'RaidSheets' ? 'It belongs to Raid Sheets' : 'not a raid');
  if (d.version > 1) throw new Error('made with a newer version, reload the page');
  const pulls = d.pulls.slice(0, 300).map(([name, n, kill, dur, at]) => ({ name: str(name, 60), n: str(n, 4), kill: !!kill, dur: Math.max(1, num(dur)), at: str(at, 5) }));
  return {
    title: str(d.title, 80), when: str(d.when, 40), report: !!d.report, pulls,
    people: d.people.slice(0, 60).map(p => ({
      name: str(p.name, 40), cls: COLOR[p.cls] ? p.cls : '', role: ROLES[p.role] ? p.role : 'Ranged', level: num(p.level), need: num(p.need),
      gear: p.gear.slice(0, 40).map(g => g.slice(0, 3).map(x => str(x))), did: [0, 1, 2, 3].map(i => num(p.did[i])), trash: p.trash === null ? null : num(p.trash),
      top: p.top.slice(0, 6).map(([n, s]) => [str(n, 60), num(s)]),
      pulls: pulls.map((_, i) => Array.isArray(p.pulls[i]) ? [...p.pulls[i].slice(0, 9).map(num), str(p.pulls[i][9])] : 0),
    })),
  };
}
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
const pct = x => Math.round(x * 100) + '%', whole = x => Math.round(x).toLocaleString('en-US'), clock = s => Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
const tone = s => s >= 85 ? 'var(--good)' : s >= 70 ? '#b9c4b4' : s >= 55 ? 'var(--warn)' : 'var(--bad)';
const signed = r => { const n = Math.round((r - 1) * 100); return (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n) + '%'; };

let raid, all = [], role = '', boss = '', sort = ['score', -1], chosen = null, page = 'ranking';

function render(d) {
  raid = d; role = boss = ''; sort = ['score', -1]; chosen = null; page = 'ranking';
  const kills = new Set(d.pulls.filter(p => p.kill).map(p => p.name)), names = [...new Set(d.pulls.map(p => p.name))];
  $('title').textContent = d.title; document.title = d.title + ' ' + d.when;
  $('sub').textContent = `${d.when}, ${kills.size} of ${names.length} bosses killed in ${d.pulls.length} pulls`;
  $('boss').replaceChildren(new Option('Whole night', ''), ...names.map(n => new Option(`${n} (${d.pulls.filter(p => p.name === n).length})`, n)));
  $('roles').replaceChildren(...['', ...Object.keys(ROLES).filter(r => d.people.some(p => p.role === r))].map(r => {
    const b = el('button', '', r || 'All'); b.setAttribute('aria-pressed', !r); b.onclick = () => { role = r; for (const x of $('roles').children) x.setAttribute('aria-pressed', x === b); draw(); }; return b;
  }));
  compute();
}
function compute() {
  const picked = raid.pulls.map((p, i) => i).filter(i => !boss || raid.pulls[i].name === boss);
  all = SCORE.rate(raid, picked);
  for (const x of all) x.notes = notes(x);
  draw();
}

// What stands out about a raider, the most telling first.
function notes(x) {
  const { p, v, part } = x, bad = [], good = [], k = v.pulls, peers = all.filter(o => o.p.role === p.role);
  const typical = peers.length > 1 ? `typical ${ROLES[p.role]}` : 'typical raider', heals = p.role === 'Healers', amount = heals ? 'healing' : 'damage';
  const times = n => `${n} of ${k} pull${k === 1 ? '' : 's'}`;
  const miss = (s, what) => { if (s !== null && 1 - s >= .15) { const n = Math.round((1 - s) * k); bad.push([(1 - s) * 35 / 4, s < .01 ? `Never had ${what}` : `Often no ${what}`, `No ${what} in ${times(n)}`]); } };
  miss(v.flask, 'flask or elixir'); miss(v.food, 'food'); miss(v.oil, 'weapon oil');
  const bare = p.gear.filter(g => g[0] === 'bare'), empty = p.gear.filter(g => g[0] === 'empty');
  if (bare.length) (bare.length > 1 || p.need < 4 ? bad : []).push([bare.length / Math.max(p.need, 1) * 35 / 4 + .1, `${bare.length} missing enchants`, `${bare.length} of ${p.need} items have no enchant`]);
  if (empty.length) bad.push([3, 'Empty gear slot', 'Empty slot: ' + empty.map(g => g[1].toLowerCase()).join(', ')]);
  const usual = v.activeRatio ? v.active / v.activeRatio : 0;
  if (part.active < 70) bad.push([(80 - part.active) * .4, part.active < 50 ? 'Low activity' : 'A bit idle', `Active ${pct(v.active)} of the time, a ${typical} ${pct(usual)}`]);
  if (part.active >= 92) good.push([(part.active - 80) * .4, 'Very active', `Active ${pct(v.active)} of the time, a ${typical} ${pct(usual)}`]);
  if (p.role !== 'Tanks' && v.first >= 3 && v.first / k >= .2) bad.push([v.first / k * 18, 'Dies early', `One of the first three to die in ${times(v.first)}`]);
  if (p.role !== 'Tanks' && k >= 5 && v.first <= k * .05) good.push([4, 'Stays alive', v.first ? `Died early only once in ${k} pulls` : 'Never one of the first three to die']);
  const boosted = Math.round(v.boosted * k);
  if (part.boost < 50) bad.push([(100 - part.boost) * .1 - 1, boosted ? 'Few potions' : 'No potions', boosted ? `Used a potion or stone in only ${times(boosted)}` : 'Never used a potion or stone']);
  if (v.boosted >= .8) good.push([3, 'Uses potions', `Used a potion or stone in ${times(boosted)}`]);
  if (v.doneRatio < .8) bad.push([(1 - v.doneRatio) * 25, `Low ${amount}`, `${pct(1 - v.doneRatio)} less ${amount} than a ${typical}`]);
  if (v.doneRatio >= 1.08) good.push([(v.doneRatio - 1) * 40 + 2, `High ${amount}`, `${pct(v.doneRatio - 1)} more ${amount} than a ${typical}`]);
  if (part.ready >= 95) good.push([5, 'Always prepared', 'Came prepared: flask, food, oil and enchants']);
  ['interrupts', 'dispels', 'bombs thrown', 'resurrections'].forEach((n, i) => {
    const top = Math.max(...raid.people.map(o => o.did[i]));
    if (p.did[i] >= 5 && p.did[i] === top) good.push([4.5, `Most ${n}`, `Most ${n} in the raid: ${top}`]);
  });
  const by = (a, b) => b[0] - a[0];
  return { bad: bad.sort(by), good: good.sort(by) };
}
function gist(x) {
  const b = x.notes.bad.filter(n => n[0] >= 3).slice(0, 3);
  const t = (b.length ? b : x.notes.good.slice(0, 2)).map(n => n[1]).join(', ');
  return t ? t[0] + t.slice(1).replace(/, ([A-Z])/g, (_, c) => ', ' + c.toLowerCase()) : '';
}

const COLS = [
  ['score', 'Effort', x => x.score, 'score l', 'The score, 0 to 100'],
  ['active', 'Active', x => x.part.active, 'x', 'Time spent casting or using abilities while alive'],
  ['ready', 'Prepared', x => x.part.ready ?? -1, 'x', 'Flask or elixir, food, weapon oil and enchants'],
  ['alive', 'Alive', x => x.v.alive, 'x', 'Time alive during boss pulls'],
  ['boost', 'Potions', x => x.v.boosted, 'x', 'Pulls in which a potion, rune or stone was used'],
  ['done', 'DPS / HPS', x => x.v.doneRatio, 'x', 'Not part of the score. The percentage compares with the same role.'],
];
const value = {
  active: x => [pct(x.v.active), x.part.active < 50], ready: x => x.part.ready === null ? ['?', false] : [x.part.ready + '%', x.part.ready < 70],
  alive: x => [pct(x.v.alive), x.part.alive < 40], boost: x => [pct(x.v.boosted), x.part.boost < 50],
};
function listed() {
  const get = COLS.find(c => c[0] === sort[0])[2];
  return all.filter(x => !role || x.p.role === role).sort((a, b) => (get(a) - get(b)) * sort[1] || b.score - a.score);
}
function draw() {
  $('ranking').hidden = page !== 'ranking'; $('fix').hidden = page !== 'fix';
  $('pranking').setAttribute('aria-pressed', page === 'ranking'); $('pfix').setAttribute('aria-pressed', page === 'fix');
  const list = listed();
  $('heads').replaceChildren(el('th'), Object.assign(el('th', 'l'), { scope: 'col' }), ...COLS.map(([id, label, , cls, hint]) => {
    const b = el('button', '', label), th = el('th', cls, b); th.scope = 'col'; th.title = hint;
    if (sort[0] === id) th.setAttribute('aria-sort', sort[1] < 0 ? 'descending' : 'ascending');
    b.onclick = () => { sort = [id, sort[0] === id ? -sort[1] : -1]; draw(); $('heads').querySelector('[aria-sort] button').focus(); };
    return th;
  }), el('th', 'why l'));
  $('rows').replaceChildren(...list.map((x, i) => {
    const name = el('button', '', x.p.name); name.style.color = COLOR[x.p.cls] || '';
    const meter = el('div', 'meter', el('b', '', String(x.score)), el('i')); meter.style.setProperty('--w', x.score + '%'); meter.style.setProperty('--c', tone(x.score)); meter.title = SCORE.grade(x.score);
    const tr = el('tr', x.p === chosen ? 'on' : '', el('td', 'n', String(i + 1)), el('td', 'who l', name, el('small', '', ROLES[x.p.role])), el('td', 'score', meter),
      ...['active', 'ready', 'alive', 'boost'].map(c => { const [t, low] = value[c](x); return el('td', 'x' + (low ? ' low' : ''), t); }),
      el('td', 'x', whole(x.v.done), el('small', 'd' + (x.v.doneRatio < .8 ? ' low' : ''), signed(x.v.doneRatio))), el('td', 'why', gist(x)));
    tr.onclick = () => choose(x.p === chosen ? null : x.p);
    return tr;
  }));
  if (page === 'fix') fixes(list);
  panel();
}
function choose(p) { chosen = p; $('panel').scrollTop = 0; draw(); if (p) [...$('rows').children].find(r => r.classList.contains('on'))?.scrollIntoView({ block: 'nearest' }); }

/* ---------- one raider ---------- */
function panel() {
  const x = page === 'ranking' && chosen && all.find(o => o.p === chosen), box = $('panel');
  box.hidden = !x; $('view').classList.toggle('side', !!x); $('tip').hidden = true;
  if (!x) return;
  const { p, v } = x, name = el('h2', '', p.name); name.style.color = COLOR[p.cls] || '';
  const close = el('button', '', 'Close'); close.onclick = () => choose(null);
  const big = el('p', 'big', el('b', '', String(x.score)), el('span', '', SCORE.grade(x.score))); big.style.setProperty('--c', tone(x.score));
  const facts = rows => { const d = el('dl', 'facts'); for (const [a, b, low] of rows) d.append(el('dt', '', a), el('dd', low ? 'low' : '', b)); return d; };
  const share = s => s === null ? "can't tell" : pct(s) + ' of pulls';
  const bare = p.gear.filter(g => g[0] === 'bare'), other = { weak: 'Weak enchant', wrong: 'Wrong item', empty: 'Empty slot' };
  const did = ['Interrupts', 'Dispels', 'Bombs thrown', 'Resurrections'].map((n, i) => [n, whole(p.did[i])]).filter((_, i) => p.did[i] > 0);
  if (p.trash !== null) {
    const t = raid.people.filter(o => o.role === p.role && o.trash !== null).map(o => o.trash).sort((a, b) => a - b), m = t.length > 1 ? (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2 : 0;
    if (m > 0) did.push([p.role === 'Healers' ? 'Healing on trash, against the role' : 'Damage on trash, against the role', signed(p.trash / m), p.trash / m < .7]);
  }
  const abil = el('div', 'abil'), most = p.top[0] ? p.top[0][1] : 1;
  for (const [n, s] of p.top) { const i = el('i'); i.style.setProperty('--w', Math.max(1, s / most * 100) + '%'); abil.append(Object.assign(el('span', '', n), { title: n }), el('div', '', i), el('em', '', pct(s))); }
  box.replaceChildren(
    el('header', '', el('div', '', name, el('p', '', [p.cls && `${p.cls}, ${ROLES[p.role]}`, p.level ? `item level ${p.level}` : ''].filter(Boolean).join(', '))), el('span', 'gap'), close), big,
    el('ul', 'notes', ...x.notes.bad.map(n => el('li', 'no', n[2])), ...x.notes.good.map(n => el('li', 'yes', n[2]))),
    el('h3', '', 'Active time per pull'), ...chart(x),
    el('h3', '', 'Prepared'), facts([['Flask or elixir', share(v.flask), v.flask !== null && v.flask < .7], ['Food', share(v.food), v.food < .7], ['Weapon oil, stone or poison', share(v.oil), v.oil !== null && v.oil < .7],
      ...(bare.length ? [['No enchant', bare.map(g => g[1]).join(', '), true]] : [['Enchants', 'complete']]), ...p.gear.filter(g => other[g[0]]).map(g => [`${other[g[0]]}, ${g[1].toLowerCase()}`, g[2] || ''])]),
    ...(did.length ? [el('h3', '', boss ? 'Also did, whole night' : 'Also did'), facts(did)] : []),
    ...(p.top.length ? [el('h3', '', p.role === 'Healers' ? 'Healing on bosses' : 'Damage on bosses'), abil] : []));
}
function chart(x) {
  const plot = el('div', 'plot'), axis = el('div', 'axis'), rows = new Map(x.series.map(s => [s.n, s])), unit = x.p.role === 'Healers' ? 'HPS' : 'DPS';
  let group, label, last = null;
  raid.pulls.forEach((f, n) => {
    if (boss && f.name !== boss) return;
    if (f.name !== last) { group = el('div'); label = el('span'); label.title = f.name; plot.append(group); axis.append(label); last = f.name; }
    const s = rows.get(n), c = el('div', 'col'), head = `${f.name} #${f.n}, ${f.kill ? 'kill' : 'wipe'} after ${clock(f.dur)}`;
    let lines = ['Not in this pull'];
    if (s) {
      const r = s.r;
      c.style.setProperty('--h', Math.max(1, s.active * 100) + '%'); c.style.setProperty('--r', s.ref * 100 + '%');
      if (s.active < s.ref * .8) c.classList.add('weak');
      lines = [`Active ${pct(s.active)}, typical ${pct(s.ref)}`, `${whole(r[SCORE.DONE] / f.dur)} ${unit}`];
      if (r[SCORE.PLACE]) lines.push(`Died at ${clock(r[SCORE.WHEN])}, number ${r[SCORE.PLACE]} to die` + (r[SCORE.CAUSE] ? `: ${r[SCORE.CAUSE]}` : ''));
    } else c.classList.add('out');
    c.tabIndex = 0; c.setAttribute('role', 'img'); c.setAttribute('aria-label', [head, ...lines].join('. '));
    const on = () => {
      $('tip').replaceChildren(el('b', '', head), ...lines.map(l => el('span', '', l))); $('tip').hidden = false;
      const a = c.getBoundingClientRect(), t = $('tip').getBoundingClientRect();
      $('tip').style.left = Math.max(8, Math.min(innerWidth - t.width - 8, a.left + a.width / 2 - t.width / 2)) + 'px';
      $('tip').style.top = (a.top - t.height - 10 > 8 ? a.top - t.height - 10 : a.bottom + 10) + 'px';
    };
    c.onpointerenter = c.onfocus = on; c.onpointerleave = c.onblur = () => { $('tip').hidden = true; };
    group.append(c); group.style.flexGrow = label.style.flexGrow = group.children.length;
    label.textContent = f.name;
  });
  const few = raid.pulls.filter(f => !boss || f.name === boss).length / 5;
  for (const l of axis.children) if (+l.style.flexGrow < few) l.textContent = '\u00a0';
  return [plot, axis, el('p', 'key', el('span', '', el('i'), x.p.name), plot.querySelector('.weak') && el('span', '', el('i', 'red'), 'Well below'), el('span', '', el('i', 'line'), 'Typical ' + ROLES[x.p.role]))];
}

/* ---------- what to fix ---------- */
let fixtext = '';
function fixes(list) {
  const of = (s, k) => s < .01 ? 'never' : `missing in ${Math.round((1 - s) * k)} of ${k} pulls`;
  const buff = key => list.filter(x => x.v[key] !== null && 1 - x.v[key] >= .15).sort((a, b) => a.v[key] - b.v[key]).map(x => [x.p, of(x.v[key], x.v.pulls)]);
  const gear = kinds => list.map(x => [x.p, x.p.gear.filter(g => kinds.includes(g[0]))]).filter(g => g[1].length).sort((a, b) => b[1].length - a[1].length);
  const groups = [
    ['Missing enchants', gear(['bare']).map(([p, g]) => [p, g.map(i => i[1]).join(', ')])],
    ['No flask or elixir', buff('flask')], ['No food', buff('food')], ['No weapon oil', buff('oil')],
    ['Hardly any potions', list.filter(x => x.part.boost < 50).sort((a, b) => a.v.boosted - b.v.boosted).map(x => [x.p, x.v.boosted ? `used in ${Math.round(x.v.boosted * x.v.pulls)} of ${x.v.pulls} pulls` : 'never'])],
    ['Wrong or empty slots', gear(['wrong', 'empty']).map(([p, g]) => [p, g.map(i => i[2] ? `${i[2]} (${i[1]})` : `${i[1]} empty`).join(', ')])],
  ].filter(g => g[1].length);
  fixtext = `**${raid.title}, ${raid.when}${boss ? ', ' + boss : ''}**\n` + groups.map(([t, r]) => `\n**${t}**\n` + r.map(([p, what]) => `${p.name}: ${what}`).join('\n')).join('\n');
  const b = el('button', '', 'Copy for Discord'); b.onclick = () => copy(fixtext, b);
  $('fix').replaceChildren(...(groups.length ? [el('div', 'tools', b)] : [el('p', '', 'Nothing to fix here.')]), ...groups.map(([t, r]) => {
    const d = el('dl'); for (const [p, what] of r) { const n = el('dt', '', p.name); n.style.color = COLOR[p.cls] || ''; d.append(n, el('dd', '', what)); }
    return el('section', '', el('h2', '', t), d);
  }));
}

/* ---------- links ---------- */
function message(title, text, link, ask, yes) {
  $('dtitle').textContent = title; $('dtext').textContent = text;
  $('drow').hidden = !link; $('dlink').value = link || ''; $('dcopy').textContent = 'Copy';
  $('dok').hidden = !ask; $('dok').onclick = ask || null; $('dok').textContent = yes || 'Create link'; $('dclose').textContent = ask ? 'Cancel' : 'Close';
  if (!$('dialog').open) $('dialog').showModal();
}
async function copy(text, button) {
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Press Ctrl+C'; }
}
const DONE = 'Anyone with this link can open this, without an account. It works for one year.';
function share() {
  if (links[current]) return message('Your link', DONE, links[current]);
  message('Share this raid?', 'Anyone with the link can see every raider\'s name, score and numbers. It is stored on dpaste.com for one year and you can\'t delete it earlier. Your combat log is not uploaded.', null, upload);
}
async function upload() {
  const n = current;
  message('Creating the link', 'This takes a few seconds.');
  try {
    if (new Blob([raw[n]]).size > 1000000) throw new Error('This raid is too big to share this way.');
    const r = await fetch(STORE + 'api/v2/', { method: 'POST', body: new URLSearchParams({ content: raw[n], syntax: 'json', title: docs[n].title + ' ' + docs[n].when, expiry_days: 365 }) });
    if (r.status === 429) throw new Error('Too many links were made in a short time. Wait a minute and try again.');
    const id = ((await r.text()).trim().match(/^https:\/\/dpaste\.com\/([A-Za-z0-9]+)$/) || [])[1];
    if (!r.ok || !id) throw new Error('dpaste.com did not accept the raid (' + r.status + '). Try again later.');
    links[n] = location.origin + location.pathname + '#' + id;
    message('Your link is ready', DONE, links[n]);
  } catch (e) {
    message('No link was made', e instanceof TypeError ? 'dpaste.com could not be reached. Check your connection and try again.' : e.message);
  }
}
// '#ABC123' is a shared raid. '#report=...' comes back from the Warcraft Logs sign-in.
function parse(text) {
  const t = text.trim(), h = t.includes('#') ? t.slice(t.indexOf('#') + 1) : t;
  return /^[A-Za-z0-9]{6,16}$/.test(h) ? { hash: h, url: `${STORE}${h}.txt` } : null;
}
async function route() {
  const back = location.hash.match(/^#(report|signin)=([\w%]+)$/);
  if (back) {
    history.replaceState(null, '', location.pathname);
    if (back[1] === 'signin') return fail('Warcraft Logs did not give access. You can try again, or use a log file instead.');
    const report = REPORT.parse('https://forever.warcraftlogs.com/reports/' + decodeURIComponent(back[2]));
    show('home'); if (report) return startReport(report.code);
  }
  const x = parse(location.hash);
  if (!x) { show('home'); document.title = NAME; return; }
  show('home'); busy('Opening the shared raid', .5);
  try {
    const r = await fetch(x.url);
    if (!r.ok) throw new Error(r.status === 404 ? 'This link does not exist or has expired.' : 'The raid could not be loaded (' + r.status + '). Try again later.');
    const text = await r.text();
    let d; try { d = check(JSON.parse(text)); } catch (e) { throw new Error('This link is not a Raid Effort link. (' + e.message + ')'); }
    busy(null); $('share').hidden = true; $('back').textContent = 'New raid'; current = null; show('view'); render(d);
  } catch (e) { fail(e instanceof TypeError ? 'The raid could not be loaded. Check your connection and try again.' : e.message); }
}

/* ---------- controls ---------- */
$('pick').onclick = () => { getWorker(); $('file').click(); };
$('file').onchange = e => { start(e.target.files[0]); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); if ($('view').hidden) start(e.dataTransfer.files[0]); });
$('help').onclick = e => { const on = $('where').hidden; $('where').hidden = !on; e.target.setAttribute('aria-expanded', on); };
$('copypath').onclick = e => copy($('path').textContent, e.target);
$('openform').onsubmit = e => {
  e.preventDefault(); const text = $('link').value, report = REPORT.parse(text), x = parse(text);
  if (report) { if (location.hash) history.replaceState(null, '', location.pathname); return startReport(report.code); }
  if (!text.trim()) return $('link').focus();
  if (!x) return fail('That is not a link to a Warcraft Logs report or to a shared raid. Copy the whole address and try again.');
  if (location.hash.slice(1) === x.hash) route(); else location.hash = x.hash;
};
$('back').onclick = () => { if (location.hash) location.hash = ''; else { show('home'); document.title = NAME; $('choose').hidden = docs.length < 2; } };
$('share').onclick = share;
$('dcopy').onclick = e => { $('dlink').select(); copy($('dlink').value, e.target); };
$('dclose').onclick = () => $('dialog').close();
$('how').onclick = () => $('howto').showModal(); $('hclose').onclick = () => $('howto').close();
$('boss').onchange = e => { boss = e.target.value; compute(); };
$('pranking').onclick = () => { page = 'ranking'; draw(); }; $('pfix').onclick = () => { page = 'fix'; draw(); };
addEventListener('keydown', e => {
  if ($('panel').hidden || document.querySelector('dialog[open]') || /^(SELECT|INPUT)$/.test(e.target.tagName)) return;
  if (e.key === 'Escape') return choose(null);
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return;
  const list = listed(), next = list[list.findIndex(x => x.p === chosen) + step];
  e.preventDefault(); if (next) choose(next.p);
});
addEventListener('hashchange', route);
$('signout').onclick = () => { WCL.signOut(); $('signout').hidden = true; };
$('signout').hidden = !WCL.token();
WCL.returned().then(code => { $('signout').hidden = !WCL.token(); if (code) startReport(code); else route(); }, e => fail(e.message));
