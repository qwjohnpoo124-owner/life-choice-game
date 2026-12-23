// 遊戲引擎：角色狀態、回合流程、時間分配、選擇卡、升學關卡、職業、結局。
// 這裡只處理資料，不碰畫面；畫面由 ui.js 負責。
(function (LG) {
  const D = LG.data;
  const C = LG.cond;
  const STAT_KEYS = D.stats.map((s) => s.key);
  const SAVE_KEY = 'lifechoice_save_v1';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rng = (st, key) => LG.rngFor(st.seed, key);
  const stageOf = (st) => D.stages.find((s) => s.id === st.schedule[st.round].stage);

  // ───────── 建立新人生 ─────────
  // 開局代碼：前 6 碼決定運氣；後 3 碼（可以沒有）依序指定居住地、家庭、天賦，0 代表隨機。例如 AB3K9Q-125
  const START_LISTS = () => [D.regions, D.families, D.talents];
  function parseCode(text) {
    const s = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length !== 6 && s.length !== 9) return null;
    const tail = s.slice(6).replace(/O/g, '0').replace(/[IL]/g, '1');
    if (tail && !/^\d{3}$/.test(tail)) return null;
    const start = tail ? tail.split('').map(Number) : [0, 0, 0];
    if (start.some((n, i) => n > START_LISTS()[i].length)) return null;
    return { seed: s.slice(0, 6), start };
  }
  const makeStartCode = (seed, start) => seed + (start && start.some(Boolean) ? '-' + start.join('') : '');
  const codeOf = (st) => makeStartCode(st.seed, st.start);

  function newGame({ name, gender, seed, quick, start }) {
    const r = rng({ seed }, 'setup');
    // 三項都先照代碼抽好，再換成指定的，沒指定的項目運氣才不會變
    const [region, family, talent] = START_LISTS().map((list) => r.pick(list)).map((x, i) => (start && start[i] ? START_LISTS()[i][start[i] - 1] : x));
    const st = {
      v: 1, seed, start: start && start.some(Boolean) ? start : null, name: name || '小明', gender, quick: !!quick,
      region: region.id, family: family.id, talent: talent.id,
      stats: { study: 30, health: 50, social: 30, happy: 30, literacy: 30, finance: 30 }, // 大部分孩子出生時都很健康
      money: 0, lang: 0, portfolio: 0,
      flags: {}, edu: { level: 0, history: [] },
      track: null, status: 'child', job: null, jobStart: 0, salaryBonus: 0, jobsHad: [], lastSalary: 0,
      served: false, remedial: null, gradEnd: null,
      schedule: buildSchedule(quick), round: 0, age: 0, prevAge: 0,
      phase: 'setup', rd: null,
      log: [], hist: { study: [], health: [], social: [], happy: [] },
      deathAge: null, missed: [], usedCards: [], lastActions: [],
      maxMoney: 0, minStudy: 30, choices: 0, maxDebt: 0,
    };
    initEventState(st);
    // 起點小差異：家庭、地區、天賦（數值 ±5 以內，天賦 +10）
    applyEffects(st, family.stats);
    applyEffects(st, region.stats);
    st.stats[talent.stat] = clamp(st.stats[talent.stat] + 10, 0, 100);
    if (family.lang) st.lang = family.lang;
    return st;
  }

  // 機率事件需要的狀態（也用來補齊舊存檔）
  function initEventState(st) {
    st.evCount = st.evCount || {};
    st.scamHit = st.scamHit || {};
    st.ev = st.ev || { sick: 0, scamSeen: 0, scamSpotted: 0, scammed: 0, honest: 0, dishonest: 0 };
    st.costMult = st.costMult || 1;
    st.rentMult = st.rentMult || 1;
    st.pensionMult = st.pensionMult || 1;
    st.economy = st.economy || 'normal';
    st.actCount = st.actCount || {}; // 每種時間分配一生做了幾次（結局用）
    st.timePenalty = st.timePenalty || 0;
    if (LG.money) LG.money.init(st);
    if (!st.society) {
      // 社會大事件在開局就用種子碼決定，全班同一局時大家一樣
      const r = rng(st, 'society');
      const floodP = st.region === 'south' || st.region === 'east' ? 0.2 : 0.1;
      st.society = {
        pandemic: r.int(8, 70),
        earthquake: r.chance(st.region === 'east' ? 0.1 : 0.05) ? r.int(20, 75) : null,
        flood: r.chance(floodP) ? r.int(25, 75) : null,
        done: {},
      };
    }
    return st;
  }

  // 快速模式：每個階段只玩 1–2 回合，但升學關卡的年齡（12、15、18、20、22 歲）都要有
  const QUICK_AGES = { s0: [3], s1: [8], s2: [10], s3: [12], s4: [13, 15], s5: [16, 18], s6: [20, 22], s7: [26, 32], s8: [39, 46, 53], s9: [58, 62] };
  // 退休後的生活方式：每年在基本生活費之外多花多少
  const RETIRE_STYLE = {
    thrift: { name: '節儉', cost: 0 },
    comfort: { name: '舒適', cost: 200000 },
    enjoy: { name: '享受', cost: 600000 },
  };
  const OLD_ROUNDS = (st) => (st.quick ? 3 : 5);

  // 一回合相當於完整模式的幾回合：快速模式的時間效果、自然變化要放大
  function roundScale(st, years) {
    if (!st.quick) return 1;
    const s = stageOf(st);
    const base = s.to == null ? 5 : s.rounds > 1 ? (s.to - s.from) / (s.rounds - 1) : 1;
    return clamp(years / base, 1, 4);
  }

  // 依階段排出每一回合的年齡（老年的回合等算出壽命後再補上）
  function buildSchedule(quick) {
    const list = [];
    if (quick) {
      D.stages.forEach((s) => (QUICK_AGES[s.id] || []).forEach((age) => list.push({ stage: s.id, age })));
      return list;
    }
    D.stages.forEach((s) => {
      if (s.to == null) return;
      for (let i = 0; i < s.rounds; i++) {
        const age = s.rounds === 1 ? s.from : Math.round(s.from + (i * (s.to - s.from)) / (s.rounds - 1));
        list.push({ stage: s.id, age });
      }
    });
    return list;
  }

  // ───────── 數值變化 ─────────
  function applyEffects(st, eff, deltas) {
    const out = {};
    if (!eff) return out;
    Object.keys(eff).forEach((k) => {
      const v = eff[k];
      if (!v) return;
      if (STAT_KEYS.includes(k)) {
        const before = st.stats[k];
        // 數值越高越難再往上（高手要更努力才能更進步）
        const gain = v > 0 ? v * clamp((110 - before) / 80, 0.15, 1) : v;
        const max = k === 'health' && st.flags.overweight ? 80 : 100; // 體重過重時健康上限 80
        let next = before + gain;
        if (v > 0) next = Math.min(next, Math.max(max, before));
        st.stats[k] = clamp(next, 0, 100);
        out[k] = Math.round(st.stats[k] - before);
      } else if (k === 'money') {
        st.money += v;
        out.money = v;
      } else if (k === 'lang') {
        const before = st.lang;
        st.lang = clamp(st.lang + v, 0, 100);
        out.lang = Math.round(st.lang - before);
      } else if (k === 'portfolio') {
        st.portfolio += v;
        out.portfolio = v;
      }
    });
    if (deltas) Object.keys(out).forEach((k) => (deltas[k] = (deltas[k] || 0) + out[k]));
    st.maxMoney = Math.max(st.maxMoney, st.money);
    if (!LG.money) st.maxDebt = Math.min(st.maxDebt, st.money); // 有金錢系統時，在自動解約定存之後才記錄
    st.minStudy = Math.min(st.minStudy, st.stats.study);
    return out;
  }

  // ───────── 工作適任度 ─────────
  // 每份工作都有「做得好」需要的數值；不夠時會壓力大（stress）或收入變少（pay）
  function jobFit(st, job) {
    const out = { stress: [], pay: [], gap: { stress: 0, pay: 0 } };
    (job && job.fit ? job.fit : []).forEach(([s, min, kind]) => {
      const have = Math.round(st.stats[s]);
      if (have >= min) return;
      out[kind].push({ s, min, have, name: D.statName[s] });
      out.gap[kind] += min - have;
    });
    return out;
  }
  const fitPayMult = (f) => (f.pay.length ? Math.max(0.55, 1 - 0.1 - f.gap.pay / 50) : 1);

  // ───────── 金錢結算 ─────────
  function jobSalary(st, job, key) {
    let m;
    if (Array.isArray(job.salary)) {
      const r = rng(st, key);
      let x = r.next();
      if (job.skew) x = x * x * x; // 大多數人收入偏低，少數人很高
      m = job.salary[0] + (job.salary[1] - job.salary[0]) * x;
    } else m = job.salary * D.payCurve(job, jobExp(st, job));
    return m;
  }

  // 年資：同一個工作算全部，同類的其他工作算一半（換到完全不同的行業就要從頭來）
  function jobExp(st, job) {
    if (!st.jobYears) st.jobYears = st.job ? { [st.job]: Math.max(0, st.age - st.jobStart) } : {}; // 舊存檔
    return Object.keys(st.jobYears).reduce((s, id) => {
      const j = D.jobById[id];
      return s + (id === job.id ? 1 : j && j.cat === job.cat ? 0.5 : 0) * st.jobYears[id];
    }, 0);
  }
  const isPublic = (j) => j.stable || ['teacher', 'police', 'firefighter', 'soldier'].includes(j.id);

  const MIN_WAGE = 29500; // 2026 年基本工資（月薪）

  // 綜合所得稅：年薪扣掉免稅額與扣除額（約 44.6 萬）後，依級距累進
  const TAX_BRACKETS = [[590000, 0.05], [1330000, 0.12], [2660000, 0.2], [4980000, 0.3], [Infinity, 0.4]];
  function incomeTax(yearly, infl) {
    let taxable = yearly - 446000 * infl;
    let tax = 0, low = 0;
    for (const [top, rate] of TAX_BRACKETS) {
      if (taxable <= 0) break;
      const part = Math.min(taxable, (top - low) * infl);
      tax += part * rate;
      taxable -= part;
      low = top;
    }
    return tax;
  }

  // 每回合收支結算：收入（零用錢或薪水、股息）− 生活費 − 房租或房貸 − 保險 − 孝親費 − 各種貸款
  // 結果存成「錢從哪裡來、去了哪裡」的清單，畫面用條圖呈現
  function settleMoney(st, years, notes) {
    if (years <= 0) return 0;
    const fam = D.families.find((f) => f.id === st.family);
    const reg = D.regions.find((r) => r.id === st.region);
    const flow = { in: [], out: [] };
    const add = (side, label, v) => {
      v = Math.round(v);
      if (v <= 0) return;
      const ex = flow[side].find((x) => x.label === label);
      if (ex) ex.v += v;
      else flow[side].push({ label, v });
    };
    const a = st.age;
    // 結婚後兩人分擔：兩個人一起生活的開銷約是一個人的 1.5 倍，各付一半＝0.75；房子大一點，房租各付約 0.65
    const married = st.home && st.home.partner === 'married';
    const share = married ? 0.75 : 1;
    const rentShare = married ? 0.65 : 1;
    const frugal = st.money < 0 ? 0.8 : 1; // 有卡債時會省吃儉用
    let income = 0;
    if (st.status === 'work' && st.job) {
      const job = D.jobById[st.job];
      const monthly = jobSalary(st, job, 'salary-' + st.round);
      // 記下做最久的那份工作（結局用）
      const tenure = a - st.jobStart;
      if (!st.longJob || tenure > st.longJob.years) st.longJob = { id: st.job, years: tenure };
      // 公式與資料來源寫在 js/data/pay.js：
      // 全國平均月薪 × 年資 × 學歷與技能 × 地區 × 升遷加薪 × 能力 × 物價，另外加年終、獎金與加班費
      const steps = []; // 給畫面顯示「薪水怎麼算出來的」
      const fixed = !Array.isArray(job.salary);
      const infl = st.costMult;
      const exp = jobExp(st, job) + years / 2; // 這段時間中間點的年資
      const curve = D.payCurve(job, exp);
      let base = fixed ? job.salary : monthly; // 收入不固定的工作，這次抽到的收入
      let mult = curve;
      steps.push([`年資 ${Math.round(exp)} 年`, curve]);
      D.paySkills(st, job).forEach(([n, m]) => { mult *= m; steps.push([n, m]); });
      // 公務員、老師、警消、軍人全國同一套俸給，不受地區影響
      if (!isPublic(job)) {
        const north = D.regions.find((r) => r.id === 'north');
        const at = st.flags.moved_north && !st.flags.home_town ? north : reg;
        const m = at.salary * (job.tech && at.techBonus ? at.techBonus : 1);
        if (Math.abs(m - 1) > 0.001) { mult *= m; steps.push([`在${at.name}工作`, m]); }
        if (fixed && !['professor', 'pilot', 'attendant'].includes(job.id)) {
          if (!st.workplace || st.workplace.job !== job.id) st.workplace = { job: job.id, size: D.pickWorkplace(rng(st, `workplace-${st.round}-${job.id}`).next(), st.stats.study) };
          const wp = D.workplaces.find((x) => x.id === st.workplace.size);
          const wm = job.salary < 4 ? wp.flat : wp.mult; // 基層工作大小單位差不多
          mult *= wm;
          steps.push([wp.name, wm]);
        }
        // 主計總處統計：薪水在 40 幾歲最高，之後慢慢下降
        if (a > 50) { const old = Math.max(0.85, 1 - 0.012 * (a - 50)); mult *= old; steps.push(['50 歲以後', old]); }
      }
      // 加薪有上限：全國平均已經包含主管，所以基層工作最多 +20%，其他工作最多 +40%（主管、外派、挖角加起來）
      const bonus = Math.min(st.salaryBonus, D.payAvg(job) < 4 ? 0.2 : 0.4);
      // 全國平均裡有一部分是升遷過的人，所以還沒升遷的人會比平均低一點
      const promo = (D.payAvg(job) < 4 || !fixed ? 0.97 : 0.88) + bonus;
      if (Math.abs(promo - 1) > 0.001) { mult *= promo; steps.push([bonus ? '升遷與加薪' : '還沒升遷', promo]); }
      // 能力表現看學力和人緣
      const merit = clamp(1 + (st.stats.study - 60) / 400 + (st.stats.social - 60) / 600, 0.88, 1.15);
      const fit = jobFit(st, job);
      const fitMult = fitPayMult(fit);
      mult *= merit * fitMult;
      if (Math.abs(merit * fitMult - 1) >= 0.01) steps.push(['能力表現', merit * fitMult]);
      // 同一種工作裡，領最多的人大約是平均的 2 倍；平均越高的工作，倍數越小
      const cap = D.payCap(job);
      if (fixed && mult > cap) { steps.push(['這一行的薪水上限', cap / mult]); mult = cap; }
      if (infl > 1.001) steps.push(['物價調整', infl]);
      let pay = base * 10000 * mult * infl; // 每月
      // 領固定月薪的工作，不能低於基本工資（2026 年每月 29,500 元）；接案、創業、網紅這類收入不固定的工作沒有保障
      const floor = fixed && pay < MIN_WAGE * infl;
      if (floor) pay = MIN_WAGE * infl;
      const extra = fixed ? pay * D.payOf[job.id].bonusM : 0; // 一年的年終、獎金與加班費
      income = (pay * 12 + extra) * years;
      st.lastSalary = income / years / 12 / infl / 10000; // 每月平均收入（萬），銀行看這個
      st.rd.payCalc = { job: job.name, base, fixed, steps, pay: Math.round(pay), floor };
      if (fitMult < 0.97 && !floor) {
        const lack = fit.pay.map((x) => `${x.name}只有 ${x.have}（要 ${x.min}）`).join('、');
        notes.push({ type: 'bad', text: `當${job.name}需要好的${fit.pay.map((x) => x.name).join('和')}，你的${lack}，客人和案子變少，收入少了 ${Math.round((1 - fitMult) * 100)}%。` });
      }
      st.jobYears[job.id] = (st.jobYears[job.id] || 0) + years;
      // 收入不固定的工作連續兩次收入很低：問問看要不要換工作
      st.lowPay = job.skew && monthly < 2.6 ? (st.lowPay || 0) + 1 : 0;
      if (st.lowPay >= 2) {
        st.lowPay = 0;
        notes.push({ type: 'bad', text: `當${job.name}的收入一直很不穩定，連生活費都不太夠。要不要想想其他工作？` });
        st.rd.forceJobs = true;
      }
      add('in', '薪水', pay * 12 * years);
      add('in', '年終、獎金與加班費', extra * years);
      // 勞健保（自付約 3.5%）與綜合所得稅（累進稅率）
      add('out', '勞健保費', income * 0.035);
      // 退休金的準備：依工作身分累積年資和帳戶（規則在 js/pension.js）
      LG.pension.work(st, job, pay, years, add);
      add('out', '所得稅', incomeTax(income / years, st.costMult) * years);
      const rent = st.flags.house || st.flags.home_town ? 0 : 7000 * reg.rent * (st.flags.moved_north ? 2 : 1) * st.rentMult;
      add('out', '生活費', 14000 * st.costMult * 12 * years * share * frugal);
      add('out', '房租', rent * 12 * years * rentShare);
    } else if (st.status === 'retired') {
      // 退休金依做過的工作、年資、薪水、自提和幾歲開始領來算（規則在 js/pension.js）
      const rows = LG.pension.retired(st, years);
      rows.forEach(([label, m]) => add('in', label, m * 12 * years));
      income = rows.reduce((s, x) => s + x[1], 0) * 12 * years;
      st.rd.pension = rows.map(([label, m, why]) => [label, Math.round(m), why]);
      if (st.pen && st.pen.potDone && !st.pen.potTold) {
        st.pen.potTold = true;
        notes.push({ type: 'info', text: '退休金個人帳戶的錢領完了，之後要靠年金和自己的存款生活。' });
      }
      // 搬回老家：住自己家的老房子，不用付房租，生活費也比較低
      const live = 20000 * (st.flags.home_town ? 0.85 : 1);
      add('out', '生活費', live * st.costMult * 12 * years * share * frugal);
      if (st.flags.retire_travel && a - years < 80) add('out', '退休旅行', 40000 * st.costMult * years);
      // 沒買房子、也沒搬回老家的人，退休後還是要付房租
      if (!st.flags.house && !st.flags.home_town) add('out', '房租', 7000 * reg.rent * (st.flags.moved_north ? 2 : 1) * st.rentMult * 12 * years * rentShare);
    } else if (st.status === 'seeking') {
      add('out', '生活費', 8000 * st.costMult * 12 * years * frugal); // 找工作時住家裡、省著用
    } else if (a >= 7 && a <= 18) {
      const per = a <= 12 ? 6000 : a <= 15 ? 10000 : 15000;
      add('in', '零用錢與紅包', (per * fam.allowance + 2000) * years);
    }
    if (a >= 30 && a < 60 && st.status !== 'student') {
      const care = st.home && st.home.care && st.home.care.grand ? 1.5 : 1;
      add('out', '孝親費', 5000 * 12 * years * care);
    }
    if (st.flags.daily_tea && a >= 18) add('out', '手搖飲', 20000 * st.costMult * years);
    if (st.flags.chronic && a >= 18) add('out', '醫藥費', 24000 * st.costMult * years); // 慢性病每年的醫藥費
    const invChange = LG.money ? LG.money.yearly(st, years, add, notes) : 0;
    // 收入越高，生活開銷通常也越高：扣掉其他支出後，多出來的錢會花掉一部分。
    // 花掉多少看理財力：理財力 20 約花 72%，50 約花 60%，80 約花 48%；有「先存再花」習慣再少花 10%。
    const sumOut = flow.out.reduce((s, x) => s + x.v, 0);
    const sumIn = flow.in.reduce((s, x) => s + x.v, 0);
    if (st.status === 'work') {
      const rate = clamp(0.8 - st.stats.finance / 250, 0.45, 0.75) - (st.flags.saver ? 0.1 : 0);
      add('out', '吃喝玩樂與購物', Math.max(0, sumIn - sumOut) * rate);
    }
    // 退休後的生活花費：照玩家選的生活方式扣；付不起時，這幾年先改過比較省的生活
    if (st.status === 'retired' && st.retireStyle) {
      const have = (LG.money ? LG.money.liquid(st) : st.money) + sumIn - sumOut;
      const order = ['enjoy', 'comfort', 'thrift'];
      const want = st.retireStyle;
      const got = order.slice(order.indexOf(want)).find((id) => id === 'thrift' || have >= RETIRE_STYLE[id].cost * st.costMult * years);
      if (got !== want) notes.push({ type: 'bad', text: `存款不夠過「${RETIRE_STYLE[want].name}」的退休生活，這幾年先改成「${RETIRE_STYLE[got].name}」。` });
      add('out', `${RETIRE_STYLE[got].name}生活`, RETIRE_STYLE[got].cost * st.costMult * years);
    }
    let net = flow.in.reduce((s, x) => s + x.v, 0) - flow.out.reduce((s, x) => s + x.v, 0);
    st.money += net;
    if (LG.money) LG.money.afterSettle(st, years, net, notes, add);
    net = flow.in.reduce((s, x) => s + x.v, 0) - flow.out.reduce((s, x) => s + x.v, 0);
    st.maxMoney = Math.max(st.maxMoney, LG.money ? LG.money.netWorth(st) : st.money);
    st.maxDebt = Math.min(st.maxDebt, st.money);
    if (flow.in.length || flow.out.length) notes.unshift({ type: 'money', years, from: st.prevAge, to: a, flow, net, inv: Math.round(invChange), pay: income && st.status === 'work' && st.rd ? st.rd.payCalc : null, pension: st.status === 'retired' && st.rd ? st.rd.pension : null });
    return net;
  }

  // ───────── 回合開始 ─────────
  function startRound(st) {
    const cur = st.schedule[st.round];
    st.prevAge = st.round === 0 ? 0 : st.schedule[st.round - 1].age;
    st.age = cur.age;
    const years = st.age - st.prevAge;
    const rd = (st.rd = { notes: [], deltas: {}, queue: [], current: null, result: null, doneGates: {}, forceJobs: false, burnout: false, noJobGate: false, tips: [], events: [], evIdx: 0 });
    // 受傷休養：這回合的時間點數變少
    rd.points = Math.max(1, 3 - (st.timePenalty || 0));
    rd.k = roundScale(st, years);
    if (st.timePenalty) rd.notes.push({ type: 'bad', text: `你還在休養，今年只有 ${rd.points} 點時間。` });
    st.timePenalty = 0;

    // 求學身分
    if (st.age >= 7 && st.status === 'child' && st.age > 15) st.status = 'student';

    // 自然變化：不經營就會慢慢下降；年紀大了健康也會下降
    if (st.round > 0) {
      const drift = { happy: -2, social: -1 };
      if (st.age < 18) drift.health = 1; // 成長中的孩子身體越來越強壯
      else if (st.age >= 65) drift.health = -2;
      else if (st.age >= 40) drift.health = -1;
      if (st.age >= 23 && !st.remedial) drift.study = -1;
      if (rd.k > 1) Object.keys(drift).forEach((k) => (drift[k] = Math.round(drift[k] * rd.k)));
      applyEffects(st, drift, rd.deltas);
    }

    settleMoney(st, years, rd.notes);

    // 工作適任度：能力跟不上工作要求，壓力會很大
    if (st.round > 0 && st.status === 'work' && st.job) {
      const job = D.jobById[st.job];
      const fit = jobFit(st, job);
      if (fit.stress.length) {
        const g = fit.gap.stress;
        const hit = { health: -Math.round(Math.min(4, 1 + g / 10) * rd.k), happy: -Math.round(Math.min(6, 2 + g / 6) * rd.k) };
        applyEffects(st, hit, rd.deltas);
        const lack = fit.stress.map((x) => `${x.name}只有 ${x.have}（要 ${x.min}）`).join('、');
        rd.notes.push({ type: 'bad', text: `當${job.name}，你的${lack}，工作常常跟不上，壓力好大（健康 ${hit.health}、快樂 ${hit.happy}）。可以多花時間提升，或考慮換工作。` });
      }
    }

    // 沉迷手機：每回合學力 −5、健康 −3，直到設定使用時間
    if (st.flags.addicted) {
      applyEffects(st, { study: -5, health: -3 }, rd.deltas);
      rd.notes.push({ type: 'bad', text: '你還在沉迷手機，學力 −5、健康 −3。' });
    }

    // 景氣循環（成年後）
    if (st.age >= 23) {
      const er = rng(st, 'economy-' + st.round).next();
      const nextEco = er < 0.15 ? 'bust' : er < 0.3 ? 'boom' : 'normal';
      if (nextEco !== st.economy) {
        if (nextEco === 'bust') rd.notes.push({ type: 'news', text: '新聞：景氣變差了，公司裁員的機會變成兩倍。有緊急預備金的人比較不怕。' });
        if (nextEco === 'boom') {
          rd.notes.push({ type: 'news', text: `新聞：景氣很好！${st.job ? '公司幫大家加薪 5%。' : '很多公司在徵人。'}` });
          if (st.job) st.salaryBonus += 0.05;
        }
      }
      st.economy = nextEco;
    }

    // 社會變化：AI 浪潮
    if (st.age >= 35 && !st.flags.ai_wave) {
      st.flags.ai_wave = true;
      rd.notes.push({ type: 'news', text: '新聞：AI 浪潮來了！有些工作需求下降，也出現了新工作，例如 AI 工程師。' });
      // 已經有能力當 AI 工程師的人，馬上可以看看要不要換工作
      if (st.job && C.evaluate(st, D.jobById.ai_eng.req).ok) rd.forceJobs = true;
    }

    // 夜校／空中大學進度
    if (st.remedial) {
      applyEffects(st, { happy: -3, study: 2 }, rd.deltas);
      st.remedial.roundsLeft--;
      if (st.remedial.roundsLeft <= 0) {
        const to = st.edu.level <= 1 ? '高中' : st.edu.history.includes('高職') ? '科大' : '大學';
        addEdu(st, to);
        st.remedial = null;
        st.flags.remedial_done = true;
        rd.notes.push({ type: 'good', text: `你白天工作、晚上讀書，終於拿到「${to}」學歷了！現在可以看看有沒有更想做的工作。` });
        rd.forceJobs = true;
      } else rd.notes.push({ type: 'info', text: `夜間部還要再讀 ${st.remedial.roundsLeft} 回合，辛苦了！（快樂 −3）` });
    }

    // 職業運動員退役
    if (st.job) {
      const job = D.jobById[st.job];
      if (job.retireAt && st.age >= job.retireAt) {
        rd.notes.push({ type: 'info', text: `${job.name}的生涯告一段落，你要找第二份工作了。` });
        st.job = null;
        st.status = 'seeking';
      }
    }

    // 65 歲一定退休
    if (st.age >= 65 && st.status === 'seeking') retire(st); // 找工作中的人到 65 歲也開始領退休金
    if (st.job && st.age >= 65 && st.status === 'work') {
      retire(st);
      rd.notes.push({ type: 'info', text: '你到了 65 歲，正式退休了，開始領退休金。' });
    }

    // 快樂太低會倦怠
    if (st.stats.happy < 15) {
      rd.burnout = true;
      applyEffects(st, { happy: 8 }, rd.deltas);
      rd.notes.push({ type: 'bad', text: '你覺得好累、什麼都不想做（倦怠），這回合只能休息。記得照顧自己的心情喔！' });
    }

    // 記錄歷史，算平均用
    ['study', 'health', 'social', 'happy'].forEach((k) => st.hist[k].push(st.stats[k]));

    // 抽一般選擇卡，再放進成家、小孩、寵物、卡債等卡片
    drawCards(st);
    if (LG.money) LG.money.onRoundStart(st, years);
    st.phase = 'intro';
  }

  function stageMatch(card, sid) {
    return card.stage === sid || (card.stages && card.stages.includes(sid));
  }

  function cardEligible(st, card) {
    if (!stageMatch(card, stageOf(st).id)) return false;
    if (card.ages && (st.age < card.ages[0] || st.age > card.ages[1])) return false;
    if (!card.repeat && st.usedCards.includes(card.id)) return false;
    if (card.when && !C.evaluate(st, card.when).ok) return false;
    return true;
  }

  function drawCards(st) {
    const r = rng(st, 'cards-' + st.round);
    const pool = D.cards.filter((c) => !c.manual && cardEligible(st, c));
    // 快速模式回合少，考證照的卡片保證出現兩次，不然很多技術工作永遠當不到
    const need = (c) => c.must || (st.quick && c.id === 'certify' && (st.certSeen || 0) < 2);
    const must = pool.filter(need);
    const rest = r.shuffle(pool.filter((c) => !need(c)));
    if (must.some((c) => c.id === 'certify')) st.certSeen = (st.certSeen || 0) + 1;
    const n = st.quick ? 1 : r.chance(0.5) ? 2 : 1;
    const picked = must.concat(rest.slice(0, Math.max(0, n - must.length)));
    st.rd.queue = picked.map((c) => c.id);
  }

  // ───────── 時間分配 ─────────
  function availableActions(st) {
    return D.actions.filter((a) => st.age >= a.ages[0] && st.age <= a.ages[1] && (!a.needJob || st.job));
  }

  const DIMINISH = [1, 0.6, 0.3];
  function applyTime(st, picks) {
    const rd = st.rd;
    const total = Object.values(picks).reduce((a, b) => a + b, 0);
    if (total !== rd.points) throw new Error(`時間點數要剛好 ${rd.points} 點`);
    // 行動也會養成習慣，影響之後的事件
    if (picks.exercise) st.flags.exercise_habit = true;
    if (picks.club) st.flags.club_habit = true;
    if (picks.parttime) st.flags.parttimer = true;
    if (picks.exercise >= 2 && st.flags.overweight) {
      delete st.flags.overweight;
      rd.notes.push({ type: 'good', text: '你持續運動，體重恢復正常了！健康上限回到 100。' });
    }
    Object.keys(picks).forEach((id) => {
      const n = picks[id];
      if (!n) return;
      const act = D.actions.find((a) => a.id === id);
      let mult = 0;
      for (let i = 0; i < n; i++) mult += DIMINISH[i];
      mult *= (rd.k || 1) * (st.quick ? 1.3 : 1); // 快速模式：一回合代表好幾年，選擇卡也比較少
      if (st.lastActions.includes(id)) mult *= 0.8; // 連續兩年做同一件事，效果遞減
      const eff = {};
      Object.keys(act.effects).forEach((k) => {
        const v = act.effects[k] * mult;
        eff[k] = k === 'portfolio' ? n * act.effects[k] : Math.round(v);
      });
      if (act.money === 'parttime') eff.money = 20000 * n * (rd.k || 1);
      if (act.money === 'overtime' && st.job) eff.money = Math.round(jobSalary(st, D.jobById[st.job], 'ot-' + st.round) * 10000 * 0.8 * n * (rd.k || 1));
      if (act.flag) st.flags[act.flag] = true;
      if (id === 'learn') st.learnCount = (st.learnCount || 0) + 1;
      applyEffects(st, eff, rd.deltas);
    });
    // 3 點全部讀書或加班：太拚了，扣健康和快樂
    if (picks.homework === 3 || picks.overtime === 3) {
      applyEffects(st, { health: -3, happy: -4 }, rd.deltas);
      rd.notes.push({ type: 'bad', text: '整年都在讀書（或加班），身體和心情都累壞了（健康 −3、快樂 −4）。均衡一點比較好！' });
    }
    if (LG.money) LG.money.onTime(st, picks);
    st.lastActions = Object.keys(picks).filter((k) => picks[k] > 0);
    Object.keys(picks).forEach((k) => (st.actCount[k] = (st.actCount[k] || 0) + picks[k] * (rd.k || 1)));
    rd.timePicks = picks;
    st.choices++;
    afterTime(st);
  }

  // 快速模式：不做時間分配，改選「這幾年的生活重心」，自動換成 3 點時間
  // 每一格寫好幾個行動，用第一個現在能做的
  const PRESETS = [
    { id: 'study', icon: '📖', name: '認真讀書', slots: ['homework|learn|reading', 'homework|learn|reading', 'reading|english|rest'] },
    { id: 'health', icon: '🏃', name: '健康活力', slots: ['exercise', 'exercise', 'rest'] },
    { id: 'people', icon: '🤝', name: '朋友與家人', slots: ['friends|family', 'family|play', 'club|volunteer|play'] },
    { id: 'balance', icon: '⚖️', name: '均衡生活', slots: ['homework|learn|reading|play', 'exercise', 'friends|family'] },
    { id: 'money', icon: '🧾', name: '理財與防詐', slots: ['money', 'news', 'reading'], minAge: 10 },
    { id: 'work', icon: '💻', name: '拚工作賺錢', slots: ['overtime', 'overtime', 'rest'], needJob: true },
    { id: 'fun', icon: '🎮', name: '盡情玩樂', slots: ['play', 'play', 'friends|family'] },
  ];
  function quickPresets(st) {
    const can = availableActions(st).map((a) => a.id);
    // 主要行動（第一格）現在還不能做的生活方式先不顯示，例如 3 歲還不能讀書
    return PRESETS.filter((p) => (!p.minAge || st.age >= p.minAge) && (!p.needJob || st.job) && p.slots[0].split('|').some((x) => can.includes(x)))
      .map((p) => {
        const picks = {};
        p.slots.slice(0, st.rd.points).forEach((slot) => {
          const id = slot.split('|').find((x) => can.includes(x));
          if (id) picks[id] = (picks[id] || 0) + 1;
        });
        const used = Object.values(picks).reduce((a, b) => a + b, 0);
        if (used < st.rd.points) picks.rest = (picks.rest || 0) + st.rd.points - used;
        const list = Object.keys(picks).map((id) => D.actions.find((a) => a.id === id).name + (picks[id] > 1 ? ` ×${picks[id]}` : ''));
        return { ...p, picks, list };
      });
  }

  function skipTime(st) {
    afterTime(st);
  }

  // 時間分配後：機率事件檢定 → 選擇卡
  function afterTime(st) {
    if (LG.events && LG.events.roll(st)) {
      st.phase = 'events';
      return;
    }
    st.phase = 'cards';
    nextCard(st);
  }

  // ───────── 升學、兵役、求職等關卡 ─────────
  function addEdu(st, name) {
    if (!st.edu.history.includes(name)) st.edu.history.push(name);
    st.edu.level = Math.max(st.edu.level, D.edu[name]);
  }

  function retire(st) {
    st.job = null;
    st.status = 'retired';
    st.flags.retired = true;
  }

  function examScore(st, key, extra) {
    const luck = rng(st, key).int(-5, 5);
    return { score: Math.round(st.stats.study + luck + (extra || 0)), luck };
  }

  function gate(st) {
    const a = st.age;
    const rd = st.rd;
    const once = (id) => !rd.doneGates[id];

    if (a === 12 && !st.flags.g_junior && once('g_junior')) {
      return {
        id: 'g_junior', mapKey: 'junior', gate: true, icon: '🏫', title: '要讀哪一所國中？',
        text: '國小快畢業了，要決定讀哪一所國中。',
        options: [
          { label: '讀學區的公立國中', effects: { happy: 2, social: 2 }, set: { flags: ['g_junior'] }, result: '你和很多國小同學一起升上國中。' },
          { label: '考私立國中', req: [{ s: 'study', min: 60 }], tier: 1, effects: { study: 5, happy: -3, social: -1 }, set: { flags: ['g_junior', 'private_jh'] }, result: '你考上了私立國中，課業比較重，學費也比較高。' },
        ],
        tip: '公立、私立國中各有優點，適合自己最重要。',
      };
    }

    if (a === 15 && !st.track && once('g_huikao')) {
      const { score, luck } = examScore(st, 'huikao');
      const ctx = { score, scoreName: '會考成績' };
      return {
        id: 'g_huikao', mapKey: 'huikao', gate: true, icon: '📝', title: '國中教育會考放榜了！',
        text: `你的學力是 ${Math.round(st.stats.study)}，考試當天的運氣 ${luck >= 0 ? '+' : ''}${luck}，會考成績換算為 ${score} 分。要填哪一個志願？`,
        ctx,
        options: [
          { label: '前段高中', req: [{ score: 85 }], tier: 4, effects: { study: 3, happy: 2 }, set: { track: '高中', status: 'student', edu: '國中', flags: ['top_hs'] }, result: '你考上了前段高中！' },
          { label: '一般高中', req: [{ score: 65 }], tier: 3, effects: { happy: 2 }, set: { track: '高中', status: 'student', edu: '國中' }, result: '你考上了高中。' },
          { label: '社區高中', req: [{ score: 45 }], tier: 2, effects: { happy: 1, social: 2 }, set: { track: '高中', status: 'student', edu: '國中' }, result: '你在離家近的社區高中讀書。' },
          { label: '高職熱門科', req: [{ score: 45 }], tier: 2, effects: { happy: 2 }, set: { track: '高職', status: 'student', edu: '國中' }, result: '你考上了高職熱門科系。' },
          { label: '高職', tier: 1, effects: { happy: 1 }, set: { track: '高職', status: 'student', edu: '國中' }, result: '你進入高職，開始學一技之長。' },
          { label: '五專（護理、商業、機械…）', tier: 1, effects: { happy: 1 }, set: { track: '五專', status: 'student', edu: '國中' }, result: '你進入五專，五年後就是專科學歷。' },
          { label: '特色招生（藝術班、體育班）', req: [{ any: [{ talent: 'art' }, { talent: 'sports' }] }], tier: 3, effects: { happy: 4 }, set: { track: '高中', status: 'student', edu: '國中', flags: ['special_class'] }, result: '你靠天賦考進了特色班！' },
        ],
        tip: '考試當天會有運氣，但平常實力越高，就越不怕當天失常。',
      };
    }

    if (a === 18 && st.track === '高中' && once('g_college')) {
      const bonus = Math.min(st.portfolio, 6);
      const { score, luck } = examScore(st, 'gsat', bonus);
      const ctx = { score, scoreName: '升學成績' };
      return {
        id: 'g_college', mapKey: 'gsat', gate: true, icon: '🎓', title: '學測成績出來了！',
        text: `你的學力 ${Math.round(st.stats.study)}，考試運氣 ${luck >= 0 ? '+' : ''}${luck}，學習歷程讓個人申請加 ${bonus} 分，換算為 ${score} 分。你要怎麼選？`,
        ctx,
        options: [
          { label: '醫學系、牙醫系', req: [{ score: 90 }, { flag: 'stream_3' }], tier: 5, effects: { study: 3 }, set: { track: 'univ', edu: '高中', flags: ['major_med'] }, result: '你考上了醫學系（牙醫系）！以後可以當醫師或牙醫，接下來要讀很多年的書。' },
          { label: '頂尖大學熱門系', req: [{ score: 75 }], tier: 4, effects: { study: 2, happy: 2 }, set: { track: 'univ', edu: '高中' }, result: '你考上了頂尖大學！' },
          { label: '一般大學', req: [{ score: 55 }], tier: 3, effects: { happy: 2 }, set: { track: 'univ', edu: '高中' }, result: '你考上了大學。' },
          { label: '私立大學', req: [{ score: 40 }], tier: 2, effects: { happy: 1, money: -50000 }, set: { track: 'univ', edu: '高中' }, result: '你進入私立大學，學費比較高。' },
          { label: '科技大學', req: [{ score: 40 }], tier: 2, effects: { happy: 1 }, set: { track: 'tech', edu: '高中' }, result: '你進入科技大學，學習實用的技術。' },
          { label: '先去工作', tier: 0, effects: { finance: 2 }, set: { track: null, status: 'seeking', edu: '高中' }, result: '你決定先出社會工作。之後也可以讀夜間部。' },
        ],
        tip: '升大學有繁星推薦、個人申請、分科測驗等不同管道。',
      };
    }

    if (a === 18 && st.track === '高職' && once('g_college')) {
      const { score, luck } = examScore(st, 'tvee');
      const ctx = { score, scoreName: '統測成績' };
      return {
        id: 'g_college', mapKey: 'tvee', gate: true, icon: '🎓', title: '統測成績出來了！',
        text: `你的學力 ${Math.round(st.stats.study)}，考試運氣 ${luck >= 0 ? '+' : ''}${luck}，統測換算為 ${score} 分。你要怎麼選？`,
        ctx,
        options: [
          { label: '技優甄審：頂尖科大', req: [{ flag: 'cert_b' }], tier: 4, effects: { happy: 4 }, set: { track: 'tech', edu: '高職' }, result: '你靠乙級證照走技優甄審，直接上頂尖科大！' },
          { label: '頂尖科大熱門系', req: [{ score: 70 }], tier: 4, effects: { study: 2, happy: 2 }, set: { track: 'tech', edu: '高職' }, result: '你考上頂尖科大！' },
          { label: '一般科大', req: [{ score: 50 }], tier: 3, effects: { happy: 2 }, set: { track: 'tech', edu: '高職' }, result: '你考上了科技大學。' },
          { label: '私立科大', tier: 2, effects: { happy: 1, money: -50000 }, set: { track: 'tech', edu: '高職' }, result: '你進入私立科大。' },
          { label: '先去工作', tier: 0, effects: { finance: 2 }, set: { track: null, status: 'seeking', edu: '高職' }, result: '你帶著高職學到的技術出社會。' },
        ],
        tip: '有乙級證照或技藝競賽得獎，可以走「技優甄審」，不看統測分數。',
      };
    }

    if (a === 20 && st.track === '五專' && once('g_wuzhuan')) {
      return {
        id: 'g_wuzhuan', mapKey: 'wuzhuan', gate: true, icon: '🎓', title: '五專畢業了！',
        text: '你拿到了專科學歷。接下來要繼續升學還是工作？',
        options: [
          { label: '考二技，再讀兩年拿學士', req: [{ s: 'study', min: 50 }], tier: 2, effects: { study: 2 }, set: { track: 'tech', edu: '五專' }, result: '你考上了二技。' },
          { label: '直接工作', tier: 1, effects: { finance: 2 }, set: { track: null, status: 'seeking', edu: '五專' }, result: '你帶著專業技能進入職場。' },
        ],
        tip: '五專畢業可以直接工作，也可以考二技升大學。',
      };
    }

    if (a === 22 && (st.track === 'univ' || st.track === 'tech') && once('g_graduate')) {
      const deg = st.track === 'univ' ? '大學' : '科大';
      return {
        id: 'g_graduate', mapKey: 'graduate', gate: true, icon: '🎓', title: `${deg}畢業了！`,
        text: '恭喜畢業！接下來想怎麼走？',
        onShow: { edu: deg },
        options: [
          { label: '直接工作', tier: 1, effects: { finance: 1 }, set: { track: null, status: 'seeking', edu: deg }, result: '你準備開始找工作。' },
          { label: '讀研究所', req: [{ s: 'study', min: 70 }], tier: 2, effects: { study: 4 }, set: { track: 'grad', status: 'student', edu: deg, gradYears: 2 }, result: '你考上了研究所。' },
          { label: '出國讀研究所', req: [{ s: 'study', min: 70 }, { lang: 60 }, { money: 300000 }], tier: 3, effects: { study: 4, lang: 15, happy: 3, money: -300000 }, set: { track: 'grad', status: 'student', edu: deg, gradYears: 2, flags: ['abroad'] }, result: '你出國讀書，看見了更大的世界。' },
          { label: '花一年準備國家考試', tier: 1, effects: { study: 6, happy: -2 }, set: { track: null, status: 'seeking', edu: deg }, result: '你埋頭苦讀了一年，學力提升了。' },
        ],
        tip: '研究所不是必要的路，但有些工作（像心理師、AI 工程師）需要。',
      };
    }

    if (st.track === 'grad' && a >= st.gradEnd && once('g_grad_done')) {
      return {
        id: 'g_grad_done', mapKey: 'grad', gate: true, icon: '🎓', title: '研究所畢業了！',
        text: '你拿到了碩士學位。',
        options: [
          { label: '開始工作', tier: 1, effects: { happy: 2 }, set: { track: null, status: 'seeking', edu: '研究所' }, result: '你準備找工作。' },
          { label: '繼續讀博士', req: [{ s: 'study', min: 85 }], tier: 2, effects: { study: 5, happy: -2 }, set: { track: 'phd', status: 'student', edu: '研究所', gradYears: 4 }, result: '你開始了博士班的研究生活。' },
        ],
        tip: '博士要做很多年的研究，大學教授需要博士學位。',
      };
    }

    if (st.track === 'phd' && a >= st.gradEnd && once('g_phd_done')) {
      return {
        id: 'g_phd_done', gate: true, icon: '🎓', title: '博士畢業了！',
        text: '經過多年研究，你拿到了博士學位！',
        options: [{ label: '開始找工作', tier: 1, effects: { happy: 4, study: 3 }, set: { track: null, status: 'seeking', edu: '博士' }, result: '你成為了博士！' }],
        tip: '學無止境，任何年紀都可以學習。',
      };
    }

    if (st.gender === 'm' && !st.served && st.status === 'seeking' && a >= 19 && once('g_military')) {
      return {
        id: 'g_military', gate: true, icon: '🪖', title: '收到兵單了',
        text: '男生要服 1 年義務役。',
        options: [
          { label: '服 1 年義務役', effects: { health: 10, social: 5 }, set: { served: true }, result: '當兵一年，身體變強壯，也交到一群好兄弟。' },
          { label: '簽志願役，把當兵變成職業', req: [{ edu: '高中' }, { s: 'health', min: 60 }], effects: { health: 8, social: 3 }, set: { served: true, job: 'soldier' }, result: '你成為志願役軍人，有穩定的薪水。' },
        ],
        tip: '服兵役讓就業延後一年，但也是鍛鍊身體與團隊合作的經驗。',
      };
    }

    // 退休後想過哪一種生活：決定之後每年多花多少（金額會跟著物價調整）
    if (st.status === 'retired' && !st.retireStyle && once('g_retire_style')) {
      const cost = (id) => C.fmtMoney(Math.round((RETIRE_STYLE[id].cost * st.costMult) / 10000) * 10000);
      return {
        id: 'g_retire_style', art: 'choice_retire_life', gate: true, icon: '🌅', title: '退休後想過哪一種生活？',
        text: '基本的生活費之外，你想多花多少錢在自己身上？這會影響你以後每一年的花費。',
        options: [
          { label: '節儉：只花基本生活費', effects: { finance: 2 }, set: { retireStyle: 'thrift' }, result: '你在公園運動、去圖書館看書，自己煮飯，錢留得比較久。' },
          { label: `舒適：每年多花約 ${cost('comfort')}`, effects: { happy: 3 }, set: { retireStyle: 'comfort' }, result: '你偶爾和朋友上館子、每年出門玩幾趟，日子過得舒服。' },
          { label: `享受：每年多花約 ${cost('enjoy')}`, req: [{ money: Math.round((RETIRE_STYLE.enjoy.cost * 10 * st.costMult) / 100000) * 100000 }], effects: { happy: 6 }, set: { retireStyle: 'enjoy' }, result: '你出國旅行、學新的才藝、常常請家人吃飯，過得很精彩。' },
        ],
        tip: '退休後可能還要生活 20 年以上。每年花多少，會決定存款能用多久。',
      };
    }

    if (st.job && st.status === 'work' && a >= 60 && a < 65 && !st.flags.asked_retire && once('g_retire')) {
      return {
        id: 'g_retire', gate: true, icon: '🌅', title: '要退休了嗎？',
        text: '你工作了好多年。可以現在退休，也可以做到 65 歲。',
        options: [
          { label: '現在退休', effects: { happy: 5, health: 2 }, set: { retire: true, flags: ['asked_retire'] }, result: '你提早退休，多了很多自由時間。（65 歲前退休金比較少）' },
          { label: '做到 65 歲再退休', effects: { finance: 2 }, set: { flags: ['asked_retire'] }, result: '你繼續工作，多存一點退休金。' },
        ],
        tip: '勞保年金 65 歲開始請領，工作越久、每月領越多。',
      };
    }

    if (st.status === 'seeking' && (st.gender === 'f' || st.served) && !rd.noJobGate && once('g_job')) {
      return jobsCard(st, false);
    }

    if (rd.forceJobs && st.status !== 'retired' && once('g_jobchange')) {
      return jobsCard(st, true);
    }
    return null;
  }

  function jobsCard(st, optional) {
    return {
      id: optional ? 'g_jobchange' : 'g_job', gate: true, type: 'jobs', optional, icon: '💼',
      title: optional ? '要換工作嗎？' : '找工作',
      text: optional
        ? '看看現在能選哪些工作。灰色的是還沒達到條件的工作，上面寫著還差什麼。'
        : '你要找第一份（或下一份）工作了！灰色的工作還沒達到條件，上面寫著還差什麼。',
      tip: '鎖住的是「選擇」，不是「價值」。每一種工作都對社會有貢獻。',
    };
  }

  // 取得下一張卡：先看關卡，再看一般卡
  function nextCard(st) {
    const rd = st.rd;
    rd.result = null;
    const g = gate(st);
    if (g) {
      rd.current = g;
      if (g.type === 'jobs') snapForMap(st);
      if (g.onShow && g.onShow.edu) addEdu(st, g.onShow.edu);
      return;
    }
    while (rd.queue.length) {
      const id = rd.queue.shift();
      const card = D.cardById[id];
      if (card && cardEligible(st, card)) {
        rd.current = card;
        return;
      }
    }
    rd.current = null;
    st.phase = 'summary';
  }

  // ───────── 選擇 ─────────
  function optionState(st, card, opt) {
    // 未滿 18 歲要花錢的選項：零用錢不夠就不能選
    const cost = opt.effects && opt.effects.money < 0 ? -opt.effects.money : 0;
    const req = cost && st.age < 18 ? (opt.req || []).concat([{ money: cost }]) : opt.req;
    return C.evaluate(st, req, card.ctx);
  }

  function choose(st, optIndex) {
    const rd = st.rd;
    const card = rd.current;
    const opt = card.options[optIndex];
    const ev = optionState(st, card, opt);
    if (!ev.ok) return false;
    const deltas = {};
    let result = opt.result || '';
    let branch = opt;
    if (opt.chance) {
      const ch = opt.chance;
      const p = ch.p != null ? ch.p : clamp(st.stats[ch.pStat] / 100 + (ch.pAdd || 0), 0.15, 0.9);
      const lucky = rng(st, `chance-${st.round}-${card.id}-${optIndex}`).chance(p);
      branch = lucky ? ch.ok : ch.fail;
      result = branch.result;
      applyEffects(st, opt.effects, deltas);
    }
    applyEffects(st, branch.effects, deltas);
    [opt, branch].forEach((b) => {
      if (b.flag) st.flags[b.flag] = true;
      if (b.flags) b.flags.forEach((f) => (st.flags[f] = true));
      if (b.unflag) delete st.flags[b.unflag];
      if (b.raise) st.salaryBonus += b.raise;
    });
    if (LG.money) {
      LG.money.applyOption(st, opt, deltas);
      if (branch !== opt) LG.money.applyOption(st, branch, deltas);
      LG.money.cover(st, rd.notes);
    }
    if (opt.quitJob && st.job) {
      st.job = null;
      st.status = 'seeking';
      rd.noJobGate = true;
    }
    if (opt.action === 'jobs') rd.forceJobs = true;
    if (opt.action === 'remedial') st.remedial = { roundsLeft: 4 };
    if (card.after === 'jobs_optional' && opt.flag && st.job) rd.forceJobs = true;
    if (opt.set) applySet(st, opt.set);
    if (card.gate) {
      rd.doneGates[card.id] = true;
      recordMissed(st, card, opt);
      recordMap(st, card, opt);
    }
    if (!card.gate && !card.repeat) st.usedCards.push(card.id);
    Object.keys(deltas).forEach((k) => (rd.deltas[k] = (rd.deltas[k] || 0) + deltas[k]));
    st.log.push({ age: st.age, stage: stageOf(st).id, title: card.title, choice: opt.label, result, gate: !!card.gate, icon: card.icon });
    st.choices++;
    rd.result = { deltas, text: result, tip: card.tip, label: opt.label };
    if (card.tip) rd.tips.push(card.tip);
    return true;
  }

  function applySet(st, s) {
    if ('track' in s) st.track = s.track;
    if (s.status) st.status = s.status;
    if (s.edu) addEdu(st, s.edu);
    if (s.gradYears) st.gradEnd = st.age + s.gradYears;
    if (s.served) st.served = true;
    if (s.flags) s.flags.forEach((f) => (st.flags[f] = true));
    if (s.job) takeJob(st, s.job);
    if (s.retire) retire(st);
    if (s.retireStyle) st.retireStyle = s.retireStyle;
  }

  function takeJob(st, jobId) {
    const job = D.jobById[jobId];
    st.job = jobId;
    st.jobStart = st.age;
    st.salaryBonus = 0;
    st.status = 'work';
    if (!st.jobsHad.includes(jobId)) st.jobsHad.push(jobId);
    if (job.grow) applyEffects(st, job.grow, st.rd && st.rd.deltas);
  }

  // 找工作畫面選了某個職業
  function chooseJob(st, jobId) {
    const rd = st.rd;
    const card = rd.current;
    const job = D.jobById[jobId];
    if (!C.evaluate(st, job.req).ok) return false;
    const changed = st.job !== jobId;
    if (changed) takeJob(st, jobId);
    rd.doneGates[card.id] = true;
    // 記下「差一點就能選、而且收入更高」的工作，給結局的「如果重來」用
    const pay = D.payAvg;
    let best = null;
    D.jobs.forEach((j) => {
      if (pay(j) <= pay(job)) return;
      const ev = C.evaluate(st, j.req);
      if (ev.ok) return;
      const failing = ev.items.filter((i) => !i.ok);
      // 只記「學力」不夠的工作，讓建議聚焦在讀書讓選擇變多
      if (failing.length === 1 && failing[0].numeric && failing[0].label.startsWith('學力') && failing[0].gap <= 20) {
        if (!best || failing[0].gap < best.gap) best = { kind: 'job', gap: failing[0].gap, label: failing[0].label, have: failing[0].have, target: j.name, age: st.age };
      }
    });
    if (best) st.missed.push(best);
    st.log.push({ age: st.age, stage: stageOf(st).id, title: card.title, choice: changed ? `成為${job.name}` : `繼續當${job.name}`, result: '', gate: true, icon: job.icon });
    st.choices++;
    rd.result = {
      deltas: {},
      text: changed ? `你成為了${job.name}！${job.desc}` : `你決定繼續當${job.name}。`,
      tip: card.tip,
      label: job.name,
    };
    return true;
  }

  function skipJob(st) {
    const rd = st.rd;
    const card = rd.current;
    rd.doneGates[card.id] = true;
    st.choices++;
    rd.result = {
      deltas: {},
      text: card.optional ? '你決定維持現在的生活。' : '你決定先休息一陣子，之後再找工作。',
      tip: card.tip,
      label: '先不要',
    };
  }

  // 人生地圖用：這個關卡選了哪一條、其他路當時還差什麼
  function recordMap(st, card, opt) {
    if (!card.mapKey) return;
    st.map = st.map || {};
    st.map[card.mapKey] = {
      age: st.age,
      pick: opt.label,
      opts: card.options.map((o) => {
        const ev = C.evaluate(st, o.req, card.ctx);
        return { label: o.label, ok: ev.ok, need: ev.items.filter((i) => !i.ok).map((i) => i.label + (i.have != null ? `（你 ${Math.abs(i.have) >= 10000 ? C.fmtMoney(i.have) : i.have}）` : '')) };
      }),
    };
  }

  // 第一次找工作時的狀態，人生地圖用來顯示每種工作當時還差什麼
  function snapForMap(st) {
    if (st.jobSnap) return;
    st.jobSnap = JSON.parse(JSON.stringify({ age: st.age, stats: st.stats, edu: st.edu, flags: st.flags, lang: st.lang, money: st.money, inv: st.inv, talent: st.talent, gender: st.gender, region: st.region, served: st.served, portfolio: st.portfolio }));
  }

  function recordMissed(st, card, opt) {
    if (opt.tier == null) return;
    let best = null;
    card.options.forEach((o) => {
      if (o.tier == null || o.tier <= opt.tier) return;
      const ev = C.evaluate(st, o.req, card.ctx);
      if (ev.ok) return;
      const failing = ev.items.filter((i) => !i.ok);
      if (failing.length === 1 && failing[0].numeric) {
        const gap = failing[0].gap;
        if (!best || gap < best.gap) best = { kind: 'edu', gap, label: failing[0].label, have: failing[0].have, target: o.label, age: st.age, gateTitle: card.title };
      }
    });
    if (best) st.missed.push(best);
  }

  // 看完結果，前往下一張卡
  function continueAfterResult(st) {
    nextCard(st);
  }

  // ───────── 回合結束 → 下一回合 ─────────
  function endRound(st) {
    const prevStage = stageOf(st);
    st.round++;
    // 進入老年：算出壽命，排出最後幾回合
    if (st.round >= st.schedule.length && !st.deathAge) {
      const avgHealth = avg(st.hist.health);
      const luck = rng(st, 'lifespan').int(-3, 3);
      st.deathAge = clamp(Math.round(75 + avgHealth / 6 + luck), 75, 92);
      const n = OLD_ROUNDS(st);
      for (let i = 0; i < n; i++) {
        st.schedule.push({ stage: 's10', age: Math.round(66 + (i * (st.deathAge - 66)) / (n - 1)) });
      }
    }
    if (st.round >= st.schedule.length) {
      st.phase = 'ending';
      st.ending = computeEnding(st);
      return;
    }
    const nextStage = stageOf(st);
    startRound(st);
    if (nextStage.ch !== prevStage.ch) st.phase = 'chapter';
  }

  function beginLife(st) {
    st.round = 0;
    startRound(st);
    st.phase = 'chapter';
  }

  // ───────── 結局 ─────────
  function avg(arr) {
    return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  }

  function eduName(st) {
    const order = ['博士', '研究所', '大學', '科大', '五專', '高中', '高職', '國中'];
    return order.find((e) => st.edu.history.includes(e)) || '國小';
  }

  // 結局用的職業分類
  const CRAFT_JOBS = ['electrician', 'hvac', 'mechanic', 'cnc', 'chef', 'baker', 'hair', 'nail', 'aircraft', 'semi_equip', 'builder', 'farmer', 'fisher', 'nightmarket', 'eatery', 'trucker'];
  const HELP_JOBS = ['nurse', 'doctor', 'dentist', 'teacher', 'preschool', 'social', 'firefighter', 'police', 'carer', 'pt', 'psych', 'soldier', 'medtech', 'vet'];
  const DREAM_JOBS = ['athlete', 'esports', 'youtuber', 'freelance', 'startup', 'designer'];

  function computeEnding(st) {
    const a = {
      study: avg(st.hist.study), health: avg(st.hist.health),
      social: avg(st.hist.social), happy: avg(st.hist.happy),
    };
    const titles = [];
    const worth = LG.money ? LG.money.netWorth(st) : st.money;
    if ((st.learnCount || 0) >= 6 || st.flags.remedial_done) titles.push({ name: '學無止境', icon: '📚', desc: '成年後選過進修或考證照' });
    if (a.social >= 70) titles.push({ name: '貴人滿天下', icon: '🤝', desc: '人緣平均 ≥ 70' });
    if (a.health >= 70) titles.push({ name: '健康小尖兵', icon: '💪', desc: '健康平均 ≥ 70' });
    if (a.happy >= 70) titles.push({ name: '快樂一生', icon: '😊', desc: '快樂平均 ≥ 70' });
    if (worth >= 10000000) titles.push({ name: '複利魔法師', icon: '🪄', desc: '最後的總資產超過 1,000 萬' });
    if (st.paidLoans.length && !st.loans.length && worth > 0) titles.push({ name: '無債一身輕', icon: '🕊️', desc: '借過錢，也把貸款全部還清了' });
    if (st.maxMoney >= 5000000 && st.maxDebt <= -100000) titles.push({ name: '大起大落', icon: '🎢', desc: '存款曾超過 500 萬也曾經負債' });
    if (st.minStudy < 30 && (st.flags.cert_tech || st.flags.remedial_done) && st.jobsHad.length) titles.push({ name: '浪子回頭', icon: '🌱', desc: '曾經學力低於 30，後來靠進修或證照找到新路' });
    if ((st.flags.cared_parents || st.flags.married) && a.happy >= 65) titles.push({ name: '溫暖的家', icon: '🏡', desc: '成家或照顧過家人，而且一直保持快樂' });
    if (st.home && st.home.petPast.length) titles.push({ name: '毛孩家長', icon: '🐾', desc: '養過寵物，並一直照顧到最後' });
    if (st.ev.scamSpotted >= 3 && st.ev.scammed === 0) titles.push({ name: '防詐達人', icon: '🛡️', desc: '識破 3 次以上詐騙、從未被騙' });
    if (st.ev.honest >= 3 && st.ev.dishonest === 0) titles.push({ name: '正直的人', icon: '⚖️', desc: '品格類的誘惑選擇都選了正直的那個' });
    if (st.flags.bully_told && st.flags.cared_parents) titles.push({ name: '守護者', icon: '🦸', desc: '看到霸凌時告訴老師，也照顧過家人' });

    // 結局類型：依一生「最突出」的面向決定。每一項都換算成差不多的分數尺度：
    // 大約是前 10% 的玩家會拿到 75 分，最高分的那一項就是結局；都不到 68 分就是「平凡的幸福」。
    // （分數基準是用 tools/simulate.js 跑很多局統計出來的）
    const lin = (v, mid, top) => 50 + (25 * (v - mid)) / (top - mid);
    const exp = ['started_biz', 'abroad', 'expat', 'exchange', 'moved_north'].filter((f) => st.flags[f]).length;
    const family = st.home && (st.home.partner === 'married' || st.home.kids.length) ? 3 : 0;
    const cand = [
      { id: 'rich', name: '富足安穩', icon: '💰', score: worth >= 45000000 ? 60 + (15 * Math.log10(worth / 45000000)) / Math.log10(5) : 0, text: '你懂得存錢和理財，晚年過得安穩又自在。' },
      { id: 'scholar', name: '學者之路', icon: '🎓', score: lin(a.study, 57, 78.7) + (st.edu.level >= 5 ? 8 : 0), text: '你一路學習，用知識開出了許多條路。' },
      { id: 'social', name: '溫暖人緣', icon: '🤝', score: lin(a.social, 53, 61.6) + family + (st.flags.cared_parents ? 2 : 0), text: '你身邊總是有朋友和家人，大家都很喜歡你。' },
      { id: 'health', name: '健康長壽', icon: '🌿', score: lin(a.health, 65.7, 74.3) + (st.deathAge >= 88 ? 3 : 0), text: '你照顧好自己的身體，活得健康又有活力。' },
      { id: 'adventure', name: '冒險家', icon: '🧭', score: 45 + exp * 9 + Math.max(0, st.jobsHad.length - 2) * 4, text: '你勇敢嘗試不同的路，人生精彩又豐富。' },
    ];
    // 職業與生活方式的結局：看做最久的那份工作、陪伴家人、防詐和當志工
    const lj = st.longJob && st.longJob.years >= 5 ? st.longJob : null;
    const inSet = (set) => lj && set.includes(lj.id);
    const vol = (st.actCount && st.actCount.volunteer) || 0;
    const kids = st.home ? st.home.kids : [];
    const kidHappy = kids.length ? kids.reduce((s2, k) => s2 + k.happy, 0) / kids.length : 0;
    cand.push(
      { id: 'craft', name: '職人精神', icon: '🛠️', score: inSet(CRAFT_JOBS) ? 42 + Math.min(lj.years, 30) * 0.9 + (st.flags.cert_b ? 5 : 0) : 0, text: `你當了 ${lj ? lj.years : 0} 年的${lj ? D.jobById[lj.id].name : ''}，把一門手藝練到最好，大家都說找你最放心。` },
      { id: 'helper', name: '助人之路', icon: '🤲', score: (inSet(HELP_JOBS) ? 44 + lj.years * 1.0 : 40) + Math.min(vol, 12) * 1.8, text: '你一輩子都在幫助別人：照顧病人、守護安全、陪伴需要的人。這個社會因為你而更溫暖。' },
      { id: 'dream', name: '追夢人', icon: '🌠', score: inSet(DREAM_JOBS) ? 42 + Math.min(lj.years, 25) * 0.9 + (a.happy - 60) / 2 : 0, text: '你沒有走大家都走的路，而是勇敢追自己的夢。有起有落，但你從不後悔。' },
      { id: 'family', name: '兒孫滿堂', icon: '👨‍👩‍👧‍👦', score: st.flags.married && kids.length >= 2 ? 58 + kids.length * 5 + (kidHappy - 55) / 2 : 0, text: '你用心陪伴孩子長大，晚年家裡總是熱熱鬧鬧，孩子們也常常回家看你。' },
      { id: 'guardian', name: '火眼金睛', icon: '🔍', score: st.ev.scamSpotted >= 3 ? 35 + Math.min(st.ev.scamSpotted, 8) * 3 + (st.stats.literacy - 60) / 2 - st.ev.scammed * 10 : 0, text: '詐騙、假消息、奇怪的投資，都逃不過你的眼睛。你不只保護了自己，也提醒了身邊的人。' },
    );
    cand.sort((x, y) => y.score - x.score);
    // 晚年還背著很多債：不管其他表現多好，都是這個結局（提醒孩子量入為出）
    const type = worth <= -5000000
      ? { id: 'debt', name: '被錢追著跑', icon: '💸', text: '你一輩子都在跟帳單賽跑，到老還背著債。如果早一點學會「先存再花」、不借錢消費，人生會輕鬆很多。' }
      : cand[0].score >= 66 ? cand[0] : { id: 'ordinary', name: '平凡的幸福', icon: '☀️', text: '你踏實地過好每一天，平凡就是最真實的幸福。' };
    // 第二名：讓孩子知道「差一點就是另一種人生」
    const near = cand.find((c) => c.id !== type.id && c.score >= 55);

    // 如果重來：找差距最小的一次錯過
    // 升學關卡的錯過優先，其次才是工作；同類裡挑差距最小的
    const redo = [];
    // 升學和工作各找一個「差最少」的錯過，告訴孩子多一點準備就多一條路
    ['edu', 'job'].forEach((kind) => {
      const m = st.missed.filter((x) => x.kind === kind).sort((x, y) => x.gap - y.gap)[0];
      if (!m) return;
      const what = m.label.replace(/ ≥ \d+.*$/, '');
      const when = m.age <= 15 ? '國中時' : m.age <= 18 ? '高中職時' : ` ${m.age} 歲時`;
      redo.push(`如果${when}${what}再高 ${m.gap} 分，你就能選「${m.target}」${kind === 'job' ? '這份工作' : '這條路'}。`);
    });
    if (st.spent.lotto >= 50000) {
      const yrs = Math.round(st.spent.lotto / D.costs.lotto);
      const fv = (D.costs.lotto * (Math.pow(1.05, yrs) - 1)) / 0.05;
      redo.push(`你花在樂透的錢一共 ${C.fmtMoney(st.spent.lotto)}。如果每年拿去定期定額（年報酬 5%），會變成大約 ${C.fmtMoney(Math.round(fv / 10000) * 10000)}。`);
    }
    if (st.flags.debt_court) redo.push('你曾經因為卡債申請債務清理。錢不夠用時，越早找銀行談債務協商，利息就越少；也可以先減少開銷、換一份收入穩定的工作。');
    else if (st.spent.interest >= 300000 && st.flags.app_loan) redo.push(`你一共付了 ${C.fmtMoney(Math.round(st.spent.interest / 10000) * 10000)} 的利息，其中很多來自卡債和借貸 App。錢不夠時，可以先找銀行談債務協商。`);
    if (!st.flags.invest && !st.flags.saver && !st.flags.investor) {
      redo.push('如果 25 歲開始每月存 3,000 元，65 歲時會多出約 270 萬（年報酬 3%）。');
    }
    if (a.health < 50) redo.push('如果平常多運動、早點睡，你的健康會更好，也能活得更久。');
    if (st.ev.scammed > 0) redo.push(`你被騙了 ${st.ev.scammed} 次。如果多花時間「看新聞與防詐宣導」提升識讀力，就更容易一眼看穿詐騙。`);
    if (st.flags.daily_tea) redo.push(`每天一杯手搖飲：一輩子大約喝掉了 ${Math.round(((st.deathAge - 18) * 20000) / 10000)} 萬元。`);
    if (!redo.length) redo.push('你的人生已經很精彩了！下次試試不同的選擇，看看會走出什麼樣的路。');

    return {
      scores: Object.fromEntries(cand.map((c) => [c.id, Math.round(c.score)])),
      deathAge: st.deathAge, avg: a, titles, type, redo, near: near ? { name: near.name, icon: near.icon } : null,
      edu: eduName(st),
      job: st.jobsHad.length ? D.jobById[st.jobsHad[st.jobsHad.length - 1]].name : '—',
      jobs: st.jobsHad.map((id) => D.jobById[id].name),
      worth,
    };
  }

  // ───────── 存檔 ─────────
  function save(st) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(st)); } catch (e) { /* 無法存檔時忽略 */ }
  }
  function load() {
    try {
      const s = localStorage.getItem(SAVE_KEY);
      if (!s) return null;
      const st = JSON.parse(s);
      if (!st || st.v !== 1 || st.phase === 'ending') return null;
      initEventState(st);
      if (st.rd && st.rd.points == null) st.rd.points = 3;
      return st;
    } catch (e) { return null; }
  }
  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ }
  }

  LG.game = {
    newGame, beginLife, startRound, endRound, applyTime, skipTime, availableActions,
    choose, chooseJob, skipJob, continueAfterResult, optionState, stageOf, eduName,
    save, load, clearSave, avg, quickPresets, jobFit,
    parseCode, makeStartCode, codeOf,
    nextCardPublic: nextCard,
    _internal: { applyEffects, jobSalary, takeJob },
  };
})(window.LG = window.LG || {});
