// 基本資料：屬性、學歷、章節與階段、開場隨機卡、時間分配行動
(function (LG) {
  const D = (LG.data = LG.data || {});

  // 6 項能力值（0–100）＋金錢
  D.stats = [
    { key: 'study', name: '學力', icon: '📘', color: '#4A90E2' },
    { key: 'health', name: '健康', icon: '💪', color: '#4CAF50' },
    { key: 'social', name: '人緣', icon: '🤝', color: '#F28AB2' },
    { key: 'happy', name: '快樂', icon: '😊', color: '#FFD23F' },
    { key: 'literacy', name: '識讀力', icon: '🔍', color: '#8E5BD9' },
    { key: 'finance', name: '理財力', icon: '🐷', color: '#2BB3A6' },
  ];
  D.statName = { money: '金錢', lang: '外語', portfolio: '學習歷程' };
  D.stats.forEach((s) => (D.statName[s.key] = s.name));

  // 學歷：level 用來比高低；高中與高職同級、科大與大學同級
  D.edu = {
    國小: 0, 國中: 1, 高中: 2, 高職: 2, 五專: 3, 科大: 4, 大學: 4, 研究所: 5, 博士: 6,
  };

  // 四章
  D.chapters = [
    { id: 1, name: '第一章　童年', color: '#FFC94D', desc: '從出生到國小畢業。每天的小選擇，會慢慢累積成你的樣子。' },
    { id: 2, name: '第二章　求學', color: '#6EC1E4', desc: '國中、高中職到大學。升學關卡來了，平常的努力會決定能選哪些路。' },
    { id: 3, name: '第三章　職涯', color: '#5DBB8A', desc: '出社會工作、租房子、存錢。能選的工作，跟你一路走來的準備有關。' },
    { id: 4, name: '第四章　晚年', color: '#F08A5D', desc: '退休、享受生活、陪伴家人。回頭看看這一路的選擇。' },
  ];

  // 人生階段：from–to 歲、回合數（老年的結束年齡在遊戲中計算）
  D.stages = [
    { id: 's0', ch: 1, name: '出生與幼兒', from: 0, to: 6, rounds: 4 },
    { id: 's1', ch: 1, name: '國小低年級', from: 7, to: 8, rounds: 2 },
    { id: 's2', ch: 1, name: '國小中年級', from: 9, to: 10, rounds: 2 },
    { id: 's3', ch: 1, name: '國小高年級', from: 11, to: 12, rounds: 2 },
    { id: 's4', ch: 2, name: '國中', from: 13, to: 15, rounds: 3 },
    { id: 's5', ch: 2, name: '高中、高職或五專', from: 16, to: 18, rounds: 3 },
    { id: 's6', ch: 2, name: '大學或初入社會', from: 19, to: 22, rounds: 4 },
    { id: 's7', ch: 3, name: '青年', from: 23, to: 35, rounds: 7 },
    { id: 's8', ch: 3, name: '中年', from: 36, to: 55, rounds: 10 },
    { id: 's9', ch: 4, name: '退休前後', from: 56, to: 65, rounds: 5 },
    { id: 's10', ch: 4, name: '老年', from: 66, to: null, rounds: 5 },
  ];

  // 居住地（隨機）
  D.regions = [
    { id: 'north', name: '北部', icon: '🚇', desc: '職缺多、房租高、捷運方便', effect: '薪水 +10%、房租 ×1.8', salary: 1.1, rent: 1.8, stats: {} },
    { id: 'central', name: '中部', icon: '⚙️', desc: '生活成本適中、精密機械產業多', effect: '一般薪水 −5%，技術類工作 +5%', salary: 0.95, rent: 1.0, techBonus: 1.1, stats: {} },
    { id: 'south', name: '南部', icon: '🏭', desc: '房租較低、半導體園區與工業區多', effect: '薪水 −5%、房租較低', salary: 0.95, rent: 0.9, stats: {} },
    { id: 'east', name: '東部', icon: '🏞️', desc: '空氣好、步調慢、觀光業多', effect: '健康 +5、薪水 −10%', salary: 0.9, rent: 0.85, stats: { health: 5 } },
    { id: 'island', name: '離島', icon: '🏝️', desc: '人情味濃、交通不便', effect: '人緣 +5、薪水 −10%', salary: 0.9, rent: 0.85, stats: { social: 5 } },
  ];

  // 家庭背景卡（小幅度隨機）；allowance 是零用錢倍率
  D.families = [
    { id: 'dual', name: '雙薪上班族', icon: '💼', good: '零用錢中等、理財力 +3', hard: '爸媽陪伴時間少，快樂 −3', stats: { finance: 3, happy: -3 }, allowance: 1.0 },
    { id: 'eatery', name: '開小吃店', icon: '🍜', good: '從小幫忙顧店，人緣 +5、理財力 +5', hard: '讀書時間少一點，學力 −3', stats: { social: 5, finance: 5, study: -3 }, allowance: 1.0 },
    { id: 'three', name: '三代同堂', icon: '👵', good: '阿公阿嬤帶大，快樂 +5', hard: '家裡比較擠', stats: { happy: 5 }, allowance: 1.0 },
    { id: 'farm', name: '務農家庭', icon: '🌾', good: '健康 +5、吃得新鮮', hard: '颱風會影響家裡收入', stats: { health: 5 }, allowance: 0.85 },
    { id: 'civil', name: '公務員家庭', icon: '🏛️', good: '生活穩定、學力 +3', hard: '爸媽期望高，快樂 −2', stats: { study: 3, happy: -2 }, allowance: 1.1 },
    { id: 'single', name: '單親家庭', icon: '🏠', good: '早熟懂事，理財力 +5、人緣 +3', hard: '零用錢少一點', stats: { finance: 5, social: 3 }, allowance: 0.75 },
    { id: 'newim', name: '新住民家庭', icon: '🌏', good: '從小會兩種語言，外語程度較高', hard: '過年回媽媽的家鄉要花一筆旅費', stats: {}, lang: 25, allowance: 0.95 },
  ];

  // 天賦卡
  D.talents = [
    { id: 'sports', name: '運動天賦', icon: '⚽', stat: 'health', desc: '健康 +10，可走職業運動員、體育班' },
    { id: 'reading', name: '閱讀天賦', icon: '📚', stat: 'study', desc: '學力 +10' },
    { id: 'art', name: '藝術天賦', icon: '🎨', stat: 'happy', desc: '快樂 +10，可走設計、創作、藝術班' },
    { id: 'people', name: '人緣天賦', icon: '🌟', stat: 'social', desc: '人緣 +10，容易遇到貴人' },
  ];

  // 時間分配行動：每回合 3 點
  // up2 = ↑↑（+4）、up = ↑（+2）、down = ↓（−2），實際數值在引擎裡算
  D.actions = [
    { id: 'homework', name: '讀書寫功課', icon: '📖', ages: [7, 22], effects: { study: 4 }, hint: '學力 ↑↑' },
    { id: 'english', name: '學英文', icon: '🔤', ages: [5, 99], effects: { lang: 5, study: 1 }, hint: '外語 ↑、學力 ↑' },
    { id: 'reading', name: '閱讀課外書', icon: '📚', ages: [4, 99], effects: { study: 2, literacy: 2 }, hint: '學力 ↑、識讀力 ↑' },
    { id: 'exercise', name: '運動', icon: '🏃', ages: [0, 99], effects: { health: 4, happy: 1 }, hint: '健康 ↑↑、快樂 ↑' },
    { id: 'play', name: '玩或休閒', icon: '🎮', ages: [0, 99], effects: { happy: 4 }, hint: '快樂 ↑↑' },
    { id: 'club', name: '社團或才藝', icon: '🎵', ages: [7, 22], effects: { social: 2, happy: 2, portfolio: 1 }, hint: '人緣 ↑、快樂 ↑、學習歷程 +1' },
    { id: 'family', name: '陪家人', icon: '👨‍👩‍👧', ages: [0, 99], effects: { happy: 2, social: 2 }, hint: '快樂 ↑、人緣 ↑' },
    { id: 'friends', name: '交朋友', icon: '🧑‍🤝‍🧑', ages: [6, 99], effects: { social: 4 }, hint: '人緣 ↑↑' },
    { id: 'volunteer', name: '當志工', icon: '🙋', ages: [12, 99], effects: { social: 2, happy: 2, portfolio: 1 }, hint: '人緣 ↑、快樂 ↑、學習歷程 +1' },
    { id: 'money', name: '學理財、記帳', icon: '🧾', ages: [10, 99], effects: { finance: 4 }, hint: '理財力 ↑↑' },
    { id: 'news', name: '看新聞與防詐宣導', icon: '📰', ages: [10, 99], effects: { literacy: 4 }, hint: '識讀力 ↑↑' },
    { id: 'parttime', name: '打工', icon: '🧋', ages: [16, 22], effects: { study: -2, finance: 1 }, money: 'parttime', hint: '金錢 ↑、學力 ↓' },
    { id: 'overtime', name: '加班', icon: '💻', ages: [23, 65], needJob: true, effects: { health: -2 }, money: 'overtime', hint: '金錢 ↑、升遷機會 ↑、健康 ↓' },
    { id: 'learn', name: '進修或學新技能', icon: '🎓', ages: [23, 99], effects: { study: 2 }, flag: 'learner', hint: '學力 ↑、被 AI 取代風險 ↓' },
    { id: 'rest', name: '睡飽休息', icon: '😴', ages: [0, 99], effects: { health: 2, happy: 2 }, hint: '健康 ↑、快樂 ↑' },
  ];

  // 證照與標記的顯示名稱（用在「鎖住」的條件說明）
  D.flagName = {
    cert_tech: '技術證照（丙級以上）',
    cert_b: '乙級證照',
    license_motor: '機車駕照',
    license_pro: '職業駕照',
    cert_care: '照顧服務員結訓證書',
    cert_tour: '導遊領隊證照',
    cert_estate: '不動產經紀營業員證照',
    major_med: '讀醫學系或牙醫系',
    stream_3: '高中選三類組',
    ai_wave: 'AI 浪潮來臨後',
    invest: '有在定期定額投資',
  };
})(window.LG = window.LG || {});
