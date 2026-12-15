'use strict';
// The effort score. It only counts what anybody can do whatever their gear is; damage and healing are shown next to it.
const SCORE = (() => {
  const WEIGHT = { active: 40, ready: 35, alive: 15, boost: 10 };
  const ALIVE = 0, ACTIVE = 1, DONE = 2, FLASK = 3, FOOD = 4, OIL = 5, BOOST = 6, PLACE = 7, WHEN = 8, CAUSE = 9;
  const clamp = x => Math.max(0, Math.min(1, x));
  const median = a => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const sum = a => a.reduce((x, y) => x + y, 0);

  // Everything is compared with the middle raider of the same role in the same pulls.
  function rate(raid, picked) {
    const pulls = picked.filter(n => raid.pulls[n]), norm = {};
    const roles = {}; for (const p of raid.people) (roles[p.role] ||= []).push(p);
    for (const role in roles) {
      norm[role] = {};
      for (const n of pulls) {
        let who = roles[role].filter(p => p.pulls[n]);
        if (who.length < 2) who = raid.people.filter(p => p.pulls[n] && (role !== 'Healers') === (p.role !== 'Healers'));
        const rows = who.map(p => p.pulls[n]), dur = raid.pulls[n].dur;
        norm[role][n] = { active: median(rows.filter(r => r[ALIVE] >= 10).map(r => r[ACTIVE] / r[ALIVE])), alive: median(rows.map(r => r[ALIVE] / dur)), done: median(rows.map(r => r[DONE] / dur)) };
      }
    }
    return raid.people.map(p => {
      const mine = pulls.filter(n => p.pulls[n]), k = mine.length;
      if (!k) return null;
      const rows = mine.map(n => p.pulls[n]), time = sum(mine.map(n => raid.pulls[n].dur)), alive = sum(rows.map(r => r[ALIVE])), ref = norm[p.role];
      const share = i => { const known = rows.filter(r => r[i] >= 0); return known.length ? sum(known.map(r => r[i])) / known.length : null; };
      const over = (a, b) => b > 0 ? a / b : 1;
      const bare = p.gear.filter(x => x[0] === 'bare' || x[0] === 'empty').length;
      const v = {
        pulls: k, time, active: alive ? sum(rows.map(r => r[ACTIVE])) / alive : 0, alive: alive / time, done: sum(rows.map(r => r[DONE])) / time,
        flask: share(FLASK), food: share(FOOD), oil: share(OIL), enchants: p.need ? clamp(1 - bare / p.need) : null,
        boost: sum(rows.map(r => r[BOOST])), boosted: rows.filter(r => r[BOOST] > 0).length / k,
        first: rows.filter(r => r[PLACE] > 0 && r[PLACE] <= 3).length, deaths: rows.filter(r => r[PLACE] > 0).length,
      };
      v.activeRatio = over(sum(rows.map(r => r[ACTIVE])), sum(mine.map((n, i) => ref[n].active * rows[i][ALIVE])));
      v.aliveRatio = over(alive, sum(mine.map(n => ref[n].alive * raid.pulls[n].dur)));
      v.doneRatio = over(sum(rows.map(r => r[DONE])), sum(mine.map(n => ref[n].done * raid.pulls[n].dur)));
      const ready = [v.flask, v.food, v.oil, v.enchants].filter(x => x !== null);
      const part = {
        active: clamp((v.activeRatio - .6) / .5),        // as busy as the role: 80. A tenth busier: 100. A fifth less: 40.
        ready: ready.length ? sum(ready) / ready.length : null,
        alive: clamp((v.aliveRatio - .8) / .25),
        boost: clamp(v.boosted * 2),                      // a potion or stone in every other pull is full marks
      };
      const keys = Object.keys(WEIGHT).filter(x => part[x] !== null), w = sum(keys.map(x => WEIGHT[x]));
      for (const x in part) part[x] = part[x] === null ? null : Math.round(part[x] * 100);
      return { p, v, part, score: Math.round(sum(keys.map(x => part[x] * WEIGHT[x])) / w), series: mine.map(n => { const r = p.pulls[n]; return { n, r, active: r[ALIVE] ? r[ACTIVE] / r[ALIVE] : 0, ref: ref[n].active }; }) };
    }).filter(Boolean);
  }
  const grade = s => s >= 85 ? 'Full effort' : s >= 70 ? 'Solid' : s >= 55 ? 'Could do more' : 'Slacking';
  return { rate, grade, WEIGHT, ALIVE, ACTIVE, DONE, FLASK, FOOD, OIL, BOOST, PLACE, WHEN, CAUSE };
})();
if (typeof module !== 'undefined') module.exports = SCORE;
