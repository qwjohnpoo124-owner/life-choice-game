// 薪水資料與公式。
//
// 月薪 ＝ 這個職業的全國平均月薪 × 年資 × 學歷 × 地區 × 工作單位大小 × 證照與技能 × 升遷加薪 × 能力表現 × 物價
// 年終、獎金與加班費 ＝ 上面算出來的月薪 × 這個職業平均多領幾個月
//
// 資料來源：
//  A 勞動部「114 年職類別薪資調查」（115/5/29 公布）：月薪＝114 年 7 月經常性薪資，年薪＝113 年全年薪資（含年終、獎金、加班費）
//  B 主計總處「114 年工業及服務業受僱員工全年總薪資中位數」（115/11/30 公布）：縣市、年齡差異
//  C 勞動部「114 年初任人員薪資統計」：大學畢業平均 3.6 萬、研究所 5.3 萬 → 新人的起薪比例
//  D 勞動部的調查不含公立學校、公務員、軍警消，以及自營工作：依公務員俸給表概略估計，或維持遊戲設定（est: true）
// 工作單位大小的倍率，是對照來源 B 的年薪分布（最低 10% 37 萬、中位數 60.2 萬、前 10% 143.9 萬）調出來的，用 node tools/job_matrix.js 100 dist 檢查。
// 證照、語言、學歷、升遷的加成是遊戲設定的合理值，不是官方統計。
(function (LG) {
  const D = (LG.data = LG.data || {});

  // 職業：[平均月薪（萬）, 平均年薪（萬）, 其他設定]
  // start＝新人是平均的幾倍，peak＝做滿 25 年是平均的幾倍
  const PAY = {
    clerk: [3.8, 52.9], drinkshop: [3.3, 42.2], waiter: [3.6, 45.9], guard: [3.5, 44.6], cleaner: [3.2, 39.8],
    nail: [3.3, 43.2, { peak: 1.4 }], hair: [3.3, 43.2, { peak: 1.6 }], guide: [3.4, 39.7], attendant: [6.9, 88.0],
    factory: [3.6, 51.6], logistics: [3.4, 45.6], trucker: [4.7, 60.5], builder: [4.2, 55.9, { peak: 1.4 }],
    electrician: [4.3, 65.2, { peak: 1.4 }], hvac: [3.7, 49.5, { peak: 1.4 }], mechanic: [4.3, 61.4], cnc: [3.5, 49.2, { peak: 1.3 }],
    chef: [4.1, 53.8], baker: [3.5, 46.2], semi_equip: [6.3, 108.5], aircraft: [5.8, 99.7],
    carer: [3.4, 44.5], nurse: [5.3, 77.5, { start: 0.85 }], medtech: [5.1, 77.1], pt: [4.7, 66.1], pharmacist: [5.9, 82.5, { start: 0.85 }],
    vet: [5.1, 66.0], dentist: [18, 249.7, { start: 0.5 }], doctor: [18, 249.7, { start: 0.45 }], psych: [4.6, 64.9],
    preschool: [4.2, 54.5], professor: [10, 135, { start: 0.8, est: true }], teacher: [6.2, 84, { start: 0.8, est: true }],
    civil_p: [5.4, 73, { start: 0.8, est: true }], civil_h: [6.4, 87, { start: 0.8, est: true }],
    police: [7, 95, { start: 0.82, est: true }], firefighter: [7, 95, { start: 0.82, est: true }], soldier: [5.5, 74, { start: 0.82, est: true }],
    social: [4.6, 64.9, { start: 0.85 }], banker: [5.4, 91.5], accountant: [6.6, 107.7], actuary: [8.1, 128.9, { peak: 2 }], // 取得正式資格的精算師平均 20.3 萬，但全台只有幾十人；這裡用「統計及精算專業人員」
   
    marketing: [5.4, 81.5], designer: [4.5, 61.2], reporter: [5.1, 68.3], swe: [7.5, 121.3], semi_proc: [7.6, 140.6],
    ai_eng: [9.5, 155, { est: true }], lawyer: [9.3, 158.0, { start: 0.65 }], architect: [6.2, 90.0], pilot: [29.8, 393.1, { start: 0.6 }],
  };
  // 收入不固定的工作：只給範圍。保險（年薪平均 101 萬）、房仲（68 萬）、外送（50 萬）、運動員（169 萬）對照來源 A
  const RANGE = { delivery: [3, 5], taxi: [3, 5], realtor: [2.5, 9], insurance: [2.8, 13], tutor: [2.9, 10] };

  D.payOf = {};
  D.jobs.forEach((j) => {
    const p = PAY[j.id];
    if (p) {
      const flat = p[0] < 4; // 基層工作：新人和老手差不多
      j.salary = p[0];
      D.payOf[j.id] = Object.assign({ start: flat ? 0.88 : 0.75, peak: flat ? 1.05 : 1.12, bonusM: Math.max(0, p[1] / p[0] - 12) }, p[2]);
    } else if (RANGE[j.id]) j.salary = RANGE[j.id];
    delete j.senior; // 年資改用下面的曲線算
  });
  D.jobById.tutor.skew = true; // 名師很少

  // 年資曲線：新人 start 倍 → 做 10 年到平均 → 做 25 年到 peak 倍
  D.payCurve = function (job, exp) {
    const p = D.payOf[job.id];
    if (!p) return 0.95 + 0.15 * Math.min(1, exp / 15); // 收入不固定的工作，年資影響小
    if (exp <= 10) return p.start + (1 - p.start) * (exp / 10);
    return 1 + (p.peak - 1) * Math.min(1, (exp - 10) / 15);
  };

  // 工作單位大小：同樣的工作，大公司、大醫院通常給得比較多。學力高的人比較容易進大單位
  D.workplaces = [
    { id: 'small', name: '在小型單位上班', mult: 0.72, flat: 0.88 },
    { id: 'mid', name: '在中型單位上班', mult: 0.95, flat: 1 },
    { id: 'big', name: '在大型單位上班', mult: 1.5, flat: 1.15 },
  ];
  D.pickWorkplace = function (r, study) {
    const big = study >= 75 ? 0.28 : study >= 55 ? 0.18 : 0.1;
    const small = study >= 75 ? 0.42 : study >= 55 ? 0.52 : 0.62;
    return r < small ? 'small' : r < 1 - big ? 'mid' : 'big';
  };

  // 加成全部疊起來的上限
  D.payCap = (j) => Math.max(j.salary >= 15 ? 1.5 : j.salary >= 8 ? 1.7 : 2, D.payOf[j.id] ? D.payOf[j.id].peak * 1.2 : 0);

  const MIN = 2.95; // 2026 年基本工資（萬）
  D.payAvg = (j) => (Array.isArray(j.salary) ? (j.salary[0] + j.salary[1]) / 2 : j.salary);
  const r1 = (x) => Math.round(x * 10) / 10;
  D.payText = function (j) {
    if (Array.isArray(j.salary)) return `約 ${j.salary[0]}–${j.salary[1]} 萬（不固定）`;
    const p = D.payOf[j.id];
    const b = Math.round(p.bonusM);
    return `新人約 ${r1(Math.max(MIN, j.salary * p.start))} 萬，做 10 年約 ${r1(j.salary)} 萬${b >= 1 ? `；獎金約 ${b} 個月` : ''}`;
  };

  // 學歷、證照與技能的加成：依玩家選過的選項計算，回傳 [名稱, 倍率]
  const OFFICE = ['medical', 'biz'];
  // 全國平均本來就包含有學歷、有證照的人，所以加成合計最多 +15%
  D.SKILL_CAP = 1.15;
  D.paySkills = function (st, job) {
    const out = [];
    const f = st.flags;
    const pub = job.stable || ['teacher', 'police', 'firefighter', 'soldier', 'professor'].includes(job.id);
    const needs = JSON.stringify(job.req);
    const hist = st.edu.history || [];
    if (!needs.includes('研究所') && !needs.includes('博士') && (job.cat === 'biz' || job.cat === 'edu' || job.id === 'semi_equip')) {
      if (hist.includes('博士')) out.push(['博士學歷', 1.15]);
      else if (hist.includes('研究所')) out.push(['研究所學歷', 1.1]);
    }
    if (f.cert_b && job.cat === 'tech') out.push(['乙級證照', 1.08]);
    if (!pub) {
      if (st.lang >= 50 && !needs.includes('"lang"') && ['biz', 'service'].includes(job.cat)) out.push(['外語能力', 1.06]);
      if (f.ai_skill && OFFICE.includes(job.cat)) out.push(['會用 AI', 1.05]);
      if (f.intern && job.cat === 'biz') out.push(['實習經驗', 1.03]);
    }
    const total = out.reduce((m, x) => m * x[1], 1);
    if (total <= D.SKILL_CAP) return out;
    return [[out.map((x) => x[0]).join('＋'), D.SKILL_CAP]];
  };
})(window.LG = window.LG || {});
