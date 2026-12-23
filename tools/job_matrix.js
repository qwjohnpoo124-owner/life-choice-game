// 全職業試跑：66 種職業 × 各種條件，找出當不到、薪水不合理、人生太富或太窮的職業。
// 用法：node tools/job_matrix.js [每種情況的局數，預設 20]
//  一、薪水組合：地區 × 年資 × 技能 × 升遷 × 能力，全部算一遍
//  二、完整人生：直接讓玩家做這份工作，省錢／亂花 × 完整／快速
//  加上 dist：node tools/job_matrix.js 100 dist → 普通玩家的年薪分布，對照主計總處 114 年統計
//  三、立志當某職業：從小照條件努力，看幾成的人當得到（天賦類工作另外指定天賦）
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { fork } = require('child_process');

const root = path.join(__dirname, '..');
const ctx = { window: {}, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
ctx.window.localStorage = ctx.localStorage;
vm.createContext(ctx);
['js/rng.js', 'js/data/base.js', 'js/data/jobs.js', 'js/data/pay.js', 'js/data/cards.js', 'js/data/events.js', 'js/data/money.js', 'js/data/map.js', 'js/conditions.js', 'js/pension.js', 'js/game.js', 'js/money.js', 'js/events.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
});
const LG = ctx.window.LG;
const G = LG.game, D = LG.data, M = LG.money, C = LG.cond;
const N = +process.argv[2] || 20;
const DIST = process.argv.includes('dist');

// ───── 一、薪水組合 ─────
function payMatrix(job) {
  const rows = [];
  const problems = [];
  const calc = (region, exp, skill, bonus, stat) => {
    const st = G.newGame({ name: '測', gender: 'f', seed: 'PAY' + job.id, quick: false });
    G.beginLife(st);
    const i = st.schedule.findIndex((x) => x.age >= 45);
    st.region = region;
    st.edu = { level: 5, history: ['國小', '國中', '高職', '大學'].concat(skill ? ['研究所'] : []) };
    Object.keys(st.stats).forEach((k) => (st.stats[k] = stat));
    if (skill) { st.lang = 80; ['cert_b', 'cert_tech', 'ai_skill', 'intern'].forEach((f) => (st.flags[f] = true)); }
    Object.assign(st, { status: 'work', job: job.id, jobStart: 45 - exp, jobYears: { [job.id]: exp }, jobsHad: [job.id], salaryBonus: bonus, round: i, money: 0 });
    G.startRound(st);
    return { pay: st.rd.payCalc && st.rd.payCalc.pay / 10000, year: st.lastSalary * 12, job: st.job };
  };
  D.regions.forEach((r) => [0, 10, 30].forEach((e) => [0, 1].forEach((s) => [0, 0.6].forEach((b) => [30, 90].forEach((stat) => {
    const x = calc(r.id, e, s, b, stat);
    if (x.pay == null) { if (!job.retireAt) problems.push('沒有算出薪水'); return; }
    if (!Number.isFinite(x.pay) || !Number.isFinite(x.year)) problems.push('薪水不是數字');
    if (!Array.isArray(job.salary) && x.pay < 2.949) problems.push('低於基本工資 ' + x.pay);
    rows.push({ k: [r.id, e, s, b, stat], pay: x.pay, year: x.year });
  })))));
  const at = (...k) => (rows.find((r) => r.k.join() === k.join()) || {}).pay;
  rows.forEach((r) => {
    const [g, e, s, b, t] = r.k;
    const up = [[g, 10, s, b, t], [g, 30, s, b, t], [g, e, 1, b, t], [g, e, s, 0.6, t], [g, e, s, b, 90]];
    up.forEach((k, idx) => { if ((idx === 0 && e > 10) || k.join() === r.k.join()) return; const v = at(...k); if (v != null && v < r.pay - 0.001) problems.push(`條件變好薪水卻變少：${r.k} → ${k}`); });
  });
  const p = rows.map((r) => r.pay);
  return { combos: rows.length, min: Math.min(...p), max: Math.max(...p), maxYear: Math.max(...rows.map((r) => r.year)), problems: [...new Set(problems)].slice(0, 3) };
}

