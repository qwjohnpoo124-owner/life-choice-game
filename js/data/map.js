// 人生地圖：升學樹的固定結構。
// 每一欄是一個升學關卡（key 對應 game.js 關卡的 mapKey），每個節點的 label 要和關卡選項文字一樣，
// 走過的路會亮起來；當時看到但不能選的路，顯示「當時還差什麼」；沒走到的路，顯示 need 的固定說明。
(function (LG) {
  const D = (LG.data = LG.data || {});

  D.eduMap = [
    {
      title: '國中',
      age: 12,
      groups: [
        {
          key: 'junior',
          nodes: [
            { label: '讀學區的公立國中', name: '公立國中', need: '' },
            { label: '考私立國中', name: '私立國中', need: '學力 ≥ 60' },
          ],
        },
      ],
    },
    {
      title: '高中、高職、五專',
      age: 15,
      groups: [
        {
          key: 'huikao',
          note: '看會考成績',
          nodes: [
            { label: '前段高中', name: '前段高中', need: '會考 85 分' },
            { label: '一般高中', name: '一般高中', need: '會考 65 分' },
            { label: '社區高中', name: '社區高中', need: '會考 45 分' },
            { label: '特色招生（藝術班、體育班）', name: '藝術班、體育班', need: '藝術或運動天賦' },
            { label: '高職熱門科', name: '高職熱門科', need: '會考 45 分' },
            { label: '高職', name: '高職', need: '' },
            { label: '五專（護理、商業、機械…）', name: '五專', need: '' },
          ],
        },
      ],
    },
    {
      title: '大學、科大',
      age: 18,
      groups: [
        {
          key: 'gsat',
          note: '高中生：看學測',
          nodes: [
            { label: '醫學系、牙醫系', name: '醫學系、牙醫系', need: '學測 90 分＋三類組' },
            { label: '頂尖大學熱門系', name: '頂尖大學', need: '學測 75 分' },
            { label: '一般大學', name: '一般大學', need: '學測 55 分' },
            { label: '私立大學', name: '私立大學', need: '學測 40 分' },
            { label: '科技大學', name: '科技大學', need: '學測 40 分' },
            { label: '先去工作', name: '先去工作', need: '' },
          ],
        },
        {
          key: 'tvee',
          note: '高職生：看統測',
          nodes: [
            { label: '技優甄審：頂尖科大', name: '技優甄審', need: '乙級證照' },
            { label: '頂尖科大熱門系', name: '頂尖科大', need: '統測 70 分' },
            { label: '一般科大', name: '一般科大', need: '統測 50 分' },
            { label: '私立科大', name: '私立科大', need: '' },
            { label: '先去工作', name: '先去工作', need: '' },
          ],
        },
        {
          key: 'wuzhuan',
          note: '五專生：20 歲畢業',
          nodes: [
            { label: '考二技，再讀兩年拿學士', name: '二技', need: '學力 ≥ 50' },
            { label: '直接工作', name: '直接工作', need: '' },
          ],
        },
      ],
    },
    {
      title: '畢業以後',
      age: 22,
      groups: [
        {
          key: 'graduate',
          note: '大學、科大畢業',
          nodes: [
            { label: '直接工作', name: '直接工作', need: '' },
            { label: '讀研究所', name: '研究所', need: '學力 ≥ 70' },
            { label: '出國讀研究所', name: '出國讀研究所', need: '學力 ≥ 70、外語 ≥ 60、存款 30 萬' },
            { label: '花一年準備國家考試', name: '準備國家考試', need: '' },
          ],
        },
        {
          key: 'grad',
          note: '碩士畢業',
          nodes: [
            { label: '開始工作', name: '開始工作', need: '' },
            { label: '繼續讀博士', name: '博士', need: '學力 ≥ 85' },
          ],
        },
      ],
    },
  ];
})(window.LG = window.LG || {});
