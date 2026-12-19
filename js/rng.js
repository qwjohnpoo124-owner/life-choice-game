// 亂數產生器：所有隨機都由「種子碼」決定。
// 同一個種子碼＋同一個用途（key）一定得到同樣的亂數，
// 所以全班用同一組代碼時，運氣完全一樣，只有選擇不同。
(function (LG) {
  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 依種子碼與用途產生一個獨立的亂數器
  function rngFor(seed, key) {
    const r = mulberry32(hashString(String(seed) + '|' + key));
    const api = {
      next: r,
      int(min, max) { return min + Math.floor(r() * (max - min + 1)); },
      pick(arr) { return arr[Math.floor(r() * arr.length)]; },
      chance(p) { return r() < p; },
      shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      },
    };
    return api;
  }

  // 產生 6 碼班級代碼（去掉容易看錯的 0/O、1/I）
  function makeCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  LG.rngFor = rngFor;
  LG.makeCode = makeCode;
})(window.LG = window.LG || {});
