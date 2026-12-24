// 畫面：開始、建立角色、回合主畫面、選擇卡、找工作、人生回顧
(function (LG) {
  const D = LG.data;
  const G = LG.game;
  const C = LG.cond;
  const $app = () => document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let st = null; // 目前的遊戲狀態
  let ui = { screen: 'start', setup: null, timePicks: {}, jobFilter: 'all', endPage: 0, shown: null, busy: false };

  // ───────── 共用 ─────────
  function act(fn) {
    if (ui.busy) return;
    fn();
    if (st) G.save(st);
    render();
  }

  function deltaChips(deltas, opts) {
    opts = opts || {};
    const keys = Object.keys(deltas || {}).filter((k) => deltas[k]);
    if (!keys.length) return `<div class="chips"><span class="chip none">${opts.empty || '數值沒有變化'}</span></div>`;
    return `<div class="chips">${keys
      .map((k) => {
        const v = deltas[k];
        const name = D.statName[k] || k;
        const val = k === 'money' ? C.fmtMoney(v).replace('−', '') : Math.abs(v);
        return `<span class="chip ${v > 0 ? 'up' : 'down'}">${esc(name)} ${v > 0 ? '+' : '−'}${val}</span>`;
      })
      .join('')}</div>`;
  }

  function chapterOf() {
    return D.chapters.find((c) => c.id === G.stageOf(st).ch);
  }

  // 美術圖（沒有圖時退回 emoji）
  const ART = LG.art;
  const pic = (name, cls, emoji, alt) => (ART ? ART.img(name, cls, emoji, alt) : emoji ? `<span class="${cls || ''} emo">${emoji}</span>` : '');
  const ico = (name, emoji, cls) => (ART ? ART.icon(name, emoji, cls) : emoji || '');
  const STAT_ICON = (key) => 'icon_stat_' + key;
  const PRESET_ICON = { study: 'icon_action_homework', health: 'icon_action_exercise', people: 'icon_action_friends', balance: 'icon_action_reading', money: 'icon_action_money', work: 'icon_action_overtime', fun: 'icon_action_play' };
  const BADGE = {
    學無止境: 'badge_learner', 貴人滿天下: 'badge_networker', 健康小尖兵: 'badge_healthy', 快樂一生: 'badge_happy',
    複利魔法師: 'badge_compound', 無債一身輕: 'badge_debt_free', 大起大落: 'badge_ups_downs', 浪子回頭: 'badge_comeback',
    溫暖的家: 'badge_warm_home', 毛孩家長: 'badge_pet_parent', 防詐達人: 'badge_anti_scam', 正直的人: 'badge_honest', 守護者: 'badge_guardian',
  };

  function emojiAvatar() {
    const a = st.age;
    const f = st.gender === 'f';
    if (a <= 2) return '👶';
    if (a <= 6) return '🧒';
    if (a <= 12) return f ? '👧' : '👦';
    if (a <= 18) return '🧑‍🎓';
    if (a <= 55) return f ? '👩' : '👨';
    return f ? '👵' : '👴';
  }

  // 主角表情：事件當下看事件好壞，平常看快樂值
  function mood() {
    if (st.phase === 'events' && LG.events) {
      const it = LG.events.current(st);
      if (it) {
        if (it.mode === 'society') return 'surprised';
        if (it.mode === 'good' || it.mode === 'avoided') return 'happy';
        if (it.mode === 'hit' || it.mode === 'leak') return 'sad';
        if (it.mode === 'scam') return it.step === 'done' && it.result && /被騙/.test(it.result.text || '') ? 'sad' : 'surprised';
      }
    }
    if (st.phase === 'cards' && st.rd.current && st.rd.current.gate && !st.rd.result) return 'surprised';
    const h = st.stats.happy;
    return h >= 65 ? 'happy' : h < 35 ? 'sad' : 'neutral';
  }

  function avatar() {
    if (!ART) return emojiAvatar();
    return ART.img(ART.character(st.gender, st.age, mood()), 'avimg', emojiAvatar(), st.name);
  }

  // 小提醒由誰來說：看提醒的內容，再看人生章節
  const ADVISOR = [
    [/詐騙|騙|密碼|驗證|個資|165|安全帽|交通|酒駕|喝酒|闖紅燈|溪|戲水|網路/, 'npc_police_happy'],
    [/健康|身體|運動|睡|醫|牙|眼睛|近視|生病|蚊|洗手|疫苗|檢查|熱身|含糖|體重/, 'npc_doctor_happy'],
    [/錢|利息|存款|定存|投資|貸款|保險|保費|理財|複利|薪水|卡債|信用卡|房租|基金|股票|預算|記帳/, 'npc_banker_happy'],
    [/工作|主管|升遷|職場|履歷|面試|加班|老闆|證照|技能/, 'npc_boss_happy'],
  ];
  const CH_ADVISOR = { 1: 'npc_teacher_f_happy', 2: 'npc_teacher_m_happy', 3: 'npc_coworker_happy', 4: 'npc_grandma_happy' };
  function tipBox(text, kind) {
    if (!text) return '';
    const who = kind === 'scam' ? 'npc_police_happy' : (ADVISOR.find(([re]) => re.test(text)) || [])[1] || CH_ADVISOR[G.stageOf(st).ch];
    const face = ART && ART.src(who) ? `<span class="tip-face">${pic(who, 'tip-npc', '')}</span>` : '';
    return `<div class="tip ${face ? 'has-npc' : ''}">${face}<span>💡 ${esc(text)}</span></div>`;
  }

  // 依人生階段換背景場景
  function setScene(name) {
    const s = ART && name ? ART.src(name) : null;
    // 用完整網址：CSS 變數裡的相對路徑會以 css 資料夾為準
    if (s) document.body.style.setProperty('--scene', `url("${new URL(s, location.href).href}")`);
    else document.body.style.removeProperty('--scene');
  }

  // ───────── 主渲染 ─────────
  function render() {
    const root = $app();
    if (!st || ui.screen === 'start') renderStart(root);
    else if (ui.screen === 'setup') renderSetup(root);
    else if (st.phase === 'ending') renderEnding(root);
    else renderGame(root);
    cue();
  }

  // ───────── 聲音：畫面換了才播一次音效／朗讀 ─────────
  let lastCue = '';
  const sumDeltas = (d) => Object.keys(d || {}).filter((k) => k !== 'money').reduce((a, k) => a + d[k], 0) + (d && d.money ? Math.sign(d.money) * 2 : 0);
  function cue() {
    const S = LG.sound;
    if (!S) return;
    if (!st || ui.screen === 'start' || ui.screen === 'setup') { S.music('ch1'); lastCue = ''; return; }
    if (st.phase === 'ending') {
      S.music('ending');
      if (lastCue !== 'ending') { lastCue = 'ending'; S.sfx('title'); }
      return;
    }
    S.music('ch' + chapterOf().id);
    const rd = st.rd || {};
    let key = st.phase + '|' + st.round;
    let snd = null;
    let say = null;
    if (st.phase === 'chapter') snd = 'title';
    else if (st.phase === 'intro') snd = 'birthday';
    else if (st.phase === 'summary') snd = 'coin';
    else if (st.phase === 'events') {
      const it = rd.events && rd.events[rd.evIdx];
      if (it) {
        key += '|' + rd.evIdx + '|' + (it.result ? 'r' : 's') + it.step;
        if (it.result) { snd = sumDeltas(it.deltas) >= 0 ? 'up' : 'down'; say = it.result.text; }
        else {
          snd = it.kind === 'scam' && it.mode !== 'avoided' ? 'scam' : it.mode === 'society' ? 'society' : it.mode === 'good' ? 'good'
            : it.mode === 'avoided' ? 'up' : it.mode === 'tempt' ? 'flip' : 'bad';
          say = it.title + '。' + (it.text || (it.scam && it.scam.message) || '');
        }
      }
    } else if (st.phase === 'cards') {
      const c = rd.current;
      key += '|' + (c ? c.id : '') + '|' + (rd.result ? 'r' : 's');
      if (rd.result) { snd = sumDeltas(rd.result.deltas) >= 0 ? 'confirm' : 'down'; say = rd.result.text; }
      else if (c) { snd = 'flip'; say = c.title + '。' + (c.text || ''); }
    }
    if (key === lastCue) return;
    lastCue = key;
    if (snd) S.sfx(snd);
    if (say) S.speak(say);
  }

  // ───────── 開始畫面 ─────────
  function renderStart(root) {
    document.body.style.setProperty('--ch', '#FFC94D');
    setScene(null);
    const saved = G.load();
    root.innerHTML = `
      <div class="start">
        ${pic('start_key_visual', 'key-visual', '')}
        <div class="logo-cards">${[['study', '📘'], ['health', '💪'], ['social', '🤝'], ['happy', '😊']].map(([k, e]) => `<span>${ico(STAT_ICON(k), e)}</span>`).join('')}</div>
        <h1>人生選擇題</h1>
        <p class="sub">從出生走到老，每一個選擇都會改變你的人生。<br>讀書不是為了分數，而是為了讓未來的路更多條。</p>
        <div class="start-btns">
          <button class="btn primary big" id="btnNew">開始新人生<small>完整模式・約 50 分鐘</small></button>
          <button class="btn big" id="btnQuick">⚡ 快速模式<small>只玩重大選擇・約 15 分鐘</small></button>
          ${saved ? `<button class="btn big" id="btnLoad">繼續上次的人生（${esc(saved.name)}，${saved.age} 歲）</button>` : ''}
        </div>
        <details class="class-code">
          <summary>🏫 全班同一局（輸入班級代碼）</summary>
          <p>輸入老師給的代碼，再按上面的「開始新人生」或「快速模式」。同一個代碼的運氣完全一樣，只比選擇。全班要選同一種模式。</p>
          <input id="codeInput" maxlength="10" placeholder="例如 AB3K9Q" autocomplete="off" aria-label="班級代碼">
          <p class="code-err" id="codeErr" role="alert"></p>
          <button class="btn small" id="btnMakeCode">老師：建立新代碼</button>
          <div id="madeCode"></div>
        </details>
        <details class="class-code">
          <summary>🙋 自選開局（做一個像自己的角色）</summary>
          <p>自己選住在哪裡、家庭和天賦，看看像你的人會走出什麼樣的人生。不想選的可以用抽的。</p>
          <div class="start-btns row">
            <button class="btn small" id="btnOwn">完整模式</button>
            <button class="btn small" id="btnOwnQuick">⚡ 快速模式</button>
          </div>
        </details>
      </div>`;
    const startNew = (quick, own) => {
      const input = root.querySelector('#codeInput');
      const typed = own ? '' : input.value.trim();
      const code = G.parseCode(typed);
      if (typed && !code) {
        root.querySelector('#codeErr').textContent = '這個代碼不對，請再看一次老師寫的代碼。（不用代碼的話，把格子清空就可以）';
        input.closest('details').open = true;
        input.focus();
        return;
      }
      ui.setup = { step: 1, name: '', gender: null, quick, own: !!own, code: code ? code.seed : LG.makeCode(), start: code ? code.start : [0, 0, 0], fromClass: !!code };
      ui.screen = 'setup';
      st = {};
      render();
    };
    root.querySelector('#btnNew').onclick = () => startNew(false);
    root.querySelector('#btnQuick').onclick = () => startNew(true);
    root.querySelector('#btnOwn').onclick = () => startNew(false, true);
    root.querySelector('#btnOwnQuick').onclick = () => startNew(true, true);
    root.querySelector('#codeInput').oninput = () => (root.querySelector('#codeErr').textContent = '');
    const lb = root.querySelector('#btnLoad');
    if (lb) lb.onclick = () => { st = saved; ui.screen = 'game'; render(); };
    root.querySelector('#btnMakeCode').onclick = () => {
      // 可以指定開局；改選項時前 6 碼不變，所以能讓各組「運氣一樣、開局不同」
      const seed = LG.makeCode();
      const start = [0, 0, 0];
      const box = root.querySelector('#madeCode');
      box.innerHTML = `<div>班級代碼：<b class="code" id="newCode"></b><br>寫在黑板上，請學生輸入。</div>
        <p>想指定開局的話，在下面選，代碼會跟著變。沒選的就是用抽的，全班抽到的也一樣。</p>${startPicker(start)}`;
      const show = () => {
        const c = G.makeStartCode(seed, start);
        box.querySelector('#newCode').textContent = c;
        root.querySelector('#codeInput').value = c;
        root.querySelector('#codeErr').textContent = '';
      };
      bindPicker(box, start, show);
      show();
    };
  }

  // 選居住地、家庭、天賦（老師指定開局、學生自選開局共用）。start 是三個數字，0 代表用抽的
  const START_KINDS = () => [
    { kind: '居住地', list: D.regions, text: (x) => x.desc + '。' + x.effect },
    { kind: '家庭背景', list: D.families, text: (x) => '優點：' + x.good + '。挑戰：' + x.hard },
    { kind: '天賦', list: D.talents, text: (x) => x.desc },
  ];
  function startPicker(start) {
    return `<div class="picker">${START_KINDS().map((k, i) => `<div class="pk"><b>${k.kind}</b>
      <div class="pk-opts" data-i="${i}" role="group" aria-label="${k.kind}">${[{ icon: '🎲', name: '用抽的' }].concat(k.list)
        .map((x, n) => `<button type="button" class="pk-chip ${start[i] === n ? 'sel' : ''}" aria-pressed="${start[i] === n}" data-n="${n}">${x.icon} ${esc(x.name)}</button>`).join('')}</div>
      <small class="pk-text">${start[i] ? esc(k.text(k.list[start[i] - 1])) : '開局時抽出來'}</small></div>`).join('')}</div>`;
  }
  function bindPicker(box, start, onChange) {
    box.querySelectorAll('.pk-opts .pk-chip').forEach((b) => (b.onclick = () => {
      const g = b.parentElement;
      const i = +g.dataset.i;
      start[i] = +b.dataset.n;
      g.querySelectorAll('.pk-chip').forEach((x) => { x.classList.toggle('sel', x === b); x.setAttribute('aria-pressed', x === b); });
      const k = START_KINDS()[i];
      g.parentElement.querySelector('.pk-text').textContent = start[i] ? k.text(k.list[start[i] - 1]) : '開局時抽出來';
      if (onChange) onChange();
    }));
  }

  // ───────── 建立角色 ─────────
  function renderSetup(root) {
    const s = ui.setup;
    if (s.step === 1) {
      root.innerHTML = `
        <div class="setup">
          <h2>你的新人生</h2>
          <label class="field">名字<input id="nameInput" maxlength="8" placeholder="幫角色取個名字" value="${esc(s.name)}"></label>
          <div class="field">性別</div>
          <div class="gender">
            <button class="gcard ${s.gender === 'm' ? 'sel' : ''}" data-g="m">${pic('char_main_m_child_' + (s.gender === 'm' ? 'happy' : 'neutral'), 'gimg', '👦')}男生</button>
            <button class="gcard ${s.gender === 'f' ? 'sel' : ''}" data-g="f">${pic('char_main_f_child_' + (s.gender === 'f' ? 'happy' : 'neutral'), 'gimg', '👧')}女生</button>
          </div>
          <p class="note">職業和升學沒有性別限制。男生在 19 歲以後要服 1 年義務役；女生可以選擇是否報考志願役。</p>
          ${s.own ? `<div class="field">選出像你的起點</div>${startPicker(s.start)}` : ''}
          <button class="btn primary big" id="btnNext" ${s.gender ? '' : 'disabled'}>${s.own ? '下一步：看看你的起點' : '下一步：抽出你的起點'}</button>
        </div>`;
      const ni = root.querySelector('#nameInput');
      if (s.own) bindPicker(root, s.start);
      ni.oninput = () => (s.name = ni.value);
      root.querySelectorAll('.gcard').forEach((b) => (b.onclick = () => { s.gender = b.dataset.g; s.name = ni.value; render(); }));
      root.querySelector('#btnNext').onclick = () => {
        s.name = (ni.value || '').trim() || (s.gender === 'f' ? '小美' : '小明');
        st = G.newGame({ name: s.name, gender: s.gender, seed: s.code, quick: s.quick, start: s.start });
        s.step = 2;
        s.flipped = s.start.map((n) => s.own && n > 0); // 自己選的不用再翻牌
        render();
      };
      return;
    }
    // 第 2 步：翻開居住地、家庭、天賦三張卡
    const region = D.regions.find((r) => r.id === st.region);
    const fam = D.families.find((f) => f.id === st.family);
    const tal = D.talents.find((t) => t.id === st.talent);
    const cards = [
      { kind: '居住地', icon: region.icon, art: 'region_' + region.id, name: region.name, lines: [region.desc, region.effect] },
      { kind: '家庭背景', icon: fam.icon, art: 'family_' + fam.id, name: fam.name, lines: ['優點：' + fam.good, '挑戰：' + fam.hard] },
      { kind: '天賦卡', icon: tal.icon, art: 'talent_' + tal.id, name: tal.name, lines: [tal.desc] },
    ];
    const back = ART && ART.src('card_back');
    const all = s.flipped.every(Boolean);
    root.innerHTML = `
      <div class="setup">
        <h2>${esc(st.name)} 的起點</h2>
        <p class="note">點一下卡片翻開。起點只有小小的差異，後來的選擇影響大得多。每種家庭都有優點也有挑戰。</p>
        <div class="setup-cards">
          ${cards
            .map(
              (c, i) => `
            <div class="flip ${s.flipped[i] ? 'on' : ''}" data-i="${i}">
              <div class="flip-in">
                <div class="face back ${back ? 'has-art' : ''}" ${back ? `style="background-image:url('${back}')"` : ''}><span>❔</span><b>${c.kind}</b></div>
                <div class="face front"><small>${c.kind}</small>${pic(c.art, 'setup-img', c.icon)}<b>${esc(c.name)}</b>${c.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
              </div>
            </div>`
            )
            .join('')}
        </div>
        <button class="btn primary big" id="btnBegin" ${all ? '' : 'disabled'}>開始人生 ▶</button>
        ${s.fromClass ? `<p class="note">班級代碼：<b class="code">${esc(G.codeOf(st))}</b></p>` : ''}
      </div>`;
    // 直接加上翻面的樣式，不重畫整個畫面，翻牌動畫才看得到
    root.querySelectorAll('.flip').forEach(
      (el) =>
        (el.onclick = () => {
          s.flipped[+el.dataset.i] = true;
          el.classList.add('on');
          root.querySelector('#btnBegin').disabled = !s.flipped.every(Boolean);
        })
    );
    root.querySelector('#btnBegin').onclick = () => {
      G.beginLife(st);
      ui.screen = 'game';
      ui.shown = null;
      G.save(st);
      render();
    };
  }

  // ───────── 遊戲主畫面 ─────────
  function statBar() {
    const prev = ui.shown || {};
    const now = { money: st.money };
    D.stats.forEach((s) => (now[s.key] = Math.round(st.stats[s.key])));
    const html = D.stats
      .map((s) => {
        const v = now[s.key];
        const d = prev[s.key] != null ? v - prev[s.key] : 0;
        return `<div class="stat ${d > 0 ? 'bump-up' : d < 0 ? 'bump-down' : ''}" title="${s.name}">
          <span class="si">${ico(STAT_ICON(s.key), s.icon)}</span><span class="sn">${s.name}</span><b>${v}</b>
          <i class="bar"><i style="width:${v}%;background:${s.color}"></i></i>
          ${d ? `<em class="float ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${d}</em>` : ''}
        </div>`;
      })
      .join('');
    const md = prev.money != null ? now.money - prev.money : 0;
    ui.shown = now;
    return `<div class="stats">${html}
      <div class="stat money ${md > 0 ? 'bump-up' : md < 0 ? 'bump-down' : ''} ${st.money < 0 ? 'debt' : ''}">
        <span class="si">${ico('icon_stat_money', '💰')}</span><span class="sn">${st.money < 0 ? '卡債' : '現金'}</span><b>${esc(C.fmtMoney(st.money))}</b>
        ${assetLine()}
      </div></div>`;
  }

  function assetLine() {
    if (!LG.money || !st.inv) return '';
    const inv = LG.money.investTotal(st);
    const loan = LG.money.loanTotal(st);
    if (inv < 1000 && loan < 1000) return '';
    return `<small class="assets" title="定存與投資 ${esc(C.fmtMoney(inv))}，貸款 ${esc(C.fmtMoney(loan))}">${inv >= 1000 ? `存 ${esc(C.fmtMoney(inv))}` : ''}${inv >= 1000 && loan >= 1000 ? '・' : ''}${loan >= 1000 ? `貸 ${esc(C.fmtMoney(loan))}` : ''}</small>`;
  }

  function charCard() {
    const stage = G.stageOf(st);
    const ch = chapterOf();
    const job = st.job ? D.jobById[st.job] : null;
    const region = D.regions.find((r) => r.id === st.region);
    const fam = D.families.find((f) => f.id === st.family);
    const tal = D.talents.find((t) => t.id === st.talent);
    const statusText = st.status === 'retired' ? '退休' : job ? `${job.icon} ${job.name}` : st.status === 'seeking' ? '找工作中' : st.track ? '學生' : '—';
    return `<aside class="char">
      <div class="avatar">${avatar()}</div>
      <div class="cname">${esc(st.name)}</div>
      <div class="cage">${st.age} 歲</div>
      <div class="ctag" style="background:${ch.color}">${ch.name.replace('　', ' ')}・${stage.name}</div>
      <dl>
        <dt>學歷</dt><dd>${st.age < 7 ? '—' : G.eduName(st)}${st.remedial ? '（讀夜間部中）' : ''}</dd>
        <dt>現在</dt><dd>${statusText}</dd>
        ${familyLine() ? `<dt>家庭</dt><dd>${familyLine()}</dd>` : ''}
        <dt>起點</dt><dd>${region.icon}${region.name}・${fam.icon}${fam.name}・${tal.icon}${tal.name}</dd>
      </dl>
      <div class="ccode">代碼 ${esc(G.codeOf(st))}${st.quick ? '・⚡快速模式' : ''}</div>
      <button class="btn tiny ghost" id="btnHome">${ico('icon_ui_home', '')} 回到首頁</button>
    </aside>`;
  }

  function familyLine() {
    const h = st.home;
    if (!h) return '';
    const parts = [];
    if (h.partner === 'married') parts.push('💑 已婚');
    else if (h.partner === 'dating') parts.push('💞 交往中');
    h.kids.forEach((k) => {
      const kid = st.age - k.born < 7 ? ['npc_kid_baby_happy', '👶'] : ['npc_kid_student_happy', '🧒'];
      parts.push(`${k.grown ? '🧑' : pic(kid[0], 'ico kid', kid[1])}${esc(k.name)}`);
    });
    if (h.pet) parts.push(ART ? ART.img(ART.petArt(h.pet, st.age), 'ico pet', h.pet.icon) : h.pet.icon);
    return parts.join('・');
  }

  function renderGame(root) {
    const ch = chapterOf();
    document.body.style.setProperty('--ch', ch.color);
    if (ART) setScene(ART.sceneArt(st, G.stageOf(st), st.job ? D.jobById[st.job] : null));
    root.innerHTML = `<div class="game">${statBar()}<div class="main">${charCard()}<section class="panel" id="panel"></section></div></div>`;
    root.querySelector('#btnHome').onclick = () => { ui.screen = 'start'; render(); };
    const panel = root.querySelector('#panel');
    const phase = st.phase;
    if (phase === 'chapter') return renderChapter(panel, ch);
    if (phase === 'intro') return renderIntro(panel);
    if (phase === 'time') return renderTime(panel);
    if (phase === 'events') return renderEvent(panel);
    if (phase === 'cards') {
      if (st.rd.result) return renderResult(panel);
      const card = st.rd.current;
      if (card && card.type === 'jobs') return renderJobs(panel, card);
      if (card) return renderCard(panel, card);
    }
    if (phase === 'summary') return ui.finance ? renderFinance(panel) : renderSummary(panel);
  }

  function renderChapter(panel, ch) {
    panel.innerHTML = `
      <div class="chapter" style="background:${ch.color}">
        ${pic('cover_chapter_' + ch.id, 'cover', '')}
        <div class="ch-num">${ch.name}</div>
        <p>${esc(ch.desc)}</p>
        <button class="btn primary big" id="go">開始 ▶</button>
      </div>`;
    panel.querySelector('#go').onclick = () => act(() => (st.phase = 'intro'));
  }

  function renderIntro(panel) {
    const stage = G.stageOf(st);
    const rd = st.rd;
    const notes = rd.notes
      .map((n) => {
        if (n.type === 'money') return n.flow ? `<li class="n-money">${moneyFlow(n)}</li>` : `<li class="n-money">💰 ${esc(n.text)}</li>`;
        const ic = { news: '📰', good: '🎉', bad: '😣', info: '📌' }[n.type] || '📌';
        return `<li class="n-${n.type}">${ic} ${esc(n.text)}</li>`;
      })
      .join('');
    panel.innerHTML = `
      <div class="intro">
        <div class="bday">${ART ? ART.img(ART.character(st.gender, st.age, mood()), 'intro-char', '🎂', st.name) : '🎂'}</div>
        <h2>${st.age} 歲</h2>
        <div class="stage-name">${esc(stage.name)}</div>
        ${notes ? `<ul class="notes">${notes}</ul>` : `<p class="note">${st.age === 0 ? '你出生了！歡迎來到這個世界。' : '新的一年開始了。'}</p>`}
        <button class="btn primary big" id="go">${rd.burnout ? '好好休息（跳過時間分配）' : st.age < 1 ? '開始成長 ▶' : '分配今年的時間 ▶'}</button>
      </div>`;
    panel.querySelector('#go').onclick = () =>
      act(() => {
        if (rd.burnout) G.skipTime(st);
        else {
          st.phase = 'time';
          ui.timePicks = {};
        }
      });
  }

  // 「錢從哪裡來、去了哪裡」條圖
  // 「月薪怎麼算出來的」：一步一步把公式列出來
  function payCalc(p) {
    if (!p) return '';
    const w = (v) => `${Math.round(v * 10) / 10} 萬`;
    return `<details class="paycalc"><summary>🧮 月薪怎麼算？${esc(p.job)}每月約 ${w(p.pay / 10000)}</summary>
      <ul><li><span>${p.fixed ? '台灣平均月薪' : '這段時間的行情'}</span><b>${w(p.base)}</b></li>
      ${p.steps.map(([l, m]) => `<li><span>${esc(l)}</span><b class="${m >= 1 ? 'up' : 'down'}">×${m.toFixed(2)}</b></li>`).join('')}
      ${p.floor ? '<li><span>算出來低於基本工資，所以照基本工資領</span></li>' : ''}</ul></details>`;
  }

  // 「退休金怎麼算出來的」
  function pensionCalc(rows) {
    if (!rows || !rows.length) return '';
    const w = (v) => `${Math.round(v / 1000) / 10} 萬`;
    return `<details class="paycalc"><summary>🧮 退休金怎麼算？每月約 ${w(rows.reduce((s, x) => s + x[1], 0))}</summary>
      <ul>${rows.map(([l, m, why]) => `<li><span>${esc(l)}<br><small>${esc(why)}</small></span><b class="up">${w(m)}</b></li>`).join('')}</ul></details>`;
  }

  function moneyFlow(n) {
    const all = n.flow.in.concat(n.flow.out);
    const max = Math.max(1, ...all.map((x) => x.v));
    // 一回合可能是好幾年：標出每年大約多少，才不會以為是一年花掉的
    const per = (v) => (n.years > 1 ? `<small class="fl-y">每年約 ${esc(C.fmtMoney(Math.round(v / n.years / 1000) * 1000))}</small>` : '');
    const row = (x, side) => `<div class="fl-row ${side}"><span class="fl-l">${esc(x.label)}${per(x.v)}</span>
      <i class="fl-bar"><i style="width:${Math.max(2, (x.v / max) * 100)}%"></i></i>
      <b>${side === 'in' ? '+' : '−'}${esc(C.fmtMoney(x.v).replace('−', ''))}</b></div>`;
    return `<div class="flow">
      <div class="fl-title">💰 這段時間的錢${n.years > 1 ? `<small class="fl-span">${n.from}～${n.to} 歲，共 ${n.years} 年</small>` : ''}</div>
      ${n.flow.in.length ? `<div class="fl-h">錢從哪裡來</div>${n.flow.in.map((x) => row(x, 'in')).join('')}` : ''}
      ${payCalc(n.pay)}${pensionCalc(n.pension)}
      ${n.flow.out.length ? `<div class="fl-h">錢去了哪裡</div>${n.flow.out.sort((a, b) => b.v - a.v).map((x) => row(x, 'out')).join('')}` : ''}
      <div class="fl-net">現金 ${n.net >= 0 ? '多了' : '少了'} <b class="${n.net >= 0 ? 'up' : 'down'}">${esc(C.fmtMoney(Math.abs(n.net)))}</b>
      ${Math.abs(n.inv) >= 1000 ? `｜定存和投資 ${n.inv >= 0 ? '漲了' : '跌了'} <b class="${n.inv >= 0 ? 'up' : 'down'}">${esc(C.fmtMoney(Math.abs(n.inv)))}</b>` : ''}</div>
    </div>`;
  }

  function renderQuickTime(panel) {
    const seen = new Set();
    const presets = G.quickPresets(st).filter((p) => {
      const key = JSON.stringify(p.picks);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const years = st.age - st.prevAge;
    panel.innerHTML = `
      <div class="time">
        <h2>${years > 1 ? `這 ${years} 年` : '今年'}的生活重心是什麼？</h2>
        <p class="note">快速模式不用一點一點分配時間，選一種生活方式就好。${st.rd.points < 3 ? `（休養中，這次只有 ${st.rd.points} 點時間）` : ''}</p>
        <div class="presets">
          ${presets.map((p, i) => `<button class="preset" data-i="${i}"><span class="ai">${ico(PRESET_ICON[p.id], p.icon)}</span><b>${esc(p.name)}</b><small>${esc(p.list.join('、'))}</small></button>`).join('')}
        </div>
      </div>`;
    panel.querySelectorAll('.preset').forEach((b) => (b.onclick = () => act(() => G.applyTime(st, presets[+b.dataset.i].picks))));
  }

  function renderTime(panel) {
    if (st.quick) return renderQuickTime(panel);
    const acts = G.availableActions(st);
    const used = Object.values(ui.timePicks).reduce((a, b) => a + b, 0);
    const total = st.rd.points || 3;
    const left = total - used;
    panel.innerHTML = `
      <div class="time">
        <h2>今年的時間怎麼用？</h2>
        <p class="note">每年有 3 點時間${total < 3 ? `（休養中，今年只有 ${total} 點）` : ''}。多讀書就少玩，多加班就少陪家人。同一件事做越多，效果越少；3 點全放讀書或加班會累壞喔！</p>
        <div class="points">${Array.from({ length: total }, (_, i) => `<span class="pt ${i < used ? 'used' : ''}">${ico('icon_ui_time', '⏳')}</span>`).join('')}<b>還剩 ${left} 點</b></div>
        <div class="acts">
          ${acts
            .map((a) => {
              const n = ui.timePicks[a.id] || 0;
              return `<div class="act ${n ? 'sel' : ''}" data-id="${a.id}">
                <span class="ai">${ico('icon_action_' + a.id, a.icon)}</span><b>${a.name}</b><small>${a.hint}</small>
                <div class="dots">${'●'.repeat(n)}${'○'.repeat(Math.max(0, total - n))}</div>
                ${n ? `<button class="minus" data-id="${a.id}" aria-label="減少">−</button>` : ''}
              </div>`;
            })
            .join('')}
        </div>
        <button class="btn primary big" id="go" ${left === 0 ? '' : 'disabled'}>確定 ▶</button>
      </div>`;
    panel.querySelectorAll('.act').forEach(
      (el) =>
        (el.onclick = (e) => {
          if (e.target.classList.contains('minus')) return;
          if (left <= 0) return;
          ui.timePicks[el.dataset.id] = (ui.timePicks[el.dataset.id] || 0) + 1;
          render();
        })
    );
    panel.querySelectorAll('.minus').forEach(
      (b) =>
        (b.onclick = () => {
          ui.timePicks[b.dataset.id]--;
          render();
        })
    );
    panel.querySelector('#go').onclick = () => act(() => G.applyTime(st, ui.timePicks));
  }

  // ───────── 機率事件 ─────────
  const EV_TAG = {
    hit: ['bad', '壞事件'], leak: ['bad', '壞事件・保底機率'], avoided: ['safe', '成功避開'],
    good: ['good', '好事件'], society: ['society', '社會大事'], tempt: ['tempt', '誘惑選擇'], scam: ['scam', '詐騙警示'],
  };

  function renderEvent(panel) {
    const item = LG.events.current(st);
    const [frame, tag] = item.scam && item.mode === 'avoided' ? ['safe', '識破詐騙'] : EV_TAG[item.mode] || ['bad', '事件'];
    // 檢定動畫只在第一次看到這個事件時播放，之後重畫不再閃一次
    const key = `${st.round}-${st.rd.evIdx}`;
    const firstView = ui.evShown !== key;
    ui.evShown = key;
    const showCheck = firstView && ['hit', 'leak', 'avoided', 'scam'].includes(item.mode);
    const pending = item.choices && item.step !== 'done';
    const sc = item.scam;
    const chat = sc
      ? `<div class="chat">
          <div class="sender">📱 ${esc(sc.sender)}</div>
          <div class="bubble">${esc(sc.message)}</div>
          <div class="flags">${sc.redFlags
            .map((f, i) => (i < sc.shown ? `<span class="rf">⚠️ ${esc(f)}</span>` : '<span class="rf hidden">❔ ？？？</span>'))
            .join('')}</div>
        </div>`
      : '';
    const choices = pending
      ? `${item.step === 'followup' ? `<p class="rtext">${esc(item.followText)}</p>${deltaChips(item.deltas)}<p class="ask">被騙了，接下來要怎麼辦？</p>` : ''}
         <div class="opts">${mixOrder(item.choices, 'ev-' + item.eid + '-' + item.step)
           .map(({ o: c, i }) => {
             const ev = LG.events.choiceState(st, c);
             if (!ev.ok) return `<button class="opt locked" aria-disabled="true"><span class="ol">🔒 ${esc(c.label)}</span><ul class="reqs">${reqList(ev)}</ul></button>`;
             return `<button class="opt ok" data-i="${i}"><span class="ol">${esc(c.label)}</span></button>`;
           })
           .join('')}</div>`
      : '';
    const done = item.step === 'done' && item.result
      ? `<div class="picked">你選了：<b>${esc(item.result.label)}</b></div><p class="rtext">${esc(item.result.text)}</p>`
      : '';
    const showDeltas = !pending || Object.keys(item.deltas).length;
    panel.innerHTML = `
      <div class="evview">
        ${showCheck ? `<div class="check"><span class="dice">${ico('icon_ui_dice', '🎲')}</span> 機率事件檢定</div>` : ''}
        <div class="ecard f-${frame} ${showCheck ? 'delayed' : firstView ? '' : 'still'}">
          <span class="etag">${tag}</span>
          ${ART && ART.eventArt(item) ? pic(ART.eventArt(item), 'card-art', item.icon || '❗', item.title) : `<span class="qi">${item.icon || '❗'}</span>`}
          <h2>${esc(item.title)}</h2>
          ${item.text ? `<p>${esc(item.text)}</p>` : ''}
          ${chat}
          ${item.explain.length ? `<ul class="explain">${item.explain.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
          ${item.hint && pending ? `<div class="hint">${esc(item.hint)}</div>` : ''}
          ${done}
          ${showDeltas && item.step !== 'followup' ? deltaChips(item.deltas, { empty: item.mode === 'avoided' ? '沒有損失' : '數值沒有變化' }) : ''}
          ${choices}
          ${!pending && item.lesson ? tipBox(sc && sc.motto ? '口訣：' + sc.motto : item.lesson, sc ? 'scam' : item.kind) : ''}
        </div>
        ${pending ? '' : '<button class="btn primary big" id="go">下一步 ▶</button>'}
      </div>`;
    panel.querySelectorAll('.opt.ok').forEach(
      (b) =>
        (b.onclick = () => {
          if (ui.busy) return;
          b.classList.add('flipping');
          ui.busy = true;
          setTimeout(() => {
            ui.busy = false;
            act(() => LG.events.choose(st, +b.dataset.i));
          }, 300);
        })
    );
    const go = panel.querySelector('#go');
    if (go) go.onclick = () => act(() => LG.events.next(st));
  }

  function reqList(ev) {
    return ev.items
      .filter((i) => !i.hidden)
      .map((i) => {
        const haveTxt = i.have != null ? `（你目前 ${i.money ? esc(C.fmtMoney(i.have)) : i.have}）` : '';
        return `<li class="${i.ok ? 'ok' : 'no'}">${i.ok ? '✔' : '✘'} ${esc(i.label)}${i.ok ? '' : haveTxt}</li>`;
      })
      .join('');
  }

  // 選項顯示順序打亂（同一回合固定），避免「好的選項總在第一個」變成暗示
  function mixOrder(list, key) {
    const r = LG.rngFor(st.seed, 'order-' + key + '-' + st.round + '-' + st.age);
    return r.shuffle(list.map((o, i) => ({ o, i })));
  }

  function renderCard(panel, card) {
    const opts = (card.gate ? card.options.map((o, i) => ({ o, i })) : mixOrder(card.options, 'card-' + card.id))
      .map(({ o, i }) => ({ o, i, ev: G.optionState(st, card, o) }));
    panel.innerHTML = `
      <div class="cardview">
        <div class="qcard ${card.gate ? 'gate' : ''}">
          ${cardPic(card, '❓')}
          <h2>${esc(card.title)}</h2>
          <p>${esc(card.text)}</p>
          ${card.kidCard ? kidBox() : ''}
        </div>
        <div class="opts">
          ${opts
            .map(({ o, i, ev }) => {
              const cls = ev.ok ? 'ok' : ev.near ? 'near' : 'locked';
              const reqs = o.req && o.req.length ? `<ul class="reqs">${reqList(ev)}</ul>` : '';
              return `<button class="opt ${cls}" data-i="${i}" ${ev.ok ? '' : 'aria-disabled="true"'}>
                <span class="ol">${!ev.ok ? '🔒 ' : ''}${esc(o.label)}</span>
                ${!ev.ok && ev.near ? '<span class="near-tip">再努力一點就到了！</span>' : ''}
                ${!ev.ok ? reqs : ''}
              </button>`;
            })
            .join('')}
        </div>
        <p class="note center">選了才會知道結果喔！</p>
      </div>`;
    panel.querySelectorAll('.opt.ok').forEach(
      (b) =>
        (b.onclick = () => {
          if (ui.busy) return;
          b.classList.add('flipping');
          ui.busy = true;
          setTimeout(() => {
            ui.busy = false;
            act(() => G.choose(st, +b.dataset.i));
          }, 380);
        })
    );
  }

  // 選擇卡的插圖；沒有圖就顯示原本的 emoji
  function cardPic(card, emoji, cls) {
    const name = ART && ART.cardArt(card);
    return name ? pic(name, cls || 'card-art', card.icon || emoji, card.title) : `<span class="qi">${card.icon || emoji}</span>`;
  }

  function kidBox() {
    const k = st.home && st.home.kids[st.home.focus];
    if (!k) return '';
    const bar = (v, c) => `<i class="bar"><i style="width:${Math.round(v)}%;background:${c}"></i></i>`;
    const small = st.age - k.born < 7;
    return `<div class="kidbox"><span>${pic(small ? 'npc_kid_baby_happy' : 'npc_kid_student_happy', 'kidimg', small ? '👶' : '🧒')}</span><b>${esc(k.name)}（${st.age - k.born} 歲）</b>
      <small>學力 ${Math.round(k.study)}</small>${bar(k.study, '#4A90D9')}<small>快樂 ${Math.round(k.happy)}</small>${bar(k.happy, '#FFC94D')}</div>`;
  }

  const salaryText = D.payText;

  // 「做得好需要」：數值不夠時，做這份工作會壓力大或收入變少
  function fitLine(j) {
    if (!j.fit || !j.fit.length) return '';
    const parts = j.fit.map(([s, min, kind]) => {
      const low = st.stats[s] < min;
      return `<span class="${low ? 'low' : ''}">${esc(D.statName[s])} ${min}${low ? `（你 ${Math.round(st.stats[s])}）` : ''}，不夠會${kind === 'pay' ? '收入變少' : '壓力大'}</span>`;
    });
    return `<small class="jfit">💪 做得好要：${parts.join('；')}</small>`;
  }

  function renderJobs(panel, card) {
    const list = D.jobs.map((j) => ({ j, ev: C.evaluate(st, j.req) }));
    const count = { ok: 0, near: 0, locked: 0 };
    list.forEach((x) => count[x.ev.ok ? 'ok' : x.ev.near ? 'near' : 'locked']++);
    const f = ui.jobFilter;
    const show = (x) => f === 'all' || (f === 'ok' && x.ev.ok) || (f === 'near' && x.ev.near) || (f === 'locked' && !x.ev.ok && !x.ev.near);
    const groups = D.jobCats
      .map((cat) => {
        const items = list.filter((x) => x.j.cat === cat.id && show(x));
        if (!items.length) return '';
        return `<h3>${cat.name}</h3><div class="jobs">${items
          .map(({ j, ev }) => {
            const cls = ev.ok ? 'ok' : ev.near ? 'near' : 'locked';
            const cur = st.job === j.id;
            return `<button class="job ${cls} ${cur ? 'cur' : ''}" data-id="${j.id}">
              ${pic('job_' + j.id, 'job-art', j.icon, j.name)}
              <b>${!ev.ok ? '🔒 ' : ''}${esc(j.name)}${cur ? '（現在）' : ''}</b>
              <small class="pay">月薪 ${salaryText(j)}</small>
              <small class="jd">${esc(j.desc)}</small>
              ${fitLine(j)}
              ${!ev.ok && ev.near ? '<span class="near-tip">再努力一點就到了！</span>' : ''}
              ${j.req.length ? `<ul class="reqs">${reqList(ev)}</ul>` : '<ul class="reqs"><li class="ok">✔ 不限學歷</li></ul>'}
            </button>`;
          })
          .join('')}</div>`;
      })
      .join('');
    panel.innerHTML = `
      <div class="jobview">
        <div class="qcard gate">${cardPic(card, '💼', 'card-art short')}<h2>${esc(card.title)}</h2><p>${esc(card.text)}</p></div>
        <div class="tabs">
          ${[['all', `全部 ${D.jobs.length}`], ['ok', `可以選 ${count.ok}`], ['near', `差一點 ${count.near}`], ['locked', `鎖住 ${count.locked}`]]
            .map(([k, t]) => `<button class="tab ${f === k ? 'on' : ''}" data-f="${k}">${t}</button>`)
            .join('')}
        </div>
        ${groups || '<p class="note">這個分類目前沒有工作。</p>'}
        <div class="center"><button class="btn" id="skip">${card.optional ? (st.job ? '維持現在的工作' : '先不要') : '先休息一年，之後再找'}</button></div>
      </div>`;
    panel.querySelectorAll('.tab').forEach((b) => (b.onclick = () => { ui.jobFilter = b.dataset.f; render(); }));
    panel.querySelectorAll('.job.ok').forEach((b) => (b.onclick = () => act(() => { G.chooseJob(st, b.dataset.id); ui.jobFilter = 'all'; })));
    panel.querySelector('#skip').onclick = () => act(() => G.skipJob(st));
  }

  function renderResult(panel) {
    const r = st.rd.result;
    const card = st.rd.current;
    panel.innerHTML = `
      <div class="result">
        <div class="rcard">
          ${card ? cardPic(card, '✨', 'card-art small') : '<span class="qi">✨</span>'}
          <div class="picked">你選了：<b>${esc(r.label)}</b></div>
          <p class="rtext">${esc(r.text)}</p>
          ${deltaChips(r.deltas)}
          ${r.tip ? tipBox(r.tip) : ''}
        </div>
        <button class="btn primary big" id="go">下一步 ▶</button>
      </div>`;
    panel.querySelector('#go').onclick = () => act(() => G.continueAfterResult(st));
  }

  function renderSummary(panel) {
    const rd = st.rd;
    const last = st.round >= st.schedule.length - 1 && st.deathAge;
    const notes = rd.notes.filter((n) => n.type === 'bad' && n.text.includes('累壞'));
    panel.innerHTML = `
      <div class="summary">
        <h2>${st.age} 歲這段時間的變化</h2>
        ${deltaChips(rd.deltas)}
        ${notes.map((n) => `<p class="note warn">${esc(n.text)}</p>`).join('')}
        <div class="sum-btns">
          ${st.age >= 7 ? '<button class="btn big" id="fin">💰 管理我的錢</button>' : ''}
          <button class="btn primary big" id="go">${last ? '人生旅程的終點 ▶' : '繼續長大 ▶'}</button>
        </div>
      </div>`;
    panel.querySelector('#go').onclick = () => act(() => { G.endRound(st); ui.endPage = 0; ui.finance = false; });
    const fin = panel.querySelector('#fin');
    if (fin) fin.onclick = () => { ui.finance = true; render(); };
  }

  // ───────── 管理我的錢 ─────────
  function renderFinance(panel) {
    const M = LG.money;
    const f = Math.round(st.stats.finance);
    const m = (n) => esc(C.fmtMoney(Math.round(n)));
    const inv = M.investTotal(st);
    const loan = M.loanTotal(st);
    const btn = (op, id, amt, label, dis) => `<button class="btn tiny" data-op="${op}" data-id="${id}" data-amt="${amt}" ${dis ? 'disabled' : ''}>${label}</button>`;
    const cashOk = st.money >= 10000;
    const pctTxt = (v) => (v === -1 ? '倒閉' : `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`);

    const deposit = M.canDeposit(st)
      ? `<div class="fin-card">
          <div class="fc-h"><span>🏦</span><b>銀行定存</b><small>每年利息 1.5%，幾乎不會賠</small></div>
          <div class="fc-v">${m(st.inv.deposit)}</div>
          <div class="fc-btns">
            ${btn('buy', 'deposit', 10000, '存入 1 萬', !cashOk)}
            ${btn('buy', 'deposit', 100000, '存入 10 萬', st.money < 100000)}
            ${btn('buy', 'deposit', 1000000, '存入 100 萬', st.money < 1000000)}
            ${btn('buy', 'deposit', 10000000, '存入 1000 萬', st.money < 10000000)}
            ${btn('buy', 'deposit', Math.floor(st.money / 2), '存入一半現金', st.money < 2000)}
            ${btn('sell', 'deposit', 0, '全部領出', st.inv.deposit < 1)}
          </div>
          ${st.age < 18 ? '<p class="note">未滿 18 歲，由爸媽陪你去銀行開戶。</p>' : ''}
        </div>`
      : '';

    const assets = st.age >= 18
      ? D.assets
          .map((a) => {
            const open = M.unlocked(st, a);
            const val = M.holdValue(st, a.id);
            const hist = st.market.hist[a.id].slice(-3);
            const info = [];
            if (f >= 40 && hist.length) info.push(`近年漲跌：${hist.map(pctTxt).join('、')}`);
            if (f >= 60) info.push(`<span class="risk r-${a.risk}">風險${a.risk}</span>`);
            return `<div class="fin-card ${open ? '' : 'locked'}">
              <div class="fc-h"><span>${ART && ART.assetArt(a.id) ? pic(ART.assetArt(a.id), 'logo', a.icon) : a.icon}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div>
              ${info.length ? `<div class="fc-info">${info.join('　')}</div>` : ''}
              ${open
                ? `<div class="fc-v">持有 ${m(val)}</div>
                   <div class="fc-btns">
                     ${btn('buy', a.id, 10000, '買 1 萬', !cashOk)}
                     ${btn('buy', a.id, 100000, '買 10 萬', st.money < 100000)}
                     ${btn('buy', a.id, 1000000, '買 100 萬', st.money < 1000000)}
                     ${btn('buy', a.id, 10000000, '買 1000 萬', st.money < 10000000)}
                     <button class="btn tiny allin" data-op="allin" data-id="${a.id}" ${st.money < 1000 ? 'disabled' : ''}>🔥 All in 全部買</button>
                     ${btn('sell', a.id, 0, '全部賣出', val < 1)}
                   </div>`
                : `<ul class="reqs"><li class="no">✘ 理財力 ≥ ${a.finance}（你目前 ${f}）</li></ul>`}
            </div>`;
          })
          .join('')
      : '';

    const dcaOpen = st.age >= 18 && f >= 60;
    const dca = st.age >= 18
      ? `<div class="fin-card ${dcaOpen ? '' : 'locked'}">
          <div class="fc-h"><span>🔁</span><b>定期定額買指數基金</b><small>每年自動買一點，不用猜高低</small></div>
          ${dcaOpen
            ? `<div class="fc-btns">${[0, 36000, 60000, 120000]
                .map((v) => `<button class="btn tiny ${st.inv.dca === v ? 'on' : ''}" data-op="dca" data-amt="${v}">${v ? `每年 ${v / 10000} 萬` : '不要'}</button>`)
                .join('')}</div>`
            : `<ul class="reqs"><li class="no">✘ 理財力 ≥ 60（你目前 ${f}）</li></ul>`}
        </div>`
      : '';

    const loans = st.loans.length
      ? `<h3>我的貸款</h3>${st.loans
          .map(
            (l) => `<div class="fin-card loan">
              <div class="fc-h"><span>🧾</span><b>${esc(l.name)}</b><small>年利率 ${Math.round(l.rate * 1000) / 10}%，每年還 ${m(l.pay)}</small></div>
              <div class="fc-v">還欠 ${m(l.balance)}</div>
              <div class="fc-btns">
                ${btn('prepay', l.id, 100000, '提前還 10 萬', st.money < 100000)}
                ${btn('prepay', l.id, l.balance, '全部還清', st.money < l.balance)}
              </div>
            </div>`
          )
          .join('')}`
      : '';

    const warn = M.concentrationWarning(st);
    panel.innerHTML = `
      <div class="finance">
        <h2>💰 管理我的錢</h2>
        <div class="fin-top">
          <div><small>現金</small><b class="${st.money < 0 ? 'down' : ''}">${m(st.money)}</b></div>
          <div><small>定存與投資${st.inv.house ? '・房子' : ''}</small><b>${m(inv + (st.inv.house || 0))}</b></div>
          <div><small>貸款</small><b class="${loan ? 'down' : ''}">${m(loan)}</b></div>
          <div><small>總資產</small><b>${m(M.netWorth(st))}</b></div>
        </div>
        <p class="note">現金放著不會變多。定存很安全但利息少；基金和股票可能賺也可能賠。${f < 40 ? '理財力越高，能看到越多資訊。' : ''}</p>
        ${warn ? `<div class="hint">💡 ${esc(warn)}</div>` : ''}
        ${deposit}
        ${st.age >= 18 ? `<h3>投資（公司都是虛構的）</h3>${dca}<div class="fin-grid">${assets}</div>` : ''}
        ${loans}
        <div class="center"><button class="btn primary big" id="done">完成 ▶</button></div>
      </div>`;
    panel.querySelectorAll('[data-op]').forEach(
      (b) =>
        (b.onclick = () => {
          const { op, id } = b.dataset;
          if (op === 'allin') {
            // 全部現金買同一個標的：先提醒風險，確定才買
            const a = D.assetById[id];
            const cash = Math.floor(st.money);
            if (!window.confirm(`要把全部現金 ${C.fmtMoney(cash)} 都買進「${a.name}」嗎？\n\n💡 雞蛋不要放同一個籃子：如果它大跌，你的錢會一起變少。`)) return;
            act(() => { M.buy(st, id, cash); });
            return;
          }
          act(() => {
            const { amt } = b.dataset;
            if (op === 'buy') M.buy(st, id, +amt);
            if (op === 'sell') M.sell(st, id);
            if (op === 'dca') M.setDca(st, +amt);
            if (op === 'prepay') M.prepay(st, id, +amt);
          });
        })
    );
    panel.querySelector('#done').onclick = () => { ui.finance = false; render(); };
  }

  // ───────── 人生回顧 ─────────
  function renderEnding(root) {
    document.body.style.setProperty('--ch', '#F08A5D');
    setScene('ending_bg');
    const e = st.ending;
    const pages = ['人生旅程', '人生時間軸', '人生地圖', '人生數據', '人生稱號', '如果重來', '小測驗'];
    const p = ui.endPage;
    let body = '';
    if (p === 0) {
      body = `<div class="end-hero">
        ${pic('ending_' + e.type.id, 'end-art', '', e.type.name) || `<div class="big-icon">${e.type.icon}</div>`}        <p class="end-line">${esc(st.name)}在 ${e.deathAge} 歲這年，帶著滿滿的回憶走完了人生旅程。</p>
        <h2>結局：${esc(e.type.name)}</h2>
        <p>${esc(e.type.text)}</p>
        ${e.near ? `<p class="note">差一點就是另一種人生：${e.near.icon} ${esc(e.near.name)}</p>` : ''}
        <p class="note">你一共做了 ${st.choices} 個選擇。</p>
      </div>
      ${lifeCard(e)}`;
    } else if (p === 1) {
      body = D.chapters
        .map((ch) => {
          const stages = D.stages.filter((s) => s.ch === ch.id).map((s) => s.id);
          const items = st.log.filter((l) => stages.includes(l.stage));
          if (!items.length) return '';
          return `<div class="tl-ch" style="border-color:${ch.color}"><h3 style="background:${ch.color}">${ch.name}</h3>
            <ul>${items.map((l) => `<li class="${l.gate ? 'major' : ''}"><span class="tl-age">${l.age} 歲</span>${l.icon || ''} ${esc(l.title)}：<b>${esc(l.choice)}</b></li>`).join('')}</ul></div>`;
        })
        .join('');
    } else if (p === 2) {
      body = lifeMap();
    } else if (p === 3) {
      const a = e.avg;
      body = `<div class="data-grid">
        <div><small>壽命</small><b>${e.deathAge} 歲</b></div>
        <div><small>最高學歷</small><b>${esc(e.edu)}</b></div>
        <div><small>做過的工作</small><b>${e.jobs.length ? esc(e.jobs.join('、')) : '—'}</b></div>
        <div><small>最高總資產</small><b>${esc(C.fmtMoney(st.maxMoney))}</b></div>
        <div><small>最後的總資產</small><b>${esc(C.fmtMoney(e.worth))}</b></div>
        <div><small>一生付的利息</small><b>${esc(C.fmtMoney(Math.round(st.spent.interest)))}</b></div>
        <div><small>家庭</small><b>${st.home.partner === 'married' ? '結婚' : '單身'}${st.home.kids.length ? `・${st.home.kids.length} 個孩子` : ''}${st.home.petPast.length || st.home.pet ? '・養過寵物' : ''}</b></div>
        ${st.home.kids.map((k) => `<div><small>孩子 ${esc(k.name)}</small><b>${k.edu ? esc(k.edu) + '畢業' : '還在長大'}・快樂 ${Math.round(k.happy)}</b></div>`).join('')}
        <div><small>做過的選擇</small><b>${st.choices} 個</b></div>
        <div><small>遇到詐騙</small><b>${st.ev.scamSeen} 次</b></div>
        <div><small>識破詐騙</small><b>${st.ev.scamSpotted} 次</b></div>
        <div><small>被騙</small><b>${st.ev.scammed} 次</b></div>
        <div><small>生病或受傷</small><b>${st.ev.sick} 次</b></div>
        <div><small>平均學力</small><b>${Math.round(a.study)}</b></div>
        <div><small>平均健康</small><b>${Math.round(a.health)}</b></div>
        <div><small>平均人緣</small><b>${Math.round(a.social)}</b></div>
        <div><small>平均快樂</small><b>${Math.round(a.happy)}</b></div>
      </div>`;
    } else if (p === 4) {
      body = e.titles.length
        ? `<div class="badges">${e.titles.map((t) => `<div class="badge"><span>${pic(BADGE[t.name], 'badge-art', t.icon, t.name)}</span><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></div>`).join('')}</div>`
        : `<p class="note center">這次沒有拿到稱號。換個方式再玩一次，看看能收集到哪些稱號！</p>`;
    } else if (p === 5) {
      body = `<ul class="redo">${e.redo.map((r) => `<li>🔄 ${esc(r)}</li>`).join('')}</ul>
        <p class="note center">鎖住的路不是失敗，而是告訴我們：多一點準備，就多一條路。</p>`;
    } else {
      body = quizBody();
    }
    root.innerHTML = `
      <div class="ending">
        <div class="end-tabs">${pages.map((t, i) => `<button class="tab ${i === p ? 'on' : ''}" data-p="${i}">${t}</button>`).join('')}</div>
        <div class="end-body">${body}</div>
        <div class="end-nav">
          ${p > 0 ? '<button class="btn" id="prev">◀ 上一頁</button>' : ''}
          ${p < pages.length - 1 ? '<button class="btn primary" id="next">下一頁 ▶</button>' : '<button class="btn primary" id="again">再玩一次</button>'}
        </div>
        <div class="end-nav"><button class="btn" id="dlResult">📥 下載結果</button></div>
        <div class="summary-card">代碼 <b class="code">${esc(G.codeOf(st))}</b>${st.quick ? '・⚡快速模式' : ''}：同一個代碼的同學運氣都一樣，比比看大家的人生有什麼不同！</div>
      </div>`;
    root.querySelectorAll('.end-tabs .tab').forEach((b) => (b.onclick = () => { ui.endPage = +b.dataset.p; render(); }));
    const prev = root.querySelector('#prev');
    if (prev) prev.onclick = () => { ui.endPage--; render(); };
    const next = root.querySelector('#next');
    if (next) next.onclick = () => { ui.endPage++; render(); };
    const dl = root.querySelector('#dlResult');
    dl.onclick = () => downloadResult(dl);
    const again = root.querySelector('#again');
    if (again) again.onclick = () => { G.clearSave(); st = null; ui.screen = 'start'; render(); };
    root.querySelectorAll('.qz-opt').forEach((b) => (b.onclick = () => {
      const qz = st.quiz;
      const i = +b.dataset.q;
      if (qz.ans[i] != null) return;
      qz.ans[i] = +b.dataset.o;
      if (LG.sound) LG.sound.sfx(qz.items[i].opts[qz.ans[i]].ok ? 'up' : 'down');
      render();
    }));
  }

  // ───────── 結尾小測驗：從這局遇到的事件挑 3 題 ─────────
  function makeQuiz() {
    const Q = D.quiz || {};
    const r = LG.rngFor(st.seed, 'quiz-' + st.name);
    const seen = Object.keys(st.seen || {}).filter((id) => Q[id]);
    const scams = r.shuffle(seen.filter((id) => id.startsWith('scam_')));
    const others = r.shuffle(seen.filter((id) => !id.startsWith('scam_')));
    let ids = scams.slice(0, 2);
    others.forEach((id) => { if (ids.length < 3) ids.push(id); });
    scams.slice(2).forEach((id) => { if (ids.length < 3) ids.push(id); });
    (D.quizGeneral || []).forEach((id) => { if (ids.length < 3 && Q[id] && !ids.includes(id)) ids.push(id); });
    const items = ids.map((id) => {
      const q = Q[id];
      const opts = r.shuffle([{ t: q.a, ok: true }, { t: q.b, ok: false }, { t: q.c, ok: false }]);
      return { id, q: q.q, why: q.why, opts, met: seen.includes(id) };
    });
    return { items, ans: [] };
  }
  function quizBody() {
    if (!st.quiz) st.quiz = makeQuiz();
    const qz = st.quiz;
    const done = qz.items.every((_, i) => qz.ans[i] != null);
    const score = qz.items.filter((it, i) => qz.ans[i] != null && it.opts[qz.ans[i]].ok).length;
    const qs = qz.items.map((it, i) => {
      const a = qz.ans[i];
      const opts = it.opts.map((o, j) => {
        let cls = '';
        if (a != null) cls = o.ok ? 'right' : j === a ? 'wrong' : 'dim';
        return `<button class="qz-opt ${cls}" data-q="${i}" data-o="${j}" ${a != null ? 'disabled' : ''}>${'ABC'[j]}. ${esc(o.t)}</button>`;
      }).join('');
      const fb = a == null ? '' : `<div class="qz-why ${it.opts[a].ok ? 'ok' : 'no'}">${it.opts[a].ok ? '⭕ 答對了！' : '❌ 再想想：'}${esc(it.why)}</div>`;
      return `<div class="qz-q"><div class="qz-head"><b>第 ${i + 1} 題</b>${it.met ? '<span class="qz-tag">這一生遇過</span>' : ''}</div>
        <p>${esc(it.q)}</p><div class="qz-opts">${opts}</div>${fb}</div>`;
    }).join('');
    return `<div class="quiz">
      <p class="note center">從你這一生遇到的事情出題，看看你學到了什麼！</p>
      ${qs}
      ${done ? `<div class="qz-score">答對 <b>${score} / ${qz.items.length}</b> 題 ${score === qz.items.length ? '🎉 全對，太厲害了！' : score ? '👍 很不錯，再複習一下說明吧！' : '💪 沒關係，看完說明就學會了！'}</div>` : ''}
    </div>`;
  }

  // 人生摘要卡：全班同一局時，可以拿來互相比較
  function lifeRows(e) {
    const rows = [
      ['結局', `${e.type.icon} ${e.type.name}`],
      ['壽命', `${e.deathAge} 歲`],
      ['最高學歷', e.edu],
      ['最後的工作', e.job],
      ['最後的總資產', C.fmtMoney(e.worth)],
      ['稱號', e.titles.length ? e.titles.map((t) => t.icon).join('') + ` ${e.titles.length} 個` : '—'],
      ['識破詐騙', `${st.ev.scamSpotted} / ${st.ev.scamSeen} 次`],
      ['家庭', `${st.home.partner === 'married' ? '結婚' : '單身'}${st.home.kids.length ? `・${st.home.kids.length} 個孩子` : ''}`],
    ];
    if (st.quiz && st.quiz.items.every((_, i) => st.quiz.ans[i] != null)) rows.push(['小測驗', `答對 ${st.quiz.items.filter((it, i) => it.opts[st.quiz.ans[i]].ok).length} / ${st.quiz.items.length} 題`]);
    return rows;
  }
  function startText() {
    const reg = D.regions.find((r) => r.id === st.region);
    const fam = D.families.find((f) => f.id === st.family);
    const tal = D.talents.find((t) => t.id === st.talent);
    return `${reg.icon}${reg.name}・${fam.icon}${fam.name}・${tal.icon}${tal.name}`;
  }
  function lifeCard(e) {
    const rows = lifeRows(e);
    return `<div class="life-card">
      <div class="lc-head"><b>${esc(st.name)} 的人生摘要卡</b><span>代碼 <b class="code">${esc(G.codeOf(st))}</b>${st.quick ? '・⚡快速' : ''}</span></div>
      <div class="lc-start">起點：${startText()}</div>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    </div>`;
  }

  // ───────── 下載結果：把這一局存成一張圖片 ─────────
  async function downloadResult(btn) {
    const e = st.ending;
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = '圖片製作中…';
    try {
      const url = await LG.result.make({
        name: st.name, icon: e.type.icon, ending: e.type.name, text: e.type.text, start: startText(),
        art: ART && ART.src('ending_' + e.type.id),
        rows: lifeRows(e).filter(([k]) => k !== '結局' && k !== '稱號').concat([['做過的選擇', `${st.choices} 個`]]),
        titles: e.titles.map((t) => `${t.icon} ${t.name}`),
        redo: e.redo.slice(0, 3),
        code: G.codeOf(st), quick: st.quick,
        url: /^https?:$/.test(location.protocol) ? location.host + location.pathname.replace(/index\.html$/, '') : '',
      });
      const blob = LG.result.toBlob(url);
      const name = `人生選擇題_${st.name}_${e.type.name}.jpg`.replace(/[\\/:*?"<>|\s]/g, '');
      LG.result.save(blob, name);
      showResult(url, blob, name, btn);
    } catch (err) {
      console.error(err);
      alert('圖片沒有做成功，請再按一次。也可以直接截圖保存。');
    }
    btn.disabled = false;
    btn.innerHTML = old;
  }
  // 預覽視窗：有些手機 App 內建的瀏覽器不能直接下載，可以長按圖片儲存
  function showResult(url, blob, name, btn) {
    let file = null;
    try {
      const f = new File([blob], name, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) file = f;
    } catch (err) { /* 不支援分享時就不顯示按鈕 */ }
    const box = document.createElement('div');
    box.className = 'dl-mask';
    box.innerHTML = `<div class="dl-box" role="dialog" aria-modal="true" aria-label="下載結果">
      <p><b>圖片做好了！</b>已經開始下載。如果沒有看到檔案，可以長按（或按右鍵）下面的圖片來儲存。</p>
      <div class="dl-view"><img src="${url}" alt="${esc(st.name)}的人生結果圖片"></div>
      <div class="dl-btns"><button class="btn" id="dlAgain">再下載一次</button>${file ? '<button class="btn" id="dlShare">分享圖片</button>' : ''}<button class="btn primary" id="dlClose">關閉</button></div>
    </div>`;
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', onKey); box.remove(); if (btn.isConnected) btn.focus(); };
    document.addEventListener('keydown', onKey);
    box.onclick = (ev) => { if (ev.target === box) close(); };
    document.body.appendChild(box);
    box.querySelector('#dlAgain').onclick = () => LG.result.save(blob, name);
    if (file) box.querySelector('#dlShare').onclick = () => navigator.share({ files: [file] }).catch(() => {});
    box.querySelector('#dlClose').onclick = close;
    box.querySelector('#dlClose').focus();
  }

  // ───────── 人生地圖：升學樹＋職業樹 ─────────
  function lifeMap() {
    const rec = st.map || {};
    const legend = `<div class="map-legend"><span class="mn walk">走過的路</span><span class="mn open">當時可以選</span><span class="mn lock">當時還差一點</span><span class="mn far">沒走到這裡</span></div>`;
    const cols = D.eduMap
      .map((col) => {
        const groups = col.groups
          .map((g) => {
            const r = rec[g.key];
            const nodes = g.nodes
              .map((n) => {
                let cls = 'far';
                let need = n.need;
                if (r) {
                  const o = r.opts.find((x) => x.label === n.label);
                  if (r.pick === n.label) { cls = 'walk'; need = ''; }
                  else if (o && o.ok) { cls = 'open'; need = ''; }
                  else if (o) { cls = 'lock'; need = '還差：' + o.need.join('、'); }
                }
                return `<div class="mn ${cls}"><b>${cls === 'walk' ? '✔ ' : cls === 'lock' ? '🔒 ' : ''}${esc(n.name)}</b>${need ? `<small>${esc(need)}</small>` : ''}</div>`;
              })
              .join('');
            return `<div class="mg ${r ? 'seen' : ''}">${g.note ? `<div class="mg-note">${esc(g.note)}${r ? `（${r.age} 歲）` : ''}</div>` : ''}${nodes}</div>`;
          })
          .join('');
        return `<div class="mcol"><h4>${esc(col.title)}<small>${col.age} 歲</small></h4>${groups}</div>`;
      })
      .join('<div class="marrow">▶</div>');

    // 職業：用第一次找工作時的狀態，算出每種工作當時還差什麼
    const snap = st.jobSnap ? Object.assign({}, st, st.jobSnap) : st;
    const had = new Set(st.jobsHad);
    let openN = 0;
    const jobs = D.jobCats
      .map((cat) => {
        const tiles = D.jobs
          .filter((j) => j.cat === cat.id)
          .map((j) => {
            if (had.has(j.id)) return `<div class="mj walk"><span>${j.icon}</span><b>${esc(j.name)}</b><small>你做過</small></div>`;
            const ev = C.evaluate(snap, j.req);
            if (ev.ok) { openN++; return `<div class="mj open"><span>${j.icon}</span><b>${esc(j.name)}</b></div>`; }
            const miss = ev.items.filter((i) => !i.ok).map((i) => i.label + (i.have != null && i.numeric ? `（你 ${Math.abs(i.have) >= 10000 ? C.fmtMoney(i.have) : i.have}）` : ''));
            return `<div class="mj lock"><span>${j.icon}</span><b>${esc(j.name)}</b><small>還差：${esc(miss.join('、'))}</small></div>`;
          })
          .join('');
        return `<div class="mcat"><h5>${esc(cat.name)}</h5><div class="mjobs">${tiles}</div></div>`;
      })
      .join('');
    return `${legend}
      <h3 class="map-h">🎒 升學的路</h3>
      <p class="note map-swipe">👉 左右滑動，看完整的路</p>
      <div class="edu-map">${cols}</div>
      <h3 class="map-h">💼 工作的路</h3>
      <p class="note">${st.jobSnap ? `你第一次找工作時（${st.jobSnap.age} 歲），${D.jobs.length} 種工作裡有 ${openN + st.jobsHad.filter((id) => C.evaluate(snap, D.jobById[id].req).ok).length} 種可以選。灰色的工作寫著當時還差什麼。` : '你這一生沒有找過工作。灰色的工作寫著需要什麼。'}</p>
      <div class="job-map">${jobs}</div>
      <p class="note center">鎖住的路不是失敗，而是告訴我們：多一點準備，就多一條路。</p>`;
  }

  LG.ui = { render, getState: () => st };
})(window.LG = window.LG || {});
