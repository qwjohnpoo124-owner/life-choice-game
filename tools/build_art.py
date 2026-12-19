# 把 assets/ 裡的原始 PNG（共約 400 MB）壓成網頁用的 WebP，放到 img/，
# 並產生 js/data/art.js（圖片名稱 → 路徑對照表）。
#
# 用法：在專案資料夾執行  python tools/build_art.py
# 換了或新增原始圖之後重跑一次就好；已經是最新的圖會跳過。
import os, sys, json
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets')
OUT = os.path.join(ROOT, 'img')

# 依資料夾決定網頁用的最大寬高與畫質
SIZES = {
    'characters': (512, 512, 82),
    'cards': (800, 600, 78),
    'jobs': (480, 640, 78),
    'bg': (1600, 900, 74),
    'icons': (192, 192, 85),
    'logos': (192, 192, 85),
    'badges': (256, 256, 85),
}
SKIP = {'anchor'}  # 定錨圖只是風格參考，遊戲裡不用


def target(rel):
    top = rel.split('/')[0]
    return SIZES.get(top, (800, 800, 80))


def main():
    manifest = {}
    made = skipped = 0
    before = after = 0
    for dp, _, files in os.walk(SRC):
        for f in sorted(files):
            if not f.lower().endswith('.png'):
                continue
            src = os.path.join(dp, f)
            rel = os.path.relpath(src, SRC).replace('\\', '/')
            if rel.split('/')[0] in SKIP:
                continue
            name = f[:-4]
            out_rel = rel[:-4] + '.webp'
            out = os.path.join(OUT, out_rel)
            manifest[name] = 'img/' + out_rel
            before += os.path.getsize(src)
            if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src):
                skipped += 1
                after += os.path.getsize(out)
                continue
            w, h, q = target(rel)
            im = Image.open(src)
            im = im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im.convert('RGB')
            im.thumbnail((w, h), Image.LANCZOS)
            os.makedirs(os.path.dirname(out), exist_ok=True)
            im.save(out, 'WEBP', quality=q, method=6)
            after += os.path.getsize(out)
            made += 1
    js = ('// 自動產生：python tools/build_art.py。圖片名稱 → 網頁用 WebP 路徑。\n'
          '(function (LG) {\n  const D = (LG.data = LG.data || {});\n  D.art = '
          + json.dumps(dict(sorted(manifest.items())), ensure_ascii=False, indent=0).replace('\n', '\n  ')
          + ';\n})(window.LG = window.LG || {});\n')
    with open(os.path.join(ROOT, 'js', 'data', 'art.js'), 'w', encoding='utf-8') as fp:
        fp.write(js)
    print(f'轉檔 {made} 張、跳過 {skipped} 張，共 {len(manifest)} 張；'
          f'原始 {before / 1e6:.0f} MB → 網頁用 {after / 1e6:.1f} MB')


if __name__ == '__main__':
    sys.exit(main())