// ───── 二、三：玩一整場人生 ─────
function wants(job) {
  const w = { stats: {}, flags: new Set(), edu: null, lang: 0, money: 0, talent: null, hist: null };
  const walk = (list, inAny) => list.forEach((c) => {
    if (c.any) return walk(c.any, true);
    if (c.s) w.stats[c.s] = Math.max(w.stats[c.s] || 0, c.min);
    if (c.flag) w.flags.add(c.flag);
    if (c.edu) w.edu = c.edu;
    if (c.hist) w.hist = c.hist;
    if (c.lang) w.lang = c.lang;
    if (c.money) w.money = c.money;
    if (c.talent && !inAny) w.talent = c.talent;
  });
  walk(job.req);
  if (w.flags.has('license_pro')) w.flags.add('license_motor');
  if (w.flags.has('major_med')) { w.flags.add('stream_3'); w.stats.study = 95; w.med = true; }
  if (w.flags.has('cert_tour')) w.lang = Math.max(w.lang, 50);
  return w;
}
const ACT = { study: ['homework', 'reading', 'learn'], health: ['exercise', 'rest'], social: ['friends', 'family'], literacy: ['reading', 'learn'], finance: ['money', 'learn'], happy: ['play', 'friends'] };

function play(job, seed, mode, quick) {
  const avg = mode === 'avg'; // 普通人：先努力當上這份工作，之後隨意選
  const goal = mode === 'goal' || avg;
  const saver = mode !== 'spend';
  const w = wants(job);
  let s = Math.abs([...seed].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 2147483648;
  const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const st = G.newGame({ name: '測試', gender: r() < 0.5 ? 'm' : 'f', seed, quick });
  if (goal && w.talent) st.talent = w.talent;
  G.beginLife(st);
  const out = { got: null, years: 0, income: 0, wage: [], lack: null, stress: 0, minMoney: 0 };
  let guard = 0;
  const optScore = (o, card) => {
    const e = o.effects || {};
    let v = 0;
    if (goal && !out.got) {
      [o].concat(o.chance ? [o.chance.ok || {}] : []).forEach((b) => [b.flag].concat(b.flags || [], (o.set && o.set.flags) || []).forEach((f) => { if (w.flags.has(f)) v += 100; }));
      if (o.unflag && w.flags.has(o.unflag)) v -= 100;
      Object.keys(w.stats).forEach((k) => { if (st.stats[k] < w.stats[k] + 5) v += (e[k] || 0) * 3; });
      if (w.lang > st.lang) v += (e.lang || 0) * 3;
      if (w.money) v += (e.money || 0) / 50000;
      const t = o.set && o.set.track;
      if (card.id === 'g_huikao') {
        const want = w.hist || (w.edu === '高職' || (w.flags.has('cert_tech') && !w.edu) || w.flags.has('cert_tech') && w.edu !== '大學' ? '高職' : '高中');
        v += t === want ? 200 : 0;
      }
      const lv = { 國中: 1, 高中: 2, 高職: 2, 五專: 3, 科大: 4, 大學: 4, 研究所: 5, 博士: 6 }[w.edu] || 1;
      if (card.id === 'g_college' && lv >= 3 && (t === 'univ' || t === 'tech')) v += 60;
      // 學歷夠了就去工作，不用一直往上讀
      if (o.set && o.set.status === 'seeking') v += (card.id === 'g_college' && lv <= 2) || (card.id === 'g_wuzhuan' && lv <= 3) || (card.id === 'g_graduate' && lv <= 4) ? 90 : 0;
      if (card.id === 'g_graduate' && lv >= 5 && t === 'grad') v += 100;
      if (card.id === 'g_grad_done' && lv >= 6 && t === 'phd') v += 100;
      if (o.job || (o.set && o.set.job && o.set.job !== job.id)) v -= 50;
      if (o.set && o.set.job === job.id) v += 100;
    }
    if (saver) v += (e.finance || 0) * 2 + (e.study || 0) + (e.health || 0) * 0.5 + (e.money > 0 ? 2 : e.money < 0 ? -3 : 0) - (o.loan ? 5 : 0) - (o.chance ? 1 : 0) + (o.tier || 0) * 5 - (o.quitJob ? 20 : 0);
    else v += (e.happy || 0) * 2 + (e.social || 0) + (e.money < 0 ? 3 : 0) + (o.loan ? 3 : 0) - (o.quitJob ? 20 : 0);
    return v;
  };
  while (st.phase !== 'ending') {
    if (++guard > 6000) throw new Error(`${job.name} 卡住：${st.phase} ${st.age} 歲`);
    if (st.phase === 'chapter') st.phase = 'intro';
    else if (st.phase === 'intro') {
      const m = st.rd.notes.find((n) => n.type === 'money');
      if (m) {
        if (![m.net, st.money].every(Number.isFinite)) throw new Error(`${job.name} 金額不是數字，${st.age} 歲`);
        const got = m.flow.in.filter((x) => /薪水|年終/.test(x.label)).reduce((a, x) => a + x.v / st.costMult, 0);
        out.income += got;
        if (got && st.job === job.id) out.wage.push([st.age, got / (st.age - st.prevAge) / 10000, st.age - st.prevAge, (st.rd.payCalc ? st.rd.payCalc.steps : []).map(([l, m]) => [l.replace(/年資 .*/, '年資').replace(/在.*工作/, '地區'), m])]);
      }
      if (st.job === job.id) { out.years += st.age - st.prevAge; if (G.jobFit(st, job).stress.length) out.stress++; }
      if (st.rd.burnout) G.skipTime(st); else st.phase = 'time';
    } else if (st.phase === 'time') {
      const acts = G.availableActions(st).map((a) => a.id);
      let pref;
      if (goal && !out.got) {
        const lack = Object.keys(w.stats).filter((k) => st.stats[k] < w.stats[k] + 5).sort((a, b) => (w.stats[b] - st.stats[b]) - (w.stats[a] - st.stats[a]));
        pref = lack.flatMap((k) => (ACT[k] || []).filter((x) => acts.includes(x)).slice(0, 2));
        if (w.lang > st.lang && acts.includes('english')) pref.unshift('english');
        if (w.money && acts.includes('money')) pref.unshift('money');
        if (st.stats.happy < 30) pref.unshift('play');
        if (st.stats.health < 30) pref.unshift('exercise');
      } else pref = saver ? ['money', 'exercise', 'learn', 'homework', 'family'] : ['play', 'friends', 'rest'];
      if (avg && out.got != null) pref = acts.slice().sort(() => r() - 0.5);
      pref = pref.filter((x) => acts.includes(x));
      if (!pref.length) pref = acts;
      const picks = {};
      for (let i = 0; i < (st.rd.points || 3); i++) { const id = pref[i % pref.length]; picks[id] = (picks[id] || 0) + 1; }
      G.applyTime(st, picks);
    } else if (st.phase === 'events') {
      const item = LG.events.current(st);
      if (item.choices && item.step !== 'done') {
        const ok = item.choices.map((c, k) => k).filter((k) => LG.events.choiceState(st, item.choices[k]).ok);
        LG.events.choose(st, saver && item.scam && item.step !== 'followup' && ok.includes(1) ? 1 : ok[Math.floor(r() * ok.length)]);
      } else LG.events.next(st);
    } else if (st.phase === 'cards') {
      if (st.rd.result) G.continueAfterResult(st);
      else {
        const card = st.rd.current;
        if (card.type === 'jobs') {
          const ev = C.evaluate(st, job.req);
          if (st.job === job.id) G.skipJob(st);
          else if (ev.ok) { G.chooseJob(st, job.id); if (out.got == null) out.got = st.age; }
          else {
            out.lack = ev.items.filter((i) => !i.ok).map((i) => i.label);
            // 還沒達到條件：先做低門檻的工作，繼續準備
            const ok = D.jobs.filter((x) => C.evaluate(st, x.req).ok).sort((a, b) => D.payAvg(b) - D.payAvg(a));
            if (card.optional && st.job) G.skipJob(st); else G.chooseJob(st, ok[0].id);
          }
        } else {
          const opts = card.options.map((o, i) => ({ o, i, ev: G.optionState(st, card, o) })).filter((x) => x.ev.ok);
          opts.sort((a, b) => optScore(b.o, card) - optScore(a.o, card));
          G.choose(st, (avg && out.got != null ? opts[Math.floor(r() * opts.length)] : opts[0]).i);
          if (st.job === job.id && out.got == null) out.got = st.age;
        }
      }
    } else if (st.phase === 'summary') { out.minMoney = Math.min(out.minMoney, st.money); G.endRound(st); }
    else throw new Error('未知的階段 ' + st.phase);
  }
  if (st.jobsHad.includes(job.id) && out.got == null) out.got = 99;
  const e = st.ending || (LG.game.ending && LG.game.ending(st));
  return { nw: M.netWorth(st), end: e ? e.name || (e.type && e.type.name) || (e.ending && e.ending.name) : null, keys: e && Object.keys(e), ...out };
}

if (process.send) {
  process.on('message', (id) => {
    if (!id) return process.exit(0);
    const job = D.jobById[id];
    const res = { id, name: job.name, err: [] };
    const safe0 = (f) => { try { return f(); } catch (e) { res.err.push(e.message); return null; } };
    if (DIST) {
      res.dist = Array.from({ length: N }, (_, i) => safe0(() => play(job, 'D' + i + 'x', 'avg', false))).filter(Boolean).flatMap((x) => x.wage);
      return process.send(res);
    }
    const safe = (f) => { try { return f(); } catch (e) { res.err.push(e.message); return null; } };
    res.pay = safe(() => payMatrix(job));
    res.goal = {};
    for (const q of [false, true]) res.goal[q ? 'quick' : 'full'] = Array.from({ length: N }, (_, i) => safe(() => play(job, 'G' + i + 'x', 'goal', q))).filter(Boolean);
    const req = job.req;
    job.req = req.filter((c) => c.maxAge); // 完整人生：不管條件（只留年齡限制），直接做這份工作
    res.life = {};
    for (const m of ['save', 'spend']) for (const q of [false, true]) res.life[m + (q ? 'Q' : '')] = Array.from({ length: N }, (_, i) => safe(() => play(job, 'L' + i + 'x', m, q))).filter(Boolean);
    job.req = req;
    process.send(res);
  });
} else {
  const queue = D.jobs.map((j) => j.id);
  const all = {};
  const n = Math.min(12, Math.max(1, os.cpus().length - 4));
  const t0 = Date.now();
  let live = n;
  for (let i = 0; i < n; i++) {
    const w = fork(__filename, [String(N)].concat(DIST ? ['dist'] : []));
    const next = () => w.send(queue.shift() || 0);
    w.on('message', (r) => { all[r.id] = r; next(); });
    w.on('exit', () => { if (!--live) (DIST ? distReport : report)(); });
    next();
  }
  // 對照主計總處 114 年「本國籍全時受僱員工」年薪（萬元）；職業人數比例用勞動部 114 年各大職類人數（主管由遊戲裡的升遷產生）
  function distReport() {
    const group = {
      pro: [13.8, 'nurse pt pharmacist vet dentist doctor psych social preschool accountant actuary marketing designer reporter swe semi_proc ai_eng lawyer architect semi_equip'],
      tech: [16.2, 'medtech realtor insurance aircraft pilot athlete tutor'],
      office: [15.1, 'banker civil_p civil_h teacher'],
      service: [11.3, 'clerk drinkshop waiter guard nail hair guide attendant carer chef baker'],
      craft: [26.2, 'factory trucker builder electrician hvac mechanic cnc'],
      basic: [5.5, 'logistics cleaner'],
    };
    const rare = { pilot: 0.01, athlete: 0.01, actuary: 0.02, ai_eng: 0.2, doctor: 0.3, dentist: 0.1, lawyer: 0.1, architect: 0.2, vet: 0.1, attendant: 0.1, pt: 0.2, psych: 0.1 }; // 人數很少的職業
    const obs = [];
    Object.values(group).forEach(([share, ids]) => {
      const list = ids.split(' ');
      const tot = list.reduce((a, id) => a + (rare[id] || 1), 0);
      list.forEach((id) => {
        const w = all[id].dist;
        const y = w.reduce((a, x) => a + x[2], 0);
        w.forEach(([age, v, yrs]) => obs.push([age, v, (share * (rare[id] || 1)) / tot * (yrs / y)]));
      });
    });
    const q = (list, p) => {
      const o = list.slice().sort((a, b) => a[1] - b[1]);
      const t = o.reduce((a, x) => a + x[2], 0) * p;
      let c = 0;
      for (const x of o) { c += x[2]; if (c >= t) return x[1]; }
    };
    const mean = obs.reduce((a, x) => a + x[1] * x[2], 0) / obs.reduce((a, x) => a + x[2], 0);
    const row = (n, g, t) => console.log(`${n}｜遊戲 ${g.toFixed(1)}｜台灣 ${t || '—'}${t ? `｜${g >= t ? '+' : ''}${Math.round((g / t - 1) * 100)}%` : ''}`);
    [['最低 10%', 0.1, 37], ['最低 25%', 0.25, 45], ['中位數', 0.5, 60.2], ['前 25%', 0.75, 93.6], ['前 10%', 0.9, 143.9]].forEach(([n, p, t]) => row(n, q(obs, p), t));
    row('平均', mean, 80.6);
    const below = obs.filter((x) => x[1] < mean).reduce((a, x) => a + x[2], 0) / obs.reduce((a, x) => a + x[2], 0);
    row('低於平均的人 %', below * 100, 68.1);
    console.log('各年齡年薪中位數：');
    [[0, 29, 51.9], [30, 39], [40, 49, 66], [50, 64], [65, 99, 46.3]].forEach(([a, b, t]) => { const o = obs.filter((x) => x[0] >= a && x[0] <= b); if (o.length) row(`${a}~${b} 歲`, q(o, 0.5), t); });
    console.log('各係數平均（沒出現的當 1）：');
    const st = {}; let tw = 0;
    Object.values(all).forEach((r) => r.dist.forEach((x) => { tw += x[2]; x[3].forEach(([l, m]) => (st[l] = (st[l] || 0) + (m - 1) * x[2])); }));
    console.log(Object.entries(st).map(([l, v]) => `${l} ×${(1 + v / tw).toFixed(3)}`).join('、'));
    const e = Object.values(all).flatMap((r) => r.err);
    console.log(e.length ? '問題：' + [...new Set(e)].join('\n') : '沒有錯誤');
  }
  function report() {
    const med = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) * p)] : 0; };
    const W = (v) => Math.round(v / 10000);
    console.log('職業｜月薪最低~最高(萬)｜最高年薪｜當得到 完整/快速｜當上年齡｜省錢 25/50/75%｜亂花 25/50/75%｜快速 省/花｜壓力回合｜最常結局(省/花)');
    let lives = 0, combos = 0;
    const errs = [], missing = [];
    D.jobs.forEach((j) => {
      const r = all[j.id];
      if (!r) { missing.push(j.name); return; }
      const gf = r.goal.full, gq = r.goal.quick, L = r.life;
      lives += gf.length + gq.length + Object.values(L).reduce((a, x) => a + x.length, 0);
      combos += r.pay ? r.pay.combos : 0;
      const got = (a) => Math.round((a.filter((x) => x.got != null).length / (a.length || 1)) * 100) + '%';
      const tri = (a) => [0.25, 0.5, 0.75].map((p) => W(med(a.map((x) => x.nw), p))).join('/');
      const top = (a) => { const c = {}; a.forEach((x) => (c[x.end] = (c[x.end] || 0) + 1)); return (Object.entries(c).sort((x, y) => y[1] - x[1])[0] || [''])[0]; };
      const lack = {};
      gf.filter((x) => x.got == null).forEach((x) => (x.lack || ['沒進到找工作']).forEach((l) => (lack[l] = (lack[l] || 0) + 1)));
      console.log(`${j.name}｜${r.pay.min.toFixed(1)}~${r.pay.max.toFixed(1)}｜${Math.round(r.pay.maxYear)}｜${got(gf)}/${got(gq)}｜${med(gf.filter((x) => x.got != null).map((x) => x.got))}｜${tri(L.save)}｜${tri(L.spend)}｜${W(med(L.saveQ.map((x) => x.nw)))}/${W(med(L.spendQ.map((x) => x.nw)))}｜${(L.save.reduce((a, x) => a + x.stress, 0) / L.save.length).toFixed(0)}｜${top(L.save)}/${top(L.spend)}${Object.keys(lack).length ? '｜卡在：' + Object.entries(lack).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l, c]) => l + '×' + c).join('、') : ''}`);
      r.err.concat(r.pay ? r.pay.problems : []).forEach((e) => errs.push(j.name + '：' + e));
    });
    console.log(`\n共 ${combos} 種薪水組合、${lives} 場人生，${Math.round((Date.now() - t0) / 1000)} 秒`);
    console.log(missing.length ? '沒跑完的職業：' + missing.join('、') : '66 種職業都跑完');
    console.log(errs.length ? '問題：\n' + [...new Set(errs)].join('\n') : '沒有錯誤');
    if (errs.length || missing.length) process.exitCode = 1;
  }
}
