// 今日の号の見出しが、直近14日の号と話題がかぶっていないかを調べる
//   使い方: node scripts/dup-check.mjs content/2026-12-08.json   かぶりがあれば内容を出して終了コード 1
import fs from 'node:fs';
import path from 'node:path';
const file = process.argv[2];
const a = JSON.parse(fs.readFileSync(file, 'utf8'));
const date = a.date || path.basename(file, '.json');
const plain = (s = '') => String(s).replace(/\{([^|}]*)\|[^}]*\}/g, '$1').replace(/<[^>]+>/g, '');
// 「同じ話題の流れ」とみなす言葉のグループ（開幕→閉幕、上がる→下がる、のくり返しを防ぐ）
const GROUPS = [
  ['株価・為替', /日経平均|株価|円安|円高|為替|円相場|ダウ平均|終値/],
  ['核兵器の会議', /核兵器|核禁止|核軍縮|核不拡散|NPT/],
  ['国会の進み', /国会.*(会期|1週間|一週間)|会期末まで|会期末の/],
  ['物価・金利', /利上げ|利下げ|政策金利|日本銀行|日銀/],
  ['ウクライナ情勢', /ゼレンスキー|ウクライナ|ロシアと停戦|前線/],
  ['米国の関税', /関税/],
  ['大雨・台風などの続報', /大雨|豪雨|台風|大雪|暴風|線状降水帯|避難指示/],
];
const STOP = new Set(['日本政府', '大統領', '総理大臣', '大臣', '日本人', 'アメリカ', '世界最大', '史上初めて', '過去最多', '初めて', '開幕', '閉幕', '決定を見送', '会議が', '発表']);
const runs = (t) => [...plain(t).matchAll(/[一-龥々ァ-ヴー]{4,}/g)].map((m) => m[0]);
const grams = (t) => { const s = new Set(); for (const r of runs(t)) for (let i = 0; i + 4 <= r.length; i++) s.add(r.slice(i, i + 4)); return s; };
const past = fs.readdirSync('content').filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f < `${date}.json`).sort().slice(-14)
  .map((f) => { const d = JSON.parse(fs.readFileSync(path.join('content', f), 'utf8')); return { date: f.slice(0, 10), titles: (d.news || []).map((n) => plain(n.title)) }; });
const out = [];
(a.news || []).forEach((n, i) => {
  const t = plain(n.title) + ' ' + plain(n.short_title || '');
  for (const p of past) for (const pt of p.titles) {
    const hit = [];
    for (const [name, re] of GROUPS) if (re.test(t) && re.test(pt)) hit.push(`「${name}」の話題`);
    const g1 = grams(t), common = [...grams(pt)].filter((g) => g1.has(g) && !STOP.has(g));
    if (common.length >= 2 && !hit.length) hit.push(`言葉「${common.slice(0, 3).join('・')}」`);
    if (hit.length) out.push(`${i + 1}本目「${plain(n.title)}」が、${p.date} の「${pt}」と${hit.join('、')}でかぶっています`);
  }
});
const uniq = [...new Set(out)];
if (uniq.length) {
  console.log('話題のかぶりが見つかりました：\n- ' + uniq.join('\n- '));
  console.log('\n→ 大きな新しい進展（初めて・過去最大・決定・結果が出た、など）がない限り、そのニュースは別の話題に差し替えてください。進展がある場合は、見出しと本文で「その後どうなったか」が分かるようにします。');
  process.exit(1);
}
console.log('OK：直近14日の号と、話題はかぶっていません');
