// 開局代碼測試：所有 居住地×家庭×天賦 組合都要跟指定的一樣，亂打的代碼要擋下來。用法：node tools/start_test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { window: {}, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['js/rng.js', 'js/data/base.js', 'js/data/jobs.js', 'js/data/pay.js', 'js/data/cards.js', 'js/data/events.js', 'js/data/money.js', 'js/data/map.js', 'js/conditions.js', 'js/pension.js', 'js/game.js', 'js/money.js', 'js/events.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
const { game: G, data: D } = ctx.window.LG;
const ok = (c, m) => { if (!c) throw new Error(m); };
const make = (code) => { const p = G.parseCode(code); return G.newGame({ name: '測', gender: 'f', seed: p.seed, start: p.start, quick: true }); };
const base = make('AB3K9Q');
let n = 0;
for (let r = 0; r <= D.regions.length; r++) for (let f = 0; f <= D.families.length; f++) for (let t = 0; t <= D.talents.length; t++) {
  const code = G.makeStartCode('AB3K9Q', [r, f, t]);
  const st = make(code);
  ok(st.region === (r ? D.regions[r - 1].id : base.region), code + ' 居住地不對');
  ok(st.family === (f ? D.families[f - 1].id : base.family), code + ' 家庭不對');
  ok(st.talent === (t ? D.talents[t - 1].id : base.talent), code + ' 天賦不對');
  ok(st.seed === 'AB3K9Q' && G.codeOf(st) === code, code + ' 代碼顯示不對');
  G.beginLife(st);
  n++;
}
ok(G.parseCode('ab3k9q-1o2').start.join('') === '102', '小寫或把 0 寫成 O 應該要能用');
['AB3K9', 'AB3K9Q-1', 'AB3K9Q-900', 'AB3K9Q-080', 'AB3K9Q-005', 'AB3K9Q-XYZ', ''].forEach((c) => ok(!G.parseCode(c), c + ' 應該要擋下來'));
console.log(`${n} 種開局都正確，錯的代碼都有擋下來`);
