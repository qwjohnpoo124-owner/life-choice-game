// 音效、背景音樂與朗讀（企劃書「音效與背景音樂」「朗讀」）
// 全部用 Web Audio 即時合成，不需要音檔、沒有版權問題；朗讀用瀏覽器內建語音（Edge 有微軟線上語音）。
(function (LG) {
  const KEY = 'lg_sound';
  const cfg = Object.assign({ music: true, sfx: true, speak: false, musicVol: 0.5, sfxVol: 0.7, muted: false }, load());
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* 忽略 */ } }

  let ctx = null;
  let musicGain = null;
  let sfxGain = null;
  function audio() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(ctx.destination);
    sfxGain.connect(ctx.destination);
    applyVol();
    return ctx;
  }
  function applyVol() {
    if (!ctx) return;
    musicGain.gain.value = cfg.muted || !cfg.music ? 0 : cfg.musicVol * 0.4;
    sfxGain.gain.value = cfg.muted || !cfg.sfx ? 0 : cfg.sfxVol * 0.5;
  }
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // 一個音：type 波形、t 開始時間、len 長度（秒）、vol 音量
  function tone(out, midi, t, len, type, vol, slideTo) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(hz(midi), t);
    if (slideTo != null) o.frequency.exponentialRampToValueAtTime(hz(slideTo), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  function noise(out, t, len, vol, from, to) {
    const n = Math.floor(ctx.sampleRate * len);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t);
  }

  // ───────── 音效 ─────────
  const SFX = {
    click: (t) => tone(sfxGain, 84, t, 0.06, 'triangle', 0.25),
    flip: (t) => { noise(sfxGain, t, 0.14, 0.5, 600, 3500); tone(sfxGain, 79, t + 0.06, 0.08, 'sine', 0.15); },
    confirm: (t) => { tone(sfxGain, 76, t, 0.08, 'triangle', 0.35); tone(sfxGain, 83, t + 0.07, 0.14, 'triangle', 0.35); },
    up: (t) => [72, 76, 79, 84].forEach((m, i) => tone(sfxGain, m, t + i * 0.06, 0.16, 'sine', 0.35)),
    down: (t) => [67, 64, 60].forEach((m, i) => tone(sfxGain, m, t + i * 0.09, 0.2, 'triangle', 0.3)),
    coin: (t) => { tone(sfxGain, 83, t, 0.07, 'square', 0.12); tone(sfxGain, 88, t + 0.07, 0.3, 'square', 0.12); },
    birthday: (t) => [67, 67, 69, 67, 72, 71].forEach((m, i) => tone(sfxGain, m, t + i * 0.11, 0.18, 'triangle', 0.3)),
    unlock: (t) => { tone(sfxGain, 60, t, 0.25, 'sine', 0.25, 84); tone(sfxGain, 88, t + 0.24, 0.35, 'sine', 0.3); },
    good: (t) => [84, 88, 91, 96].forEach((m, i) => tone(sfxGain, m, t + i * 0.05, 0.25, 'sine', 0.22)),
    bad: (t) => { tone(sfxGain, 64, t, 0.22, 'triangle', 0.35); tone(sfxGain, 59, t + 0.2, 0.35, 'triangle', 0.35); },
    scam: (t) => [0, 1].forEach((i) => { tone(sfxGain, 81, t + i * 0.26, 0.11, 'square', 0.14); tone(sfxGain, 76, t + i * 0.26 + 0.12, 0.11, 'square', 0.14); }),
    society: (t) => { tone(sfxGain, 55, t, 0.5, 'sine', 0.35); tone(sfxGain, 62, t + 0.02, 0.5, 'sine', 0.2); },
    title: (t) => [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tone(sfxGain, m, t + i * 0.07, i === 6 ? 0.6 : 0.15, 'triangle', 0.3)),
  };
  function sfx(name) {
    if (cfg.muted || !cfg.sfx || !SFX[name]) return;
    if (!audio()) return;
    if (ctx.state === 'suspended') ctx.resume();
    SFX[name](ctx.currentTime + 0.01);
  }

  // ───────── 背景音樂：和弦琶音＋低音＋旋律，每章一首 ─────────
  // prog：每小節的和弦（相對主音的半音、m 小調）；mel：每小節 8 個八分音符（相對主音的半音，null 休止，'-' 延長）
  const TRACKS = {
    ch1: { key: 60, bpm: 108, prog: [[0], [7], [9, 'm'], [5]],
      mel: [[12, '-', 16, 14, 12, '-', 9, '-'], [11, '-', 14, '-', 19, '-', 14, null], [12, '-', 16, '-', 21, 19, 16, '-'], [17, 16, 14, 12, 14, '-', null, null]] },
    ch2: { key: 65, bpm: 100, prog: [[0], [9, 'm'], [5], [7]],
      mel: [[7, '-', 9, 12, '-', 9, 7, '-'], [9, '-', 12, '-', 16, '-', 14, 12], [9, '-', 5, 7, 9, '-', 12, '-'], [14, '-', 11, '-', 7, '-', null, null]] },
    ch3: { key: 55, bpm: 116, prog: [[9, 'm'], [5], [0], [7]],
      mel: [[21, 19, 16, '-', 16, 19, 21, '-'], [17, '-', 21, 24, '-', 21, 17, '-'], [19, 16, 12, '-', 16, '-', 19, 21], [19, '-', 14, '-', 11, '-', 14, null]] },
    ch4: { key: 62, bpm: 84, prog: [[0], [5], [0], [7]],
      mel: [[12, '-', '-', 14, 16, '-', '-', null], [17, '-', 16, '-', 14, '-', '-', null], [16, '-', 12, '-', 9, '-', 12, '-'], [11, '-', '-', '-', 7, '-', null, null]] },
    ending: { key: 60, bpm: 72, prog: [[5], [7], [4, 'm'], [9, 'm'], [5], [7], [0], [0]],
      mel: [[17, '-', 16, '-', 12, '-', '-', null], [14, '-', 12, '-', 11, '-', '-', null], [16, '-', 19, '-', 23, '-', 19, '-'], [21, '-', '-', '-', null, null, null, null],
        [17, '-', 21, '-', 24, '-', 21, '-'], [23, '-', 21, '-', 19, '-', 17, '-'], [16, '-', '-', 14, 12, '-', '-', '-'], ['-', '-', '-', '-', null, null, null, null]] },
  };
  let cur = null;
  let step = 0;
  let nextT = 0;
  let timer = null;
  function chordNotes(root, minor) { return [root, root + (minor ? 3 : 4), root + 7]; }
  function schedule() {
    const tr = TRACKS[cur];
    if (!tr || !ctx) return;
    const e = 60 / tr.bpm / 2; // 八分音符長度
    while (nextT < ctx.currentTime + 0.25) {
      const bars = tr.prog.length;
      const bar = Math.floor(step / 8) % bars;
      const i = step % 8;
      const [r, q] = tr.prog[bar];
      const cn = chordNotes(tr.key + r, q === 'm');
      // 琶音
      tone(musicGain, cn[[0, 1, 2, 1, 0, 1, 2, 1][i]] + 12, nextT, e * 0.9, 'triangle', 0.12);
      // 低音：第 1、5 拍
      if (i === 0 || i === 4) tone(musicGain, tr.key + r - 12 - (r > 6 ? 12 : 0), nextT, e * 3.5, 'sine', 0.3);
      // 旋律
      const mel = tr.mel[bar % tr.mel.length];
      const m = mel[i];
      if (typeof m === 'number') {
        let len = 1;
        while (i + len < 8 && mel[i + len] === '-') len++;
        tone(musicGain, tr.key + m, nextT, e * len * 0.95, 'sine', 0.22);
      }
      nextT += e;
      step++;
    }
  }
  function music(name) {
    if (name === cur) return;
    cur = name;
    if (!ctx) return; // 還沒有使用者互動，等 unlock 時再開始
    startLoop();
  }
  function startLoop() {
    if (timer) clearInterval(timer);
    timer = null;
    if (!cur || !TRACKS[cur]) return;
    step = 0;
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 60);
  }
  // 瀏覽器規定要使用者點過畫面才能出聲。
  // 手機要在「手指放開」（touchend / click）時才算數，所以每種都聽，直到真的出聲為止。
  const UNLOCK_EV = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  function unlock() {
    if (!audio()) return;
    if (ctx.state !== 'running') ctx.resume().then(onRunning, () => {});
    else onRunning();
    if (cur && !timer) startLoop();
  }
  function onRunning() {
    if (!ctx || ctx.state !== 'running') return;
    UNLOCK_EV.forEach((ev) => document.removeEventListener(ev, unlock, true));
    const g = document.getElementById('tapStart');
    if (g) g.remove();
  }
  UNLOCK_EV.forEach((ev) => document.addEventListener(ev, unlock, true));

  // 一打開就試著出聲；瀏覽器不准的話，蓋一層「點一下開始」，點了就有音樂
  function boot() {
    if (!audio()) return;
    if (cur && !timer) startLoop();
    if (ctx.state === 'running') return;
    ctx.resume().then(onRunning, () => {});
    setTimeout(() => {
      if (!ctx || ctx.state === 'running' || document.getElementById('tapStart')) return;
      const g = document.createElement('div');
      g.id = 'tapStart';
      g.innerHTML = '<div class="tap-card"><div class="tap-title">人生選擇題</div><div class="tap-hand">👆</div><div class="tap-text">點一下畫面開始</div><div class="tap-sub">（會播放背景音樂，右下角可以調整或關掉）</div></div>';
      g.addEventListener('click', () => { unlock(); g.remove(); sfx('title'); });
      document.body.appendChild(g);
    }, 150);
  }

  // ───────── 朗讀 ─────────
  let voice = null;
  function pickVoice() {
    if (!window.speechSynthesis) return null;
    const vs = speechSynthesis.getVoices();
    voice = vs.find((v) => /HsiaoChen/i.test(v.name)) || vs.find((v) => v.lang === 'zh-TW') || vs.find((v) => /^zh/i.test(v.lang)) || null;
    return voice;
  }
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = pickVoice;
  function speak(text, force) {
    if (!window.speechSynthesis || (!force && (!cfg.speak || cfg.muted)) || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/[💡⭕❌🔄▶◀]/g, ''));
    u.lang = 'zh-TW';
    u.rate = 0.95;
    if (voice || pickVoice()) u.voice = voice;
    speechSynthesis.speak(u);
  }
  const canSpeak = () => !!window.speechSynthesis;

  // ───────── 設定面板（右下角） ─────────
  function icon(name, fb) {
    const p = LG.data && LG.data.art && LG.data.art[name];
    return p ? `<img src="${p}" alt="" onerror="this.replaceWith(document.createTextNode('${fb}'))">` : fb;
  }
  function panel() {
    let box = document.getElementById('sndBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'sndBox';
      document.body.appendChild(box);
    }
    const open = box.classList.contains('open');
    box.innerHTML = `
      <button class="snd-btn" id="sndToggle" title="聲音設定">${cfg.muted ? icon('icon_ui_mute', '🔇') : icon('icon_ui_speaker', '🔊')}</button>
      <div class="snd-panel">
        <b>聲音設定</b>
        <label><input type="checkbox" id="sMusic" ${cfg.music ? 'checked' : ''}> ${icon('icon_ui_music', '🎵')} 背景音樂</label>
        <input type="range" id="sMusicVol" min="0" max="1" step="0.05" value="${cfg.musicVol}">
        <label><input type="checkbox" id="sSfx" ${cfg.sfx ? 'checked' : ''}> 🔔 音效</label>
        <input type="range" id="sSfxVol" min="0" max="1" step="0.05" value="${cfg.sfxVol}">
        ${canSpeak() ? `<label><input type="checkbox" id="sSpeak" ${cfg.speak ? 'checked' : ''}> 🗣️ 自動朗讀</label>` : ''}
        <button class="btn small" id="sMute">${cfg.muted ? '🔊 取消靜音' : '🔇 一鍵靜音'}</button>
      </div>`;
    box.classList.toggle('open', open);
    const $ = (id) => box.querySelector('#' + id);
    $('sndToggle').onclick = () => box.classList.toggle('open');
    const upd = () => { save(); applyVol(); panel(); };
    $('sMusic').onchange = (e) => { cfg.music = e.target.checked; upd(); };
    $('sSfx').onchange = (e) => { cfg.sfx = e.target.checked; upd(); };
    $('sMusicVol').oninput = (e) => { cfg.musicVol = +e.target.value; save(); applyVol(); };
    $('sSfxVol').oninput = (e) => { cfg.sfxVol = +e.target.value; save(); applyVol(); };
    $('sSfxVol').onchange = () => sfx('coin');
    if ($('sSpeak')) $('sSpeak').onchange = (e) => { cfg.speak = e.target.checked; if (!cfg.speak && window.speechSynthesis) speechSynthesis.cancel(); upd(); };
    $('sMute').onclick = () => { cfg.muted = !cfg.muted; if (cfg.muted && window.speechSynthesis) speechSynthesis.cancel(); upd(); };
  }
  function init() { panel(); boot(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  LG.sound = { sfx, music, speak, canSpeak, cfg, state: () => (ctx ? ctx.state : 'none'), playing: () => cur && !!timer };
})(window.LG = window.LG || {});
