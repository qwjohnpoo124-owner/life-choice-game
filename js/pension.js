// 退休金：依照玩家做過的工作、年資、薪水和選擇計算，不同身分領不同的退休金。
//
// 上班族：勞保年金＝薪水最高 5 年的平均投保薪資 × 年資 × 1.55%（滿 15 年才能月領；每早一年領少 4%，一輩子都少）
//         勞退＝老闆每月提撥 6% 存進個人帳戶，有自提再多 6%；60 歲後分 20 年領完
// 自營工作（攤商、創業、接案、外送、網紅…）：勞保只用最低級距，沒有老闆幫忙提撥勞退，有自提才有
// 務農：農保身分，滿 15 年每月領老農津貼
// 公務員、老師、警消、軍人：退撫個人專戶（薪水的 15%，自己出 35%、政府出 65%）＋公保年金（概略估計；軍人制度不同，也先用這個算）
// 沒工作的年份：國民年金
(function (LG) {
  const D = LG.data;
  const CAP = 45800; // 勞保投保薪資上限
  const LOW = 29500; // 自營工作的投保薪資（最低級距）
  const NAT = 21103; // 國民年金月投保金額（2026 年）
  const FARM = 8110; // 老農津貼（每月）
  const POT_CAP = 150000; // 勞退提撥工資上限
  const POT_YEARS = 20; // 個人帳戶分幾年領完
  const SELF = ['delivery', 'taxi', 'farmer', 'fisher', 'nightmarket', 'eatery', 'franchise', 'freelance', 'youtuber', 'esports', 'startup'];
  const PUBLIC = ['civil_p', 'civil_h', 'teacher', 'police', 'firefighter', 'soldier'];

  const kindOf = (job) => (PUBLIC.includes(job.id) ? 'pub' : job.id === 'farmer' ? 'farm' : SELF.includes(job.id) ? 'self' : 'labor');

  function get(st) {
    if (!st.pen) {
      st.pen = { labor: 0, wages: [], pub: 0, pubWages: [], farm: 0, pot: st.pensionPot || 0, claimAge: null, potPay: null, potLeft: 0 };
      if (st.workYears) { // 舊存檔：全部當成一般上班族
        st.pen.labor = st.workYears;
        st.pen.wages.push([st.insSum / st.workYears / (st.costMult || 1), st.workYears]);
      }
    }
    return st.pen;
  }

  // 工作時：每回合記下年資、投保薪資和提撥。pay＝每月薪水
  function work(st, job, pay, years, add) {
    const p = get(st);
    const cm = st.costMult;
    const kind = kindOf(job);
    const base = Math.min(pay, POT_CAP * cm) * 12 * years;
    const opt = !!st.flags.pension6;
    let put = 0;
    if (kind === 'pub') {
      p.pub += years;
      p.pubWages.push([pay / cm, years]);
      put = base * 0.15;
      add('out', '退撫儲金（自己出的部分）', base * 0.0525);
      if (opt) { put += base * 0.0525; add('out', '退休金自提', base * 0.0525); }
    } else {
      if (kind === 'farm') p.farm += years;
      else { p.labor += years; p.wages.push([Math.min(kind === 'self' ? LOW : pay / cm, CAP), years]); }
      if (kind === 'labor') put = base * 0.06;
      if (opt) { put += base * 0.06; add('out', '退休金自提', base * 0.06); }
    }
    p.pot = p.pot * Math.pow(1.03, years) + put;
  }

  // 薪水最高的 n 年平均
  function best(list, n) {
    let left = n, sum = 0;
    list.slice().sort((a, b) => b[0] - a[0]).forEach(([w, y]) => { const t = Math.min(left, y); sum += w * t; left -= t; });
    return n - left > 0 ? sum / (n - left) : 0;
  }

  // 退休後：回傳每一項每月領多少 [名稱, 每月金額, 說明]。years 是這回合經過幾年
  function retired(st, years) {
    const p = get(st);
    const cm = st.costMult;
    const a = st.age;
    const rows = [];
    if (a < 60) return rows;
    if (p.claimAge == null) p.claimAge = Math.max(60, Math.min(65, a - years + (a - years < 60 ? 60 - (a - years) : 0)));
    const early = 1 - 0.04 * (65 - p.claimAge);
    const cut = st.pensionMult;
    const why = (early < 1 ? `，${p.claimAge} 歲就開始領，少 ${Math.round((1 - early) * 100)}%` : '') + (cut < 1 ? `，少子化再少 ${Math.round((1 - cut) * 100)}%` : '');
    const y0 = (n) => Math.round(n);
    if (p.labor >= 15) {
      const w = best(p.wages, 5);
      rows.push(['勞保年金', w * p.labor * 0.0155 * early * cut * cm, `投保薪資 ${(w / 10000).toFixed(1)} 萬 × ${y0(p.labor)} 年 × 1.55%${why}`]);
    } else if (p.labor > 0 && !p.lump) {
      p.lump = true;
      rows.push(['勞保一次金', (best(p.wages, 5) * p.labor * cm) / (12 * years), `年資只有 ${y0(p.labor)} 年，不到 15 年，只能一次領完`]);
    }
    if (p.pub >= 15) rows.push(['公保年金', best(p.pubWages, 10) * 0.55 * 0.013 * Math.min(35, p.pub) * early * cm, `公職年資 ${y0(p.pub)} 年${early < 1 ? '，提早領會變少' : ''}`]);
    if (a >= 65) {
      if (p.farm >= 15 && p.labor < 15) rows.push(['老農津貼', FARM * cm, `務農 ${y0(p.farm)} 年`]);
      const idle = Math.max(0, Math.min(40, 40 - p.labor - p.pub - p.farm));
      const other = p.labor >= 15 || p.pub >= 15 || p.farm >= 15;
      if (idle >= 1) rows.push(['國民年金', (other ? NAT * 0.013 * idle : NAT * 0.0065 * idle + 4049) * cm, `沒有工作保險的 ${y0(idle)} 年`]);
    }
    // 個人帳戶：分 20 年領完，領完就沒有了
    if (p.potPay == null) {
      p.potPay = (p.pot * 0.03) / (1 - Math.pow(1.03, -POT_YEARS)) / 12;
      p.potLeft = POT_YEARS;
    }
    const t = Math.min(years, p.potLeft);
    if (t > 0 && p.potPay > 0) {
      const name = p.pub > p.labor ? '退撫個人專戶' : '勞退個人帳戶';
      rows.push([name, (p.potPay * t) / years, `存了 ${Math.round(p.pot / 10000).toLocaleString('zh-TW')} 萬，分 ${POT_YEARS} 年領${st.flags.pension6 ? '（有自提）' : ''}`]);
      p.potLeft -= t;
      if (p.potLeft <= 0) p.potDone = true;
    }
    if (st.flags.retire_job && a - years < 75) rows.push(['退休後的兼職', (12000 * cm * Math.min(years, 75 - (a - years))) / years, '做輕鬆的工作到 75 歲']);
    return rows;
  }

  LG.pension = { work, retired, kindOf };
})(window.LG = window.LG || {});
