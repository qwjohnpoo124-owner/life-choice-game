// 結局的「下載結果」：把這一局的人生畫成一張圖片（全部在自己的裝置上完成，不會上傳任何資料）
(function (LG) {
  const W = 1080;
  const PAD = 48;
  const INK = '#3B2F2F';
  const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
  const NO_HEAD = '，。、！？：；）」』…';

  function loadImg(src) {
    return new Promise((ok) => {
      if (!src) return ok(null);
      const im = new Image();
      const t = setTimeout(() => ok(null), 8000);
      im.onload = () => { clearTimeout(t); ok(im); };
      im.onerror = () => { clearTimeout(t); ok(null); };
      im.src = src;
    });
  }

  function box(c, x, y, w, h, r, fill, stroke, lw) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 4; c.stroke(); }
  }

  const font = (c, size, bold) => { c.font = `${bold ? '700 ' : ''}${size}px ${FONT}`; };

  // 中文逐字換行；標點不放在行首
  function wrap(c, text, max) {
    const lines = [];
    let cur = '';
    Array.from(String(text)).forEach((ch) => {
      if (cur && c.measureText(cur + ch).width > max && !NO_HEAD.includes(ch)) { lines.push(cur); cur = ch; }
      else cur += ch;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  // 畫出整張圖，回傳總高度（第一次用來量高度，第二次才是真的畫）
  function paint(c, d, art, H) {
    const inner = W - PAD * 2;
    c.fillStyle = '#FFF8EC';
    c.fillRect(0, 0, W, H);
    c.textBaseline = 'top';
    const text = (s, x, y, size, o) => {
      o = o || {};
      font(c, size, o.bold);
      c.fillStyle = o.color || INK;
      c.textAlign = o.align || 'left';
      const lh = Math.round(size * 1.45);
      const lines = wrap(c, s, o.max || inner);
      lines.forEach((l, i) => c.fillText(l, x, y + i * lh));
      return y + lines.length * lh;
    };
    const mid = { align: 'center' };

    let y = 40;
    y = text(`${d.name} 的人生選擇題`, W / 2, y, 42, { ...mid, bold: true }) + 16;
    if (art) {
      const h = Math.round((inner * 9) / 16);
      const s = Math.max(inner / art.width, h / art.height);
      c.save();
      box(c, PAD, y, inner, h, 28);
      c.clip();
      c.drawImage(art, PAD + (inner - art.width * s) / 2, y + (h - art.height * s) / 2, art.width * s, art.height * s);
      c.restore();
      box(c, PAD, y, inner, h, 28, null, INK, 5);
      y += h + 26;
    } else {
      y = text(d.icon, W / 2, y, 150, mid) + 6;
    }
    y = text(`結局：${d.ending}`, W / 2, y, 60, { ...mid, bold: true }) + 6;
    y = text(d.text, W / 2, y, 32, { ...mid, max: inner - 60 }) + 14;
    y = text(`起點：${d.start}`, W / 2, y, 28, { ...mid, color: '#7A6A5E' }) + 22;

    // 數據：兩欄
    const gap = 16;
    const cw = (inner - gap) / 2;
    for (let i = 0; i < d.rows.length; i += 2) {
      const pair = d.rows.slice(i, i + 2);
      const w = pair.length === 1 ? inner : cw;
      font(c, 34, true);
      const n = Math.max(...pair.map((r) => wrap(c, r[1], w - 44).length));
      const h = 68 + n * 49 + 12;
      pair.forEach(([k, v], j) => {
        const x = PAD + j * (cw + gap);
        box(c, x, y, w, h, 18, '#FFFFFF', '#E8D9C4', 3);
        text(k, x + 22, y + 18, 25, { color: '#7A6A5E' });
        text(v, x + 22, y + 60, 34, { bold: true, max: w - 44 });
      });
      y += h + gap;
    }

    if (d.titles.length) {
      y = text('獲得的稱號', PAD, y + 14, 34, { bold: true }) + 8;
      let x = PAD;
      d.titles.forEach((t) => {
        font(c, 30, true);
        const w = c.measureText(t).width + 44;
        if (x + w > W - PAD) { x = PAD; y += 72; }
        box(c, x, y, w, 60, 30, '#FFE7A8', INK, 3);
        text(t, x + 22, y + 13, 30, { bold: true, max: W });
        x += w + 14;
      });
      y += 72;
    }

    if (d.redo.length) {
      y = text('如果重來', PAD, y + 14, 34, { bold: true }) + 4;
      d.redo.forEach((r) => {
        text('•', PAD + 4, y, 28);
        y = text(r, PAD + 34, y, 28, { max: inner - 40 }) + 8;
      });
    }

    y += 20;
    c.fillStyle = '#E8D9C4';
    c.fillRect(PAD, y, inner, 3);
    y = text(`代碼 ${d.code}${d.quick ? '・快速模式' : ''}`, W / 2, y + 22, 30, { ...mid, bold: true });
    if (d.url) y = text(d.url, W / 2, y + 2, 25, { ...mid, color: '#7A6A5E' });
    return y + 32;
  }

  function render(d, art) {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = 10;
    const H = Math.ceil(paint(cv.getContext('2d'), d, art, 10));
    cv.height = H;
    paint(cv.getContext('2d'), d, art, H);
    return cv.toDataURL('image/jpeg', 0.92);
  }

  async function make(d) {
    const art = await loadImg(d.art);
    try {
      return render(d, art);
    } catch (e) {
      // 直接點開檔案玩（file://）時，瀏覽器不准匯出含圖片的畫布，改用 emoji 版
      return render(d, null);
    }
  }

  function toBlob(url) {
    const bin = atob(url.split(',')[1]);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: 'image/jpeg' });
  }

  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  LG.result = { make, toBlob, save };
})(window.LG = window.LG || {});
