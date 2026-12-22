// 機率事件引擎：每回合抽事件、檢定、套用結果，控管每回合事件上限。
//
// 規則（企劃書「機率事件系統」）：
// - 每個事件有基本機率、避免條件、保底機率（預設 2%）
// - 部分達成：數值越接近門檻，機率越低（線性遞減）
// - 每回合最多 1 個壞事件（含詐騙）、1 個好事件
// - 同一事件每局最多 2 次；被騙過一次後，同類詐騙機率減半
// - 社會大事件躲不掉，只能靠事先準備減輕
(function (LG) {
  const D = LG.data;
  const C = LG.cond;
  const G = LG.game;
  const I = G._internal;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pct = (p) => `${Math.round(p * 1000) / 10}%`;
  const BAD_ROUND_RATE = 0.5; // 有壞事件檢定的回合比例
  const SCAM_RATE = 0.5; // 詐騙機率倍率（13 種詐騙同時存在，整體要調低）

  // 詐騙轉成和一般事件一樣的格式
  function scamDef(s) {
    const avoid = [];
    if (s.need) avoid.push({ s: 'literacy', min: s.need });
    if (s.need2 && s.need2.finance) avoid.push({ s: 'finance', min: s.need2.finance });
    if (s.needFinance) avoid.push({ s: 'finance', min: s.needFinance });
    let req = avoid;
    if (s.friendHelps) req = [{ any: [avoid[0], { flag: 'lifelong_friend' }] }];
    if (s.codeHelps) req = [{ any: [avoid[0], { flag: 'family_code' }] }];
    return Object.assign({}, s, { kind: 'scam', cat: 'scam', avoid: req });
  }
  let SCAMS = null;
  const scams = () => (SCAMS = SCAMS || D.scams.map(scamDef));
  const allDefs = () => D.events.concat(scams());
  const defById = (id) => allDefs().find((d) => d.id === id);

  function eligible(st, d) {
    if (d.ages && (st.age < d.ages[0] || st.age > d.ages[1])) return false;
    if (d.when && !C.evaluate(st, d.when).ok) return false;
    const max = d.maxTimes || (d.kind === 'tempt' && !d.repeatEvery ? 1 : 2);
    if (d.id === 'receipt' && st.flags.einvoice) return (st.evCount[d.id] || 0) < 4; // 載具自動對獎，小獎不漏接
    if ((st.evCount[d.id] || 0) >= max) return false;
    if (d.pick != null && LG.rngFor(st.seed, 'pick-' + d.id).next() >= d.pick) return false;
    return true;
  }

  // ───────── 文字說明 ─────────
  // 旗標的中文說法（不會讓英文代號出現在畫面上）
  const hname = (f) => D.habitName[f] || (D.flagName && D.flagName[f]) || '一個好習慣';
  const hasPhrase = (f) => { const n = hname(f); return /^有/.test(n) ? `你${n}` : `你有「${n}」的習慣`; };
  const lackPhrase = (f) => { const n = hname(f); return /^有/.test(n) ? `你還沒${n}` : `你還沒有「${n}」的習慣`; };
  function phrase(item, cond, st0) {
    if (cond && cond.flag) return hasPhrase(cond.flag);
    if (cond && cond.noflag) return `你沒有${hname(cond.noflag)}`;
    if (cond && cond.any) {
      // 「其中一個達到就好」：說出真的達到的是哪一個
      const hit = st0 && cond.any.find((c) => C.check(st0, c).ok);
      if (hit) return phrase(C.check(st0, hit), hit, st0);
    }
    if (item.numeric && item.have != null && item.label && !item.label.includes('，或')) {
      const name = item.label.replace(/ ≥ \d+/, '');
      return `你的${name} ${item.have}（達到 ${item.need}）`;
    }
    return `你符合「${item.label}」`;
  }
  function failPhrase(item, cond) {
    if (cond && cond.flag) return lackPhrase(cond.flag);
    if (cond && cond.noflag) return `你${hname(cond.noflag)}`;
    if (cond && cond.any) {
      const flags = cond.any.filter((c) => c.flag).map((c) => hname(c.flag));
      const stats = cond.any.filter((c) => c.s).map((c) => `${D.statName[c.s]} ≥ ${c.min}`);
      return `你沒有達到「${stats.concat(flags).join('，或')}」`;
    }
    if (item.numeric && item.have != null) {
      const name = item.label.replace(/ ≥ \d+/, '');
      return `你的${name}只有 ${item.have}（要 ${item.need} 才比較能避開）`;
    }
    return `你沒有達到「${item.label}」`;
  }

  // 計算這回合的實際機率
  function probability(st, d) {
    let base = d.chance;
    if (d.special === 'excluded' && st.flags.bully_laugh) base = 0.3;
    if (d.special === 'layoff' && st.economy === 'bust') base *= 2;
    if (d.kind === 'scam') base *= SCAM_RATE;
    if (d.kind === 'scam' && st.scamHit[d.id]) base *= 0.5; // 吃一次虧學一次乖
    const leak = d.leak != null ? d.leak : 0.02;
    if (!d.avoid || !d.avoid.length) return { base, p: base, leak, ev: null, met: false };
    const ev = C.evaluate(st, d.avoid);
    if (ev.ok) return { base, p: Math.min(leak, base), leak, ev, met: true };
    // 部分達成：每個沒達到的條件依接近程度（差 30 分以內）線性降低機率
    const failing = ev.items.filter((i) => !i.ok);
    const closeness = failing.reduce((s, i) => s + (i.numeric ? clamp(1 - i.gap / 30, 0, 1) : 0), 0) / failing.length;
    const p = leak + (base - leak) * (1 - 0.6 * closeness);
    return { base, p, leak, ev, met: false };
  }

  function lossAmount(st, d) {
    const L = d.loss;
    if (!L) return 0;
    let amt = 0;
    if (L.fixed) amt = L.fixed;
    else if (L.salaryMonths) {
      const j = st.job && D.jobById[st.job];
      amt = j ? Math.round(I.jobSalary(st, j, 'loss-' + st.round) * 10000 * L.salaryMonths) : 0;
    } else if (L.pct != null) amt = clamp(Math.round(Math.max(LG.money ? LG.money.liquid(st) : st.money, 0) * L.pct), L.min || 0, L.max || Infinity);
    return amt;
  }

  // 未成年只會損失自己的零用錢，不會欠債（其他由爸媽處理）
  function capKid(st, eff) {
    if (st.age < 18 && eff.money < 0) eff.money = -Math.min(-eff.money, Math.max(0, LG.money ? LG.money.liquid(st) : st.money));
    return eff;
  }

  function applyItem(st, item, eff) {
    const deltas = {};
    I.applyEffects(st, capKid(st, Object.assign({}, eff)), deltas);
    Object.keys(deltas).forEach((k) => {
      item.deltas[k] = (item.deltas[k] || 0) + deltas[k];
      st.rd.deltas[k] = (st.rd.deltas[k] || 0) + deltas[k];
    });
  }

  function loseJob(st, allowGateNow) {
    if (!st.job) return;
    st.job = null;
    st.status = 'seeking';
    if (!allowGateNow) st.rd.noJobGate = true;
  }

  // ───────── 一個事件發生（或避開）時建立的畫面資料 ─────────
  function makeItem(d, mode) {
    return {
      eid: d.id, kind: d.kind, mode, title: d.title, icon: d.icon, text: d.text || '', lesson: d.lesson || d.motto || '',
      explain: [], deltas: {}, choices: null, step: 'show', result: null, hint: null,
    };
  }

  function hitBad(st, d, prob) {
    const leaked = prob.met;
    const item = makeItem(d, leaked ? 'leak' : 'hit');
    if (prob.ev && !leaked) {
      prob.ev.items.forEach((it, idx) => { if (!it.ok) item.explain.push(failPhrase(it, d.avoid[idx]) + '。'); });
    }
    if (leaked) {
      const parts = prob.ev.items.map((it, idx) => phrase(it, d.avoid[idx], st));
      item.explain.push(`你已經很注意了（${parts.join('、')}），但這次還是碰上了（${pct(prob.leak)} 的機會）。`);
    }
    const eff = Object.assign({}, d.effects || {});
    const loss = lossAmount(st, d);
    if (loss) eff.money = (eff.money || 0) - loss;
    if (d.mitigate && C.evaluate(st, d.mitigate.req).ok) {
      if (d.mitigate.money && eff.money < 0) eff.money = Math.round(eff.money * d.mitigate.money);
      if (d.mitigate.effects) Object.keys(d.mitigate.effects).forEach((k) => (eff[k] = (eff[k] || 0) + d.mitigate.effects[k]));
      item.explain.push(d.mitigate.text);
    }
    if (d.special === 'helmet' && !st.flags.helmet) {
      eff.health = (eff.health || 0) - 10;
      item.explain.push('沒戴安全帽，傷勢加倍。');
    }
    applyItem(st, item, eff);
    if (LG.money) LG.money.cover(st, st.rd.notes);
    if (d.flag) st.flags[d.flag] = true;
    if (d.timePenalty) st.timePenalty = (st.timePenalty || 0) + d.timePenalty;
    if (d.special === 'layoff') {
      loseJob(st, false);
      if (st.money < 300000) item.explain.push('存款不夠，這段時間過得很辛苦。');
    }
    if (d.special === 'ai_replace') loseJob(st, true);
    if (d.cat === 'health') st.ev.sick++;
    if (d.choices) item.choices = d.choices;
    if (d.special === 'calm_hint' && st.stats.literacy >= 40) item.hint = '💡 冷靜一下！先深呼吸，再決定要怎麼做。';
    if (d.special === 'loan_hint' && st.stats.finance >= 50) item.hint = '💡 理財提醒：借出去的錢可能回不來。';
    if (d.special === 'guarantor_hint' && st.stats.finance >= 50) item.hint = '💡 理財提醒：當保證人，就是對方還不出來時由你來還。';
    return item;
  }

  function avoidedItem(st, d, prob) {
    const item = makeItem(d, 'avoided');
    // 只說真的達到的條件；一個都沒達到，就是運氣好躲過
    const parts = prob.ev.items.map((it, idx) => (it.ok ? phrase(it, d.avoid[idx], st) : null)).filter(Boolean);
    if (d.kind === 'scam') {
      item.scam = scamView(st, d, true);
      if (st.flags.lifelong_friend && d.friendHelps && !C.evaluate(st, [{ s: 'literacy', min: d.need }]).ok) item.explain.push('你的好朋友提醒你：「這是詐騙！」你馬上封鎖了對方。');
      else if (st.flags.family_code && d.codeHelps && !C.evaluate(st, [{ s: 'literacy', min: d.need }]).ok) item.explain.push('你問對方家裡的暗號，對方答不出來，馬上掛斷了。');
      else if (d.need && st.stats.literacy >= d.need) item.explain.push(`你的識讀力 ${Math.round(st.stats.literacy)}（超過 ${d.need}），一看就知道是詐騙，直接封鎖了！`);
      else if (d.need) item.explain.push(`你覺得怪怪的，先問了家人，才知道是詐騙，好險！不過你的識讀力 ${Math.round(st.stats.literacy)} 還不到 ${d.need}，下次要更小心。`);
      else if (st.stats.finance >= d.needFinance) item.explain.push(`你的理財力 ${Math.round(st.stats.finance)}（超過 ${d.needFinance}），知道「靠拉人賺錢」不是真的工作，拒絕了！`);
      else item.explain.push(`你剛好沒錢加入，躲過了一劫。不過你的理財力 ${Math.round(st.stats.finance)} 還不到 ${d.needFinance}，下次要記得：「靠拉人賺錢」不是真的工作。`);
      st.ev.scamSeen++;
      st.ev.scamSpotted++;
    } else {
      if (parts.length) item.explain.push(`${parts.join('、')}，這次「${d.title}」沒有找上你。`);
      else item.explain.push(`這次運氣不錯，「${d.title}」沒有找上你。`);
      if (!prob.met) prob.ev.items.forEach((it, idx) => { if (!it.ok) item.explain.push('不過要小心：' + failPhrase(it, d.avoid[idx]) + '。'); });
    }
    return item;
  }

  function scamView(st, d, all) {
    const n = all ? d.redFlags.length : clamp(Math.floor((d.redFlags.length * st.stats.literacy) / (d.need || 50)), 0, d.redFlags.length);
    return { sender: d.sender, message: d.message, redFlags: d.redFlags, shown: n, motto: d.motto };
  }

  function hitScam(st, d) {
    const item = makeItem(d, 'scam');
    item.text = '';
    item.scam = scamView(st, d, false);
    item.explain.push(item.scam.shown
      ? `你的識讀力 ${Math.round(st.stats.literacy)}，看出了 ${item.scam.shown} 個可疑的地方（紅色標示）。`
      : `你的識讀力 ${Math.round(st.stats.literacy)}，看不出哪裡怪怪的……`);
    item.choices = [
      { label: '照著對方說的做', scamAct: 'comply' },
      { label: '先查證（問家人或打 165）', scamAct: 'verify' },
      { label: '不理會、封鎖對方', scamAct: 'ignore' },
    ];
    st.ev.scamSeen++;
    return item;
  }

  // ───────── 社會大事件 ─────────
  function societyItem(st, key) {
    const s = D.societyEvents[key];
    const item = { eid: 'soc_' + key, kind: 'society', mode: 'society', title: s.title, icon: s.icon, text: s.text, lesson: s.lesson, explain: [], deltas: {}, choices: null, step: 'show' };
    const eff = {};
    const j = st.job && D.jobById[st.job];
    const emergency = st.money >= 300000;
    if (key === 'pandemic') {
      const remote = j && ['swe', 'designer', 'freelance', 'marketing', 'ai_eng', 'actuary', 'accountant'].includes(j.id);
      if (st.status === 'student' || st.status === 'child') { eff.study = -3; eff.happy = -4; item.explain.push('學校停課改成線上上課，好久沒看到同學了。'); }
      else if (j && !remote && !j.stable && !['nurse', 'doctor', 'pharmacist', 'clerk', 'delivery'].includes(j.id)) {
        eff.money = -Math.round(I.jobSalary(st, j, 'pan') * 10000 * 3);
        item.explain.push('你的工作停擺了好幾個月，少了三個月的收入。');
      } else if (remote) item.explain.push('你的工作可以遠距，收入沒有受影響。');
      else if (j) item.explain.push('你的工作很重要，疫情期間更忙了。');
      if (st.stats.health >= 60) item.explain.push(`你的健康 ${Math.round(st.stats.health)}，就算被傳染也很快就好了。`);
      else { eff.health = -8; item.explain.push(`你的健康只有 ${Math.round(st.stats.health)}，被傳染後病得比較嚴重。`); }
      if (eff.money && emergency) item.explain.push('還好你有緊急預備金，撐過了這段時間。');
      else if (eff.money) eff.happy = (eff.happy || 0) - 5;
    } else if (key === 'earthquake') {
      eff.money = st.flags.house ? -300000 : -50000;
      if (st.flags.insured) { eff.money = Math.round(eff.money * 0.3); item.explain.push('有地震險，損失少很多。'); }
      if (st.flags.quake_kit) item.explain.push('你的防災包派上用場，全家很快就安頓好了。');
      else eff.happy = -5;
    } else if (key === 'flood') {
      eff.money = -100000;
      if (st.flags.insured) { eff.money = -30000; item.explain.push('有保險，損失少很多。'); }
      eff.happy = -4;
    } else if (key === 'inflation') {
      st.costMult = (st.costMult || 1) * 1.1;
      if (!st.flags.invest && st.money > 0) { eff.money = -Math.round(st.money * 0.05); item.explain.push('你的錢都放在現金，變得比較「薄」了。'); }
      else if (st.flags.invest) item.explain.push('你有長期投資，錢跟著成長，比較不怕物價上漲。');
    } else if (key === 'house_price') {
      if (st.flags.house) item.explain.push('你已經有自己的房子，不受房租上漲影響。');
      else { st.rentMult = (st.rentMult || 1) * 1.1; item.explain.push('你是租屋族，房租變貴了。'); }
      if (st.inv && st.inv.house) { st.inv.house *= 1.1; item.explain.push('你的房子也跟著漲價了。'); }
    } else if (key === 'pension_cut') {
      if (st.flags.pension6) item.explain.push('你有勞退自提 6%，自己的退休金比較不受影響。');
      else { st.pensionMult = 0.85; item.explain.push('你只靠勞保年金，退休後的收入會少一些。'); }
    }
    applyItem(st, item, eff);
    return item;
  }

  function societyDue(st) {
    const out = [];
    const S = st.society;
    const a = st.age;
    if (S.pandemic != null && a >= S.pandemic && !S.done.pandemic) { S.done.pandemic = true; out.push('pandemic'); }
    if (S.earthquake != null && a >= S.earthquake && !S.done.earthquake) { S.done.earthquake = true; out.push('earthquake'); }
    if (S.flood != null && a >= S.flood && !S.done.flood) { S.done.flood = true; out.push('flood'); }
    [30, 40, 50, 60].forEach((x) => { if (a >= x && !S.done['inf' + x]) { S.done['inf' + x] = true; if (a < x + 5) out.push('inflation'); } });
    [33, 43, 53].forEach((x) => { if (a >= x && !S.done['hp' + x]) { S.done['hp' + x] = true; if (a < x + 5) out.push('house_price'); } });
    if (a >= 55 && !S.done.pension) { S.done.pension = true; if (a < 60) out.push('pension_cut'); }
    // 同一回合同類只出現一次
    return out.filter((k, i) => out.indexOf(k) === i);
  }

  // ───────── 每回合抽事件 ─────────
  function roll(st) {
    const rd = st.rd;
    const r = LG.rngFor(st.seed, 'ev-' + st.round);
    const list = [];

    societyDue(st).forEach((k) => list.push(societyItem(st, k)));

    // 壞事件與詐騙：最多 1 個發生；沒發生時，最多顯示 1 個「成功避開」
    // 不是每一年都有壞事：約一半的回合才會進行壞事件檢定，讓一生遇到的事件維持在 30–40 個
    let hit = null;
    let avoided = null;
    const badRound = r.next() < BAD_ROUND_RATE;
    const bad = badRound ? r.shuffle(allDefs().filter((d) => (d.kind === 'bad' || d.kind === 'scam') && eligible(st, d))) : [];
    for (const d of bad) {
      const prob = probability(st, d);
      const u = r.next();
      if (u < prob.p) {
        hit = d.kind === 'scam' ? hitScam(st, d) : hitBad(st, d, prob);
        st.evCount[d.id] = (st.evCount[d.id] || 0) + 1;
        break;
      }
      if (!avoided && u < prob.base && prob.ev) avoided = { d, prob };
    }
    if (hit) list.push(hit);
    else if (avoided) list.push(avoidedItem(st, avoided.d, avoided.prob));

    // 誘惑選擇：一生一定會遇到一次（在年齡範圍內隨機一個回合）
    let tempts = 0;
    D.events.filter((d) => d.kind === 'tempt' && eligible(st, d)).forEach((d) => {
      let p;
      let last = false;
      if (d.repeatEvery) p = d.chance;
      else {
        const remaining = st.schedule.slice(st.round).filter((x) => x.age >= d.ages[0] && x.age <= d.ages[1]).length;
        p = remaining ? 1 / remaining : 1;
        last = remaining <= 1;
      }
      // 快速模式只玩重大選擇：每回合最多 1 個誘惑，不保證每個都遇到
      if ((tempts < 1 || (last && !st.quick)) && r.next() < p) {
        tempts++;
        st.evCount[d.id] = (st.evCount[d.id] || 0) + 1;
        const item = makeItem(d, 'tempt');
        item.choices = d.choices;
        if (d.special === 'calm_hint' && st.stats.literacy >= 40) item.hint = '💡 冷靜一下！先深呼吸，再決定要怎麼做。';
        if (d.special === 'rosca_hint' && st.stats.finance >= 50) item.hint = '💡 理財提醒：標會沒有法律保障，大約五分之一的機會會倒會。';
        if (d.hint && C.evaluate(st, d.hint.req).ok) item.hint = '💡 ' + d.hint.text;
        list.push(item);
      }
    });

    // 好事件：最多 1 個，而且要先達到條件才可能出現
    for (const d of r.shuffle(D.events.filter((x) => x.kind === 'good' && eligible(st, x)))) {
      if (d.need && !C.evaluate(st, d.need).ok) continue;
      const gp = d.id === 'receipt' && st.flags.einvoice ? 0.2 : d.chance;
    if (r.next() >= gp) continue;
      const item = goodItem(st, d);
      if (!item) continue;
      st.evCount[d.id] = (st.evCount[d.id] || 0) + 1;
      list.push(item);
      break;
    }

    rd.events = list;
    rd.evIdx = 0;
    st.seen = st.seen || {};
    list.forEach((it) => { if (it.eid) st.seen[it.eid] = (st.seen[it.eid] || 0) + 1; });
    return list.length > 0;
  }

  function goodItem(st, d) {
    const item = makeItem(d, 'good');
    if (d.need) {
      const ev = C.evaluate(st, d.need);
      const parts = ev.items.map((it, idx) => phrase(it, d.need[idx], st));
      item.explain.push(`因為${parts.join('、')}，好運找上你了！`);
    }
    if (d.special === 'mentor') {
      const job = mentorJob(st);
      if (!job) return null;
      item.text = `${d.text}「${job.name}」（月薪 ${Array.isArray(job.salary) ? job.salary.join('–') : job.salary} 萬）`;
      item.choices = [
        { label: `接受，去當${job.name}`, takeJob: job.id, result: `你成為了${job.name}！謝謝貴人的推薦。` },
        { label: '謝謝，我想繼續現在的工作', effects: { social: 2 }, result: '你謝謝朋友的好意，關係更好了。' },
      ];
      return item;
    }
    if (d.special === 'promotion') st.salaryBonus += 0.2;
    if (d.special === 'headhunt') st.salaryBonus += 0.15;
    if (d.special === 'bonus') {
      const j = st.job && D.jobById[st.job];
      if (!j) return null;
      const amt = Math.round(I.jobSalary(st, j, 'bonus-' + st.round) * 10000 * 1.5);
      applyItem(st, item, { money: amt, happy: 2 });
    }
    if (d.special === 'typhoon_day') {
      const j = st.job && D.jobById[st.job];
      if (st.status === 'student' || st.status === 'child') { applyItem(st, item, { happy: 3 }); item.explain = ['學生多放一天假！'];
      } else if (j && ['farmer', 'fisher', 'delivery', 'builder', 'nightmarket'].includes(j.id)) {
        applyItem(st, item, { money: -10000, happy: -1 }); item.explain = ['但你的工作要看天氣，這幾天少了一些收入。'];
      } else { applyItem(st, item, { happy: 2 }); item.explain = ['你在家好好休息了一天。']; }
      item.mode = 'society';
      return item;
    }
    if (d.effects) applyItem(st, item, d.effects);
    if (d.flag) st.flags[d.flag] = true;
    if (d.choices) item.choices = d.choices;
    return item;
  }

  // 貴人推薦：找一個「只差數值一點點」而且收入更好的工作
  function mentorJob(st) {
    const pay = (j) => (Array.isArray(j.salary) ? (j.salary[0] + j.salary[1]) / 2 : j.salary);
    const cur = st.job ? pay(D.jobById[st.job]) : 0;
    const cands = D.jobs.filter((j) => {
      if (j.noReferral || pay(j) <= cur) return false;
      const ev = C.evaluate(st, j.req);
      if (ev.ok) return false;
      return ev.items.filter((i) => !i.ok).every((i) => i.numeric && i.gap <= 15);
    });
    cands.sort((a, b) => pay(b) - pay(a));
    return cands[0] || null;
  }

  // ───────── 玩家在事件裡做選擇 ─────────
  function current(st) {
    return st.rd.events && st.rd.events[st.rd.evIdx];
  }

  function choose(st, idx) {
    const item = current(st);
    const opt = item.choices[idx];
    const d = defById(item.eid);
    st.choices++;
    if (opt.scamAct) return scamChoose(st, item, d, opt);
    if (opt.takeJob) {
      I.takeJob(st, opt.takeJob);
      item.result = { label: opt.label, text: opt.result };
      return finish(item, st, opt);
    }
    if (opt.req && !C.evaluate(st, opt.req).ok) return false;
    let branch = opt;
    let text = opt.result;
    if (opt.effects) applyItem(st, item, opt.effects);
    if (opt.chance) {
      const ch = opt.chance;
      const p = ch.p != null ? ch.p : clamp(st.stats[ch.pStat] / 100, 0.15, 0.9);
      branch = LG.rngFor(st.seed, `evc-${st.round}-${item.eid}-${idx}`).chance(p) ? ch.ok : ch.fail;
      text = branch.result;
      applyItem(st, item, branch.effects || {});
    }
    [opt, branch].forEach((b) => {
      if (b.flag) st.flags[b.flag] = true;
      if (b.raise) st.salaryBonus += b.raise;
      if (b.special === 'fired') loseJob(st, false);
      if (b.special === 'drunk') {
        st.flags.license_suspended = true;
        if (st.job && ['trucker', 'taxi', 'delivery'].includes(st.job)) { loseJob(st, false); text += '開車的工作也因此丟了。'; }
      }
    });
    if (LG.money) {
      const d2 = {};
      LG.money.applyOption(st, opt, d2);
      if (branch !== opt) LG.money.applyOption(st, branch, d2);
      Object.keys(d2).forEach((k) => {
        item.deltas[k] = (item.deltas[k] || 0) + d2[k];
        st.rd.deltas[k] = (st.rd.deltas[k] || 0) + d2[k];
      });
      LG.money.cover(st, st.rd.notes);
    }
    if (opt.honest === true) st.ev.honest++;
    if (opt.honest === false) st.ev.dishonest++;
    item.result = { label: opt.label, text };
    return finish(item, st, opt);
  }

  function finish(item, st) {
    item.step = 'done';
    st.log.push({ age: st.age, stage: G.stageOf(st).id, title: item.title, choice: item.result.label, result: item.result.text, icon: item.icon, event: true });
    return true;
  }

  function scamChoose(st, item, d, opt) {
    if (item.step === 'followup') {
      const loss = item.lossAmt || 0;
      let text;
      if (opt.scamAct === 'call165') {
        const ok = LG.rngFor(st.seed, `165-${st.round}`).chance(0.3);
        applyItem(st, item, { literacy: 15 });
        if (ok && loss) { applyItem(st, item, { money: Math.round(loss / 2) }); text = '警察幫你追回了一部分的錢！被騙不丟臉，說出來才能減少損失。'; }
        else text = '錢沒有追回來，但你的報案可以幫警察抓到詐騙集團。被騙不丟臉，說出來才能減少損失。';
      } else {
        const again = LG.rngFor(st.seed, `again-${st.round}`).chance(0.2);
        applyItem(st, item, { literacy: 3 });
        if (again) { applyItem(st, item, { money: -Math.round(Math.max(loss, 1000) / 2), happy: -5 }); text = '有人說可以幫你「追回被騙的錢」，結果又是同一個詐騙集團，你又被騙了一次！'; }
        else text = '錢追不回來了。下次記得：被騙不丟臉，說出來才能減少損失。';
      }
      item.result = { label: opt.label, text };
      return finish(item, st);
    }
    if (opt.scamAct === 'comply') {
      let loss = lossAmount(st, d);
      if (st.age < 18) loss = Math.min(loss, Math.max(0, st.money));
      item.lossAmt = loss;
      applyItem(st, item, Object.assign({ money: -loss, literacy: 5 }, d.effects || {}));
      if (LG.money) LG.money.cover(st, st.rd.notes);
      st.flags.was_scammed = true;
      st.scamHit[d.id] = true;
      st.ev.scammed++;
      item.step = 'followup';
      item.followText = d.result;
      item.choices = [
        { label: '立刻打 165 報案、告訴家人', scamAct: 'call165' },
        { label: '好丟臉，不想說', scamAct: 'silent' },
      ];
      return true;
    }
    if (opt.scamAct === 'verify') {
      applyItem(st, item, { literacy: 10 });
      item.result = { label: opt.label, text: '你打了 165 問，對方說這就是常見的詐騙手法！你成功識破了。' };
    } else {
      applyItem(st, item, { literacy: 5 });
      item.result = { label: opt.label, text: '你直接封鎖了對方，沒有上當。' };
    }
    item.scam.shown = item.scam.redFlags.length;
    st.ev.scamSpotted++;
    return finish(item, st);
  }

  // 看完這個事件，前往下一個；全部看完就進入選擇卡
  function next(st) {
    st.rd.evIdx++;
    if (st.rd.evIdx >= st.rd.events.length) {
      st.phase = 'cards';
      G.nextCardPublic(st);
    }
  }

  // 事件選項能不能選（有錢的條件時）
  function choiceState(st, c) {
    return c.req ? C.evaluate(st, c.req) : { ok: true, items: [] };
  }

  LG.events = { roll, choose, next, current, defById, choiceState };
})(window.LG = window.LG || {});
