// 金錢追蹤：模擬「高職 → 手搖飲店員 → 有錢就花」的人生，列出一生每一筆錢從哪裡來、去了哪裡。
// 用法：node tools/money_trace.js [局數] [quick] [job=drinkshop] [detail]
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const ctx = { window: {}, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
ctx.window.localStorage = ctx.localStorage;
vm.createContext(ctx);
['js/rng.js', 'js/data/base.js', 'js/data/jobs.js', 'js/data/pay.js', 'js/data/cards.js', 'js/data/events.js', 'js/data/money.js', 'js/data/map.js', 'js/conditions.js', 'js/pension.js', 'js/game.js', 'js/money.js', 'js/events.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
});
const LG = ctx.window.LG;
const G = LG.game;
const D = LG.data;
const M = LG.money;

const args = process.argv.slice(2);
const N = +args[0] || 50;
const QUICK = args.includes('quick');
const JOB = (args.find((a) => a.startsWith('job=')) || 'job=drinkshop').slice(4);
const DETAIL = args.includes('detail');
const SAVER = args.includes('saver'); // saver：省錢、會理財的人

const W = (n) => (Math.round(n / 1000) / 10).toLocaleString('zh-TW') + '萬';

// 有錢就花：選快樂最多、花錢最多的選項
function spendScore(o) {
  const e = o.effects || {};
  if (SAVER) return (e.finance || 0) * 2 + (e.study || 0) + (e.money > 0 ? 2 : e.money < 0 ? -3 : 0) - (o.loan ? 5 : 0) - (o.chance ? 1 : 0);
  let s = (e.happy || 0) * 2 + (e.social || 0);
  if (e.money < 0) s += 3; // 會花錢的選項加分
  if (o.loan) s += 3;
  if (o.chance) s += 1;
  return s;
}

