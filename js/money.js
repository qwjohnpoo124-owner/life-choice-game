// 金錢與家庭引擎：每年收支、虛構股市、貸款與卡債、理財操作、成家小孩寵物
//
// 錢分成幾個地方：
// - st.money：現金（存錢筒，不會生利息；不夠用時是信用卡循環，年利率 15%）
// - st.inv.deposit：定存（年利率 1.5%）
// - st.inv.units：基金與股票的單位數，價值 = 單位數 × 價格
// - st.loans：各種貸款，每年固定還款
(function (LG) {
  const D = LG.data;
  const C = LG.cond;
  const G = LG.game;
  const I = G._internal;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rng = (st, key) => LG.rngFor(st.seed, key);
  const fmt = (n) => C.fmtMoney(Math.round(n));
  const CARD_RATE = 0.15;
  const DEPOSIT_RATE = 0.015;

  // ───────── 狀態（也用來補齊舊存檔）─────────
  function init(st) {
    st.inv = st.inv || { deposit: 0, units: {}, dca: 0 };
    st.market = st.market || { price: {}, hist: {} };
    D.assets.forEach((a) => {
      if (st.market.price[a.id] == null) st.market.price[a.id] = 100;
      st.market.hist[a.id] = st.market.hist[a.id] || [];
    });
    st.loans = st.loans || [];
    st.home = st.home || { partner: null, since: null, kids: [], pet: null, petPast: [], care: null, cool: {}, focus: 0 };
    st.spent = st.spent || { lotto: 0, interest: 0, kids: 0 };
    st.paidLoans = st.paidLoans || [];
    return st;
  }

  // ───────── 資產計算 ─────────
  const holdValue = (st, id) => (st.inv.units[id] || 0) * st.market.price[id];
  const investTotal = (st) => st.inv.deposit + D.assets.reduce((s, a) => s + holdValue(st, a.id), 0);
  const loanTotal = (st) => st.loans.reduce((s, l) => s + l.balance, 0);
  // 總資產 = 現金＋定存與投資＋房子 − 貸款
  const netWorth = (st) => st.money + investTotal(st) + (st.inv.house || 0) - loanTotal(st);
  // 可以動用的錢：現金＋定存＋投資（條件「存款 ≥」用這個）
  const liquid = (st) => st.money + investTotal(st);

  // 每年還款金額（本息平均攤還）
  function annuity(amount, rate, years) {
    if (!rate) return amount / years;
    return (amount * rate) / (1 - Math.pow(1 + rate, -years));
  }

  function addLoan(st, spec) {
    const pay = Math.round(annuity(spec.amount, spec.rate, spec.years));
    const exist = st.loans.find((l) => l.id === spec.id);
    if (exist) {
      exist.balance += spec.amount;
      exist.pay = Math.max(exist.pay, pay);
      exist.rate = Math.max(exist.rate, spec.rate);
    } else st.loans.push({ id: spec.id, name: spec.name, balance: spec.amount, rate: spec.rate, pay, start: st.age });
    st.maxLoan = Math.max(st.maxLoan || 0, loanTotal(st));
  }

  // ───────── 虛構股市：每一年的漲跌（用年齡當鑰匙，同一代碼的人看到一樣的行情）─────────
  function marketYear(st, ageYear, news) {
    const r = rng(st, 'mkt-' + ageYear);
    const eco = st.economy;
    D.assets.forEach((a) => {
      let ret;
      if (a.kind === 'fund') {
        const g = r.next() + r.next() + r.next() - 1.5; // 近似常態分布
        ret = 0.055 + g * 0.24; // 長期平均約 5%（遊戲裡物價漲得慢，這裡用扣掉通膨後的報酬）
      } else {
        const u = (r.next() + r.next()) / 2;
        ret = a.range[0] + (a.range[1] - a.range[0]) * u;
      }
      if (eco === 'bust') ret -= a.kind === 'fund' ? 0.1 : 0.12;
      if (eco === 'boom') ret += 0.05;
      if (a.id === 'chip' && ageYear >= 35 && ageYear <= 45) ret += 0.1; // AI 浪潮
      if (a.id === 'game' && st.society && st.society.pandemic === ageYear) ret += 0.4; // 大家在家玩遊戲
      if (a.id === 'ev' && st.society && st.society.pandemic === ageYear) ret -= 0.2;
      ret = clamp(ret, a.range[0], a.range[1]);
      if (a.bankrupt && r.next() < a.bankrupt) {
        const lost = holdValue(st, a.id);
        st.inv.units[a.id] = 0;
        st.market.price[a.id] = 100;
        st.market.hist[a.id].push(-1);
        news.push({ type: lost ? 'bad' : 'news', text: `股市新聞：${a.name}的新遊戲大失敗，公司倒閉了！${lost ? `你持有的股票 ${fmt(lost)} 全部歸零。` : ''}（之後由新公司接手重新上市）` });
        return;
      }
      st.market.price[a.id] *= 1 + ret;
      const h = st.market.hist[a.id];
      h.push(Math.round(ret * 100) / 100);
      if (h.length > 10) h.shift();
      if (Math.abs(ret) >= 0.3 && st.age >= 18) news.push({ type: 'news', text: `股市新聞：${a.icon}${a.name}今年${ret > 0 ? '大漲' : '大跌'} ${Math.round(Math.abs(ret) * 100)}%！` });
    });
  }

  // ───────── 每年收支：由 game.js 的 settleMoney 呼叫 ─────────
  // add(side, label, 金額)：side 是 'in'（收入）或 'out'（支出）
  function yearly(st, years, add, notes) {
    const adult = st.age >= 18;
    const share = st.home.partner === 'married' ? 0.6 : 1; // 結婚後兩人分擔（養小孩兩人各出一部分）
    const cm = st.costMult || 1; // 固定開銷也會跟著物價上漲
    // 保險、車子、寵物、樂透
    if (adult && st.flags.insured) add('out', '保險費', D.costs.insurance * cm * years);
    if (st.flags.savings_ins) {
      const plan = (st.inv.savIns = st.inv.savIns || { paid: 0, left: 6 });
      const n = Math.min(years, plan.left);
      if (n > 0) {
        add('out', '儲蓄險保費', D.costs.savingsIns * n);
        plan.paid += D.costs.savingsIns * n;
        plan.left -= n;
        if (plan.left <= 0) {
          add('in', '儲蓄險到期', plan.paid * 1.05);
          notes.push({ type: 'info', text: `儲蓄險繳滿 6 年到期了，拿回 ${fmt(plan.paid * 1.05)}（只比繳的多 5%）。` });
          delete st.flags.savings_ins;
        }
      }
    }
    if (st.flags.car) add('out', '油錢與保養', D.costs.car * cm * years);
    const earning = ['work', 'retired', 'seeking'].includes(st.status); // 還在讀書時由爸媽負擔
    if (st.home.pet && earning) add('out', '寵物飼料與醫療', D.costs.pet * cm * years);
    // 退休後：資產多的人會多花一點在旅行和生活上（每年約總資產的 4%）
    if (st.status === 'retired') {
      const w = investTotal(st) + Math.max(0, st.money);
      if (w > 3000000) add('out', '旅行與退休生活', w * 0.04 * years);
    }
    if (st.flags.lotto) {
      add('out', '樂透', D.costs.lotto * years);
      st.spent.lotto += D.costs.lotto * years;
    }
    // 養小孩與托育
    let kidCost = 0;
    st.home.kids.forEach((k) => {
      for (let y = 0; y < years; y++) {
        const ka = st.prevAge + y - k.born;
        if (ka >= 0 && ka < 22) kidCost += D.costs.kid(ka) * cm;
      }
    });
    if (kidCost) {
      add('out', '養小孩', kidCost * share);
      st.spent.kids += kidCost * share;
    }
    const care = st.home.care;
    if (care) {
      const n = Math.max(0, Math.min(years, care.until - st.prevAge));
      if (n) add('out', care.grand ? '給爸媽的帶孫費' : '托育費', care.perYear * n);
      if (st.age >= care.until) st.home.care = null;
    }
    // 貸款還款
    st.loans.slice().forEach((l) => {
      let paid = 0;
      for (let y = 0; y < years && l.balance > 0; y++) {
        const interest = l.balance * l.rate;
        st.spent.interest += interest;
        const p = Math.min(l.balance + interest, l.pay);
        l.balance = l.balance + interest - p;
        paid += p;
      }
      if (paid) add('out', l.name + '還款', paid);
      if (l.balance <= 1) {
        st.loans.splice(st.loans.indexOf(l), 1);
        st.paidLoans.push(l.name);
        notes.push({ type: 'good', text: `${l.name}還清了！` });
      }
    });
    // 房貸太重：快樂下降
    const house = st.loans.find((l) => l.id === 'house');
    if (house && st.job) {
      const income = st.lastSalary * 10000 * 12;
      if (house.pay * share > income * 0.4) {
        I.applyEffects(st, { happy: -2 }, st.rd.deltas);
        notes.push({ type: 'bad', text: '房貸超過收入的四成，壓力好大（快樂 −2）。' });
      }
    }
    // 股市與定存
    const before = investTotal(st);
    for (let y = 0; y < years; y++) marketYear(st, st.prevAge + y + 1, notes);
    st.inv.deposit *= Math.pow(1 + DEPOSIT_RATE, years);
    if (st.inv.house) st.inv.house *= Math.pow(1.005, years); // 房價長期緩慢上漲（大漲時另有「房價上漲」事件）
    const div = (st.inv.units.power || 0) * st.market.price.power * D.assetById.power.dividend * years;
    if (div >= 1) add('in', '股息', div);
    return investTotal(st) - before;
  }

  // 收支算完之後：自動存錢、定期定額；現金不夠就賣掉投資；最後剩下的負數才是卡債
  function afterSettle(st, years, net, notes, add) {
    // 存錢習慣：結餘的三成自動存進定存
    if (st.flags.saver && net > 0 && st.money > 0) {
      const v = Math.min(st.money, net * 0.3);
      st.inv.deposit += v;
      st.money -= v;
    }
    // 定期定額：每年自動買指數基金
    if (st.inv.dca && st.age >= 18 && st.status !== 'retired') {
      const want = st.inv.dca * years;
      const v = Math.min(want, Math.max(0, st.money));
      if (v > 0) buyRaw(st, 'fund', v);
      if (v < want) notes.push({ type: 'info', text: '現金不夠，今年的定期定額少買了一些。' });
    }
    cover(st, notes);
    if (st.money < 0) {
      // 信用卡額度有限：額度內是循環利息 15%；超過額度的欠款被催收，改算法定遲延利息 5%
      const limit = Math.max(300000, (st.lastSalary || 3) * 10000 * 3);
      const debt = -st.money;
      const interest = Math.min(debt, limit) * (Math.pow(1 + CARD_RATE, years) - 1) + Math.max(0, debt - limit) * (Math.pow(1.05, years) - 1);
      st.money -= interest;
      st.spent.interest += interest;
      add('out', '信用卡循環利息', interest);
      if (st.money < -300000) {
        I.applyEffects(st, { happy: -3 }, st.rd.deltas);
        notes.push({ type: 'bad', text: '卡債越來越多，每天都被帳單壓得喘不過氣（快樂 −3）。' });
      }
    }
    debtCourt(st, notes);
  }

  // 債務多到還不完時：消費者債務清理（更生）。法院定 6 年還款計畫，其餘免除，但生活會受很多限制。
  const BAD_DEBT = ['card', 'debt_app', 'debt_bank', 'leverage', 'phone', 'court'];
  function debtCourt(st, notes) {
    const bad = -Math.min(0, st.money) + st.loans.filter((l) => BAD_DEBT.includes(l.id)).reduce((s2, l) => s2 + l.balance, 0);
    const yearIncome = Math.max(st.lastSalary * 10000 * 12, 350000);
    if (bad < Math.max(1500000, yearIncome * 3) || (st.home.cool.court || 0) > st.round) return;
    const pay = Math.round(Math.min(bad, yearIncome * 1.5));
    st.money = 0;
    st.loans = st.loans.filter((l) => !BAD_DEBT.includes(l.id));
    addLoan(st, { id: 'court', name: '債務清理', amount: pay, rate: 0, years: 6 });
    st.home.cool.court = st.round + (st.quick ? 2 : 8);
    st.flags.debt_court = true;
    st.ev.court = (st.ev.court || 0) + 1;
    I.applyEffects(st, { happy: -10, social: -3, finance: 5 }, st.rd.deltas);
    notes.push({ type: 'bad', text: `債務已經多到 ${fmt(bad)}，怎麼還也還不完。你向法院申請「消費者債務清理」：接下來 6 年要還 ${fmt(pay)}，其餘的債務免除，但這段時間的生活會受到很多限制。（快樂 −10）` });
  }

  // 現金變負數時：先解約定存，再賣基金、股票
  function cover(st, notes) {
    if (st.money >= 0) return;
    const parts = [];
    const take = (label, v) => { if (v > 0) { st.money += v; parts.push(`${label} ${fmt(v)}`); } };
    const d = Math.min(st.inv.deposit, -st.money);
    st.inv.deposit -= d;
    take('解約定存', d);
    ['fund', 'power', 'food', 'chip', 'ev', 'game'].forEach((id) => {
      if (st.money >= 0) return;
      const val = holdValue(st, id);
      if (val <= 0) return;
      const v = Math.min(val, -st.money);
      st.inv.units[id] -= v / st.market.price[id];
      take(`賣掉${D.assetById[id].name}`, v);
    });
    if (parts.length && notes) notes.push({ type: 'info', text: `現金不夠付帳單，${parts.join('、')}。` });
    st.maxDebt = Math.min(st.maxDebt, st.money);
  }

  // ───────── 理財操作（「管理我的錢」畫面）─────────
  function unlocked(st, a) {
    return st.age >= a.minAge && st.stats.finance >= a.finance;
  }
  function canDeposit(st) {
    return st.age >= 7;
  }
  function buyRaw(st, id, v) {
    st.inv.units[id] = (st.inv.units[id] || 0) + v / st.market.price[id];
    st.money -= v;
  }
  function buy(st, id, amount) {
    const v = Math.min(amount, Math.max(0, st.money));
    if (v <= 0) return false;
    if (id === 'deposit') {
      if (!canDeposit(st)) return false;
      st.inv.deposit += v;
      st.money -= v;
      return true;
    }
    const a = D.assetById[id];
    if (!unlocked(st, a)) return false;
    buyRaw(st, id, v);
    st.flags.investor = true;
    return true;
  }
  function sell(st, id) {
    if (id === 'deposit') {
      st.money += st.inv.deposit;
      st.inv.deposit = 0;
      return true;
    }
    st.money += holdValue(st, id);
    st.inv.units[id] = 0;
    return true;
  }
  function setDca(st, perYear) {
    if (st.stats.finance < 60 && perYear) return false;
    st.inv.dca = perYear;
    if (perYear) st.flags.invest = true;
    return true;
  }
  function prepay(st, loanId, amount) {
    const l = st.loans.find((x) => x.id === loanId);
    if (!l) return false;
    const v = Math.min(amount, l.balance, Math.max(0, st.money));
    if (v <= 0) return false;
    l.balance -= v;
    st.money -= v;
    if (l.balance <= 1) {
      st.loans.splice(st.loans.indexOf(l), 1);
      st.paidLoans.push(l.name);
    }
    return true;
  }
  // 理財力 ≥ 70：把大部分投資放在同一支股票時提醒
  function concentrationWarning(st) {
    if (st.stats.finance < 70) return null;
    const total = D.assets.reduce((s, a) => s + holdValue(st, a.id), 0);
    if (total < 100000) return null;
    const top = D.assets.filter((a) => a.kind === 'stock').find((a) => holdValue(st, a.id) / total > 0.6);
    return top ? `雞蛋不要放同一個籃子！你有超過六成的投資都在「${top.name}」。` : null;
  }

  // ───────── 卡片和事件的特殊操作 ─────────
  function op(st, name, deltas) {
    const h = st.home;
    const fx = (eff) => I.applyEffects(st, eff, deltas);
    switch (name) {
      case 'dating': h.partner = 'dating'; h.since = st.age; break;
      case 'single': h.cool.meet = st.age + 6; break;
      case 'marry': h.partner = 'married'; st.flags.married = true; break;
      case 'breakup': h.partner = null; h.cool.meet = st.age + 3; break;
      case 'wait_marry': h.cool.marry = st.age + 2; break;
      case 'wait_kid': h.cool.kid = st.age + 2; break;
      case 'no_kids': st.flags.no_kids = true; break;
      case 'baby': {
        const names = ['小安', '小樂', '小晴', '小宇', '小禾', '小橙'];
        const name2 = names[h.kids.length + (st.seed.charCodeAt(0) % 3)] || '寶寶';
        h.kids.push({ name: name2, born: st.age, study: 30, happy: 60, flags: {} });
        fx({ money: D.costs.babySubsidy });
        st.rd.queue.unshift('childcare');
        if (st.job) st.rd.queue.unshift('parental_leave');
        break;
      }
      case 'leave': {
        const j = st.job && D.jobById[st.job];
        if (j) fx({ money: -Math.round(I.jobSalary(st, j, 'leave') * 10000 * 6 * 0.2) });
        break;
      }
      case 'care_public': h.care = { until: st.age + 2, perYear: 60000 }; break;
      case 'care_private': h.care = { until: st.age + 2, perYear: 180000 }; break;
      case 'care_grand': h.care = { until: st.age + 2, perYear: 60000, grand: true }; break;
      case 'kid_scam': st.flags.kid_scam_taught = true; break;
      case 'pet': {
        const r = rng(st, 'pet');
        h.pet = { icon: r.pick(['🐶', '🐱']), since: st.age, life: r.int(12, 15) };
        st.flags.had_pet = true;
        break;
      }
      case 'no_pet': h.cool.pet = 999; break;
      case 'dca_on': if (!st.inv.dca) st.inv.dca = 60000; st.flags.invest = true; break;
      case 'deposit_half': {
        const v = Math.max(0, Math.round(st.money / 2));
        st.inv.deposit += v;
        st.money -= v;
        break;
      }
      case 'retire_mix': {
        const cash = Math.max(0, st.money);
        st.inv.deposit += cash * 0.7;
        buyRaw(st, 'fund', cash * 0.2);
        st.money -= cash * 0.7;
        break;
      }
      case 'debt_bank':
      case 'debt_app': {
        const debt = -Math.min(0, st.money);
        if (debt > 0) {
          st.money = 0;
          addLoan(st, name === 'debt_bank'
            ? { id: 'debt_bank', name: '債務協商分期', amount: debt, rate: 0.04, years: 10 }
            : { id: 'debt_app', name: '借貸 App', amount: debt, rate: 0.3, years: 3 });
          if (name === 'debt_app') st.flags.app_loan = true;
        }
        break;
      }
      default: break;
    }
  }

  function kidEffect(st, eff, flag) {
    const k = st.home.kids[st.home.focus];
    if (!k) return null;
    if (eff.study) k.study = clamp(k.study + eff.study, 0, 100);
    if (eff.happy) k.happy = clamp(k.happy + eff.happy, 0, 100);
    if (flag) k.flags[flag] = true;
    return k;
  }

  // 卡片或事件選項上的 loan／op／kid 欄位
  function applyOption(st, opt, deltas) {
    if (!opt) return;
    if (opt.loan) addLoan(st, opt.loan); // 貸款直接付給賣方（車商、建商、銀行），不經過現金
    if (opt.house) st.inv.house = opt.house;
    if (opt.op) op(st, opt.op, deltas);
    if (opt.kid) kidEffect(st, opt.kid, opt.kidFlag);
  }

  // ───────── 每回合：孩子長大、寵物、成家與小孩的選擇卡 ─────────
  function onRoundStart(st, years) {
    const h = st.home;
    const rd = st.rd;
    const r = rng(st, 'home-' + st.round);
    const front = [];
    // 孩子長大
    h.kids.forEach((k) => {
      const ka = st.age - k.born;
      if (k.grown) return;
      if (ka > 0 && ka <= 22) {
        k.study = clamp(k.study + 1.5 * Math.min(years, ka), 0, 100);
        k.happy = clamp(k.happy - 1 * years, 0, 100);
      }
      if (ka >= 12 && !k.flags.scamDone) {
        k.flags.scamDone = true;
        const safe = st.flags.kid_scam_taught ? 0.95 : clamp(st.stats.literacy / 100, 0.2, 0.8);
        if (r.chance(safe)) rd.notes.push({ type: 'good', text: `${k.name}在遊戲裡遇到「代儲點數」詐騙，一眼就認出來了！${st.flags.kid_scam_taught ? '你教的防詐知識派上用場。' : ''}` });
        else {
          k.happy = clamp(k.happy - 5, 0, 100);
          I.applyEffects(st, { money: -1000, happy: -2 }, rd.deltas);
          rd.notes.push({ type: 'bad', text: `${k.name}被遊戲點數詐騙騙走了 1,000 元。你們一起打 165 報案，也學到了一課。` });
        }
      }
      if (ka >= 22) {
        k.grown = true;
        k.edu = k.study >= 75 ? '大學' : k.study >= 55 ? '科大' : '高職';
        rd.notes.push({ type: 'good', text: `${k.name}長大了！${k.edu}畢業後開始工作，搬出去獨立生活。${k.happy >= 50 ? '孩子常常回家看你。' : ''}` });
        I.applyEffects(st, { happy: 4 }, rd.deltas);
      }
    });
    // 寵物
    if (h.pet && st.age - h.pet.since >= h.pet.life) {
      const yrs = st.age - h.pet.since;
      rd.notes.push({ type: 'info', text: `${h.pet.icon} 你的毛孩陪你走過了 ${yrs} 年，安靜地睡著了。謝謝牠帶給你的每一天。` });
      st.log.push({ age: st.age, stage: G.stageOf(st).id, title: '和毛孩說再見', choice: `一起生活了 ${yrs} 年`, result: '', icon: h.pet.icon });
      h.petPast.push({ icon: h.pet.icon, years: yrs });
      h.pet = null;
      I.applyEffects(st, { happy: -4 }, rd.deltas);
    } else if (h.pet) I.applyEffects(st, { happy: Math.min(2, years) }, rd.deltas);

    const a = st.age;
    const used = (id) => st.usedCards.includes(id);
    // 快速模式一回合代表好幾年：機率要換算成「這幾年內至少發生一次」
    const k = rd.k || 1;
    const qp = (p) => (k > 1 ? 1 - Math.pow(1 - Math.min(p, 0.95), k) : p);
    const gap = (n) => (st.quick ? 1 : n);
    // 卡債太多：一定會出現「錢不夠用了」
    if (st.money < -100000 && a >= 20 && (h.cool.debt || 0) <= st.round) {
      front.push('debt_help');
      h.cool.debt = st.round + gap(3);
    }
    // 遇到想一起生活的人：人緣越高越常出現
    if (!h.partner && a >= 22 && a <= 45 && (h.cool.meet || 0) <= a && r.chance(qp(0.06 + st.stats.social / 350))) front.push('meet_partner');
    if (h.partner === 'dating' && a >= 25 && a <= 45 && h.since < a && (h.cool.marry || 0) <= a && r.chance(0.6)) front.push('marry');
    const lastKid = h.kids.length ? h.kids[h.kids.length - 1].born : -99;
    if (h.partner === 'married' && a >= 28 && a <= 42 && h.kids.length < 3 && !st.flags.no_kids && a - lastKid >= 2 && (h.cool.kid || 0) <= a && r.chance(qp(0.55))) front.push('have_kid');
    // 替孩子做選擇（每 2 回合一次）
    const inRange = (lo, hi, id) => h.kids.findIndex((k) => !k.grown && !k.flags['asked_' + id] && a - k.born >= lo && a - k.born <= hi);
    if (h.kids.length && (h.cool.kidCard || 0) <= st.round && r.chance(0.8)) {
      const opts = [];
      if (inRange(6, 12, 'kid_after') >= 0) opts.push(['kid_after', inRange(6, 12, 'kid_after')]);
      if (inRange(4, 10, 'kid_talent') >= 0) opts.push(['kid_talent', inRange(4, 10, 'kid_talent')]);
      if (inRange(12, 18, 'kid_cram') >= 0) opts.push(['kid_cram', inRange(12, 18, 'kid_cram')]);
      const phoneKid = h.kids.findIndex((k) => !k.grown && !k.flags.phoneAsked && a - k.born >= 10 && a - k.born <= 14);
      if (phoneKid >= 0) opts.push(['kid_phone', phoneKid]);
      if (!st.flags.kid_scam_taught && !used('kid_scam') && inRange(8, 11, 'kid_scam') >= 0) opts.push(['kid_scam', inRange(8, 11, 'kid_scam')]);
      if (opts.length) {
        const [id, idx] = r.pick(opts);
        h.focus = idx;
        if (id === 'kid_phone') h.kids[idx].flags.phoneAsked = true;
        h.kids[idx].flags['asked_' + id] = true;
        rd.queue.push(id);
        h.cool.kidCard = st.round + gap(2);
      }
    }
    // 家庭旅行
    if ((h.partner === 'married' || h.kids.some((k) => !k.grown)) && a < 75 && r.chance(0.3)) {
      const young = h.kids.findIndex((k) => !k.grown);
      if (young >= 0) h.focus = young;
      rd.queue.push('family_trip');
    }
    // 養寵物
    if (!h.pet && !h.petPast.length && (h.cool.pet || 0) <= a && a >= 10 && a <= 60 && !used('pet') && r.chance(qp(0.12))) rd.queue.push('pet');
    if (front.length) rd.queue = front.concat(rd.queue.filter((id) => !front.includes(id)));
  }

  // 時間分配後：有沒有陪孩子
  function onTime(st, picks) {
    const young = st.home.kids.filter((k) => !k.grown && st.age - k.born < 13);
    if (!young.length) return;
    const n = picks.family || 0;
    young.forEach((k) => (k.happy = clamp(k.happy + (n ? 4 * n : -4), 0, 100)));
    if (n) I.applyEffects(st, { happy: 2 }, st.rd.deltas);
    else st.rd.notes.push({ type: 'bad', text: `孩子說：「你都沒空陪我玩。」（孩子的快樂下降）` });
  }

  LG.money = {
    init, yearly, afterSettle, cover, op, applyOption, kidEffect, onRoundStart, onTime,
    buy, sell, setDca, prepay, unlocked, canDeposit, holdValue, investTotal, loanTotal, netWorth, liquid,
    concentrationWarning, addLoan,
  };
})(window.LG = window.LG || {});
