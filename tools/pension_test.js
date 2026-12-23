// 退休情況對照：同一個人只改一個選擇，看退休後每月領多少。用法：node tools/pension_test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { window: {}, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['js/rng.js', 'js/data/base.js', 'js/data/jobs.js', 'js/data/pay.js', 'js/data/cards.js', 'js/data/events.js', 'js/data/money.js', 'js/data/map.js', 'js/conditions.js', 'js/pension.js', 'js/game.js', 'js/money.js', 'js/events.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
const { game: G, data: D } = ctx.window.LG;
// o: job, from, to（工作起訖年齡）, flags（一直有）, late（退休後才有）, job2/at（換工作）
function run(o) {
  const st = G.newGame({ name: '測', gender: 'f', seed: 'PENSION', quick: false });
  G.beginLife(st);
  st.region = 'central';
  st.edu = { level: 4, history: ['國小', '國中', '高中', '大學'] };
  const out = {};
  st.schedule = st.schedule.filter((x) => x.age <= 65).concat([68, 72, 76, 80, 84, 88].map((age) => ({ stage: 's10', age }))); // 老年固定活到 88 歲，方便比較
  for (let i = st.schedule.findIndex((x) => x.age > 22); i < st.schedule.length; i++) {
    const age = st.schedule[i].age;
    Object.keys(st.stats).forEach((k) => (st.stats[k] = 60));
    st.round = i; st.costMult = 1; st.rentMult = 1; st.salaryBonus = 0; st.home.kids = []; st.money = 0;
    (o.flags || []).forEach((f) => (st.flags[f] = true));
    const job = o.at && age > o.at ? o.job2 : o.job;
    if (job && age > (o.from || 22) && age <= (o.to || 65)) {
      if (st.job !== job) { st.job = job; st.jobStart = age; }
      st.status = 'work'; st.workplace = { job, size: 'mid' };
    } else { st.job = null; st.status = age > (o.to || 65) || age > 65 ? 'retired' : 'seeking'; }
    if (st.status === 'retired') (o.late || []).forEach((f) => (st.flags[f] = true));
    G.startRound(st);
    const m = st.rd.notes.find((n) => n.type === 'money');
    if (st.rd.pension && age >= 66) {
      const y = st.age - st.prevAge;
      const cost = m.flow.out.filter((x) => /生活費|房租|旅行/.test(x.label)).reduce((a, x) => a + x.v, 0) / 12 / y;
      const r = { sum: Math.round(st.rd.pension.reduce((a, x) => a + x[1], 0)), cost: Math.round(cost), rows: st.rd.pension };
      if (!out.first) out.first = { age, ...r };
      out.last = { age, ...r };
    }
  }
  return out;
}
const cases = [
  ['行銷企劃 22→65', { job: 'marketing' }],
  ['　＋自提', { job: 'marketing', flags: ['pension6'] }],
  ['　60 歲提早退休', { job: 'marketing', to: 60 }],
  ['　搬回老家', { job: 'marketing', late: ['home_town'] }],
  ['　有買房', { job: 'marketing', flags: ['house'] }],
  ['　退休後兼職', { job: 'marketing', late: ['retire_job'] }],
  ['　退休後旅行', { job: 'marketing', late: ['retire_travel'] }],
  ['超商店員', { job: 'clerk' }], ['護理師', { job: 'nurse' }], ['軟體工程師', { job: 'swe' }], ['醫師', { job: 'doctor' }],
  ['高考公務員', { job: 'civil_h' }], ['國中小老師', { job: 'teacher' }],
  ['夜市攤商', { job: 'nightmarket' }], ['夜市攤商＋自提', { job: 'nightmarket', flags: ['pension6'] }], ['返鄉務農', { job: 'farmer' }],
  ['店員 20 年→公務員', { job: 'clerk', at: 42, job2: 'civil_p' }], ['只工作 10 年', { job: 'clerk', from: 55 }], ['一輩子沒工作', { job: null }],
];
cases.forEach(([n, o]) => {
  const x = run(o);
  const f = x.first, l = x.last;
  console.log(`${n}｜${f.age} 歲每月領 ${f.sum}、生活＋房租 ${f.cost}｜${f.rows.map((r) => r[0] + ' ' + r[1]).join('、')}｜${l.age} 歲領 ${l.sum}`);
});