function playOne(seed) {
  let s = Math.abs([...seed].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 2147483648;
  const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const st = G.newGame({ name: '測試', gender: r() < 0.5 ? 'm' : 'f', seed, quick: QUICK });
  G.beginLife(st);
  const life = { in: {}, out: {}, other: 0, rows: [] };
  let guard = 0;
  let lastMoney = 0;
  while (st.phase !== 'ending') {
    if (++guard > 6000) throw new Error('卡住 ' + st.phase);
    if (st.phase === 'chapter') st.phase = 'intro';
    else if (st.phase === 'intro') {
      // 記下這回合的收支
      const m = st.rd.notes.find((n) => n.type === 'money');
      if (m) {
        m.flow.in.forEach((x) => (life.in[x.label] = (life.in[x.label] || 0) + x.v));
        m.flow.out.forEach((x) => (life.out[x.label] = (life.out[x.label] || 0) + x.v));
      }
      life.rows.push({ age: st.age, job: st.job, status: st.status, cash: st.money, nw: M.netWorth(st), net: m ? m.net : 0, cost: st.costMult, flow: m && m.flow });
      if (st.rd.burnout) G.skipTime(st);
      else st.phase = 'time';
    } else if (st.phase === 'time') {
      const acts = G.availableActions(st).map((a) => a.id);
      const pref = (SAVER ? ['money', 'homework', 'learn', 'overtime', 'exercise'] : ['play', 'friends', 'rest']).filter((x) => acts.includes(x));
      const picks = {};
      for (let i = 0; i < (st.rd.points || 3); i++) { const id = pref[i % pref.length] || acts[0]; picks[id] = (picks[id] || 0) + 1; }
      G.applyTime(st, picks);
    } else if (st.phase === 'events') {
      const item = LG.events.current(st);
      if (item.choices && item.step !== 'done') {
        const ok = item.choices.map((c, k) => k).filter((k) => LG.events.choiceState(st, item.choices[k]).ok);
        const before = st.money;
        LG.events.choose(st, ok[Math.floor(r() * ok.length)]);
        life.other += st.money - before;
      } else LG.events.next(st);
    } else if (st.phase === 'cards') {
      if (st.rd.result) G.continueAfterResult(st);
      else {
        const card = st.rd.current;
        const before = st.money;
        if (card.type === 'jobs') {
          const j = D.jobById[JOB];
          if (st.job === JOB) G.skipJob(st);
          else if (LG.cond.evaluate(st, j.req).ok) G.chooseJob(st, JOB);
          else {
            const ok = D.jobs.filter((x) => LG.cond.evaluate(st, x.req).ok);
            const pay = (x) => (Array.isArray(x.salary) ? (x.salary[0] + x.salary[1]) / 2 : x.salary);
            ok.sort((a, b) => pay(b) - pay(a));
            if (card.optional) G.skipJob(st); else G.chooseJob(st, (SAVER ? ok[0] : ok[ok.length - 1]).id);
          }
        } else {
          const opts = card.options.map((o, i) => ({ o, i, ev: G.optionState(st, card, o) })).filter((x) => x.ev.ok);
          let pick = opts.slice().sort((a, b) => spendScore(b.o) - spendScore(a.o) + (card.gate && SAVER ? ((b.o.tier || 0) - (a.o.tier || 0)) * 10 : 0))[0];
          if (card.id === 'g_huikao' && JOB === 'drinkshop') pick = opts.find((x) => x.o.label === '高職') || pick;
          if (JOB === 'drinkshop' && card.gate && /先去工作|直接工作/.test((opts.find((x) => /先去工作|直接工作/.test(x.o.label)) || {}).o?.label || '')) pick = opts.find((x) => /先去工作|直接工作/.test(x.o.label));
          G.choose(st, pick.i);
        }
        life.other += st.money - before;
      }
    } else if (st.phase === 'summary') G.endRound(st);
  }
  return { st, life };
}

const res = [];
for (let i = 0; i < N; i++) res.push(playOne('MT' + String(i).padStart(4, '0')));
const nws = res.map((x) => M.netWorth(x.st)).sort((a, b) => a - b);
const pct = (p) => nws[Math.floor((nws.length - 1) * p)];
console.log(`${SAVER ? '省錢型' : '有錢就花'}  工作=${D.jobById[JOB].name}  ${QUICK ? '快速' : '完整'}模式  ${N} 局`);
console.log(`最後總資產：最低 ${W(nws[0])}｜25% ${W(pct(0.25))}｜中位數 ${W(pct(0.5))}｜75% ${W(pct(0.75))}｜最高 ${W(nws[nws.length - 1])}`);
console.log(`實際當過${D.jobById[JOB].name}：${res.filter((x) => x.st.jobsHad.includes(JOB)).length}/${N}`);
const sum = { in: {}, out: {} };
res.forEach(({ life }) => ['in', 'out'].forEach((k) => Object.entries(life[k]).forEach(([l, v]) => (sum[k][l] = (sum[k][l] || 0) + v / N))));
const show = (k) => Object.entries(sum[k]).sort((a, b) => b[1] - a[1]).map(([l, v]) => `  ${l.padEnd(10, '　')} ${W(v)}`).join('\n');
console.log('一生平均收入：\n' + show('in'));
console.log('一生平均支出：\n' + show('out'));
console.log('卡片、事件的直接金錢變化（平均）：' + W(res.reduce((a, x) => a + x.life.other, 0) / N));
const avgEnd = res.reduce((a, x) => a + x.st.costMult, 0) / N;
console.log('最後物價倍數（平均）：' + avgEnd.toFixed(2));
if (DETAIL) {
  const sorted = res.slice().sort((a, b) => M.netWorth(b.st) - M.netWorth(a.st));
  const top = args.includes('worst') ? sorted[sorted.length - 1] : args.includes('mid') ? sorted[Math.floor(sorted.length / 2)] : sorted[0];
  console.log('\n逐回合：');
  top.life.rows.forEach((rw) => console.log(`${String(rw.age).padStart(3)}歲 ${(rw.job || rw.status).padEnd(10)} 現金 ${W(rw.cash).padStart(8)} 總資產 ${W(rw.nw).padStart(8)} 本回合淨額 ${W(rw.net).padStart(7)} 物價×${rw.cost.toFixed(2)}  ${rw.flow ? rw.flow.in.map((x) => x.label + W(x.v)).join(' ') + ' ｜ ' + rw.flow.out.map((x) => x.label + W(x.v)).join(' ') : ''}`));
  console.log('投資明細：', JSON.stringify(Object.fromEntries(D.assets.map((a) => [a.id, Math.round(M.holdValue(top.st, a.id))]))), '定存', Math.round(top.st.inv.deposit), 'dca', top.st.inv.dca, '價格', JSON.stringify(top.st.market.price));
  console.log('最後：', JSON.stringify({ money: Math.round(top.st.money), inv: M.investTotal(top.st), house: top.st.inv.house, loans: M.loanTotal(top.st), partner: top.st.home.partner, kids: top.st.home.kids.length }));
}
