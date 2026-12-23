// 退休生活三種選擇的對照：同一個人、同樣存款，只改選擇。用法：node tools/retire_style_test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { window: {}, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
['js/rng.js', 'js/data/base.js', 'js/data/jobs.js', 'js/data/pay.js', 'js/data/cards.js', 'js/data/events.js', 'js/data/money.js', 'js/data/map.js', 'js/conditions.js', 'js/pension.js', 'js/game.js', 'js/money.js', 'js/events.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
const G = ctx.window.LG.game;
const wan = (v) => Math.round(v / 10000);
for (const money of [500000, 3000000, 10000000, 94000000]) {
  for (const pick of [0, 1, 2]) {
    const st = G.newGame({ name: '測', gender: 'f', seed: 'STYLE', quick: false });
    G.beginLife(st);
    st.schedule = st.schedule.filter((x) => x.age <= 65).concat([70, 75, 80, 85].map((age) => ({ stage: 's10', age })));
    st.pen = { labor: 43, wages: [[45800, 43]], pub: 0, pubWages: [], farm: 0, pot: 2600000, claimAge: 65, potPay: null, potLeft: 0 };
    st.status = 'retired'; st.money = money;
    st.round = st.schedule.findIndex((x) => x.age === 65);
    let line = '', label = '';
    for (; st.round < st.schedule.length; st.round++) {
      G.startRound(st);
      const m = st.rd.notes.find((n) => n.type === 'money');
      const x = m && m.flow.out.find((o) => /^(舒適|享受)生活/.test(o.label));
      if (st.age > 65) line += `｜${st.age} 歲：${x ? x.label.slice(0, 2) + ' 每年 ' + wan(x.v / m.years) + ' 萬' : '節儉'}，剩 ${wan(ctx.window.LG.money.liquid(st))} 萬`;
      if (st.age === 65) {
        G.nextCardPublic(st);
        const c = st.rd.current;
        if (!c || c.id !== 'g_retire_style') throw new Error('退休時沒有出現選擇：' + (c && c.id));
        label = c.options[pick].label;
        if (!G.optionState(st, c, c.options[pick]).ok) { line = '｜存款不夠，不能選'; break; }
        G.choose(st, pick);
      }
    }
    console.log(`存款 ${wan(money)} 萬｜${label}${line}`);
  }
}
