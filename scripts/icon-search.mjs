#!/usr/bin/env node
// イラスト集（Noto Emoji）から、使える名前を探す。  使い方: node scripts/icon-search.mjs giraffe   /   node scripts/icon-search.mjs "train bus"
//   英語の名前の一部で探す（例: giraffe, car, bullet-train, flag-japan, tornado）。複数語はどれかに当たれば出す。
import { readFileSync } from 'node:fs';
import { iconNames } from '../src/arts.mjs';
const words = process.argv.slice(2).join(' ').toLowerCase().split(/[\s,]+/).filter(Boolean);
if (!words.length) { console.log('使い方: node scripts/icon-search.mjs <英語のことば>'); process.exit(0); }
const skip = /skin-tone|^(man|woman|person|boy|girl)-/;
const names = iconNames().filter((n) => !skip.test(n));
const rank = (n) => (words.includes(n) ? 0 : words.some((w) => n.split('-').includes(w)) ? 1 : 2);
const hit = names.filter((n) => words.some((w) => n.includes(w))).sort((a, b) => rank(a) - rank(b) || a.length - b.length).slice(0, 40);
if (hit.length) console.log(hit.join('\n')); else {
  let cats = {}; try { cats = JSON.parse(readFileSync(new URL('../node_modules/@iconify-json/noto/metadata.json', import.meta.url), 'utf8')).categories; } catch {}
  console.log('見つかりません。分類（カテゴリ）の例: ' + Object.keys(cats).join(' / ') + '\n→ 素材がない題材は、絵を使わず、図・グラフ・文字だけにする。');
}
