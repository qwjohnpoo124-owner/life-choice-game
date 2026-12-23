// 自動模擬多局遊戲：檢查有沒有錯誤，並統計數值平衡。
// 用法：node tools/simulate.js [每種玩法的局數]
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

// 三種玩法：認真讀書、均衡、愛玩
const strategies = {
  studious: { weights: { homework: 5, reading: 3, english: 2, learn: 3, overtime: 2, money: 1, family: 1 }, pick: 'study', invest: true },
  balanced: { weights: {}, pick: 'random' },
  playful: { weights: { play: 5, rest: 3, friends: 3 }, pick: 'happy' },
};

function pickTime(st, strat, r) {
  const acts = G.availableActions(st);
  const picks = {};
  for (let i = 0; i < (st.rd.points || 3); i++) {
    const pool = [];
    acts.forEach((a) => {
      const w = strat.weights[a.id] || 1;
      for (let k = 0; k < w; k++) pool.push(a.id);
    });
    const id = pool[Math.floor(r() * pool.length)];
    picks[id] = (picks[id] || 0) + 1;
  }
  return picks;
}

function score(eff, mode) {
  if (!eff) return 0;
  if (mode === 'study') return (eff.study || 0) * 2 + (eff.health || 0) + (eff.finance || 0);
  if (mode === 'happy') return (eff.happy || 0) * 2 + (eff.social || 0);
  return 0;
}

