// 招待リンクのカードの絵（LINE などに出る）を、出題者の名前入りにする（2026-12-24・改善案5）。日本語の招待だけ。
// - 文字を絵にする部品は重いので、先に作った背景と1文字ずつの形（tools/build-invite-card.py）を貼るだけにする。
//   クイズを作るときの処理には何も足さない。絵は、リンクが初めて開かれたときに作って、1時間だけ配信側に置く。
// - 使う名前は、出題者が自分で入れた表示名だけ（題・説明にすでに出しているもの）。住所にはクイズの番号だけを入れ、名前は入れない。
// - 悪い言葉・連絡先らしい名前、形のない文字（珍しい漢字・ほかの文字）がある名前は、今までの共通の絵にする。絵文字は外して描く。
import { isUnsafeShareName } from './share-name.js';
import { CARD_CHARACTERS, CARD_PALETTE, CARD_PARTS } from '../generated/invite-card-glyphs.js';

export const INVITE_CARD_WIDTH = 1200;
export const INVITE_CARD_HEIGHT = 630;
const CELL_W = 72, CELL_H = 84, PER_FILE = 64, STRIDE = INVITE_CARD_WIDTH / 2 + 1;
const BADGE_CENTER = 1032;
const SPACE = 28, MAX_WIDTH = 1030;

let positions;
const glyphIndex = (char) => {
  positions ??= new Map([...CARD_CHARACTERS].map((value, index) => [value, index]));
  return char === ' ' ? -1 : positions.get(char);
};

// 名前 → 描ける文字の並び。描けないとき（共通の絵を使うとき）は null
export function inviteCardText(name) {
  const text = String(name || '').normalize('NFKC');
  const chars = [];
  for (const char of text) {
    const known = char === ' ' || glyphIndex(char) !== undefined;
    if (known) { chars.push(char); continue; }
    // 絵文字と、そのつなぎ・色の印だけは外してよい
    if (/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0e\ufe0f\u20e3]/u.test(char)) continue;
    return null;
  }
  const clean = chars.join('').trim();
  return clean && clean.length <= 12 && /[\p{L}\p{N}]/u.test(clean) ? clean : null;
}

// 招待の情報（名前と問題の数）→ カードに書く名前。共通の絵を使うときは null
export function inviteCardName(info) {
  if (!info || !Number.isInteger(info.count) || info.count < 1 || info.count > 10 || isUnsafeShareName(info.name)) return null;
  return inviteCardText(info.name);
}

async function gunzip(response) {
  return new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

// 帯（84行の画素）に文字を貼る
function drawText(pixels, glyphs, text, center) {
  const width = [...text].reduce((sum, char) => sum + (char === ' ' ? SPACE : glyphs.get(char).width), 0);
  let x = Math.round(center - width / 2);
  for (const char of text) {
    if (char === ' ') { x += SPACE; continue; }
    const glyph = glyphs.get(char);
    for (let row = 0; row < CELL_H; row += 1) {
      const line = row * STRIDE + 1;
      for (let column = 0; column < CELL_W; column += 4) {
        const packed = glyph.bits[(row * CELL_W + column) >> 2];
        if (!packed) continue;
        for (let part = 0; part < 4; part += 1) {
          const level = (packed >> (6 - part * 2)) & 3;
          if (!level) continue;
          const at = x + column + part, byte = line + (at >> 1);
          pixels[byte] = at & 1 ? (pixels[byte] & 0xf0) | level : (pixels[byte] & 0x0f) | (level << 4);
        }
      }
    }
    x += glyph.width;
  }
  return width;
}

let crcTable;
function crc32(bytes) {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set([...type].map((char) => char.charCodeAt(0)), 4); out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

// 圧縮しないまま PNG に入れる（1つ 65,535 バイトまで。帯は 50,484 バイト）
function storedBlock(raw) {
  const out = new Uint8Array(5 + raw.length), size = raw.length;
  out.set([0, size & 255, size >> 8, ~size & 255, (~size >> 8) & 255]); out.set(raw, 5);
  return out;
}

const ADLER = 65521;
function adler32(bytes) {
  let a = 1, b = 0;
  for (let i = 0; i < bytes.length;) {
    for (const end = Math.min(i + 3800, bytes.length); i < end; i += 1) { a += bytes[i]; b += a; }
    a %= ADLER; b %= ADLER;
  }
  return ((b << 16) | a) >>> 0;
}
// 2つの部分の確かめの数を、中身を読み直さずに1つにまとめる
function joinAdler(first, second, secondLength) {
  const a1 = first & 0xffff, b1 = first >>> 16, a2 = second & 0xffff, b2 = second >>> 16;
  const a = (a1 + a2 + ADLER - 1) % ADLER;
  const b = (b1 + b2 + (secondLength % ADLER) * ((a1 + ADLER - 1) % ADLER)) % ADLER;
  return ((b * 65536) + a) >>> 0;
}

// readPart(名前) は assets/invite-card/ のファイルを返す（Response）
export async function renderInviteCard(readPart, name, count) {
  const nameText = `${name}さん`, countText = `${count}問`;
  const glyphs = new Map(), files = new Map();
  for (const char of new Set([...nameText, ...countText].filter((value) => value !== ' '))) {
    const index = glyphIndex(char), file = Math.floor(index / PER_FILE);
    if (!files.has(file)) files.set(file, readPart(`glyphs-${String(file).padStart(3, '0')}.bin`).then(gunzip));
    glyphs.set(char, { file, slot: index % PER_FILE });
  }
  const size = CELL_W * CELL_H / 4;
  for (const [char, { file, slot }] of glyphs) {
    const data = await files.get(file);
    glyphs.set(char, { width: data[slot], bits: data.subarray(PER_FILE + slot * size, PER_FILE + (slot + 1) * size) });
  }
  const background = new Uint8Array(await (await readPart('background.bin')).arrayBuffer());
  const body = [];
  let offset = 0, check = 1, fits = true;
  CARD_PARTS.forEach(([length, rawLength, adler], index) => {
    const part = background.subarray(offset, offset + length);
    offset += length;
    if (index % 2) { // 1番目の帯は問題の数、2番目の帯は名前
      if (index === 1) drawText(part, glyphs, countText, BADGE_CENTER);
      else fits = drawText(part, glyphs, nameText, INVITE_CARD_WIDTH / 2) <= MAX_WIDTH;
      body.push(chunk('IDAT', storedBlock(part)));
      check = joinAdler(check, adler32(part), rawLength);
    } else {
      body.push(part);
      check = joinAdler(check, adler, rawLength);
    }
  });
  if (!fits) return null;
  const header = new Uint8Array(13), view = new DataView(header.buffer);
  view.setUint32(0, INVITE_CARD_WIDTH); view.setUint32(4, INVITE_CARD_HEIGHT);
  header.set([4, 3, 0, 0, 0], 8); // 4ビット・色の表つき
  const end = new Uint8Array(4); new DataView(end.buffer).setUint32(0, check);
  return new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', header), chunk('PLTE', Uint8Array.from(CARD_PALETTE)), ...body, chunk('IDAT', end), chunk('IEND', new Uint8Array())], { type: 'image/png' });
}
