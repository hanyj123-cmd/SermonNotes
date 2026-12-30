// 한글 주석(매튜 헨리 · 절별)을 장마다 한 파일로 묶어 잠급니다 → docs/data/comm/<책>.<장>.bin
//   node scripts/comm-pack.mjs <청년부 앱 폴더> <열쇠 파일>
// 허락을 받고 로그인한 사람에게만 보여 주는 글이라, 이 공개 저장소에는 잠근 파일만 둡니다.
// 열쇠(AES-256, base64)는 저장소에 올리지 않습니다. 저장 서버의 스크립트 속성 COMM_KEY 에만 있고, 로그인한 사람에게 건네집니다.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

/** 「2:3하-6」 「9:23,24」 「13:1-14:45」 → 그 장 안의 [첫 절, 끝 절] */
export function span(ref, ch) {
  const s = String(ref).split(';')[0].replace(/[~–]/g, '-').replace(/[상하\s]/g, '');
  const m = /^(\d+):(\d+)(.*)$/.exec(s);
  if (!m) return null;
  const [c1, a] = [Number(m[1]), Number(m[2])];
  const far = /-(\d+):(\d+)$/.exec(m[3]);
  const b = far ? (Number(far[1]) === ch ? Number(far[2]) : 999) : Math.max(a, ...(m[3].match(/\d+/g) || []).map(Number));
  return c1 === ch ? [a, b] : c1 < ch ? [1, b] : null;
}
/** 파일 모양: iv 12바이트 + 암호문 + 확인값 16바이트 (브라우저의 AES-GCM 과 같은 모양) */
export function seal(obj, key, iv = crypto.randomBytes(12)) {
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, c.update(zlib.gzipSync(JSON.stringify(obj), { level: 9 })), c.final(), c.getAuthTag()]);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [app, keyFile] = process.argv.slice(2);
  const key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'base64');
  if (key.length !== 32) throw new Error('열쇠는 32바이트여야 합니다');
  const out = path.resolve(import.meta.dirname, '../docs/data/comm');
  const books = JSON.parse(fs.readFileSync(path.resolve(out, '../year/books.json'), 'utf8'));
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const read = (kind, b) => {
    const f = path.join(app, 'data/commentary', kind, `${String(b).padStart(2, '0')}.json.gz`);
    return fs.existsSync(f) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8')) : { chs: {} };
  };
  let n = 0;
  let bytes = 0;
  const odd = [];
  for (const { b } of books) {
    const src = { mh: read('mh', b), v: read('verse', b) };
    const chs = new Set(Object.values(src).flatMap((x) => Object.keys(x.chs).map(Number)));
    for (const c of chs) {
      const o = {};
      for (const [kind, x] of Object.entries(src)) {
        const secs = (x.chs[c] || []).filter((s) => s.p.length).flatMap((s) => {
          const r = span(s.r, c);
          if (!r) odd.push(`${kind} ${b}.${c} ${s.r}`);
          return r ? [{ a: r[0], b: r[1], ...(s.t ? { t: s.t } : {}), p: s.p }] : [];
        });
        if (secs.length) o[kind] = secs;
        if (c === 1 && x.intro?.length) o[`${kind}0`] = x.intro;
      }
      const f = seal(o, key);
      fs.writeFileSync(path.join(out, `${b}.${c}.bin`), f);
      n++;
      bytes += f.length;
    }
  }
  console.log(`${n}장, ${(bytes / 1e6).toFixed(1)}MB`, odd.length ? `읽지 못한 구절 ${odd.length}: ${odd.slice(0, 20).join(' | ')}` : '');
}