const QUICK = process.argv.includes('quick'); // node tools/simulate.js 100 quick → 快速模式
function playOne(seed, strat) {
  let s = 0;
  const r = () => ((s = (s * 1103515245 + 12345 + seed.length) % 2147483648) / 2147483648);
  s = Math.abs([...seed].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 2147483648;
  const st = G.newGame({ name: '測試', gender: r() < 0.5 ? 'm' : 'f', seed, quick: QUICK });
  G.beginLife(st);
  let guard = 0;
  while (st.phase !== 'ending') {
    if (++guard > 5000) throw new Error('迴圈沒有結束，卡在 ' + st.phase + ' 年齡 ' + st.age);
    if (st.phase === 'chapter') st.phase = 'intro';
    else if (st.phase === 'intro') {
      if (st.rd.burnout) G.skipTime(st);
      else st.phase = 'time';
    } else if (st.phase === 'time') G.applyTime(st, pickTime(st, strat, r));
    else if (st.phase === 'events') {
      const item = LG.events.current(st);
      if (!item) throw new Error('events 階段沒有事件');
      if (item.choices && item.step !== 'done') {
        // 認真型的人選「查證」，愛玩的人比較常照做
        const okIdx = item.choices.map((c, k) => k).filter((k) => LG.events.choiceState(st, item.choices[k]).ok);
        let i = okIdx[Math.floor(r() * okIdx.length)];
        if (item.scam && item.step !== 'followup') i = strat.pick === 'study' ? 1 : strat.pick === 'happy' ? 0 : i;
        LG.events.choose(st, i);
      } else {
        evStats[item.eid + ':' + item.mode] = (evStats[item.eid + ':' + item.mode] || 0) + 1;
        LG.events.next(st);
      }
    }
    else if (st.phase === 'cards') {
      if (st.rd.result) G.continueAfterResult(st);
      else {
        const card = st.rd.current;
        if (!card) throw new Error('cards 階段沒有卡片');
        if (card.type === 'jobs') {
          const ok = D.jobs.filter((j) => LG.cond.evaluate(st, j.req).ok);
          if (!ok.length) throw new Error('沒有任何工作可以選！年齡 ' + st.age);
          const pay = (j) => (Array.isArray(j.salary) ? (j.salary[0] + j.salary[1]) / 2 : j.salary);
          ok.sort((a, b) => pay(b) - pay(a));
          const cur = st.job ? Math.min(pay(D.jobById[st.job]), st.lastSalary || 99) : 0; // 用實際領到的薪水比較
          const j = strat.pick === 'random' ? ok[Math.floor(r() * ok.length)] : ok[0];
          if (card.optional && (strat.pick === 'random' ? r() < 0.75 : pay(j) < cur * 1.2)) G.skipJob(st);
          else G.chooseJob(st, j.id);
        } else {
          const opts = card.options.map((o, i) => ({ o, i, ev: G.optionState(st, card, o) })).filter((x) => x.ev.ok);
          if (!opts.length) throw new Error('卡片「' + card.title + '」沒有可選的選項');
          let pick;
          if (strat.pick === 'random') pick = opts[Math.floor(r() * opts.length)];
          else pick = opts.sort((a, b) => score(b.o.effects, strat.pick) + (b.o.tier || 0) * 3 - score(a.o.effects, strat.pick) - (a.o.tier || 0) * 3)[0];
          if (!G.choose(st, pick.i)) throw new Error('選項無法選擇');
        }
      }
    } else if (st.phase === 'summary') {
      // 認真型：成年後把一半的閒錢放進基金或定存
      if (strat.invest && st.age >= 23 && st.money > 300000) {
        const M = LG.money;
        if (M.unlocked(st, D.assetById.fund)) M.buy(st, 'fund', Math.round((st.money - 200000) * 0.3));
        else M.buy(st, 'deposit', Math.round((st.money - 200000) * 0.3));
        if (st.stats.finance >= 60 && !st.inv.dca) M.setDca(st, 60000);
      }
      G.endRound(st);
    }
    else throw new Error('未知的階段 ' + st.phase);
    JSON.stringify(st); // 確認可以存檔
  }
  return st;
}

const N = +process.argv[2] || 200;
let errors = 0;
let evStats = {};
Object.keys(strategies).forEach((name) => {
  const res = [];
  evStats = {};
  for (let i = 0; i < N; i++) {
    const seed = name.slice(0, 2).toUpperCase() + String(i).padStart(4, '0');
    try {
      res.push(playOne(seed, strategies[name]));
    } catch (e) {
      errors++;
      if (errors <= 5) console.error(`[${name} ${seed}] 錯誤：`, e.stack);
    }
  }
  const avg = (f) => (res.reduce((a, s) => a + f(s), 0) / res.length).toFixed(1);
  const dist = (f) => {
    const m = {};
    res.forEach((s) => { const k = f(s); m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((v / res.length) * 100)}%`).join('、');
  };
  console.log(`\n=== ${name}（${res.length} 局）===`);
  console.log('選擇數平均', avg((s) => s.choices), '｜回合數', avg((s) => s.schedule.length), '｜壽命', avg((s) => s.deathAge));
  console.log('換過工作', avg((s) => s.jobsHad.length), '｜成年後最低快樂', avg((s) => Math.min(...s.hist.happy.slice(18))));
  console.log('平均數值 學力', avg((s) => G.avg(s.hist.study)), '健康', avg((s) => G.avg(s.hist.health)), '人緣', avg((s) => G.avg(s.hist.social)), '快樂', avg((s) => G.avg(s.hist.happy)));
  console.log('15 歲學力', avg((s) => s.hist.study[12] || 0), '｜18 歲學力', avg((s) => s.hist.study[15] || 0));
  console.log('學歷：', dist((s) => G.eduName(s)));
  console.log('結局：', dist((s) => s.ending.type.name));
  console.log('最後工作 TOP：', dist((s) => s.ending.job).split('、').slice(0, 8).join('、'));
  const M = LG.money;
  const sorted = res.map((s) => M.netWorth(s)).sort((a, b) => a - b);
  console.log('最後總資產（萬）平均', avg((s) => M.netWorth(s) / 10000), '中位數', Math.round(sorted[Math.floor(sorted.length / 2)] / 10000),
    '｜最後負資產', Math.round((res.filter((s) => M.netWorth(s) < 0).length / res.length) * 100) + '%', '｜曾有卡債', Math.round((res.filter((s) => s.maxDebt < 0).length / res.length) * 100) + '%',
    '｜一生利息（萬）', avg((s) => s.spent.interest / 10000));
  console.log('家庭：結婚', Math.round((res.filter((s) => s.home.partner === 'married').length / res.length) * 100) + '%',
    '平均孩子', avg((s) => s.home.kids.length), '養寵物', Math.round((res.filter((s) => s.flags.had_pet).length / res.length) * 100) + '%',
    '買房', Math.round((res.filter((s) => s.flags.house).length / res.length) * 100) + '%', '用過借貸App', Math.round((res.filter((s) => s.flags.app_loan).length / res.length) * 100) + '%');
  console.log('每局事件數', (Object.values(evStats).reduce((a, b) => a + b, 0) / res.length).toFixed(1),
    '｜遇到詐騙', avg((s) => s.ev.scamSeen), '識破', avg((s) => s.ev.scamSpotted), '被騙', avg((s) => s.ev.scammed), '｜生病受傷', avg((s) => s.ev.sick));
  console.log('稱號：', dist((s) => s.ending.titles.map((t) => t.name).join('+') || '無').split('、').slice(0, 5).join('、'));
  const top = Object.entries(evStats).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${(v / res.length).toFixed(2)}`);
  console.log('最常見事件（每局次數）：', top.join('、'));
  console.log('平均稱號數', avg((s) => s.ending.titles.length), '｜有「如果重來」錯過紀錄', Math.round((res.filter((s) => s.missed.length).length / res.length) * 100) + '%');
});
console.log(errors ? `\n共有 ${errors} 局發生錯誤` : '\n全部跑完，沒有錯誤。');
process.exit(errors ? 1 : 0);
