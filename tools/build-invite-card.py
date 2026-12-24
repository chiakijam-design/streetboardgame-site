"""招待リンクのカードの絵（名前入り・2026-12-24）の部品を作る。

使い方：python tools/build-invite-card.py  → assets/invite-card/ と src/generated/invite-card-glyphs.js

なぜこの形か：Worker の中で文字を絵にする部品（SVG→PNG など）は重く、無料プランの処理時間（10ミリ秒）に収まらない。
そこで、背景（16色）と、1文字ずつの形（72px・4段の濃さ）を先に作っておき、Worker は名前の文字の形を貼って PNG にするだけにする
（貼るところは src/challenge/invite-card.js）。文字は Noto Sans JP Black（SIL Open Font License 1.1・Windows 11 に入っているもの）。
- background.bin：文字を書く2つの帯（問題の数・名前。各84行）は圧縮なしの画素、それ以外は圧縮ずみの PNG の部分（IDAT）をそのまま置く。
  Worker は2つの帯に文字を貼り、圧縮なしのままつなぐ（圧縮の計算をしないので軽い）。1行＝先頭1バイト（filter 0）＋1画素4ビット。
- glyphs-NN.bin：gzip。64文字ずつ。先頭64バイトが横幅、続けて1文字 72×84 画素・1画素2ビット。
"""
import gzip
import json
import struct
import sys
import unicodedata
import zlib
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
FONT = 'C:/Windows/Fonts/NotoSansJP-VF.ttf'
OUT = ROOT / 'assets' / 'invite-card'
W, H, CELL_W, CELL_H, SIZE, PER_FILE = 1200, 630, 72, 84, 72, 64
BADGE_TOP, NAME_TOP = 46, 196

PINK, BLACK, WHITE, YELLOW, CYAN, DEEP = (236, 78, 134), (25, 25, 25), (255, 255, 255), (255, 227, 111), (90, 209, 230), (190, 45, 98)
mix = lambda a, b, t: tuple(round(x + (y - x) * t) for x, y in zip(a, b))
# 0〜3 は白地の文字の濃さ（白→黒）。src/challenge/invite-card.js はこの順番を使う
PALETTE = [WHITE, mix(WHITE, BLACK, 1 / 3), mix(WHITE, BLACK, 2 / 3), BLACK, PINK, YELLOW, CYAN, DEEP,
           mix(PINK, WHITE, .35), mix(PINK, WHITE, .7), mix(PINK, BLACK, .5), mix(YELLOW, BLACK, .5),
           mix(YELLOW, WHITE, .5), mix(CYAN, BLACK, .5), mix(YELLOW, PINK, .5), mix(YELLOW, BLACK, .25)]


def font(size, weight=900):
    face = ImageFont.truetype(FONT, size)
    face.set_variation_by_axes([weight])
    return face


def characters():
    kana = [chr(c) for c in [*range(0x3041, 0x3097), *range(0x30A1, 0x30FB)]]
    latin = [chr(c) for c in range(0x21, 0x7F)] + [chr(c) for c in range(0xC0, 0x180) if c not in (0xD7, 0xF7)]
    marks = list('ー・、。「」『』【】々〆〇！？〜～…☆★♪♡♥♂♀○●◎◇◆□■△▲▽▼※＊→←↑↓×÷°´｀¨゛゜＿')
    kanji = []
    for lead in [*range(0x88, 0xA0), *range(0xE0, 0xEB)]:
        for trail in range(0x40, 0xFD):
            try:
                text = bytes([lead, trail]).decode('shift_jis')
            except UnicodeDecodeError:
                continue
            if len(text) == 1 and unicodedata.name(text, '').startswith('CJK UNIFIED'):
                kanji.append(text)
    extra = list('髙﨑塚凜琉翔陽結葵蓮湊颯煌莉凪澪侑惺')
    cmap = set(__import__('fontTools.ttLib', fromlist=['TTFont']).TTFont(FONT).getBestCmap())
    return [c for c in dict.fromkeys([*kana, *latin, *marks, *kanji, *extra]) if ord(c) in cmap]


