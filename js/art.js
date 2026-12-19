// 美術圖：依名稱找圖，沒有圖就退回原本的 emoji（所以少了 img 資料夾也能玩）
(function (LG) {
  const D = LG.data;
  const A = () => D.art || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 從幾個候選名稱裡挑第一個有圖的
  function pick(names) {
    const a = A();
    return [].concat(names).find((n) => n && a[n]) || null;
  }

  function src(name) {
    const n = pick(name);
    return n ? A()[n] : null;
  }

  // 圖片 HTML；載入失敗時換成 emoji
  function img(names, cls, emoji, alt) {
    const s = src(names);
    if (!s) return emoji ? `<span class="${esc(cls || '')} emo">${emoji}</span>` : '';
    const fb = emoji ? ` onerror="this.outerHTML='<span class=&quot;${esc(cls || '')} emo&quot;>${esc(emoji)}</span>'"` : ' onerror="this.remove()"';
    return `<img class="${esc(cls || '')}" src="${s}" alt="${esc(alt || '')}" loading="lazy" decoding="async" draggable="false"${fb}>`;
  }

  // 小圖示（行內大小）：屬性、行動、介面
  function icon(name, emoji, cls) {
    return img(name, 'ico ' + (cls || ''), emoji);
  }

  // ── 各種東西對應到哪張圖 ──
  const AGE_GROUPS = [[2, 'baby'], [6, 'toddler'], [12, 'child'], [18, 'teen'], [55, 'adult'], [999, 'senior']];
  function ageGroup(age) {
    return AGE_GROUPS.find(([max]) => age <= max)[1];
  }
  function character(gender, age, mood) {
    return `char_main_${gender === 'f' ? 'f' : 'm'}_${ageGroup(age)}_${mood || 'neutral'}`;
  }

  function cardArt(card) {
    if (!card) return null;
    const id = String(card.id || '');
    return pick([card.art, 'choice_' + id, 'gate_' + id.replace(/^g_/, ''), card.mapKey && 'gate_' + card.mapKey, card.type === 'jobs' && 'gate_job']);
  }

  function eventArt(item) {
    if (!item) return null;
    if (item.mode === 'avoided' && !item.scam && item.kind !== 'scam') return pick(['event_avoided', 'event_' + item.eid]);
    const id = String(item.eid || '');
    return pick([id, 'event_' + id, 'society_' + id.replace(/^soc_/, '')]);
  }

  const ASSET_LOGO = { fund: 'logo_index_fund' };
  function assetArt(id) {
    return pick([ASSET_LOGO[id], 'logo_' + id]);
  }

  function petArt(pet, age) {
    const kind = pet.icon === '🐱' ? 'cat' : 'dog';
    const yrs = age - (pet.since || age);
    return pick(`pet_${kind}_${yrs < 2 ? (kind === 'cat' ? 'kitten' : 'puppy') : yrs >= 10 ? 'senior' : 'adult'}`);
  }

  // 每個人生階段的背景（工作後依職業類別換場景）
  const STAGE_BG = {
    s0: 'bg_kindergarten', s1: 'bg_elem_classroom', s2: 'bg_elem_classroom', s3: 'bg_school_playground',
    s4: 'bg_jh_classroom', s5: 'bg_hs_campus', s6: 'bg_university', s9: 'bg_sanheyuan', s10: 'bg_rice_field',
  };
  const JOB_BG = {
    clerk: 'bg_convenience_store', drinkshop: 'bg_night_market', nightmarket: 'bg_night_market', eatery: 'bg_night_market',
    fisher: 'bg_fishing_harbor', farmer: 'bg_rice_field', factory: 'bg_factory_line', cnc: 'bg_voc_workshop',
    mechanic: 'bg_voc_workshop', semi_proc: 'bg_factory_line', semi_equip: 'bg_factory_line', logistics: 'bg_factory_line',
  };
  const CAT_BG = { service: 'bg_mrt_station', tech: 'bg_voc_workshop', farm: 'bg_rice_field', medical: 'bg_hospital', edu: 'bg_elem_classroom', biz: 'bg_office', free: 'bg_apartment_living' };
  function sceneArt(st, stage, job) {
    if (st.status === 'retired') return pick(STAGE_BG[stage.id] || 'bg_sanheyuan');
    if (job) return pick([JOB_BG[job.id], CAT_BG[job.cat], 'bg_office']);
    if (stage.id === 's5' && (st.track === '高職' || st.track === '五專')) return pick('bg_voc_workshop');
    if (stage.id === 's7' || stage.id === 's8') return pick(st.age < 30 ? 'bg_rental_studio' : 'bg_apartment_living');
    return pick(STAGE_BG[stage.id]);
  }

  LG.art = { pick, src, img, icon, character, cardArt, eventArt, assetArt, petArt, sceneArt, ageGroup };
})(window.LG = window.LG || {});
