// 一般選擇卡。每回合從符合階段、年齡與條件的卡裡隨機抽 1–2 張。
// must：符合條件時一定出現；repeat：可以重複出現；when：出現條件。
// 選項的 req 沒達到時會灰色鎖住並寫出條件；effects 在選之前不顯示。
// chance：結果有機率，p 是成功機率（或用 pStat 依某項數值決定）。
(function (LG) {
  const D = (LG.data = LG.data || {});
  const S = (key, min) => ({ s: key, min });

  D.cards = [
    // ───────── 出生與幼兒（0–6）─────────
    {
      id: 'first_toy', stage: 's0', ages: [0, 0], must: true, icon: '🧸', title: '你出生了！',
      text: '爸爸媽媽準備了三樣禮物，你伸手抓了……',
      options: [
        { label: '會發出聲音的布書', effects: { study: 2, happy: 1 }, result: '你最喜歡翻布書，聽它沙沙響。' },
        { label: '軟軟的小皮球', effects: { health: 2, happy: 1 }, result: '你一直踢、一直滾，好有活力。' },
        { label: '抱抱熊', effects: { happy: 2, social: 1 }, result: '你抱著抱抱熊，笑得好開心。' },
      ],
      tip: '每個人一出生就不一樣，沒有誰比較好，只是起點不同。',
    },
    {
      id: 'kinder', stage: 's0', ages: [2, 6], icon: '🏫', title: '要讀哪一間幼兒園？',
      text: '爸媽在討論你要讀哪一間幼兒園。',
      options: [
        { label: '去抽公立幼兒園', chance: { p: 0.4, ok: { effects: { social: 3, happy: 3 }, result: '抽中了！學費便宜，還交到好多朋友。' }, fail: { effects: { happy: 2 }, result: '沒抽中，改讀社區的私立幼兒園，也很開心。' } } },
        { label: '讀私立幼兒園', effects: { social: 3, happy: 3 }, result: '幼兒園裡有好多玩具和新朋友。' },
        { label: '讀全美語幼兒園', effects: { lang: 15, happy: -3 }, result: '每天都聽英文，一開始有點辛苦，但耳朵越來越靈了。' },
      ],
      tip: '公立幼兒園要抽籤，抽不到也沒關係，每間幼兒園都能好好長大。',
    },
    {
      id: 'book_tablet', stage: 's0', ages: [2, 6], icon: '📱', title: '睡前想做什麼？',
      text: '快要睡覺了，你想要……',
      options: [
        { label: '請爸媽念繪本', effects: { study: 4, literacy: 2, social: 1 }, flag: 'reading_habit', result: '你聽了好多故事，開始自己認字了。' },
        { label: '滑平板看影片', effects: { happy: 4, health: -2 }, flag: 'screen_kid', result: '影片很好看，可是眼睛有點累。' },
        { label: '和家人聊今天發生的事', effects: { social: 3, happy: 3 }, result: '家人聽你說話，你覺得好安心。' },
      ],
      tip: '睡前一小時少看螢幕，比較好睡，眼睛也能休息。',
    },
    {
      id: 'park_home', stage: 's0', ages: [2, 6], icon: '🌳', title: '週末去哪裡玩？',
      text: '今天天氣很好。',
      options: [
        { label: '去公園溜滑梯', effects: { health: 5, social: 2 }, flag: 'outdoor', result: '你在公園跑跑跳跳，還認識了新朋友。' },
        { label: '待在家玩積木', effects: { study: 2, happy: 3 }, result: '你蓋了一座好高的城堡！' },
      ],
      tip: '每天到戶外活動 2 小時，可以降低近視的機會。',
    },
    {
      id: 'brush', stage: 's0', ages: [2, 6], icon: '🪥', title: '好睏，還要刷牙嗎？',
      text: '你已經好想睡了……',
      options: [
        { label: '刷完牙再睡', effects: { health: 3, happy: -1 }, flag: 'brush', result: '牙齒亮晶晶，好好睡一覺。' },
        { label: '明天早上再刷', effects: { happy: 2, health: -2 }, result: '馬上就睡著了，可是牙齒上留下了糖果渣。' },
      ],
      tip: '睡前刷牙、少吃糖，是保護牙齒最簡單的方法。',
    },
    {
      id: 'veggie', stage: 's0', ages: [2, 6], icon: '🥦', title: '晚餐有青菜',
      text: '盤子裡有一大口綠綠的花椰菜。',
      options: [
        { label: '吃一口看看', effects: { health: 4 }, result: '其實沒有想像中難吃嘛！' },
        { label: '挑出來不吃', effects: { happy: 2, health: -1 }, result: '被媽媽發現了，下次還是要吃喔。' },
      ],
      tip: '均衡飲食讓身體長得好、比較不容易生病。',
    },

    // ───────── 國小低年級（7–8）─────────
    {
      id: 'after_school', stage: 's1', icon: '🎒', title: '放學後去哪裡？',
      text: '下課鐘響了，放學後你會去……',
      options: [
        { label: '去安親班', effects: { study: 4, social: 2, happy: -2 }, result: '在安親班寫完功課，還有同學一起玩。' },
        { label: '回家給阿公阿嬤照顧', effects: { happy: 4, social: 1 }, result: '阿嬤準備了點心，你覺得很幸福。' },
        { label: '回家先自己寫功課', effects: { study: 3, finance: 1 }, flag: 'self_disciplined', result: '你學會自己安排時間，很厲害！' },
      ],
      tip: '不管在哪裡寫功課，養成「先做完該做的事」的習慣最重要。',
    },
    {
      id: 'talent_class', stage: 's1', icon: '🎹', title: '要上哪一種才藝班？',
      text: '爸媽說可以選一個才藝班。',
      options: [
        { label: '鋼琴', effects: { happy: 3, study: 2 }, result: '你彈出了第一首完整的曲子！' },
        { label: '珠心算', effects: { study: 3, finance: 2 }, result: '你算數變得超快。' },
        { label: '游泳', effects: { health: 5 }, flag: 'swim', result: '你學會游泳了，夏天更安全。' },
        { label: '跆拳道', effects: { health: 3, social: 2 }, result: '你拿到了黃帶，也交到好朋友。' },
        { label: '先不要上', effects: { happy: 3 }, result: '你有更多時間自由玩耍。' },
      ],
      tip: '才藝不是越多越好，找到自己喜歡的最重要。',
    },
    {
      id: 'cartoon', stage: 's1', icon: '📺', title: '卡通開始了！',
      text: '功課還沒寫完，可是卡通開始了。',
      options: [
        { label: '寫完功課才看', effects: { study: 4, happy: -1 }, result: '寫完再看，看得更安心。' },
        { label: '邊看邊寫', effects: { happy: 3, study: -1 }, result: '寫錯好幾題，還要重寫……' },
      ],
      tip: '一次只做一件事，通常做得又快又好。',
    },
    {
      id: 'red_envelope', stage: 's1', icon: '🧧', title: '過年的紅包錢',
      text: '過年拿到了 3,000 元紅包！',
      options: [
        { label: '交給爸媽幫我存', effects: { finance: 2, money: 3000 }, result: '爸媽幫你存進了你的帳戶。' },
        { label: '自己放進撲滿', effects: { finance: 4, money: 3000 }, result: '你開始知道自己存了多少錢。' },
        { label: '全部買玩具', effects: { happy: 5 }, result: '新玩具好好玩！但錢一下就花完了。' },
      ],
      tip: '錢存下來，以後想買更大的東西才有機會。',
    },
    {
      id: 'wash_hands', stage: 's1', icon: '🧼', title: '吃飯前要洗手嗎？',
      text: '下課玩完沙坑，要吃午餐了。',
      options: [
        { label: '用肥皂好好洗手', effects: { health: 3 }, flag: 'handwash', result: '手乾乾淨淨，吃飯好安心。' },
        { label: '沖一下水就去吃飯', effects: { happy: 1, health: -2 }, result: '手上還有沙子……' },
      ],
      tip: '勤洗手可以預防腸病毒和流感。',
    },

    // ───────── 國小中年級（9–10）─────────
    {
      id: 'team', stage: 's2', icon: '🏅', title: '要參加校隊或樂隊嗎？',
      text: '學校在招募校隊和樂隊。',
      options: [
        { label: '參加校隊', effects: { health: 5, social: 3 }, result: '每天練球很累，但身體越來越強壯。' },
        { label: '參加樂隊', effects: { happy: 4, social: 3 }, result: '你在運動會上表演，好多人鼓掌。' },
        { label: '都不參加', effects: { happy: 2, study: 2 }, result: '你有比較多時間做自己的事。' },
      ],
      tip: '團隊活動可以學到合作，也能交到好朋友。',
    },
    {
      id: 'contest', stage: 's2', icon: '🔬', title: '老師問你要不要參加比賽',
      text: '學校有科展和語文競賽。',
      options: [
        { label: '參加科展', chance: { pStat: 'study', ok: { effects: { study: 5, happy: 3 }, result: '你的作品得獎了！' }, fail: { effects: { study: 4, happy: -1 }, result: '沒有得獎，但你學到了做實驗的方法。' } } },
        { label: '參加語文競賽', chance: { pStat: 'study', ok: { effects: { study: 4, literacy: 2, happy: 3 }, result: '你拿到了名次！' }, fail: { effects: { study: 3, literacy: 2 }, result: '沒有得名，但你更敢上台了。' } } },
        { label: '不參加', effects: { happy: 2 }, result: '你選擇把時間留給自己。' },
      ],
      tip: '參加比賽不一定要得獎，準備的過程就是學習。',
    },
    {
      id: 'first_phone', stage: 's2', icon: '📱', title: '第一支手機',
      text: '爸媽問你：要不要有自己的手機？',
      options: [
        { label: '要，而且和爸媽約好每天 1 小時', effects: { happy: 3, literacy: 2 }, flag: 'phone_rule', result: '你學會控制時間，爸媽也很放心。' },
        { label: '要，用多久自己決定', effects: { happy: 5, health: -3, study: -3 }, flag: 'phone_free', result: '手機好好玩，可是常常玩到很晚……' },
        { label: '還不需要', effects: { study: 2, social: 1 }, result: '你有更多時間和朋友面對面玩。' },
      ],
      tip: '使用手機前先和家人約好時間和規則。',
    },
    {
      id: 'pocket', stage: 's2', icon: '🪙', title: '零用錢怎麼用？',
      text: '這個月拿到 500 元零用錢。',
      options: [
        { label: '每天去福利社', effects: { happy: 3, health: -1 }, result: '零食很好吃，但錢很快就沒了。' },
        { label: '轉扭蛋', effects: { happy: 4 }, result: '轉到了喜歡的角色！但也轉到好幾個重複的。' },
        { label: '存起來', effects: { finance: 4, money: 500 }, result: '你的撲滿越來越重了。' },
      ],
      tip: '先想想「需要」還是「想要」，再決定要不要花錢。',
    },
    {
      id: 'game_pay', stage: 's2', icon: '💎', title: '遊戲要不要課金？',
      text: '同學說買限定寶物就能變超強。',
      options: [
        { label: '用零用錢課金 1,000 元', effects: { happy: 3, money: -1000, finance: -2 }, result: '變強了幾天，後來又出了新寶物……' },
        { label: '不課金', effects: { finance: 3 }, result: '你靠自己的技術一樣玩得很開心。' },
      ],
      tip: '遊戲裡的寶物常常一直出新的，花錢前先想清楚。',
    },
    {
      id: 'recess', stage: 's2', icon: '⛹️', title: '下課十分鐘',
      text: '下課了，你想……',
      options: [
        { label: '去操場跑一跑', effects: { health: 4, social: 1 }, flag: 'outdoor', result: '流了一身汗，上課更有精神。' },
        { label: '留在教室看書', effects: { study: 2, literacy: 1 }, result: '你看完了一本小說。' },
        { label: '跟同學聊天', effects: { social: 3 }, result: '你們聊得好開心。' },
      ],
      tip: '下課離開座位走一走，眼睛和身體都能休息。',
    },

    // ───────── 國小高年級（11–12）─────────
    {
      id: 'scam_class', stage: 's3', must: true, icon: '🛡️', title: '學校的防詐騙課',
      text: '警察叔叔來學校上防詐騙課，講了好多真實的例子。',
      options: [
        { label: '邊聽邊做筆記', effects: { literacy: 8 }, flag: 'scam_class', result: '你記住了：點數序號不給人、不認識的人要錢就是詐騙。' },
        { label: '趴著休息一下', effects: { happy: 1, literacy: 1 }, result: '好像有聽到「165」，其他都沒印象……' },
      ],
      tip: '遇到可疑的事，打 165 反詐騙專線問問看。',
    },
    {
      id: 'leader', stage: 's3', icon: '📣', title: '要當班級幹部嗎？',
      text: '班上在選幹部，同學推薦你。',
      options: [
        { label: '當班長', effects: { social: 5, happy: -1, study: 1 }, result: '你學會幫大家協調事情，雖然有點累。' },
        { label: '當衛生股長', effects: { social: 3, health: 1 }, result: '教室在你的帶領下乾乾淨淨。' },
        { label: '不想當', effects: { happy: 2 }, result: '你比較輕鬆，但少了一次練習的機會。' },
      ],
      tip: '當幹部可以練習負責任和與人溝通。',
    },
    {
      id: 'grad_trip', stage: 's3', icon: '🚌', title: '畢業旅行分組',
      text: '畢業旅行要分組了，你發現有一位同學沒有人找。',
      options: [
        { label: '跟好朋友一組', effects: { happy: 4 }, result: '和好朋友一起玩，超開心！' },
        { label: '邀請落單的同學加入', effects: { social: 5, happy: 2 }, flag: 'kind', result: '那位同學好感動，你們變成了朋友。' },
        { label: '等老師分配', effects: { happy: 1 }, result: '你和不太熟的同學一組，也還不錯。' },
      ],
      tip: '一個小小的邀請，可能是別人最溫暖的回憶。',
    },
    {
      id: 'cram', stage: 's3', icon: '📝', title: '要不要開始補習？',
      text: '很多同學開始去補習班了。',
      options: [
        { label: '補全科', effects: { study: 6, happy: -4, health: -1 }, result: '成績進步了，可是每天都好晚才回家。' },
        { label: '只補比較弱的一科', effects: { study: 4, happy: -1 }, result: '弱的科目慢慢跟上了。' },
        { label: '不補，自己複習', effects: { study: 2, happy: 2, finance: 1 }, flag: 'self_disciplined', result: '你學會自己找方法讀書。' },
      ],
      tip: '補習不是唯一的方法，上課專心和自己複習一樣重要。',
    },

    // ───────── 國中（13–15）─────────
    {
      id: 'jh_exam', stage: 's4', repeat: true, icon: '📅', title: '段考快到了',
      text: '下週就要段考了。',
      options: [
        { label: '衝刺讀書', effects: { study: 5, happy: -2, health: -1 }, result: '你把每一科都複習了一遍。' },
        { label: '照平常的步調', effects: { study: 3, health: 1 }, result: '你睡得飽，考試時頭腦很清楚。' },
        { label: '先放鬆玩一下', effects: { happy: 4, study: -1 }, result: '玩得很開心，考試有點緊張。' },
      ],
      tip: '平常就有複習，考前就不用熬夜。',
    },
    {
      id: 'jh_phone', stage: 's4', icon: '🌙', title: '手機玩到半夜',
      text: '晚上 11 點了，群組還在聊天，遊戲也還沒破關。',
      options: [
        { label: '關機睡覺', effects: { health: 4, study: 2 }, result: '早上精神很好。' },
        { label: '玩到破關再睡', effects: { happy: 3, health: -3, study: -2 }, result: '一回神已經凌晨 2 點了……' },
      ],
      tip: '國中生每天需要 8–10 小時的睡眠。',
    },
    {
      id: 'jh_tech', stage: 's4', icon: '🛠️', title: '技藝探索課程',
      text: '學校有技藝探索課，可以體驗餐飲、電機、美容等職業。',
      options: [
        { label: '報名參加', effects: { happy: 3, study: 1 }, flag: 'tech_explore', result: '你發現自己很喜歡動手做東西。' },
        { label: '不參加，專心準備會考', effects: { study: 3, happy: -1 }, result: '你多了一點讀書時間。' },
      ],
      tip: '高職、五專也有很多很棒的出路，認識自己的興趣最重要。',
    },
    {
      id: 'jh_fight', stage: 's4', icon: '😤', title: '跟好朋友吵架了',
      text: '你和好朋友因為一件小事吵架，兩個人都不說話。',
      options: [
        { label: '主動去道歉', effects: { social: 5, happy: 2 }, result: '你們和好了，友情更好了。' },
        { label: '等他先來找我', effects: { happy: -3, social: -2 }, result: '過了好久都沒說話，好難過……' },
        { label: '請老師幫忙', effects: { social: 2, happy: 1 }, result: '老師幫你們把話說開了。' },
      ],
      tip: '先道歉不是輸，是珍惜這段友情。',
    },
    {
      id: 'jh_club', stage: 's4', icon: '🎸', title: '社團時間',
      text: '學校社團開始報名了。',
      options: [
        { label: '熱音社', effects: { happy: 5, social: 2 }, result: '你學會了彈吉他。' },
        { label: '童軍社', effects: { health: 3, social: 3 }, flag: 'survival', result: '你學會了搭帳篷和急救。' },
        { label: '自習社', effects: { study: 4 }, result: '多了安靜讀書的時間。' },
      ],
      tip: '社團可以讓你找到讀書以外的興趣。',
    },

    // ───────── 高中、高職、五專（16–18）─────────
    {
      id: 'hs_stream', stage: 's5', must: true, when: [{ track: ['高中'] }], icon: '🧭', title: '高中選類組',
      text: '高一下學期要選類組了。',
      options: [
        { label: '一類（文法商）', effects: { literacy: 3 }, flag: 'stream_1', result: '你選了文法商，以後可以讀法律、商管、語文。' },
        { label: '二類（理工）', effects: { study: 2 }, flag: 'stream_2', result: '你選了理工，以後可以讀工程、資訊。' },
        { label: '三類（醫農生物）', effects: { study: 2 }, req: [S('study', 55)], flag: 'stream_3', result: '你選了三類，以後有機會讀醫學、生物。' },
      ],
      tip: '選類組前，先想想自己喜歡什麼、擅長什麼。',
    },
    {
      id: 'voc_dept', stage: 's5', must: true, when: [{ track: ['高職'] }], icon: '🔩', title: '高職要讀哪一科？',
      text: '高職有好多科可以選。',
      options: [
        { label: '電機科', effects: { study: 2 }, flag: 'dept_elec', result: '你學會了配電和修理電器。' },
        { label: '資訊科', effects: { study: 2, literacy: 1 }, flag: 'dept_it', result: '你寫出了第一個小程式。' },
        { label: '餐飲科', effects: { happy: 3 }, flag: 'dept_food', result: '你做的蛋糕大家都說好吃。' },
        { label: '美容科', effects: { happy: 2, social: 2 }, flag: 'dept_beauty', result: '你幫同學做了好看的造型。' },
        { label: '汽修科', effects: { health: 2, study: 1 }, flag: 'dept_auto', result: '你拆開了一台機車引擎。' },
      ],
      tip: '高職學的技術，畢業就能派上用場，也能繼續升科大。',
    },
    {
      id: 'cert_school', stage: 's5', when: [{ track: ['高職', '五專'] }], icon: '📜', title: '要考證照嗎？',
      text: '老師鼓勵大家考技術士證照。',
      options: [
        { label: '考丙級證照', req: [S('study', 40)], effects: { study: 2 }, flag: 'cert_tech', result: '考過了！你拿到了第一張證照。' },
        { label: '挑戰乙級證照', req: [S('study', 55), { flag: 'cert_tech' }], effects: { study: 3, happy: 2 }, flag: 'cert_b', result: '你考過乙級了！可以走「技優甄審」升學。' },
        { label: '先不考', effects: { happy: 2 }, result: '你把時間花在別的地方。' },
      ],
      tip: '證照是技術的證明，找工作和升學都有幫助。',
    },
    {
      id: 'portfolio', stage: 's5', icon: '🗂️', title: '準備學習歷程',
      text: '升大學的個人申請會看你的學習歷程。',
      options: [
        { label: '當社團幹部', effects: { social: 4, portfolio: 2, study: -1 }, result: '你辦了一場成果發表會。' },
        { label: '去當志工', effects: { social: 2, happy: 2, portfolio: 2 }, result: '你在圖書館說故事給小朋友聽。' },
        { label: '只專心讀書', effects: { study: 4 }, result: '成績進步了，但學習歷程比較空。' },
      ],
      tip: '學習歷程記錄的是你做過什麼、學到什麼。',
    },
    {
      id: 'hs_parttime', stage: 's5', icon: '🧋', title: '暑假要打工嗎？',
      text: '手搖飲店和超商都在徵暑期工讀生。',
      options: [
        { label: '去手搖飲店打工', effects: { money: 30000, finance: 3, social: 2, study: -1 }, result: '你賺到了第一筆薪水，也知道賺錢不容易。' },
        { label: '不打工，去上先修課', effects: { study: 4 }, result: '你先學了大學的內容。' },
        { label: '好好休息、出去玩', effects: { happy: 5, health: 2 }, result: '你過了一個很放鬆的暑假。' },
      ],
      tip: '打工時要確認時薪有沒有達到基本工資、有沒有保勞健保。',
    },
    {
      id: 'motor', stage: 's5', ages: [18, 18], must: true, icon: '🛵', title: '滿 18 歲了，要考機車駕照嗎？',
      text: '很多同學都去考機車駕照了。',
      options: [
        { label: '去考駕照', chance: { pStat: 'literacy', pAdd: 0.2, ok: { effects: { happy: 2 }, flag: 'license_motor', result: '考過了！記得戴安全帽、不超速。' }, fail: { effects: { happy: -2 }, flag: 'motor_failed', result: '筆試的交通規則題目錯太多，沒考過……之後還可以再考。' } } },
        { label: '先不考，搭大眾運輸', effects: { health: 1 }, result: '你繼續搭公車和捷運。' },
      ],
      tip: '騎車一定要戴安全帽，安全帽要扣好。筆試考的是交通規則，平常多注意就容易考過。',
    },
    {
      id: 'motor_again', art: 'choice_motor', stages: ['s6', 's7', 's8'], repeat: true, when: [{ flag: 'motor_failed' }, { noflag: 'license_motor' }], icon: '🛵', title: '再考一次機車駕照？',
      text: '上次駕照沒考過。這次要再試一次嗎？',
      options: [
        { label: '再去考一次', chance: { pStat: 'literacy', pAdd: 0.2, ok: { effects: { happy: 2 }, flag: 'license_motor', result: '考過了！記得戴安全帽、不超速。' }, fail: { effects: { happy: -1 }, result: '又差一點點……下次再加油。' } } },
        { label: '先不考了', effects: { health: 1 }, result: '你繼續搭公車和捷運。' },
      ],
      tip: '考試前把交通規則題庫讀熟，比較容易考過。',
    },

    // ───────── 大學或初入社會（19–22）─────────
    {
      id: 'dorm', stage: 's6', when: [{ status: 'student' }], icon: '🛏️', title: '大學要住哪裡？',
      text: '大學開學了，你要住哪裡？',
      options: [
        { label: '抽學校宿舍', chance: { p: 0.6, ok: { effects: { social: 4, money: -10000 }, result: '抽到宿舍，室友變成好朋友。' }, fail: { effects: { money: -40000, happy: -1 }, result: '沒抽到，只好在外面租房子，房租比較貴。' } } },
        { label: '在外面租房子', effects: { happy: 3, money: -40000, finance: 2 }, result: '自由很多，但要自己繳房租、水電。' },
        { label: '住家裡通勤', effects: { money: 5000, health: -1, social: -1 }, result: '省下房租，但每天通勤很累。' },
      ],
      tip: '租房子前要看清楚合約，入住時拍照存證。',
    },
    {
      id: 'loan', stage: 's6', when: [{ status: 'student' }], icon: '🏦', title: '要申請學貸嗎？',
      text: '學費一學期要好幾萬元。',
      options: [
        { label: '申請就學貸款', effects: { money: 50000, finance: 2 }, flag: 'student_loan', result: '學貸利息低，畢業後再慢慢還。' },
        { label: '請家裡幫忙', effects: { social: 1 }, result: '家人支持你讀書，你很感謝。' },
        { label: '自己打工付學費', effects: { finance: 4, study: -2, health: -1 }, result: '你很辛苦，但也很獨立。' },
      ],
      tip: '學貸是「投資自己」的好借錢，利息比信用卡低很多。',
    },
    {
      id: 'uni_job', stage: 's6', when: [{ status: 'student' }], icon: '💼', title: '課餘時間',
      text: '大學課比較少，空堂時間你想……',
      options: [
        { label: '當家教', req: [S('study', 60)], effects: { money: 40000, social: 2 }, result: '你把會的東西教給學生，還賺了錢。' },
        { label: '去餐廳打工', effects: { money: 30000, social: 2, study: -1 }, result: '你學會應對各種客人。' },
        { label: '參加系學會和社團', effects: { social: 4, happy: 3 }, result: '你認識了很多不同科系的朋友。' },
        { label: '去圖書館自修', effects: { study: 4 }, result: '你讀了很多課外的專業書。' },
      ],
      tip: '大學的時間很自由，怎麼安排會影響未來。',
    },
    {
      id: 'exchange', stage: 's6', when: [{ status: 'student' }], icon: '🌍', title: '交換學生的機會',
      text: '學校有到國外交換一學期的名額。',
      options: [
        { label: '申請交換學生', req: [{ lang: 50 }, S('study', 60)], effects: { lang: 15, happy: 5, social: 3, money: -80000 }, flag: 'exchange', result: '你在國外生活了半年，眼界大開。' },
        { label: '留在台灣', effects: { study: 2 }, result: '你在台灣好好修課。' },
      ],
      tip: '外語能力是打開世界的鑰匙。',
    },
    {
      id: 'double_major', stage: 's6', when: [{ status: 'student' }], icon: '📚', title: '要修雙主修或輔系嗎？',
      text: '你對另一個科系也有興趣。',
      options: [
        { label: '修雙主修', req: [S('study', 65)], effects: { study: 6, happy: -3 }, result: '很忙，但你多了一個專長。' },
        { label: '修輔系', req: [S('study', 50)], effects: { study: 3, happy: -1 }, result: '你多學了一些不同領域的東西。' },
        { label: '專心本科系', effects: { happy: 2 }, result: '你把本科系讀得很扎實。' },
      ],
      tip: '多一個專長，未來的路就多一條。',
    },
    {
      id: 'intern', stage: 's6', ages: [20, 22], when: [{ status: 'student' }], icon: '🧑‍💻', title: '暑期實習',
      text: '有公司開放大學生暑期實習。',
      options: [
        { label: '去實習', effects: { study: 2, social: 3, money: 20000 }, flag: 'intern', result: '你提早知道職場是什麼樣子。' },
        { label: '去打工度假', req: [{ lang: 40 }], effects: { lang: 8, happy: 5, money: 30000 }, result: '你在國外一邊工作一邊旅行。' },
        { label: '在家休息', effects: { happy: 3, health: 2 }, result: '你好好休息了一個暑假。' },
      ],
      tip: '實習可以幫你確認自己喜不喜歡這個工作。',
    },
    {
      id: 'young_save', stages: ['s6', 's7'], when: [{ status: 'work' }], icon: '💰', title: '第一份薪水怎麼用？',
      text: '領到薪水了！',
      options: [
        { label: '先存下三成', effects: { finance: 4 }, flag: 'saver', result: '你養成了「先存再花」的習慣。' },
        { label: '請家人吃一頓好的', effects: { social: 3, happy: 3, money: -5000 }, result: '家人好開心，覺得你長大了。' },
        { label: '買想要很久的東西', effects: { happy: 5, money: -20000 }, result: '好開心！但月底有點緊。' },
      ],
      tip: '薪水一入帳就先存一部分，是存錢最簡單的方法。',
    },

    // ───────── 青年（23–35）─────────
    {
      id: 'move_north', stage: 's7', when: [{ regionNot: 'north' }, { status: 'work' }, { noflag: 'moved_north' }, { noflag: 'stay_home' }], icon: '🚄', title: '要北漂嗎？',
      text: '台北的工作機會比較多，薪水也比較高，可是離家很遠。',
      options: [
        { label: '去台北打拚', effects: { happy: -3, social: -2 }, flag: 'moved_north', result: '薪水變高了，房租也變貴了，想家的時候就打電話回家。' },
        { label: '留在家鄉', effects: { happy: 5, social: 2 }, flag: 'stay_home', result: '房租便宜、離家人近，生活很踏實。' },
      ],
      tip: '去台北薪水約多兩成，但房租可能是兩倍，要算清楚。',
    },
    {
      id: 'housing', stage: 's7', when: [{ status: 'work' }, { noflag: 'housed' }], icon: '🏠', title: '要住哪裡？',
      text: '開始工作了，要找地方住。',
      options: [
        { label: '租雅房（共用浴室）', effects: { finance: 2, happy: -1 }, flag: 'housed', result: '房租便宜，可以多存一點錢。' },
        { label: '租套房', effects: { happy: 3 }, flag: 'housed', result: '有自己的空間，住得很舒服。' },
        { label: '抽社會住宅', chance: { p: 0.25, ok: { effects: { finance: 3, happy: 3 }, flag: 'housed', result: '抽中了！房租比市價便宜很多。' }, fail: { effects: { happy: -1 }, result: '沒抽中，下次再試試看。' } } },
        { label: '住家裡', effects: { finance: 3, money: 50000, social: 1 }, flag: 'housed', result: '省下房租，也能陪伴家人。' },
      ],
      tip: '房租最好不要超過薪水的三分之一。',
    },
    {
      id: 'raise', stages: ['s7', 's8'], repeat: true, when: [{ hasJob: true }], icon: '📈', title: '工作滿一陣子了',
      text: '你在公司做了一段時間，表現還不錯。',
      options: [
        { label: '跟主管談加薪', chance: { pStat: 'social', ok: { effects: { happy: 3, finance: 1 }, raise: 0.1, result: '主管答應幫你加薪 10%！' }, fail: { effects: { happy: -2 }, result: '主管說今年預算不夠，明年再看看。' } } },
        { label: '看看其他工作機會', action: 'jobs', effects: {}, result: '你打開求職網站看看。' },
        { label: '繼續努力，累積實力', effects: { study: 2, social: 1 }, result: '你默默把工作做得更好。' },
      ],
      tip: '談加薪前，先整理好自己做出的成果。',
    },
    {
      id: 'pension6', stage: 's7', when: [{ hasJob: true }, { noflag: 'pension6' }], icon: '🏧', title: '退休金要不要自提？',
      text: '除了老闆或政府幫你存的退休金，你也可以每個月自己再多存約 6% 到退休金帳戶。',
      options: [
        { label: '自提 6%', effects: { finance: 4 }, flag: 'pension6', result: '每月少拿一點，但退休時多一筆錢，還能少繳一點稅。' },
        { label: '先不要', effects: { happy: 1 }, result: '你想先把錢留在身邊。' },
      ],
      tip: '退休金越早開始存，複利的力量越大。',
    },
    {
      id: 'dca', stages: ['s7', 's8'], when: [{ hasJob: true }, { noflag: 'invest' }], icon: '📊', title: '同事都在討論存股',
      text: '同事說每個月固定買一點指數基金，長期下來會長大。',
      options: [
        { label: '開始定期定額', req: [S('finance', 60)], effects: { finance: 3 }, flag: 'invest', result: '你每個月自動買一點，不用猜高低。' },
        { label: '聽同事推薦買熱門股', effects: { finance: 1 }, chance: { p: 0.35, ok: { effects: { money: 50000, happy: 2 }, result: '運氣好，賺了一點。' }, fail: { effects: { money: -80000, happy: -3 }, result: '買在最高點，一直跌……' } } },
        { label: '先把錢放定存', effects: { finance: 1 }, result: '安全，但利息不多。' },
      ],
      tip: '定期定額、分散投資，比追熱門股穩定很多。',
    },
    {
      id: 'insurance', stages: ['s7', 's8'], when: [{ noflag: 'insured' }, { minAge: 23 }], icon: '☂️', title: '要買保險嗎？',
      text: '保險業務員來介紹醫療險和意外險。',
      options: [
        { label: '買基本的醫療險和意外險', effects: { finance: 2, money: -20000 }, flag: 'insured', result: '沒事時像白花錢，出事時能減少大損失。' },
        { label: '買業務員推薦的儲蓄險', effects: { money: -100000 }, flag: 'insured', result: '每年要繳好多錢，中途解約還會賠。' },
        { label: '先不買', effects: {}, result: '你暫時沒有買保險。' },
      ],
      tip: '保險是為了「萬一」，先買保障型的就好。',
    },
    {
      id: 'buy_car', stages: ['s7', 's8'], when: [{ hasJob: true }, { noflag: 'car' }], icon: '🚗', title: '同事都買新車了',
      text: '同事一個個開新車上班。',
      options: [
        { label: '貸款買新車', effects: { happy: 6, money: -300000, finance: -1 }, flag: 'car', result: '開新車好開心，但每個月有車貸、油錢和保養費。' },
        { label: '買二手車', effects: { happy: 3, money: -150000 }, flag: 'car', result: '省了一半的錢，一樣好開。' },
        { label: '繼續騎車、搭大眾運輸', effects: { finance: 2 }, result: '不用跟別人比，你的存款持續增加。' },
      ],
      tip: '買東西前想想：是真的需要，還是因為別人有？',
    },
    {
      id: 'certify', stages: ['s6', 's7', 's8'], repeat: true, when: [{ any: [{ status: 'work' }, { status: 'seeking' }] }], icon: '📜', title: '職訓局的證照班',
      text: '政府的職訓班開課了，學費大部分有補助。',
      options: [
        { label: '考技術證照（水電、廚師、美髮…）', req: [{ noflag: 'cert_tech' }], effects: { study: 2 }, flag: 'cert_tech', result: '你拿到了技術士證照！' },
        { label: '考機車駕照', req: [{ noflag: 'license_motor' }], chance: { pStat: 'literacy', pAdd: 0.3, ok: { effects: { happy: 1 }, flag: 'license_motor', result: '你拿到了機車駕照！騎車記得戴安全帽。' }, fail: { effects: { happy: -1 }, flag: 'motor_failed', result: '駕照沒考過，下次再試試看。' } } },
        { label: '考職業駕照', req: [{ noflag: 'license_pro' }, { flag: 'license_motor' }], effects: {}, flag: 'license_pro', result: '你拿到了職業駕照，可以開貨車、計程車。' },
        { label: '上照顧服務員訓練', req: [{ noflag: 'cert_care' }], effects: { social: 2 }, flag: 'cert_care', result: '你拿到結訓證書，可以從事長照工作。' },
        { label: '考導遊領隊證照', req: [{ noflag: 'cert_tour' }, { lang: 40 }], effects: { lang: 3 }, flag: 'cert_tour', result: '你拿到了導遊領隊證照。' },
        { label: '考不動產經紀營業員', req: [{ noflag: 'cert_estate' }], effects: { finance: 2 }, flag: 'cert_estate', result: '你可以去當房仲了。' },
        { label: '這次不報名', effects: { happy: 1 }, result: '你決定先專心工作。' },
      ],
      after: 'jobs_optional',
      tip: '任何年紀都能學新技能，什麼時候開始都不晚。',
    },
    {
      id: 'night_school', stages: ['s7', 's8'], when: [{ maxEdu: 2 }, { noRemedial: true }, { hasJob: true }], icon: '🌙', title: '下班後回學校讀書？',
      text: '同事說他下班後去讀夜間部，再過幾年就能拿到大學學歷。',
      options: [
        { label: '去讀夜校或空中大學', effects: { money: -60000 }, action: 'remedial', result: '你白天工作、晚上上課，很辛苦但很充實。' },
        { label: '現在還不想', effects: { happy: 1 }, result: '你先專心工作。' },
      ],
      tip: '長大再回去讀書也可以，只是要花更多時間和金錢。',
    },
    {
      id: 'learn_ai', stages: ['s7', 's8'], when: [{ hasJob: true }, { noflag: 'ai_skill' }], icon: '🤖', title: '公司開始用 AI 工具',
      text: '公司引進了 AI 工具，有人很緊張會不會被取代。',
      options: [
        { label: '主動學會使用 AI', effects: { study: 3, literacy: 2 }, flag: 'ai_skill', result: '你用 AI 把工作做得更快，主管很欣賞。' },
        { label: '照原本的方式做', effects: {}, result: '你習慣原本的工作方式。' },
      ],
      tip: '新工具出現時，願意學習的人比較不怕被取代。',
    },

    // ───────── 中年（36–55）─────────
    {
      id: 'promote', stage: 's8', when: [{ hasJob: true }, { noflag: 'manager' }], icon: '👔', title: '升主管的機會',
      text: '公司有主管職缺，老闆問你有沒有興趣。',
      options: [
        { label: '接下主管職', req: [S('study', 60), S('social', 55)], effects: { happy: -2, health: -2, social: 2 }, raise: 0.2, flag: 'manager', result: '加薪 20%！但責任和壓力也變大了。' },
        { label: '繼續當專業老手', effects: { happy: 2, study: 2 }, result: '你專心把技術練得更精。' },
      ],
      tip: '當主管不是唯一的路，當專家也很有價值。',
    },
    {
      id: 'expat', stage: 's8', when: [{ hasJob: true }, { noflag: 'expat' }], icon: '🧳', title: '外派的機會',
      text: '公司想派你到國外分公司三年。',
      options: [
        { label: '接受外派', req: [{ lang: 50 }], effects: { lang: 10, happy: -2, social: -2 }, raise: 0.15, flag: 'expat', result: '薪水變高，也看見了不同的世界，但離家人很遠。' },
        { label: '留在台灣', effects: { happy: 2, social: 1 }, result: '你選擇陪在家人身邊。' },
      ],
      tip: '外語能力會讓你在職涯中多很多機會。',
    },
    {
      id: 'mid_startup', stage: 's8', when: [{ hasJob: true }, { noflag: 'started_biz' }], icon: '🚀', title: '想自己創業嗎？',
      text: '你有一個創業的點子。',
      options: [
        { label: '投入存款創業', req: [{ money: 1000000 }, S('finance', 50)], flag: 'started_biz', chance: { pStat: 'finance', ok: { effects: { money: 1500000, happy: 6 }, result: '生意越做越好，你成功了！' }, fail: { effects: { money: -800000, happy: -6 }, result: '撐了兩年還是收起來了，但你學到很多。' } } },
        { label: '先繼續上班，存更多錢', effects: { finance: 2 }, result: '你決定準備得更充足再說。' },
      ],
      tip: '創業前要有足夠的存款，萬一失敗才不會影響生活。',
    },
    {
      id: 'buy_house', stage: 's8', when: [{ noflag: 'house' }], icon: '🏡', title: '要買房子嗎？',
      text: '房東說明年要漲房租。',
      options: [
        { label: '付頭期款買房', req: [{ money: 2000000 }], effects: { money: -2000000, happy: 4, finance: 2 }, flag: 'house', result: '你有自己的家了！接下來要繳 20 年房貸。' },
        { label: '繼續租房子，把錢拿去投資', effects: { finance: 2 }, result: '租屋比較彈性，錢也可以繼續長大。' },
      ],
      tip: '買房和租房都可以過得好，重點是不要讓房貸壓垮生活。',
    },
    {
      id: 'parents_care', stage: 's8', ages: [40, 55], when: [{ noflag: 'cared_parents' }], icon: '👴', title: '爸媽生病了',
      text: '爸爸媽媽年紀大了，需要有人照顧。',
      options: [
        { label: '申請政府長照服務', effects: { money: -60000, happy: -1, literacy: 2 }, flag: 'cared_parents', result: '照顧服務員每天來幫忙，你也能繼續工作。' },
        { label: '請外籍看護', req: [{ money: 360000 }], effects: { money: -360000, happy: 1 }, flag: 'cared_parents', result: '每月花約 3 萬元，換來自己能繼續工作。' },
        { label: '辭職自己照顧', effects: { happy: -3, social: 4 }, flag: 'cared_parents', quitJob: true, result: '你陪在爸媽身邊，但暫時沒有收入。' },
      ],
      tip: '長照服務可以撥打 1966 長照專線詢問。',
    },
    {
      id: 'checkup', stage: 's8', when: [{ noflag: 'checkup' }], icon: '🩻', title: '公司提供免費健康檢查',
      text: '每年一次的健康檢查通知來了。',
      options: [
        { label: '去做健康檢查', effects: { health: 4 }, flag: 'checkup', result: '提早發現小問題，醫生教你怎麼調整。' },
        { label: '太忙了，下次再說', effects: { health: -2 }, result: '身體好像有點小狀況，但你沒注意到。' },
      ],
      tip: '定期健檢可以及早發現問題，治療也比較容易。',
    },
    {
      id: 'mid_exercise', stage: 's8', repeat: true, icon: '🚴', title: '下班後的時間',
      text: '下班了，你想……',
      options: [
        { label: '去運動', effects: { health: 5, happy: 1 }, result: '流汗讓你壓力全消。' },
        { label: '陪家人吃晚餐', effects: { happy: 4, social: 2 }, result: '家人聚在一起，好溫暖。' },
        { label: '追劇放鬆', effects: { happy: 3, health: -1 }, result: '一集接一集，好放鬆。' },
      ],
      tip: '中年以後，運動是保持健康最好的投資。',
    },

    // ───────── 退休前後（56–65）─────────
    {
      id: 'pension_plan', stage: 's9', when: [{ noflag: 'pension_plan' }], icon: '🗃️', title: '退休金要怎麼規劃？',
      text: '快退休了，要想想以後的生活費。',
      options: [
        { label: '大部分放定存，小部分投資', effects: { finance: 3, happy: 2 }, flag: 'pension_plan', result: '安全又能讓錢慢慢長大。' },
        { label: '全部買股票，拚高報酬', effects: { finance: -2 }, flag: 'pension_plan', chance: { p: 0.4, ok: { effects: { money: 500000 }, result: '運氣好賺了一筆。' }, fail: { effects: { money: -800000, happy: -5 }, result: '遇到股災，退休金少了一大截……' } } },
        { label: '全部放在銀行活存', effects: { happy: 1 }, flag: 'pension_plan', result: '很安全，但物價上漲時錢會變薄。' },
      ],
      tip: '年紀越大，越要避免把退休金放在高風險的地方。',
    },
    {
      id: 'retire_life', stage: 's9', when: [{ status: 'retired' }, { noflag: 'retire_life' }], icon: '🌅', title: '退休後要做什麼？',
      text: '終於退休了！',
      options: [
        { label: '去當志工', effects: { social: 5, happy: 4 }, flag: 'retire_life', result: '你在醫院當導覽志工，每天都很充實。' },
        { label: '找份輕鬆的工作', effects: { social: 2 }, flag: 'retire_life', flags: ['retire_job'], result: '你在社區圖書館兼職，每月約有 1.2 萬元收入，也交到新朋友。' },
        { label: '好好休息、到處旅行', effects: { happy: 6 }, flag: 'retire_life', flags: ['retire_travel'], result: '你每年都安排旅行，去了好多以前沒時間去的地方。（每年約花 4 萬元）' },
      ],
      tip: '退休不是結束，是另一段生活的開始。',
    },
    {
      id: 'move_back', stage: 's9', when: [{ noflag: 'moved_back' }], icon: '🏘️', title: '要搬回老家嗎？',
      text: '老家的房子空著，鄰居都是從小認識的人。',
      options: [
        { label: '搬回老家', effects: { happy: 4, health: 2, social: 2 }, flag: 'moved_back', flags: ['home_town'], result: '空氣好、不用付房租、生活費低，每天和老朋友泡茶。' },
        { label: '留在都市', effects: { happy: 1, health: 1 }, flag: 'moved_back', result: '看醫生、搭車都方便。' },
      ],
      tip: '退休後住哪裡，要考慮看醫生和交通方不方便。',
    },
    {
      id: 'pre_retire_health', stage: 's9', repeat: true, icon: '🧘', title: '最近常常腰痠背痛',
      text: '年紀漸漸大了，身體開始有些小毛病。',
      options: [
        { label: '每天散步、做伸展', effects: { health: 5 }, result: '身體越來越輕鬆。' },
        { label: '去看醫生、做復健', effects: { health: 4, money: -10000 }, result: '醫生教你正確的姿勢。' },
        { label: '先觀察看看', effects: { health: -3 }, result: '痛越來越嚴重……' },
      ],
      tip: '身體不舒服要早點看醫生。',
    },

    // ───────── 老年（66–）─────────
    {
      id: 'senior_college', stage: 's10', icon: '🎨', title: '長青學苑開課了',
      text: '社區的長青學苑有書法、電腦、唱歌課。',
      options: [
        { label: '去上電腦課', effects: { study: 3, literacy: 3, social: 2 }, result: '你學會了用電腦和孫子視訊。' },
        { label: '去學唱歌', effects: { happy: 5, social: 3 }, result: '你在成果發表會上台表演！' },
        { label: '在家休息', effects: { happy: 1 }, result: '你在家悠閒地過日子。' },
      ],
      tip: '活到老學到老，學新東西讓頭腦保持年輕。',
    },
    {
      id: 'grandkids', stage: 's10', icon: '👶', title: '孩子問你能不能幫忙帶孫',
      text: '家裡的孩子工作很忙，問你能不能幫忙帶小孩。',
      options: [
        { label: '開心地幫忙', effects: { happy: 5, social: 3, health: -1 }, result: '孫子每天叫你阿公阿嬤，你覺得好幸福。' },
        { label: '偶爾幫忙，也保留自己的時間', effects: { happy: 4, health: 1 }, result: '你和家人找到了平衡。' },
        { label: '想好好享受自己的時間', effects: { happy: 3, health: 2 }, result: '你繼續旅行、上課，過自己的生活。' },
      ],
      tip: '每個人都可以選擇自己想要的晚年生活。',
    },
    {
      id: 'fall', stage: 's10', repeat: true, icon: '🦯', title: '預防跌倒',
      text: '醫生說年紀大了要小心跌倒。',
      options: [
        { label: '每天做肌力運動', effects: { health: 5 }, flag: 'fall_safe', result: '腳越來越有力。' },
        { label: '在家裡裝扶手和防滑墊', effects: { health: 3, money: -20000 }, flag: 'fall_safe', result: '家裡變得更安全了。' },
        { label: '維持原本的生活', effects: { health: -3 }, result: '有一次差點在浴室滑倒……' },
      ],
      tip: '老年人跌倒很危險，運動和居家安全都很重要。',
    },
    {
      id: 'senior_phone', stage: 's10', icon: '📲', title: '學用智慧手機',
      text: '孫子幫你換了一支智慧手機。',
      options: [
        { label: '認真學怎麼用', effects: { literacy: 6, social: 2 }, flag: 'family_code', result: '你和家人約好了暗號，接到可疑電話就先查證。' },
        { label: '會接電話就夠了', effects: { happy: 1 }, result: '你覺得簡單就好。' },
      ],
      tip: '長輩最常遇到「猜猜我是誰」詐騙，和家人約好暗號最安全。',
    },
    {
      id: 'old_friends', stage: 's10', repeat: true, icon: '☕', title: '老朋友約你聚會',
      text: '國小同學說要辦同學會。',
      options: [
        { label: '參加同學會', effects: { happy: 5, social: 3 }, result: '大家聊起小時候的事，笑個不停。' },
        { label: '在家陪家人', effects: { happy: 3 }, result: '你和家人一起看老照片。' },
      ],
      tip: '朋友和家人，是一輩子最珍貴的寶物。',
    },

    // ───────── 好習慣（會影響機率事件能不能避開）─────────
    {
      id: 'h_clear_water', stages: ['s1', 's3', 's7'], when: [{ noflag: 'clear_water' }], icon: '🪣', title: '家裡的花盆積水了',
      text: '衛生所的阿姨說，積水會讓蚊子產卵。',
      options: [
        { label: '幫忙把積水倒掉、刷乾淨', effects: { health: 2 }, flag: 'clear_water', result: '家裡的蚊子變少了。' },
        { label: '等一下再說', effects: {}, result: '積水還在那裡……' },
      ],
      tip: '「巡、倒、清、刷」清除積水，可以預防登革熱。',
    },
    {
      id: 'h_warmup', stages: ['s2', 's4'], when: [{ noflag: 'warmup' }], icon: '🤸', title: '體育課要先熱身嗎？',
      text: '體育老師說打球前要先熱身 5 分鐘。',
      options: [
        { label: '先熱身', effects: { health: 2 }, flag: 'warmup', result: '身體暖起來，動作更靈活。' },
        { label: '直接開始玩', effects: { happy: 2 }, result: '你迫不及待衝上場了。' },
      ],
      tip: '運動前熱身、運動後伸展，可以減少受傷。',
    },
    {
      id: 'h_2fa', stages: ['s4', 's5', 's6'], when: [{ noflag: '2fa' }], icon: '🔐', title: '帳號安全設定',
      text: '遊戲公司提醒大家開啟「雙重驗證」。',
      options: [
        { label: '開啟雙重驗證、換一組新密碼', effects: { literacy: 3 }, flag: '2fa', result: '你的帳號安全多了。' },
        { label: '維持原本的設定', effects: {}, result: '你的密碼還是生日……' },
      ],
      tip: '不同網站用不同密碼，再加上雙重驗證，帳號就很難被盜。',
    },
    {
      id: 'h_helmet', stages: ['s5', 's6', 's7'], when: [{ flag: 'license_motor' }, { noflag: 'helmet' }], icon: '⛑️', title: '只是騎到巷口買早餐',
      text: '只是騎一下下，要戴安全帽嗎？',
      options: [
        { label: '戴好安全帽、遵守交通規則', effects: { health: 1, literacy: 1 }, flags: ['helmet', 'traffic_rules'], result: '養成好習慣，每次騎車都更安全。' },
        { label: '這麼近，不用戴', effects: { happy: 1 }, result: '你覺得很方便，但意外常常發生在住家附近。' },
      ],
      tip: '機車事故中，頭部受傷最危險。短程也要戴安全帽、扣好扣環。',
    },
    {
      id: 'h_smoke_alarm', stages: ['s7', 's8'], when: [{ noflag: 'smoke_alarm' }], icon: '🚨', title: '消防局送住宅警報器',
      text: '消防局在社區免費安裝住宅警報器。',
      options: [
        { label: '申請安裝', effects: { literacy: 2 }, flag: 'smoke_alarm', result: '家裡多了一個安全守護者。' },
        { label: '不用了', effects: {}, result: '你覺得火災不會發生在自己家。' },
      ],
      tip: '住宅警報器能在火災初期發出聲音，爭取逃生時間。',
    },
    {
      id: 'h_quake_kit', stages: ['s7', 's8'], when: [{ noflag: 'quake_kit' }], icon: '🎒', title: '準備防災包',
      text: '新聞說每個家庭都該準備一個防災包。',
      options: [
        { label: '準備水、乾糧、手電筒和急救包', effects: { literacy: 2, money: -2000 }, flag: 'quake_kit', result: '你的防災包放在門口，隨時可以拿。' },
        { label: '之後再說', effects: {}, result: '防災包一直沒有準備……' },
      ],
      tip: '台灣地震多，防災包要放在容易拿到的地方。',
    },
    {
      id: 'h_family_code', stage: 's9', when: [{ noflag: 'family_code' }], icon: '🔤', title: '和家人約好暗號',
      text: '新聞說很多長輩接到「猜猜我是誰」的詐騙電話。',
      options: [
        { label: '和家人約好一個只有你們知道的暗號', effects: { literacy: 4, social: 2 }, flag: 'family_code', result: '以後有人說是家人要借錢，你就問暗號。' },
        { label: '覺得不需要', effects: {}, result: '你覺得自己很小心。' },
      ],
      tip: '接到家人借錢的電話，先掛掉，再打原本的號碼確認。',
    },
    {
      id: 'set_limit', stages: ['s2', 's3', 's4', 's5', 's6'], must: true, repeat: true, when: [{ flag: 'addicted' }], icon: '⏰', title: '手機又玩太久了',
      text: '爸媽說你最近成績變差、精神也不好，要不要設定手機使用時間？',
      options: [
        { label: '設定每天的使用時間', effects: { literacy: 2 }, unflag: 'addicted', result: '你終於把時間拿回來了！' },
        { label: '再玩一陣子', effects: { happy: 2 }, result: '你還是一直滑……' },
      ],
      tip: '手機設定「螢幕使用時間」，時間到就提醒你休息。',
    },
  ];

  D.cardById = {};
  D.cards.forEach((c) => (D.cardById[c.id] = c));
})(window.LG = window.LG || {});