def build_glyphs(chars):
    face = font(SIZE)
    for old in OUT.glob('glyphs-*.bin'):
        old.unlink()
    total = 0
    for start in range(0, len(chars), PER_FILE):
        part = chars[start:start + PER_FILE]
        widths, bitmaps = bytearray(PER_FILE), bytearray()
        for index, char in enumerate(part):
            advance = min(CELL_W, round(face.getlength(char)))
            widths[index] = advance
            cell = Image.new('L', (CELL_W, CELL_H), 0)
            ImageDraw.Draw(cell).text((0, 66), char, font=face, fill=255, anchor='ls')
            levels = [min(3, (p * 3 + 127) // 255) for p in cell.tobytes()]
            for i in range(0, len(levels), 4):
                a, b, c, d = levels[i:i + 4]
                bitmaps.append(a << 6 | b << 4 | c << 2 | d)
        data = gzip.compress(bytes(widths) + bytes(bitmaps), 9, mtime=0)
        (OUT / f'glyphs-{start // PER_FILE:03d}.bin').write_bytes(data)
        total += len(data)
    return total


def build_background():
    s = 3
    im = Image.new('RGB', (W * s, H * s), PINK)
    d = ImageDraw.Draw(im)
    box = lambda x0, y0, x1, y1, r, fill, outline=BLACK, width=6: d.rounded_rectangle([x0 * s, y0 * s, x1 * s, y1 * s], r * s, fill=fill, outline=outline, width=width * s)
    text = lambda x, y, value, size, fill, anchor='mm': d.text((x * s, y * s), value, font=font(size * s), fill=fill, anchor=anchor)
    for x, y, r, color in [(70, 560, 16, CYAN), (1130, 60, 14, YELLOW), (1150, 520, 20, mix(PINK, WHITE, .35)), (40, 90, 12, mix(PINK, WHITE, .35))]:
        d.ellipse([(x - r) * s, (y - r) * s, (x + r) * s, (y + r) * s], fill=color)
    box(72, 60, 1152, 444, 40, DEEP, None, 0)
    box(60, 46, 1140, 430, 40, WHITE)
    # 上の黄色い帯
    d.rounded_rectangle([66 * s, 52 * s, 1134 * s, 200 * s], 34 * s, fill=YELLOW)
    d.rectangle([66 * s, 130 * s, 1134 * s, 200 * s], fill=WHITE)
    d.rectangle([66 * s, 126 * s, 1134 * s, 132 * s], fill=BLACK)
    text(110, 90, 'わたし理解度診断', 44, BLACK, 'lm')
    text(600, 330, 'からの挑戦', 72, BLACK)
    # 問題の数を書く白い札（右上）
    box(906, 26, 1158, 152, 30, WHITE)
    text(600, 500, '私のこと、ちゃんと分かってるよね？', 54, WHITE)
    text(600, 575, '選ぶだけ・登録なし・無料', 34, YELLOW)
    im = im.resize((W, H), Image.LANCZOS)
    pal = Image.new('P', (1, 1))
    pal.putpalette(sum(map(list, PALETTE), []) + [25, 25, 25] * 240)
    pixels = im.quantize(palette=pal, dither=Image.Dither.NONE).point(lambda i: i if i < 16 else 3).tobytes()
    rows = bytearray()
    for y in range(H):
        row = pixels[y * W:(y + 1) * W]
        rows.append(0)
        rows.extend(row[i] << 4 | row[i + 1] for i in range(0, W, 2))
    stride, parts, body = W // 2 + 1, [], bytearray()
    edges = [0, BADGE_TOP, BADGE_TOP + CELL_H, NAME_TOP, NAME_TOP + CELL_H, H]
    for index, (top, bottom) in enumerate(zip(edges, edges[1:])):
        raw = bytes(rows[top * stride:bottom * stride])
        if index % 2:  # 文字を書く帯
            data = raw
        else:
            packer = zlib.compressobj(9, zlib.DEFLATED, -15)
            data = packer.compress(raw) + packer.flush(zlib.Z_FINISH if bottom == H else zlib.Z_FULL_FLUSH)
            data = b'IDAT' + (b'\x78\xda' if top == 0 else b'') + data
            data = struct.pack('>I', len(data) - 4) + data + struct.pack('>I', zlib.crc32(data))
        parts.append([len(data), len(raw), zlib.adler32(raw)])
        body += data
    (OUT / 'background.bin').write_bytes(bytes(body))
    return parts


OUT.mkdir(parents=True, exist_ok=True)
chars = characters()
parts = build_background()
print('background', parts, 'glyphs', len(chars), build_glyphs(chars))
(ROOT / 'src' / 'generated' / 'invite-card-glyphs.js').write_text(
    '// Generated by tools/build-invite-card.py. Do not edit by hand.\n'
    f'export const CARD_PALETTE = {json.dumps([c for color in PALETTE for c in color])};\n'
    f'export const CARD_PARTS = {json.dumps(parts)};\n'
    f'export const CARD_CHARACTERS = {json.dumps("".join(chars), ensure_ascii=False)};\n', encoding='utf8', newline='\n')
