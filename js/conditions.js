// 條件判斷：讀懂「學力 ≥ 60 且有證照」這類規則，用來解鎖選項、判斷卡片會不會出現。
// 條件是一個陣列，全部達到才算通過；{ any: [...] } 代表其中一個達到就好。
(function (LG) {
  const D = LG.data;

  function eduHas(state, need) {
    const h = state.edu.history;
    const lv = state.edu.level;
    switch (need) {
      case '國中': return lv >= 1;
      case '高中': return lv >= 2;
      case '高職': return h.includes('高職') || h.includes('五專') || h.includes('科大');
      case '五專': return h.includes('五專') || h.includes('科大') || h.includes('大學') || lv >= 5;
      case '科大': return h.includes('科大') || h.includes('大學') || lv >= 5;
      case '大學': return h.includes('大學') || lv >= 5;
      case '研究所': return lv >= 5;
      case '博士': return lv >= 6;
      default: return false;
    }
  }

  function fmtMoney(n) {
    const abs = Math.abs(n);
    let s;
    if (abs >= 10000) {
      const w = abs / 10000;
      s = (w >= 100 ? Math.round(w) : Math.round(w * 10) / 10).toLocaleString('zh-TW') + ' 萬';
    } else s = abs.toLocaleString('zh-TW');
    return (n < 0 ? '−' : '') + s + ' 元';
  }

  // 檢查單一條件，回傳 { ok, label, have, need, gap, numeric }
  function check(state, c, ctx) {
    ctx = ctx || {};
    if (c.any) {
      const parts = c.any.map((x) => check(state, x, ctx));
      const ok = parts.some((p) => p.ok);
      const best = parts.filter((p) => p.numeric).sort((a, b) => a.gap - b.gap)[0];
      return {
        ok,
        label: parts.map((p) => p.label).join('，或 '),
        numeric: !ok && !!best && parts.every((p) => p.numeric || !p.ok),
        gap: best ? best.gap : 999,
        have: best ? best.have : undefined,
      };
    }
    if (c.s) {
      const have = Math.round(state.stats[c.s]);
      return { ok: have >= c.min, label: `${D.statName[c.s]} ≥ ${c.min}`, have, need: c.min, gap: c.min - have, numeric: true };
    }
    if (c.lang != null) {
      const have = Math.round(state.lang);
      return { ok: have >= c.lang, label: `外語程度 ≥ ${c.lang}`, have, need: c.lang, gap: c.lang - have, numeric: true };
    }
    if (c.score != null) {
      const have = ctx.score;
      return { ok: have >= c.score, label: `${ctx.scoreName || '成績'} ≥ ${c.score}`, have, need: c.score, gap: c.score - have, numeric: true };
    }
    if (c.hist) return { ok: state.edu.history.includes(c.hist), label: `讀過${c.hist}`, gap: 999 };
    if (c.edu) return { ok: eduHas(state, c.edu), label: `需要${c.edu}學歷`, gap: 999 };
    if (c.flag) return { ok: !!state.flags[c.flag], label: `需要${D.flagName[c.flag] || (D.habitName && D.habitName[c.flag]) || '特定條件'}`, gap: 999 };
    if (c.noflag) return { ok: !state.flags[c.noflag], label: `已經有${D.flagName[c.noflag] || (D.habitName && D.habitName[c.noflag]) || '了'}`, gap: 999, hidden: true };
    if (c.talent) {
      const t = D.talents.find((x) => x.id === c.talent);
      return { ok: state.talent === c.talent, label: `需要${t ? t.name : c.talent}卡`, gap: 999 };
    }
    if (c.money != null) {
      // 存款 = 現金＋定存＋投資（不夠時會自動解約定存、賣掉投資來付）
      const have = LG.money && state.inv ? LG.money.liquid(state) : state.money;
      return { ok: have >= c.money, label: `存款 ≥ ${fmtMoney(c.money)}`, have: Math.round(have), gap: 999, money: true };
    }
    if (c.salary != null) {
      // 月薪（萬元）：銀行借錢前會看收入
      const j = state.job && D.jobById[state.job];
      const have = j ? Math.round((state.lastSalary || (Array.isArray(j.salary) ? j.salary[0] : j.salary * D.payOf[j.id].start)) * 10) / 10 : 0;
      // gap 乘以 5：月薪差 2 萬以內才算「差一點」
      return { ok: have >= c.salary, label: `月薪 ≥ ${c.salary} 萬（銀行要確認你還得起）`, have, need: c.salary, gap: Math.round((c.salary - have) * 5), numeric: true };
    }
    if (c.maxAge != null) return { ok: state.age <= c.maxAge, label: `${c.maxAge} 歲以下`, have: state.age, gap: 999 };
    if (c.portfolio != null) {
      return { ok: state.portfolio >= c.portfolio, label: `學習歷程 ≥ ${c.portfolio}`, have: state.portfolio, gap: 999 };
    }
    // 以下是卡片出現條件，不會顯示給玩家看
    if (c.track) return { ok: c.track.includes(state.track), hidden: true };
    if (c.status) return { ok: state.status === c.status, hidden: true };
    if (c.regionNot) return { ok: state.region !== c.regionNot, hidden: true };
    if (c.region) return { ok: state.region === c.region, hidden: true };
    if (c.moved) return { ok: !!state.flags.moved_north || state.region === 'island', hidden: true };
    if (c.stableJob != null) {
      const j = state.job && D.jobById[state.job];
      return { ok: !!(j && j.stable) === c.stableJob, hidden: true };
    }
    if (c.autoJob) {
      const j = state.job && D.jobById[state.job];
      return { ok: !!(j && j.auto), hidden: true };
    }
    if (c.hasJob) return { ok: !!state.job, hidden: true };
    if (c.minAge != null) return { ok: state.age >= c.minAge, hidden: true };
    if (c.maxEdu != null) return { ok: state.edu.level <= c.maxEdu, hidden: true };
    if (c.noRemedial) return { ok: !state.remedial && !state.flags.remedial_done, hidden: true };
    if (c.hasKids) return { ok: !!(state.home && state.home.kids.length), hidden: true };
    if (c.hasPet) return { ok: !!(state.home && state.home.pet), hidden: true };
    if (c.gender) return { ok: state.gender === c.gender, hidden: true };
    console.warn('未知的條件', c);
    return { ok: false, label: '?', gap: 999 };
  }

  // 檢查整組條件
  // 回傳 { ok, near, items } ；near = 只差數值且每項都差 10 分以內
  function evaluate(state, req, ctx) {
    if (!req || !req.length) return { ok: true, near: false, items: [] };
    const items = req.map((c) => check(state, c, ctx));
    const ok = items.every((i) => i.ok);
    const failing = items.filter((i) => !i.ok);
    const near = !ok && failing.every((i) => i.numeric && i.gap <= 10);
    const gap = failing.reduce((s, i) => s + (i.numeric ? i.gap : 999), 0);
    return { ok, near, items, gap };
  }

  LG.cond = { evaluate, check, eduHas, fmtMoney };
})(window.LG = window.LG || {});
