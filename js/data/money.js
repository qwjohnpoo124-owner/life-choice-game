// 金錢與家庭資料：理財工具、虛構股市、成家小孩寵物的選擇卡、金錢陷阱事件
// （企劃書「金錢與理財」「成家、小孩與寵物」「金錢陷阱」「台灣特有的金錢情境」）
(function (LG) {
  const D = (LG.data = LG.data || {});
  const S = (key, min) => ({ s: key, min });

  // ───────── 理財工具與虛構股市 ─────────
  // range：單年漲跌範圍；minAge／finance：解鎖條件；dividend：每年股息（現金）
  D.assets = [
    { id: 'fund', icon: '🧺', name: '大盤指數基金', kind: 'fund', minAge: 18, finance: 20, range: [-0.25, 0.3],
      desc: '一次買很多家公司，分散風險。長期平均每年約 5%，但每年漲跌很大。', risk: '中' },
    { id: 'power', icon: '⚡', name: '穩穩電力', kind: 'stock', minAge: 18, finance: 30, range: [-0.05, 0.08], dividend: 0.04,
      desc: '公用事業，波動小、每年配發股息。', risk: '低' },
    { id: 'food', icon: '🍙', name: '好味食品', kind: 'stock', minAge: 18, finance: 30, range: [-0.1, 0.15],
      desc: '民生消費，景氣不好時也有人買食物。', risk: '低' },
    { id: 'chip', icon: '🔬', name: '未來晶片', kind: 'stock', minAge: 18, finance: 30, range: [-0.35, 0.5],
      desc: '半導體，AI 浪潮時大漲，不景氣時大跌。', risk: '高' },
    { id: 'ev', icon: '🚙', name: '綠能汽車', kind: 'stock', minAge: 18, finance: 30, range: [-0.4, 0.6],
      desc: '電動車新產業，故事很動人但很不穩。', risk: '很高' },
    { id: 'game', icon: '🕹️', name: '星際遊戲', kind: 'stock', minAge: 18, finance: 30, range: [-0.5, 0.8], bankrupt: 0.03,
      desc: '一款遊戲紅了就暴漲，失敗就暴跌，少數情況會倒閉歸零。', risk: '很高' },
  ];
  D.assetById = {};
  D.assets.forEach((a) => (D.assetById[a.id] = a));

  // 每年固定支出（元）
  D.costs = {
    insurance: 18000, // 醫療險＋意外險保費
    savingsIns: 100000, // 儲蓄險每年保費，繳 6 年
    car: 45000, // 油錢、保養、牌照稅
    pet: 25000, // 飼料與醫療
    lotto: 10400, // 每期 100 元、一年約 104 期
    kid: (age) => (age <= 6 ? 180000 : age <= 18 ? 220000 : 150000), // 養到大學畢業約 450 萬（兩人分擔）
    babySubsidy: 100000, // 2026 年起每胎約 10 萬元（勞保生育給付＋補助）
  };

  // ───────── 成家、小孩與寵物（由 money.js 依機率放進回合，不會隨機抽到）─────────
  const adult = ['s6', 's7', 's8', 's9', 's10'];
  const kidStages = ['s7', 's8', 's9'];
  const cards = [
    {
      id: 'meet_partner', manual: true, repeat: true, stages: adult, icon: '💞', title: '遇到想一起生活的人',
      text: '你認識了一個很聊得來的人，和他在一起很自在。要開始交往嗎？',
      options: [
        { label: '開始交往', effects: { happy: 5, social: 2 }, op: 'dating', result: '你們開始交往了，生活多了一個可以分享的人。' },
        { label: '先不要，想專心過自己的生活', effects: { happy: 1 }, op: 'single', result: '你決定先照自己的步調生活。單身也可以過得很好。' },
      ],
      tip: '單身、成家、有沒有小孩，都能過得很好，沒有標準答案。',
    },
    {
      id: 'marry', manual: true, repeat: true, stages: adult, icon: '💍', title: '要結婚嗎？',
      text: '你們交往一段時間了，聊到未來的打算。',
      options: [
        { label: '公證結婚，請家人吃頓飯', effects: { happy: 6, money: -30000 }, op: 'marry', result: '簡單又溫馨，省下的錢可以當家庭的第一筆存款。' },
        { label: '辦小型喜宴', effects: { happy: 8, social: 3, money: -80000 }, op: 'marry', result: '親友都來祝福你們，禮金也補貼了一部分開銷。' },
        { label: '辦盛大的喜宴', req: [{ money: 300000 }], effects: { happy: 9, social: 5, money: -300000 }, op: 'marry', result: '好熱鬧的婚禮！不過也花掉了一大筆錢。' },
        { label: '繼續交往就好', effects: { happy: 1 }, op: 'wait_marry', result: '你們覺得現在這樣很好，過幾年再聊聊看。' },
        { label: '覺得不適合，和平分開', effects: { happy: -6 }, op: 'breakup', result: '分開很難過，但你知道這是對彼此好的決定。' },
      ],
      tip: '結婚後，房租和生活費可以兩個人一起分擔。喜宴辦多大，量力而為就好。',
    },
    {
      id: 'have_kid', manual: true, repeat: true, stages: adult, icon: '🍼', title: '要不要生小孩？',
      text: '你們討論要不要成為爸爸媽媽。小孩會帶來很多快樂，也需要很多錢和陪伴的時間。',
      options: [
        { label: '想要一個孩子', effects: { happy: 10 }, op: 'baby', result: '寶寶出生了！你領到約 10 萬元的生育給付和補助。' },
        { label: '現在先不要', effects: {}, op: 'wait_kid', result: '你們想再等等看，過幾年再討論。' },
        { label: '我們決定不生小孩', effects: { happy: 2 }, op: 'no_kids', result: '你們決定把時間留給彼此和自己想做的事。' },
      ],
      tip: '養一個孩子到 22 歲，大約要花 300 多萬元，還有很多陪伴的時間。',
    },
    {
      id: 'parental_leave', manual: true, repeat: true, stages: adult, icon: '🧸', title: '要請育嬰假嗎？',
      text: '寶寶剛出生，要不要請育嬰留職停薪半年，在家陪寶寶？',
      options: [
        { label: '請育嬰假半年', effects: { happy: 6, social: 1 }, op: 'leave', result: '這半年收入少了一點（政府會補貼部分薪水），但你陪寶寶度過了最重要的時光。' },
        { label: '不請，請家人幫忙', effects: { happy: -2, finance: 1 }, result: '你繼續上班，下班趕快回家抱寶寶。' },
      ],
      tip: '爸爸媽媽都可以請育嬰假，期間有育嬰留職停薪津貼。',
    },
    {
      id: 'childcare', manual: true, repeat: true, stages: adult, icon: '🏠', title: '誰來帶孩子？',
      text: '寶寶 0 到 2 歲，白天要有人照顧。',
      options: [
        { label: '抽公共托嬰（便宜，要抽籤）', chance: { p: 0.3, ok: { effects: { happy: 3 }, op: 'care_public', result: '抽中了！每年大約只要 6 萬元。' }, fail: { effects: { happy: -2 }, op: 'care_private', result: '沒抽中，只好找私立托嬰，每年大約 18 萬元。' } } },
        { label: '找私立托嬰或保母', effects: {}, op: 'care_private', result: '每年大約 18 萬元，專業的人幫忙照顧。' },
        { label: '請爸媽幫忙帶', effects: { social: 3 }, op: 'care_grand', result: '省下不少錢，但每個月要多給爸媽一些孝親費。' },
      ],
      tip: '公共托嬰比較便宜但要抽籤，每個家庭可以選適合自己的方式。',
    },
    {
      id: 'kid_after', manual: true, repeat: true, kidCard: true, stages: kidStages, icon: '🎒', title: '孩子放學後去哪裡？',
      text: '你小時候也遇過這個選擇。現在換你幫孩子決定。',
      options: [
        { label: '送安親班', effects: { money: -60000, happy: 1 }, kid: { study: 4, happy: -2 }, result: '孩子在安親班寫完功課，你下班也輕鬆一點。' },
        { label: '下班後自己陪孩子寫功課', effects: { happy: 2, health: -1 }, kid: { study: 3, happy: 4 }, result: '雖然很累，但孩子最喜歡和你一起寫功課。' },
        { label: '讓孩子在家自己玩', effects: {}, kid: { study: -2, happy: 2 }, result: '孩子很開心，但功課常常沒寫完。' },
      ],
      tip: '陪伴是給孩子最好的禮物。',
    },
    {
      id: 'kid_talent', manual: true, repeat: true, kidCard: true, stages: kidStages, icon: '🎨', title: '孩子要上才藝班嗎？',
      text: '同學都在學才藝，孩子問你他可不可以也去學。',
      options: [
        { label: '學孩子自己喜歡的才藝', effects: { money: -40000 }, kid: { happy: 6, study: 1 }, result: '孩子每次上課都好期待！' },
        { label: '學「以後有用」的才藝', effects: { money: -40000 }, kid: { study: 2, happy: -3 }, result: '孩子學得很勉強……' },
        { label: '不學，週末一起去公園', effects: { health: 1, happy: 2 }, kid: { happy: 3 }, result: '你們一起跑跑跳跳，度過快樂的週末。' },
      ],
      tip: '才藝最重要的是孩子自己喜歡。',
    },
    {
      id: 'kid_cram', manual: true, repeat: true, kidCard: true, stages: kidStages, icon: '📝', title: '孩子要補習嗎？',
      text: '孩子的段考成績出來了。',
      options: [
        { label: '補很多科', effects: { money: -100000 }, kid: { study: 6, happy: -6 }, result: '成績進步了，但孩子每天都好累。' },
        { label: '只補最需要的一科', effects: { money: -40000 }, kid: { study: 4, happy: -2 }, result: '孩子最弱的那一科慢慢跟上了。' },
        { label: '不補習，陪他找讀書方法', effects: { happy: 1 }, kid: { study: 2, happy: 3 }, result: '孩子學會自己安排讀書計畫。' },
      ],
      tip: '補習不是越多越好，找到適合的讀書方法更重要。',
    },
    {
      id: 'kid_phone', manual: true, repeat: true, kidCard: true, stages: kidStages, icon: '📱', title: '孩子想要第一支手機',
      text: '孩子說班上同學都有手機了。',
      options: [
        { label: '買給他，一起訂使用規則', effects: { money: -10000 }, kid: { happy: 3 }, kidFlag: 'phoneRule', result: '孩子遵守約定，時間到就把手機放下。' },
        { label: '買給他，讓他自己管理', effects: { money: -10000 }, kid: { happy: 5, study: -5 }, result: '孩子每天一直滑手機……' },
        { label: '上國中再說', effects: {}, kid: { happy: -2 }, result: '孩子有點失望，但也能理解。' },
      ],
      tip: '你小時候遇過的選擇，現在換你幫孩子決定。',
    },
    {
      id: 'kid_scam', manual: true, kidCard: true, stages: kidStages, icon: '🛡️', title: '要教孩子防詐騙嗎？',
      text: '孩子開始玩線上遊戲了。新聞說很多小朋友被「遊戲點數詐騙」騙。',
      options: [
        { label: '教孩子防詐騙', effects: { literacy: 2 }, op: 'kid_scam', result: '你把自己學到的防詐知識教給孩子。你的識讀力越高，孩子就越安全。' },
        { label: '孩子還小，以後再說', effects: {}, result: '你覺得孩子應該不會遇到。' },
      ],
      tip: '口訣：點數序號就是錢，不給不認識的人。',
    },
    {
      id: 'family_trip', manual: true, repeat: true, stages: adult, icon: '🧳', title: '今年要去家庭旅行嗎？',
      text: '放假了，家人想一起出去走走。',
      options: [
        { label: '國內旅行', effects: { money: -30000, happy: 4, social: 2 }, kid: { happy: 3 }, result: '你們去了花蓮和台東，看到好美的海。' },
        { label: '出國旅行', req: [{ money: 150000 }], effects: { money: -150000, happy: 7, lang: 2 }, kid: { happy: 5 }, result: '你們第一次一起出國，留下好多照片。' },
        { label: '今年先不去，把錢存起來', effects: { finance: 1 }, result: '你們在家附近散步、野餐，也很開心。' },
      ],
      tip: '花錢買回憶也是一種選擇，重點是量力而為。',
    },
    {
      id: 'pet', manual: true, stages: ['s2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'], icon: '🐶', title: '要養寵物嗎？',
      text: '你好想養一隻狗或貓。寵物可以活 12 到 15 年。',
      options: [
        { label: '去收容所領養', effects: { happy: 10, money: -3000 }, op: 'pet', result: '你帶回了一隻可愛的毛孩，牠一直對你搖尾巴。' },
        { label: '去寵物店買', effects: { happy: 10, money: -30000 }, op: 'pet', result: '你帶回了一隻毛孩。其實收容所也有很多等待被領養的孩子。' },
        { label: '先不養', effects: { literacy: 1 }, op: 'no_pet', result: '你知道養寵物是一輩子的責任，決定再想想。' },
      ],
      tip: '寵物每年的飼料和醫療約 2 到 3 萬元。養了就要照顧一輩子，以領養代替購買。',
    },
    {
      id: 'debt_help', manual: true, repeat: true, stages: adult, icon: '🆘', title: '錢不夠用了',
      text: '信用卡帳單越滾越大，循環利息一年 15%，每個月都還不完。要怎麼辦？',
      options: [
        { label: '找銀行談「債務協商」', effects: { finance: 3, happy: -2 }, op: 'debt_bank', result: '銀行把卡債轉成利息比較低的分期，每年固定還一點，債務慢慢變少。' },
        { label: '用借貸 App 快速借錢', effects: { happy: 1 }, op: 'debt_app', result: '錢一下就借到了，可是利息超高，還一直被催債……' },
        { label: '先不管它', effects: { happy: -1 }, result: '卡債還在繼續長大……' },
      ],
      tip: '錢不夠時要找銀行或社福單位協助。借貸 App、地下錢莊利息極高，會越借越多。',
    },
    {
      id: 'einvoice', stages: ['s4', 's5', 's6'], when: [{ noflag: 'einvoice' }], icon: '🧾', title: '發票要怎麼存？',
      text: '店員問你要不要用手機載具存發票。',
      options: [
        { label: '用載具，自動對獎', effects: { finance: 2 }, flag: 'einvoice', result: '以後中獎會自動通知你，小獎不漏接。' },
        { label: '拿紙本發票就好', effects: {}, result: '發票常常不知道丟到哪裡去了。' },
      ],
      tip: '雲端發票中獎會自動通知，還能直接匯進帳戶。',
    },
    {
      id: 'lunar_money', stages: ['s4', 's5'], icon: '🐖', title: '存了好幾年的紅包錢',
      text: '你從小到大的紅包加起來，已經是一筆不小的錢了。',
      options: [
        { label: '請爸媽幫忙開定存', effects: { finance: 3 }, op: 'deposit_half', result: '你把一半的錢放進定存，每年都會有一點利息。' },
        { label: '放在撲滿就好', effects: { finance: 1 }, result: '錢很安全，但不會變多。' },
        { label: '買一台遊戲機', effects: { happy: 6, money: -12000 }, result: '好好玩！但存了好久的錢一下就花掉了。' },
      ],
      tip: '定存利息不高，但可以讓你看到「複利」：利息也會再生利息。',
    },
  ];
  cards.forEach((c) => {
    D.cards.push(c);
    D.cardById[c.id] = c;
  });

  // 改寫原本的金錢卡，讓貸款、保費、定期定額真的每年發生
  const patch = (id, fn) => fn(D.cardById[id]);
  patch('buy_car', (c) => {
    c.options[0] = { label: '貸款買新車', req: [{ salary: 4 }], effects: { happy: 6, money: -200000, finance: -1 }, flag: 'car', loan: { id: 'car', name: '車貸', amount: 600000, rate: 0.03, years: 5 }, result: '開新車好開心！但接下來 5 年每年都要繳車貸，還有油錢和保養費。' };
    c.options[1] = { label: '買二手車', req: [{ money: 250000 }], effects: { happy: 3, money: -250000 }, flag: 'car', result: '一次付清，省了很多錢，一樣好開。但油錢和保養費還是要付。' };
  });
  patch('buy_house', (c) => {
    c.options = [
      { label: '買 1,000 萬的房子，背 30 年房貸', req: [{ money: 2000000 }, { salary: 5.5 }], effects: { money: -2000000, happy: 4, finance: 2 }, flag: 'house', house: 10000000, loan: { id: 'house', name: '房貸', amount: 8000000, rate: 0.022, years: 30 }, result: '你有自己的家了！不用怕房租上漲，但接下來 30 年每月要繳約 3 萬元房貸。' },
      { label: '用青年首購優惠房貸買房', req: [{ money: 1500000 }, { maxAge: 40 }, { salary: 5.5 }], effects: { money: -1500000, happy: 4, finance: 2 }, flag: 'house', house: 10000000, loan: { id: 'house', name: '房貸（青年首購）', amount: 8500000, rate: 0.0178, years: 30 }, result: '利率比較低，頭期款也少一點。房貸壓力大的時候要記得量力而為。' },
      { label: '買小一點、遠一點的房子（500 萬）', req: [{ money: 1000000 }, { salary: 3 }], effects: { money: -1000000, happy: 3, finance: 2 }, flag: 'house', house: 5000000, loan: { id: 'house', name: '房貸', amount: 4000000, rate: 0.022, years: 30 }, result: '房子小一點、通勤遠一點，但房貸每月約 1.5 萬元，比較不吃力。' },
      { label: '繼續租房子，把錢拿去投資', effects: { finance: 2 }, result: '租屋比較彈性，錢也可以繼續長大。' },
    ];
    c.tip = '銀行借錢前會看你的收入還不還得起。房貸最好不要超過收入的三分之一；租屋彈性大，也可以把錢拿去投資。';
  });
  patch('insurance', (c) => {
    c.options[0] = { label: '買基本的醫療險和意外險', effects: { finance: 2 }, flag: 'insured', result: '每年保費大約 1.8 萬元。沒事時像白花錢，出事時能減少大損失。' };
    c.options[1] = { label: '買很貴的儲蓄險', effects: { finance: -1 }, flags: ['insured', 'savings_ins'], result: '每年要繳 10 萬元、繳 6 年，繳滿才不會賠。' };
  });
  patch('dca', (c) => {
    c.options[0] = { label: '開始定期定額買指數基金', req: [S('finance', 60)], effects: { finance: 3 }, flag: 'invest', op: 'dca_on', result: '你每年自動買 6 萬元的指數基金，不用猜高低。' };
    c.options[2] = { label: '先把錢放定存', effects: { finance: 1 }, op: 'deposit_half', result: '你把一半的現金放進定存，安全但利息不多。' };
  });
  patch('loan', (c) => {
    c.options[0] = { label: '申請就學貸款', effects: { money: 100000, finance: 2 }, flag: 'student_loan', loan: { id: 'student', name: '學貸', amount: 100000, rate: 0.015, years: 8, noCash: true }, result: '學貸利息很低，畢業後再慢慢還。' };
  });
  patch('pension_plan', (c) => {
    c.options[0] = { label: '大部分放定存，小部分投資', effects: { finance: 3, happy: 2 }, flag: 'pension_plan', op: 'retire_mix', result: '你把七成放定存、兩成買指數基金，安全又能讓錢慢慢長大。' };
  });
  patch('young_save', (c) => {
    c.options[0].op = 'deposit_half';
    c.options[0].result = '你養成了「先存再花」的習慣，以後每年會自動把結餘的三成存進定存。';
  });
  patch('grandkids', (c) => (c.when = [{ hasKids: true }]));

  // ───────── 金錢陷阱與台灣金錢情境（機率事件）─────────
  const traps = [
    { id: 't_credit_min', cat: 'money', kind: 'tempt', icon: '💳', title: '信用卡帳單來了', ages: [22, 55],
      text: '這個月刷卡刷太多，帳單 5 萬元。銀行說可以「只繳最低應繳金額」。',
      choices: [
        { label: '全額繳清', effects: { money: -50000, finance: 3 }, result: '你一次繳清，一毛利息都不用付。之後刷卡會更小心。' },
        { label: '只繳最低應繳', effects: { happy: 2 }, loan: { id: 'card', name: '信用卡循環', amount: 50000, rate: 0.15, years: 12, noCash: true }, result: '這個月輕鬆了，可是剩下的錢每年要付 15% 的循環利息，幾年後就會翻倍……' },
      ],
      lesson: '信用卡要每期全額繳清，循環利息一年約 15%，是最貴的借錢方式之一。' },
    { id: 't_installment', cat: 'money', kind: 'tempt', icon: '📲', title: '最新手機可以分期', ages: [18, 35],
      text: '最新款手機 4.5 萬元，店員說「每個月只要 1,875 元，24 期」。',
      choices: [
        { label: '分期買下來', effects: { happy: 10 }, loan: { id: 'phone', name: '手機分期', amount: 45000, rate: 0.12, years: 2, noCash: true }, result: '新手機好開心！但接下來兩年都在還錢，新鮮感一個月就沒了。' },
        { label: '存夠錢再買上一代的機種', req: [{ money: 25000 }], effects: { money: -25000, happy: 4, finance: 2 }, result: '便宜了快一半，功能一樣夠用。' },
        { label: '舊手機還能用，不換', effects: { finance: 3 }, result: '你省下了一大筆錢。' },
      ],
      lesson: '「每個月只要一點點」加起來其實很多，分期也常常有利息。' },
    { id: 'guarantor', cat: 'money', kind: 'bad', icon: '✍️', title: '朋友請你當保證人', ages: [25, 55], chance: 0.1, special: 'guarantor_hint',
      text: '好朋友要跟銀行借 50 萬元做生意，請你當保證人。',
      choices: [
        { label: '答應當保證人', chance: { p: 0.6, ok: { effects: { social: 4 }, result: '朋友的生意做起來了，也按時還錢。' }, fail: { effects: { social: -6, happy: -8, money: -500000 }, result: '朋友還不出錢，銀行要你這個保證人來還 50 萬元……' } } },
        { label: '婉拒', effects: { social: -2, finance: 3 }, result: '朋友有點失望，但你知道當保證人等於幫別人背債。' },
      ],
      lesson: '當保證人，就是對方還不出來時由你來還。不要輕易幫別人當保證人。' },
    { id: 't_leverage', cat: 'money', kind: 'tempt', icon: '🎰', title: '借錢投資，賺兩倍？', ages: [25, 55],
      text: '同事說：「股市要漲了！跟銀行借 100 萬一起投資，賺的就是兩倍！」',
      choices: [
        { label: '借 100 萬投資', chance: { p: 0.45, ok: { effects: { money: 600000, happy: 5 }, result: '運氣好，股市真的漲了，你賺了 60 萬！但下次呢？' }, fail: { effects: { happy: -10 }, loan: { id: 'leverage', name: '投資借款', amount: 1000000, rate: 0.04, years: 10, noCash: true }, result: '股市大跌，投資的錢全賠光了，還欠銀行 100 萬……' } } },
        { label: '用自己的閒錢定期定額', effects: { finance: 3 }, op: 'dca_on', result: '你每年固定投資一點，不借錢、不怕跌。' },
        { label: '不借錢投資', effects: { finance: 2 }, result: '你知道借錢投資，跌了會賠光還欠債。' },
      ],
      lesson: '借錢投資，漲了賺兩倍，跌了也賠兩倍，還要還利息。' },
    { id: 'gamble_ad', cat: 'money', kind: 'bad', icon: '🎲', title: '「穩賺不賠」的網路賭場', ages: [18, 70], chance: 0.15, avoid: [S('literacy', 50)],
      text: '手機跳出廣告：「線上娛樂城，註冊送 1,000 元，天天穩賺！」',
      choices: [
        { label: '註冊領 1,000 元', effects: { money: -200000, happy: -10, social: -3 }, result: '一開始小贏幾次，後來越輸越多，還可能觸法……' },
        { label: '檢舉廣告、不理會', effects: { literacy: 3 }, result: '你知道網路賭博是違法的，「穩賺」一定是騙人的。' },
      ],
      lesson: '在台灣，網路賭博是違法的。賭場一定是莊家贏。' },
    { id: 't_lotto', cat: 'money', kind: 'tempt', icon: '🎟️', title: '要不要每期買樂透？', ages: [20, 60],
      text: '同事每期都買樂透，說「萬一中了就不用上班了」。',
      choices: [
        { label: '每期都買', effects: { happy: 2 }, flag: 'lotto', result: '每期 100 元，一年大約 1 萬元。頭獎的機率小於 1,300 萬分之一。' },
        { label: '偶爾買一張當娛樂', effects: { happy: 1, money: -200 }, result: '你買一張試手氣，沒中也沒關係。' },
        { label: '不買，把錢存起來', effects: { finance: 2 }, result: '你知道中頭獎的機率比被雷打到還低。' },
      ],
      lesson: '樂透的頭獎機率非常低，把錢當成娛樂費就好，不要當成投資。' },
    { id: 'live_sale', cat: 'money', kind: 'bad', icon: '🛍️', title: '直播主一直說「最後 10 件」', ages: [12, 80], chance: 0.2, avoid: [S('finance', 40)],
      text: '直播主大喊：「最後 10 件！錯過就沒了！」你忍不住下單了。', effects: { money: -8000, happy: 1 },
      lesson: '「最後幾件」「限時」是讓人衝動購物的話術，買之前先想想自己需不需要。' },
    { id: 't_rosca', cat: 'money', kind: 'tempt', icon: '🫙', title: '鄰居邀你參加「標會」', ages: [30, 65], special: 'rosca_hint',
      text: '鄰居阿姨說參加互助會（標會）可以收利息，比放銀行好。',
      choices: [
        { label: '參加標會', chance: { p: 0.8, ok: { effects: { money: 50000, social: 2 }, result: '標會順利結束，你多賺了一點利息。' }, fail: { effects: { money: -300000, happy: -8 }, result: '會頭帶著大家的錢跑了（倒會）！你的錢拿不回來了。' } } },
        { label: '不參加，錢放在銀行', effects: { finance: 2 }, result: '利息少一點，但安全。' },
      ],
      lesson: '標會沒有法律保障，會頭跑了錢就拿不回來。' },
    { id: 'pet_sick', cat: 'money', kind: 'bad', icon: '🐾', title: '寵物生病了', ages: [10, 99], chance: 0.15, when: [{ hasPet: true }],
      text: '你的毛孩生病了，要看醫生、住院。', effects: { money: -15000, happy: -3 },
      mitigate: { req: [{ money: 100000 }], text: '你有存款，不慌不忙地帶牠去看醫生。', effects: { happy: 2 } },
      lesson: '養寵物要準備一筆醫療預備金，也可以考慮寵物保險。' },
  ];
  traps.forEach((e) => D.events.push(e));
})(window.LG = window.LG || {});
