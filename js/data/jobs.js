// 66 種職業。req 是條件陣列（全部都要達到），any 代表「其中一個達到就好」。
// salary：月薪（萬元）；陣列代表收入不固定，每年在範圍內變動。
// 注意：固定月薪的工作，實際數字以 js/data/pay.js 的勞動部統計為準（會蓋掉這裡的 salary、senior）。
// fit：做好這份工作需要的數值 [數值, 門檻, 不夠時的後果]；stress＝壓力大（健康、快樂下降），pay＝收入變少。
(function (LG) {
  const D = (LG.data = LG.data || {});
  const S = (key, min) => ({ s: key, min });
  const E = (edu) => ({ edu });
  const F = (flag) => ({ flag });
  const T = (talent) => ({ talent });
  const ANY = (...list) => ({ any: list });
  const TECH = ANY(E('高職'), F('cert_tech'));

  D.jobCats = [
    { id: 'service', name: '服務與銷售' },
    { id: 'tech', name: '技術與製造' },
    { id: 'farm', name: '農漁與在地創業' },
    { id: 'medical', name: '醫療與照護' },
    { id: 'edu', name: '教育與公職' },
    { id: 'biz', name: '商業與科技' },
    { id: 'free', name: '自由與特殊路線' },
  ];

  D.jobs = [
    // 一、服務與銷售
    { id: 'clerk', cat: 'service', icon: '🏪', name: '超商店員', req: [E('國中')], salary: 3.1, auto: true, fit: [['health',35,'stress']], desc: '穩定、可邊做邊進修。讓大家半夜也買得到東西。' },
    { id: 'drinkshop', cat: 'service', icon: '🧋', name: '手搖飲店員', req: [E('國中')], salary: 3.1, senior: { years: 4, salary: 4.2 }, fit: [['social',40,'pay']], desc: '做 4 年可升店長，或加盟開店。' },
    { id: 'waiter', cat: 'service', icon: '🍽️', name: '餐廳服務生', req: [E('國中')], salary: 3.1, fit: [['social',40,'stress']], desc: '學會應對客人，讓用餐的人開心。' },
    { id: 'delivery', cat: 'service', icon: '🛵', name: '外送員', req: [E('國中'), F('license_motor'), S('health', 40)], salary: [3.5, 5], fit: [['health',50,'stress']], desc: '時間彈性；要自己保勞保、多注意騎車安全。' },
    { id: 'guard', cat: 'service', icon: '🛡️', name: '保全', req: [E('國中'), S('health', 40)], salary: 3.4, fit: [['health',45,'stress']], desc: '守護大樓與社區的安全；工時長、夜班多。' },
    { id: 'cleaner', cat: 'service', icon: '🧹', name: '清潔人員', req: [E('國中')], salary: 3.1, fit: [['health',45,'stress']], desc: '讓大家有乾淨的環境。' },
    { id: 'nail', cat: 'service', icon: '💅', name: '美甲美睫師', req: [E('國中'), ANY(F('cert_tech'), T('art'))], salary: 3.2, fit: [['social',45,'pay']], desc: '讓客人變漂亮，可自己開工作室。' },
    { id: 'hair', cat: 'service', icon: '💇', name: '美髮設計師', req: [TECH, S('social', 50)], salary: 3.2, senior: { years: 6, salary: 6 }, fit: [['social',55,'pay']], desc: '客人帶客人，熟客多了可以開店。' },
    { id: 'guide', cat: 'service', icon: '🗺️', name: '導遊領隊', req: [E('高中'), F('cert_tour'), { lang: 50 }, S('social', 60)], salary: 3.5, fit: [['social',60,'stress'], ['health',50,'stress']], desc: '帶大家認識世界，可以到處旅行。' },
    { id: 'attendant', cat: 'service', icon: '✈️', name: '空服員', req: [E('高中'), { lang: 50 }, S('health', 60), S('social', 60)], salary: 5.5, fit: [['health',60,'stress'], ['social',55,'stress']], desc: '照顧飛機上的旅客；輪班、時差、狀況多。' },
    { id: 'realtor', cat: 'service', icon: '🏘️', name: '房仲', req: [E('高中'), F('cert_estate'), S('social', 60)], salary: [2.5, 8], fit: [['social',65,'pay']], desc: '幫大家找到適合的家；收入起伏大。' },
    { id: 'insurance', cat: 'service', icon: '📋', name: '保險業務', req: [E('高中'), S('social', 60)], salary: [2.5, 8], grow: { finance: 1 }, fit: [['social',65,'pay']], desc: '幫客人做好風險準備；收入看業績。' },

    // 二、技術與製造
    { id: 'factory', cat: 'tech', icon: '🏭', name: '工廠作業員', req: [E('國中'), S('health', 40)], salary: 3.5, auto: true, tech: true, fit: [['health',45,'stress']], desc: '台灣製造業的主力。' },
    { id: 'logistics', cat: 'tech', icon: '📦', name: '物流理貨員', req: [E('國中'), S('health', 40)], salary: 3.3, auto: true, tech: true, fit: [['health',45,'stress']], desc: '網購越多越忙，讓包裹準時送到。' },
    { id: 'trucker', cat: 'tech', icon: '🚚', name: '貨車司機', req: [E('國中'), F('license_pro'), S('health', 50)], salary: 4.5, tech: true, fit: [['health',55,'stress']], desc: '把貨物送到全台灣；工時長。' },
    { id: 'taxi', cat: 'tech', icon: '🚕', name: '計程車司機', req: [E('國中'), F('license_pro')], salary: [3.5, 5], fit: [['social',40,'pay']], desc: '自己排班，收入看跑多少。' },
    { id: 'builder', cat: 'tech', icon: '🏗️', name: '營造工（鋼筋、泥作）', req: [E('國中'), S('health', 60)], salary: 5, tech: true, fit: [['health',60,'stress']], desc: '蓋出大家住的房子；缺工、薪水不錯，經驗多可當工頭。' },
    { id: 'electrician', cat: 'tech', icon: '🔌', name: '水電技師', req: [TECH], salary: 4, senior: { years: 10, salary: 7 }, tech: true, fit: [['study',40,'pay']], desc: '經驗越久越值錢，AI 難取代。' },
    { id: 'hvac', cat: 'tech', icon: '❄️', name: '冷氣空調技師', req: [TECH], salary: 4, tech: true, fit: [['health',50,'stress']], desc: '夏天超忙，可自己接案。' },
    { id: 'mechanic', cat: 'tech', icon: '🔧', name: '汽機車維修技師', req: [TECH], salary: 3.5, tech: true, fit: [['study',45,'pay']], desc: '電動車時代要學新技術。' },
    { id: 'cnc', cat: 'tech', icon: '⚙️', name: 'CNC、電銲技術員', req: [TECH], salary: 4, tech: true, fit: [['study',45,'pay']], desc: '精密機械是台灣強項。' },
    { id: 'chef', cat: 'tech', icon: '👨‍🍳', name: '廚師', req: [TECH], salary: 3.5, fit: [['health',50,'stress']], desc: '做出好吃的料理，可以開自己的店。' },
    { id: 'baker', cat: 'tech', icon: '🥐', name: '烘焙師', req: [TECH], salary: 3.3, fit: [['health',50,'stress']], desc: '每天早起，可開麵包店。' },
    { id: 'semi_equip', cat: 'tech', icon: '🔬', name: '半導體設備工程師', req: [E('五專'), S('study', 60)], salary: 5, tech: true, fit: [['study',60,'stress']], desc: '讓晶片工廠的機器順利運轉；輪班，年終獎金高。' },
    { id: 'aircraft', cat: 'tech', icon: '🛩️', name: '飛機維修技師', req: [E('五專'), F('cert_tech'), S('study', 60)], salary: 5, tech: true, fit: [['study',65,'stress']], desc: '守護每一趟飛行的安全；責任重、要細心。' },

    // 三、農漁與在地創業
    { id: 'farmer', cat: 'farm', icon: '🌾', name: '返鄉務農', req: [S('health', 50)], salary: [2, 6], fit: [['health',55,'stress'], ['finance',45,'pay']], desc: '種出大家吃的食物；看天吃飯，理財力高可做自有品牌。' },
    { id: 'fisher', cat: 'farm', icon: '🎣', name: '漁民', req: [S('health', 60)], salary: [2, 7], fit: [['health',60,'stress']], desc: '把海鮮送上餐桌；高風險、高彈性。' },
    { id: 'nightmarket', cat: 'farm', icon: '🍢', name: '夜市攤商', req: [{ money: 100000 }], salary: [2, 8], fit: [['social',50,'pay'], ['finance',40,'pay']], desc: '要研發招牌、看天氣、熬夜。' },
    { id: 'eatery', cat: 'farm', icon: '🏡', name: '小吃店或民宿老闆', req: [{ money: 300000 }, S('finance', 40)], salary: [2, 9], fit: [['finance',50,'pay'], ['social',50,'pay']], desc: '用在地味道招待客人。' },
    { id: 'franchise', cat: 'farm', icon: '🏬', name: '加盟連鎖店', req: [{ money: 1000000 }], salary: [2, 9], fit: [['finance',50,'pay']], desc: '有品牌幫忙，但要付加盟金。' },

    // 四、醫療與照護
    { id: 'carer', cat: 'medical', icon: '🤲', name: '照顧服務員（長照）', req: [E('國中'), F('cert_care'), S('social', 40)], salary: 3.5, fit: [['social',45,'stress'], ['health',50,'stress']], desc: '照顧需要幫忙的長輩，高齡化社會越來越需要。' },
    { id: 'nurse', cat: 'medical', icon: '🩺', name: '護理師', req: [E('五專'), ANY({ hist: '五專' }, F('stream_3')), S('study', 55), S('health', 50)], salary: 4.8, fit: [['health',55,'stress']], desc: '照顧病人，到哪裡都有工作；輪班辛苦。' },
    { id: 'medtech', cat: 'medical', icon: '🧪', name: '醫事檢驗師', req: [E('大學'), F('stream_3'), S('study', 65)], salary: 4.5, fit: [['study',60,'stress']], desc: '醫院裡看不到但很重要的人。' },
    { id: 'pt', cat: 'medical', icon: '🦵', name: '物理治療師', req: [E('大學'), F('stream_3'), S('study', 70)], salary: 5, fit: [['social',50,'pay']], desc: '幫受傷的人重新站起來，可自己開所。' },
    { id: 'pharmacist', cat: 'medical', icon: '💊', name: '藥師', req: [E('大學'), F('stream_3'), S('study', 80)], salary: 6.5, fit: [['study',70,'stress']], desc: '讓大家安全用藥，可開藥局。' },
    { id: 'vet', cat: 'medical', icon: '🐶', name: '獸醫', req: [E('大學'), F('stream_3'), S('study', 75)], salary: 5, fit: [['study',70,'stress']], desc: '照顧動物的健康。' },
    { id: 'dentist', cat: 'medical', icon: '🦷', name: '牙醫', req: [E('大學'), F('major_med'), S('study', 88)], salary: 12, fit: [['study',80,'stress']], desc: '守護大家的牙齒；讀書時間長。' },
    { id: 'doctor', cat: 'medical', icon: '👩‍⚕️', name: '醫師', req: [E('大學'), F('major_med'), S('study', 90), S('health', 50)], salary: 10, senior: { years: 7, salary: 20 }, fit: [['study',85,'stress'], ['health',55,'stress']], desc: '治療病人；讀書最久、責任最重。' },
    { id: 'psych', cat: 'medical', icon: '💬', name: '心理師', req: [E('研究所'), S('study', 75), S('social', 60)], salary: 5, fit: [['social',60,'stress']], desc: '陪伴壓力大的人走過低潮。' },

    // 五、教育與公職
    { id: 'preschool', cat: 'edu', icon: '🧸', name: '幼兒園老師', req: [E('科大'), S('social', 50)], salary: 3.6, fit: [['social',55,'stress']], desc: '陪伴小小孩長大。' },
    { id: 'teacher', cat: 'edu', icon: '👩‍🏫', name: '國中小老師', req: [E('大學'), S('study', 65), S('social', 50)], salary: 4.8, fit: [['social',55,'stress'], ['study',60,'stress']], desc: '教育下一代；穩定，少子化時教甄名額少。' },
    { id: 'tutor', cat: 'edu', icon: '✏️', name: '補習班老師', req: [E('大學'), S('study', 70)], salary: [3, 10], fit: [['study',70,'pay'], ['social',55,'pay']], desc: '幫學生把難題講清楚；名師收入很高但只有少數。' },
    { id: 'professor', cat: 'edu', icon: '🎓', name: '大學教授', req: [E('博士'), S('study', 90)], salary: 9, fit: [['study',85,'stress']], desc: '做研究、教大學生。' },
    { id: 'civil_p', cat: 'edu', icon: '🏛️', name: '公務員（普考）', req: [E('高中'), S('study', 65)], salary: 4.3, stable: true, fit: [['study',55,'stress']], desc: '為大家處理公共事務；最穩定。' },
    { id: 'civil_h', cat: 'edu', icon: '🏢', name: '公務員（高考）', req: [E('大學'), S('study', 75)], salary: 5.1, stable: true, fit: [['study',65,'stress']], desc: '規劃公共政策，升遷路線清楚。' },
    { id: 'police', cat: 'edu', icon: '👮', name: '警察', req: [E('高中'), S('health', 60), S('study', 55), { maxAge: 35 }], salary: 5.5, grow: { literacy: 1 }, fit: [['health',60,'stress']], desc: '維護治安；輪班、有危險。' },
    { id: 'firefighter', cat: 'edu', icon: '🚒', name: '消防員', req: [E('高中'), S('health', 70), { maxAge: 35 }], salary: 5.5, fit: [['health',65,'stress']], desc: '救災的英雄，體力要求高。' },
    { id: 'soldier', cat: 'edu', icon: '🪖', name: '志願役軍人', req: [E('高中'), S('health', 60), { maxAge: 32 }], salary: 5, fit: [['health',60,'stress']], desc: '保衛國家，可存退伍金。' },
    { id: 'social', cat: 'edu', icon: '🫶', name: '社工師', req: [E('大學'), S('social', 60)], salary: 3.8, fit: [['social',60,'stress']], desc: '幫助需要幫忙的家庭。' },

    // 六、商業與科技
    { id: 'banker', cat: 'biz', icon: '🏦', name: '銀行行員', req: [E('大學'), S('study', 60), S('finance', 40)], salary: 4, grow: { finance: 1 }, fit: [['finance',50,'pay']], desc: '幫大家管理存款與貸款。' },
    { id: 'accountant', cat: 'biz', icon: '🧮', name: '會計師', req: [E('大學'), S('study', 85)], salary: 5, senior: { years: 10, salary: 15 }, fit: [['study',75,'stress']], desc: '幫公司把帳算清楚；報稅季超忙。' },
    { id: 'actuary', cat: 'biz', icon: '📈', name: '精算師', req: [E('大學'), S('study', 90), S('finance', 70)], salary: 6, senior: { years: 6, salary: 20 }, fit: [['study',80,'stress']], desc: '計算保險與退休金的風險。' },
    { id: 'marketing', cat: 'biz', icon: '📣', name: '行銷企劃', req: [E('大學'), ANY(S('social', 55), S('literacy', 55))], salary: 3.8, fit: [['social',55,'pay']], desc: '想點子讓好東西被看見。' },
    { id: 'designer', cat: 'biz', icon: '🖌️', name: '平面或 UI 設計師', req: [E('科大'), T('art')], salary: 3.6, fit: [['happy',45,'stress']], desc: '讓畫面好看又好用，可接案。' },
    { id: 'reporter', cat: 'biz', icon: '🎙️', name: '記者', req: [E('大學'), S('literacy', 60)], salary: 3.8, grow: { literacy: 1 }, fit: [['literacy',60,'stress']], desc: '查證事實，告訴大家發生了什麼事。' },
    { id: 'swe', cat: 'biz', icon: '💻', name: '軟體工程師', req: [E('大學'), S('study', 70)], salary: 5.5, fit: [['study',70,'stress']], desc: '寫程式做出大家用的 App；要一直學新技術。' },
    { id: 'semi_proc', cat: 'biz', icon: '🔋', name: '半導體製程工程師', req: [E('大學'), S('study', 75)], salary: 6, fit: [['study',70,'stress'], ['health',50,'stress']], desc: '做出全世界都在用的晶片；工時長。' },
    { id: 'ai_eng', cat: 'biz', icon: '🤖', name: 'AI 工程師', req: [E('研究所'), S('study', 85), F('ai_wave')], salary: 8, fit: [['study',80,'stress']], desc: '未來會有現在不存在的工作。' },
    { id: 'lawyer', cat: 'biz', icon: '⚖️', name: '律師', req: [E('大學'), S('study', 85)], salary: 6, senior: { years: 8, salary: 10 }, fit: [['study',80,'stress'], ['social',50,'pay']], desc: '幫人爭取公平與權利。' },
    { id: 'architect', cat: 'biz', icon: '📐', name: '建築師', req: [E('大學'), S('study', 75)], salary: 4, senior: { years: 8, salary: 8 }, fit: [['study',70,'stress']], desc: '設計大家住的房子。' },
    { id: 'pilot', cat: 'biz', icon: '👨‍✈️', name: '機師', req: [E('大學'), S('study', 70), S('health', 80), { lang: 50 }], salary: 20, fit: [['health',75,'stress']], desc: '駕駛飛機載大家出國；健康不夠會停飛。' },

    // 七、自由與特殊路線
    { id: 'athlete', cat: 'free', icon: '⚾', name: '職業運動員（棒球、籃球）', req: [T('sports'), S('health', 80), { maxAge: 28 }], salary: [5, 30], retireAt: 36, fit: [['health',80,'pay']], desc: '在球場上帶給大家感動；35 歲左右退役，需要第二專長。' },
    { id: 'esports', cat: 'free', icon: '🕹️', name: '電競選手或實況主', req: [S('happy', 60)], salary: [1, 10], skew: true, fit: [['health',50,'stress']], desc: '生涯短、健康消耗大。' },
    { id: 'youtuber', cat: 'free', icon: '📹', name: 'YouTuber、網紅', req: [ANY(T('art'), S('social', 70))], salary: [0.5, 15], skew: true, fit: [['social',65,'pay']], desc: '大多數人月收不到 2 萬，少數人爆紅。' },
    { id: 'freelance', cat: 'free', icon: '🖋️', name: '自由接案（翻譯、插畫）', req: [E('大學'), ANY({ lang: 50 }, T('art'))], salary: [2, 7], fit: [['study',55,'pay']], desc: '時間自由，沒有公司保勞保要自己準備。' },
    { id: 'startup', cat: 'free', icon: '🚀', name: '自己創業', req: [S('finance', 50), S('social', 60), { money: 500000 }], salary: [0, 20], skew: true, fit: [['finance',60,'pay'], ['social',60,'pay']], desc: '風險最高、彈性最大。' },
  ];

  D.jobById = {};
  D.jobs.forEach((j) => (D.jobById[j.id] = j));

  // 要通過國家考試、專業證照或長期專業訓練的工作：只能靠自己達到條件，朋友推薦也不行
  ['nurse', 'medtech', 'pt', 'pharmacist', 'vet', 'dentist', 'doctor', 'psych', 'teacher', 'professor',
    'civil_p', 'civil_h', 'police', 'firefighter', 'social', 'accountant', 'actuary', 'lawyer', 'architect',
    'pilot', 'athlete', 'aircraft', 'ai_eng'].forEach((id) => (D.jobById[id].noReferral = true));
})(window.LG = window.LG || {});
