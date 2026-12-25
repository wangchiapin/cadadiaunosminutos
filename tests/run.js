/* 華語教學日誌：自動檢查（不需要安裝任何東西，只要有 Node.js）
   用法：在專案資料夾執行  node tests/run.js
   做法：從 index.html 和 apps-script/WeeklyReport.gs 把要檢查的函式抄出來，
        在假的「今天＝2026/10/24」環境裡跑，對照預期結果。全部通過會顯示「全部通過」，有錯會列出哪一項。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const wr = fs.readFileSync(path.join(root, 'apps-script', 'WeeklyReport.gs'), 'utf8');
const ms = fs.readFileSync(path.join(root, 'apps-script', 'MaterialsSync.gs'), 'utf8');

/* 從原始碼抄出一個 function（用大括號配對找結尾） */
function fn(src, name) {
  const m = new RegExp('(^|\\n)[ \\t]*(async\\s+)?function\\s+' + name + '\\b').exec(src);
  if (!m) throw new Error('找不到函式 ' + name);
  let i = src.indexOf('function', m.index);
  const start = m[2] ? src.lastIndexOf('async', i) : i;
  let depth = 0, started = false, str = null;
  for (let k = i; k < src.length; k++) {
    const ch = src[k];
    if (str) { if (ch === '\\') { k++; continue; } if (ch === str) str = null; continue; }
    if (ch === '/' && src[k + 1] === '/') { while (k < src.length && src[k] !== '\n') k++; continue; }
    if (ch === '/' && src[k + 1] === '*') { k = src.indexOf('*/', k) + 1; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { str = ch; continue; }
    if (ch === '{') { depth++; started = true; }
    if (ch === '}') { depth--; if (started && depth === 0) return src.slice(start, k + 1); }
  }
  throw new Error('函式沒有結尾 ' + name);
}
/* 抄出「從 a 開頭到 b 開頭之前」的一段 */
function between(src, a, b) {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  if (i < 0 || j < 0) throw new Error('找不到區段 ' + a);
  return src.slice(i, j);
}

/* 假的今天：2026/10/24 12:00（本機時間） */
const FIXED = new Date(2026, 9, 24, 12, 0, 0).getTime();
class FakeDate extends Date {
  constructor(...a) { if (a.length) super(...a); else super(FIXED); }
  static now() { return FIXED; }
}

let passed = 0, failed = 0;
function test(name, f) {
  try { f(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + String(e.message).split('\n').join('\n      ')); }
}
async function testAsync(name, f) {
  try { await f(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + String(e.message).split('\n').join('\n      ')); }
}

/* ---------- 網頁端 ---------- */
const web = vm.createContext({ Date: FakeDate, console, TextEncoder, JSON, Math, Object, Array, String, Number, parseInt, isNaN, RegExp });
vm.runInContext([
  'const STD_MISSING_DAYS = 30;',
  fn(html, 'stdLocalIso'), fn(html, 'stdParseMD'), fn(html, 'stdResolveDates'), fn(html, 'stdClassDates'),
  fn(html, 'stdCountdownByRow'), fn(html, 'stdPortalRemaining'), fn(html, 'stdIsFutureTime'), fn(html, 'stdTaughtStats'),
  fn(html, 'stdTitleKeysOf'), fn(html, 'stdResolveTitle'), fn(html, 'renewTitleMatches'),
  'const STD_ZOOM_WINDOW_MIN = 45;',
  fn(html, 'stdZoomStartMin'), fn(html, 'stdZoomEndMin'), fn(html, 'stdZoomLessonStart'), fn(html, 'stdZoomCompute'),
  'const STD_CARD_PAGE = 8;',
  fn(html, 'stdCardRowEmpty'), fn(html, 'stdCardPlan'),
  'var stdDb = {};'
].join('\n'), web);
const W = name => web[name];
const dates = list => W('stdClassDates')(list.map(t => (typeof t === 'string' ? { time: t } : t)));

/* ---------- Apps Script 端 ---------- */
const gs = vm.createContext({ Date: FakeDate, String, Object, Array, parseInt, isNaN, RegExp });
vm.runInContext([fn(wr, 'wrClassDates'), fn(wr, 'wrCountdownOf'), fn(wr, 'wrResolveTitle')].join('\n'), gs);

console.log('\n年份推算（沒寫年份的課程時間）');
test('最後一筆是 1/13 的舊學生 → 2026，不會變 2027', () => {
  assert.deepStrictEqual(dates(['12/18 1000-1100', '1/5 1000', '1/13 1000']), ['2025-12-18', '2026-01-05', '2026-01-13']);
});
test('時間文字自己有寫年份就照寫的', () => {
  assert.deepStrictEqual(dates(['10/20 1000', '11/3 1000', '2027/1/2 1000']), ['2026-10-20', '2026-11-03', '2027-01-02']);
});
test('背後存的年份（ymd）優先，月日對得上才採用', () => {
  assert.deepStrictEqual(dates([{ time: '12/1', ymd: '2024-12-01' }, '1/5', 'garbage', '1/12']), ['2024-12-01', '2026-01-05', null, '2026-01-12']);
  assert.strictEqual(dates([{ time: '12/2', ymd: '2024-12-01' }])[0], '2026-12-02');   // 月日對不上 → 當作沒存，重新推算
});
test('跨年的順序：12 月、12 月、1 月（今天 10/24）', () => {
  assert.deepStrictEqual(dates(['12/20 1000', '12/27 1000', '1/3 1000']), ['2025-12-20', '2025-12-27', '2026-01-03']);
});
test('網頁和週報的 Apps Script 推算結果一致', () => {
  const cases = [
    ['12/18 1000', '1/5 1000', '1/13 1000'], ['10/20', '11/3', '2027/1/2'], ['3/1', '3/8', '3/15'],
    ['12/20', '12/27', '1/3'], ['9/25', '10/3', '10/22', '12/30'], ['2/3', '2/10', '8/4', '1/13']
  ];
  cases.forEach(c => {
    const a = dates(c), b = vm.runInContext('wrClassDates', gs)(c.map(t => ({ time: t })));
    assert.strictEqual(JSON.stringify(b), JSON.stringify(a), JSON.stringify(c));
  });
});

console.log('\n預付倒數（照日期順序，不受列的位置影響）');
test('排序錯位的列仍照日期算', () => {
  const rows = [{ time: '2026/10/1 1000', prepaidInput: '4' }, { time: '2026/10/15 1000' }, { time: '2026/10/8 1000' }];
  assert.strictEqual(W('stdCountdownByRow')(rows).final, 2);
  assert.deepStrictEqual(Array.from(W('stdCountdownByRow')(rows).at), [4, 2, 3]);
});
test('日誌每列倒數維持原樣：每一列都 N、N-1、N-2…（含沒寫進度的列）', () => {
  const rows = [{ time: '2026/10/1 1000', prepaidInput: '4', progress: 'a' }, { time: '2026/10/8 1000' }, { time: '2026/10/15 1000' }];
  assert.deepStrictEqual(Array.from(W('stdCountdownByRow')(rows).at), [4, 3, 2]);
});
test('後台／學生頁剩餘堂數：填預付那列也算一堂；沒寫進度的列、空白列不扣；沒上課有付錢要扣', () => {
  const f = W('stdPortalRemaining');
  const P = n => ({ time: '2026/10/' + n + ' 1000' });
  // 預付 4：預付那堂＋2 堂有進度（其中一堂是沒上課有付錢），後面一列沒寫進度、兩列空白 → 剩 1
  assert.strictEqual(f({ classes: [Object.assign(P(1), { prepaidInput: '4', progress: 'a' }), Object.assign(P(8), { progress: '沒上課有付錢' }), Object.assign(P(15), { progress: 'c' }), Object.assign(P(22), { next: '準備漲價' }), {}, {}] }), 1);
  // Alberto 型：預付 4、10/29 沒上課有付錢，後面進度空白 → 剩 2
  assert.strictEqual(f({ classes: [Object.assign(P(1), { prepaidInput: '4', progress: 'a' }), Object.assign(P(8), { progress: '沒上課有付錢' }), Object.assign(P(9), { next: '告知漲價' }), {}, {}] }), 2);
  // 剛好用完 → 0，不算超過
  assert.strictEqual(f({ classes: [Object.assign(P(1), { prepaidInput: '2', progress: 'a' }), Object.assign(P(8), { progress: 'b' })] }), 0);
});
test('後台／學生頁：預付用完後，有進度的列每列算超過 1 堂（負數）；重新填預付就重算', () => {
  const f = W('stdPortalRemaining');
  const P = n => ({ time: '2026/10/' + n + ' 1000' });
  const base = [Object.assign(P(1), { prepaidInput: '2', progress: 'a' }), Object.assign(P(8), { progress: 'b' })];
  assert.strictEqual(f({ classes: base.concat([Object.assign(P(15), { progress: 'c' })]) }), -1);
  assert.strictEqual(f({ classes: base.concat([Object.assign(P(15), { progress: 'c' }), Object.assign(P(22), { progress: 'd' })]) }), -2);
  assert.strictEqual(f({ classes: base.concat([Object.assign(P(15), { progress: 'c' }), Object.assign(P(22), { prepaidInput: '4', progress: 'd' })]) }), 3);
  assert.strictEqual(f({ classes: [Object.assign(P(1), { progress: 'a' })] }), null);
});
test('週報的倒數跟網頁一致', () => {
  const st = { classes: [{ time: '2026/9/1 1000', prepaidInput: '3' }, { time: '2026/9/8 1000' }, { time: '2026/9/15 1000' }] };
  assert.strictEqual(vm.runInContext('wrCountdownOf', gs)(st), W('stdCountdownByRow')(st.classes).final);
});

console.log('\nTimeTree 標題 → 學生');
const mk = (n, k, arch) => ({ isArchived: !!arch, basic: { name: n, ttKeys: k || '' }, classes: [] });
const stuData = { 1: mk('Alberto(MX)', 'Alberto墨西哥'), 2: mk('Alberto.V', 'Alberto墨西哥導遊'), 3: mk('Alexa'), 4: mk('Alex'), 5: mk('Anita', '西班牙文-Anita'),
  6: mk('Tania', '', true), 7: mk('Juan&Liz'), 8: mk('Juan'), 9: mk('Nicole'), 10: mk('Vasthy'), 11: mk('Megan'), 12: mk('Javier') };
web.stdDb = stuData;
const who = t => { const r = W('stdResolveTitle')(t); return r ? r.name + (r.archived ? '(封存)' : '') : null; };
const expect = {
  'Alberto墨西哥': 'Alberto(MX)', 'Alberto墨西哥導遊': 'Alberto.V', 'Alexa墨西哥': 'Alexa', 'Alex': 'Alex', 'Alex墨西哥': 'Alex',
  '西班牙文-Anita': 'Anita', 'Tania西班牙文': 'Tania(封存)', 'Juan&Liz': 'Juan&Liz', 'Juan': 'Juan', 'Nicole,菲律賓': 'Nicole',
  'Vasthy': 'Vasthy', 'Vasthy墨西哥': 'Vasthy', 'Megan菲律賓': 'Megan', 'Javier西班牙班': 'Javier', '宣傳練習卷': null, '教召': null
};
test('截圖上的各種標題都對到正確的人', () => { Object.keys(expect).forEach(t => assert.strictEqual(who(t), expect[t], t)); });
test('續課提醒用的比對跟上面一致', () => {
  assert.ok(W('renewTitleMatches')('Alberto.V', 'Alberto墨西哥導遊'));
  assert.ok(!W('renewTitleMatches')('Alberto(MX)', 'Alberto墨西哥導遊'));
  assert.ok(W('renewTitleMatches')('Alberto(MX)', 'Alberto墨西哥'));
});
test('週報的 Apps Script 比對結果一致', () => {
  const f = vm.runInContext('wrResolveTitle', gs);
  const idOf = { 'Alberto墨西哥': '1', 'Alberto墨西哥導遊': '2', 'Alexa墨西哥': '3'.replace('3', '3'), 'Alex': '4' };
  Object.keys(idOf).forEach(t => { const r = f(stuData, t); assert.ok(r, t); });
  assert.strictEqual(f(stuData, 'Alberto墨西哥導遊').id, '2');
  assert.strictEqual(f(stuData, 'Alberto墨西哥').id, '1');
  assert.strictEqual(f(stuData, '宣傳練習卷'), null);
});

console.log('\n已上堂數與已上多久');
test('不算：沒上課有付錢、待確認、還沒到的課', () => {
  const st = { basic: { name: 'A' }, classes: [
    { time: '2024/7/3 1000' }, { time: '2024/8/1 1000' }, { time: '2026/9/25 1000' },
    { time: '2026/10/3 1000', progress: '沒上課有付錢' }, { time: '2026/10/22 1000' }, { time: '2026/10/23 1000', pending: true }, { time: '2026/12/30 1000' }] };
  const r = W('stdTaughtStats')(st);
  assert.strictEqual(r.count, 4);
  assert.strictEqual(r.text, '2 年 3 個月');
});
test('封存的學生算到最後一堂課', () => {
  const r = W('stdTaughtStats')({ isArchived: true, classes: [{ time: '2025/1/10 1000' }, { time: '2025/3/20 1000' }] });
  assert.deepStrictEqual([r.count, r.text], [2, '2 個月']);
});
test('第一堂不到一個月顯示天數', () => {
  const r = W('stdTaughtStats')({ classes: [{ time: '2026/10/20 1000' }] });
  assert.deepStrictEqual([r.count, r.text], [1, '4 天']);
});


console.log('\nZoom 摘要對應到上課紀錄（日期＋開始時間）');
const zL = (start, uuid) => ({ start, uuid: uuid || start });
const zc = (times, isos, lessons) => W('stdZoomCompute')(times.map(t => ({ time: t })), isos, lessons);
const J = x => JSON.stringify(x);   // 跨 vm 比較物件用
test('開始時間看得懂', () => {
  const f = W('stdZoomStartMin');
  assert.strictEqual(f('12/18 1000-1100'), 600);
  assert.strictEqual(f('3/4 1100'), 660);
  assert.strictEqual(f('3/27 900-1000'), 540);
  assert.strictEqual(f('2025/3/12 2000-2100'), 1200);
  assert.strictEqual(f('沒時間'), null);
  assert.strictEqual(f('3/4'), null);
});
test('同一天、時間差 45 分鐘內 → 對到', () => {
  const r = zc(['10/27 1200-1300'], ['2026-10-27'], [zL('2026-10-27 12:03')]);
  assert.strictEqual(J(r.byRow), J({ 0: [0] }));
  assert.strictEqual(r.unmatched.length, 0);
});
test('剛好 45 分鐘算對到、46 分鐘不算', () => {
  assert.strictEqual(J(zc(['10/27 1200'], ['2026-10-27'], [zL('2026-10-27 11:15')]).byRow), J({ 0: [0] }));
  assert.strictEqual(J(zc(['10/27 1200'], ['2026-10-27'], [zL('2026-10-27 11:14')]).byRow), J({}));
});
test('日期不同 → 對不到，Zoom 那堂列在「沒對到」', () => {
  const r = zc(['10/27 1200'], ['2026-10-27'], [zL('2026-10-28 12:00')]);
  assert.strictEqual(J(r.byRow), J({}));
  assert.strictEqual(r.unmatched.length, 1);
});
test('斷線重連：同一堂課的兩段 Zoom 都歸到同一列，依時間排', () => {
  const r = zc(['10/26 0800-1000'], ['2026-10-26'], [zL('2026-10-26 08:49', 'b'), zL('2026-10-26 07:59', 'a')]);
  assert.strictEqual(J(r.byRow), J({ 0: [1, 0] }));
  assert.strictEqual(r.unmatched.length, 0);
  assert.strictEqual(r.matchedCount, 2);
});
test('結束時間看得懂；沒寫結束時間就當 1 小時', () => {
  const f = W('stdZoomEndMin');
  assert.strictEqual(f('10/26 0800-1000'), 600);
  assert.strictEqual(f('3/27 900-1000'), 600);
  assert.strictEqual(f('3/4 1100'), null);
  assert.strictEqual(J(zc(['10/27 1200'], ['2026-10-27'], [zL('2026-10-27 13:30')]).byRow), J({ 0: [0] }));
  assert.strictEqual(J(zc(['10/27 1200'], ['2026-10-27'], [zL('2026-10-27 13:31')]).byRow), J({}));
});
test('下課後超過 30 分鐘才開的 Zoom → 對不到', () => {
  const r = zc(['10/26 0800-1000'], ['2026-10-26'], [zL('2026-10-26 10:31')]);
  assert.strictEqual(J(r.byRow), J({}));
  assert.strictEqual(r.unmatched.length, 1);
});
test('一天兩堂課時段貼在一起，Zoom 歸給開始時間最接近的那一堂', () => {
  const r = zc(['10/26 0800-1000', '10/26 1000-1100'], ['2026-10-26', '2026-10-26'], [zL('2026-10-26 09:55', 'x'), zL('2026-10-26 08:02', 'y')]);
  assert.strictEqual(J(r.byRow), J({ 0: [1], 1: [0] }));
});
test('一天兩堂課各自對到自己的 Zoom', () => {
  const r = zc(['10/27 1000', '10/27 1600'], ['2026-10-27', '2026-10-27'], [zL('2026-10-27 16:01'), zL('2026-10-27 09:58')]);
  assert.strictEqual(J(r.byRow), J({ 0: [1], 1: [0] }));
  assert.strictEqual(r.matchedCount, 2);
});
/* ---------- 手機版課程紀錄卡片 ---------- */
const mkCards = (n, f) => Array.from({ length: n }, (_, i) => Object.assign({ time: (i + 1) + '/1 1000', progress: 'p' + i }, f && f(i)));
test('卡片：新的在最下面，預設只展開最近一堂有內容的', () => {
  const p = W('stdCardPlan')(mkCards(3), null, 8, false);
  assert.deepStrictEqual(Array.from(p.shown), [0, 1, 2]);
  assert.strictEqual(p.latest, 2);
  assert.deepStrictEqual(Array.from(p.open), [false, false, true]);
});
test('卡片：完全空白的列收進空白列；待確認、你打開的不收', () => {
  const l = mkCards(4); l[1] = { time: '' }; l[3] = { pending: true };
  const p = W('stdCardPlan')(l, { _n: 4, 1: true }, 8, false);
  assert.ok(Array.from(p.shown).includes(3) && Array.from(p.shown).includes(1));
  const q = W('stdCardPlan')(l, null, 8, false);
  assert.deepStrictEqual(Array.from(q.empty), [1]);
  assert.strictEqual(q.open[3], true);
});
test('卡片：超過一頁只先顯示最新的，其餘算進 more', () => {
  const p = W('stdCardPlan')(mkCards(20), null, 8, false);
  assert.strictEqual(p.shown.length, 8); assert.strictEqual(p.more, 12); assert.strictEqual(p.shown[7], 19); assert.strictEqual(p.shown[0], 12);
});
test('卡片：調整順序時照原順序全部列出', () => {
  const p = W('stdCardPlan')(mkCards(12), null, 8, true);
  assert.deepStrictEqual(Array.from(p.shown), [0,1,2,3,4,5,6,7,8,9,10,11]); assert.strictEqual(p.more, 0);
});
test('卡片：最新日期的列沒內容時，自動跳轉的是最近一堂「有內容」的', () => {
  const l = mkCards(4); l[3] = { time: '12/30 1000' }; l[2] = { time: '10/16 1000' };
  assert.strictEqual(W('stdCardPlan')(l, null, 8, false).latest, 1);
});
test('卡片：明確收合的最新一堂不會被預設值蓋回去', () => {
  const p = W('stdCardPlan')(mkCards(3), { _n: 3, 2: false }, 8, false);
  assert.strictEqual(p.open[2], false);
});

test('日期或時間看不懂的列、沒有 Zoom 的情況都不會出錯', () => {
  assert.strictEqual(J(zc(['abc', '10/27'], [null, '2026-10-27'], [zL('2026-10-27 10:00')]).byRow), J({}));
  const r = zc(['10/27 1000'], ['2026-10-27'], []);
  assert.strictEqual(J([r.byRow, r.unmatched.length, r.matchedCount]), J([{}, 0, 0]));
});

console.log('\n學生頁資料（portal-publish.js）');
const pp = fs.readFileSync(path.join(root, 'portal-publish.js'), 'utf8');
const pctx = vm.createContext({ String, Object, Array, Date, JSON });
vm.runInContext([fn(pp, 'portalIsoAdd'), fn(pp, 'portalTzOf'), fn(pp, 'portalBuildPayload'), fn(pp, 'portalLogOf'), fn(pp, 'portalNextOf'), fn(pp, 'portalTwIso'), fn(pp, 'portalHwRowIndex'), fn(pp, 'portalHwStatusText'), fn(pp, 'portalHwByRow')].join('\n'), pctx);
const P = name => pctx[name];
const PJ = JSON.stringify;
vm.runInContext('stdDb = ' + PJ({
  a: { isArchived: false, basic: { name: 'Pedro', payMode: 'package' }, classes: [
    { time: '2026/9/1 1000-1100', prepaidInput: '4', progress: 'x' }, { time: '2026/9/8 1000-1100', progress: 'x' }, { time: '2026/9/15 1000-1100', progress: 'x' }, { time: '2026/9/22 1000-1100', progress: '沒上課有付錢' }] },
  b: { isArchived: false, basic: { name: 'Liz', payMode: 'single' }, classes: [{ time: '2026/9/1 1000-1100' }] },
  c: { isArchived: false, basic: { name: 'Ana' }, classes: [{ time: '2026/9/1 1000-1100' }] },
  d: { isArchived: true, basic: { name: 'Old' }, classes: [{ time: '2026/1/1 1000-1100', prepaidInput: '9' }] },
  e: { isArchived: false, basic: { name: 'Alberto(MX)', ttKeys: 'Alberto墨西哥' }, classes: [] }
}), web);
const build = (id, extra) => P('portalBuildPayload')(Object.assign({
  id, st: JSON.parse(PJ(vm.runInContext('stdDb', web)[id])), tz: '', occ: [],
  resolve: W('stdResolveTitle'), countdown: s => W('stdPortalRemaining')(s), taught: W('stdTaughtStats')
}, extra || {}));
const J2 = x => PJ(JSON.parse(PJ(x)));
test('日期加減：跨月、跨年', () => {
  assert.strictEqual(P('portalIsoAdd')('2026-12-30', 3), '2027-01-02');
  assert.strictEqual(P('portalIsoAdd')('2026-03-01', -1), '2026-02-28');
});
test('所在地 → 時區名稱；沒設定就是空的', () => {
  const list = [{ id: 'mx-city', tz: 'America/Mexico_City' }, { id: 'us-ny-dst', tz: 'America/New_York' }];
  assert.strictEqual(P('portalTzOf')('Pedro', { Pedro: { nat: 'mx-city' } }, list), 'America/Mexico_City');
  assert.strictEqual(P('portalTzOf')('Pedro', { Pedro: {} }, list), '');
  assert.strictEqual(P('portalTzOf')('Nobody', {}, list), '');
});
test('所在地：收費設定的名字不同時，用「收費設定裡的名字」去找', () => {
  const list = [{ id: 'mx-city', tz: 'America/Mexico_City' }, { id: 'es', tz: 'Europe/Madrid' }];
  const info = { Alberto: { nat: 'mx-city' }, Javi: { nat: 'es' } };
  assert.strictEqual(P('portalTzOf')('Javier', info, list), '');                                  // 沒填：照舊找不到
  assert.strictEqual(P('portalTzOf')('Javier', info, list, 'Javi'), 'Europe/Madrid');            // 有填：找得到
  assert.strictEqual(P('portalTzOf')('Alberto(MX)', info, list, 'Alberto'), 'America/Mexico_City');
  assert.strictEqual(P('portalTzOf')('Alberto', info, list, '填錯的名字'), 'America/Mexico_City'); // 填的找不到就退回姓名
  assert.strictEqual(P('portalTzOf')('Javier', info, list, '  '), '');                            // 空白視為沒填
});
test('起始上課日期：日期格式正確才帶給學生頁，沒填或格式不對就是空的', () => {
  vm.runInContext('stdDb.a.basic.startDate = "2026-08-01";', web);
  assert.strictEqual(build('a').since, '2026-08-01');
  vm.runInContext('stdDb.a.basic.startDate = "八月";', web);
  assert.strictEqual(build('a').since, '');
  vm.runInContext('delete stdDb.a.basic.startDate;', web);
  assert.strictEqual(build('a').since, '');
});
test('包堂：顯示剩幾堂，已上堂數不含「沒上課有付錢」', () => {
  const r = build('a');
  assert.strictEqual(r.pay, 'package'); assert.strictEqual(r.remaining, 0); assert.strictEqual(r.taught, 3);   // 預付 4：填預付那堂＋3 堂（含沒上課有付錢）＝4 堂用完
});
test('單次付費：不顯示剩幾堂', () => {
  const r = build('b'); assert.strictEqual(r.pay, 'single'); assert.strictEqual(r.remaining, null);
});
test('沒設定付費方式：有預付倒數才當包堂，沒有就留空', () => {
  assert.strictEqual(build('c').pay, ''); assert.strictEqual(build('c').remaining, null);
  const st = { basic: { name: 'X' }, classes: [{ time: '2026/9/1', prepaidInput: '5' }] };
  const r = P('portalBuildPayload')({ id: 'x', st, occ: [], resolve: () => null, countdown: s => W('stdPortalRemaining')(s), taught: W('stdTaughtStats') });
  assert.strictEqual(r.pay, 'package'); assert.strictEqual(r.remaining, 5);
});
test('已封存的學生：沒有付費和課表，上課紀錄和堂數留著', () => {
  const r = build('d', { dates: ['2026-01-01'] });
  assert.strictEqual(r.archived, true); assert.strictEqual(r.pay, ''); assert.strictEqual(r.remaining, null);
  assert.strictEqual(J2(r.lessons), '[]'); assert.strictEqual(r.next, null);
  const kept = build('d', { st: { isArchived: true, basic: { name: 'Old' }, classes: [{ time: '2026/1/1 1000', progress: '把字句' }] }, dates: ['2026-01-01'] });
  assert.strictEqual(J2(kept.log), PJ([{ d: '2026-01-01', p: '把字句' }]));
});
test('課表：只收自己的課；請假標記；整天行程只有「剛好等於姓名」才算；依時間排序', () => {
  const occ = [
    { title: 'Pedro', date: '2026-10-28', startTime: '10:00', endTime: '11:00', allDay: false },
    { title: 'Pedro 初級', date: '2026-10-21', startTime: '09:00', endTime: '10:00', allDay: false, leave: true },
    { title: 'Liz', date: '2026-10-22', startTime: '10:00', endTime: '11:00', allDay: false },
    { title: 'Pedro', date: '2026-10-25', startTime: '', endTime: '', allDay: true },
    { title: 'Pedro 宣傳練習卷', date: '2026-10-26', startTime: '', endTime: '', allDay: true },
    { title: 'Alberto墨西哥', date: '2026-10-27', startTime: '20:00', endTime: '21:00', allDay: false, paidAbsence: true }
  ];
  assert.strictEqual(J2(build('a', { occ }).lessons), PJ([
    { d: '2026-10-21', s: '09:00', e: '10:00', x: 1 }, { d: '2026-10-25', s: '', e: '', x: 1 }, { d: '2026-10-28', s: '10:00', e: '11:00', x: 0 }]));
  assert.strictEqual(J2(build('e', { occ }).lessons), PJ([{ d: '2026-10-27', s: '20:00', e: '21:00', x: 1 }]));   // 標題開頭對應（ttKeys）
});
test('上課紀錄：只留有填課程進度的列；沒上課有付錢、日期看不懂、空白都不放；舊到新；不含作業和備註', () => {
  const classes = [
    { time: '10/3', progress: '把', homework: '秘密作業', price: '500' }, { time: '10/1', progress: '可以' },
    { time: '10/5', progress: '沒上課有付錢' }, { time: '10/6', progress: '  ' }, { time: '??', progress: '亂' }, { time: '10/9', progress: '圖片：延長線', next: '比較句' }];
  const dates = ['2026-10-03', '2026-10-01', '2026-10-05', '2026-10-06', null, '2026-10-09'];
  const log = P('portalLogOf')(classes, dates);
  assert.strictEqual(PJ(JSON.parse(PJ(log))), PJ([{ d: '2026-10-01', p: '可以' }, { d: '2026-10-03', p: '把' }, { d: '2026-10-09', p: '圖片：延長線' }]));
  assert.strictEqual(PJ(log).indexOf('秘密'), -1);
  assert.strictEqual(PJ(JSON.parse(PJ(P('portalNextOf')(classes, dates)))), PJ({ d: '2026-10-09', n: '比較句' }));
  assert.strictEqual(P('portalNextOf')([{ time: 'x' }], [null]), null);
  // 預告只看最後一堂：最後一堂沒填下次進度 → null，不拿更早的湊
  const c2 = [{ progress: '飯店用語', next: '機場常用語' }, { progress: '飯店用語' }];
  assert.strictEqual(P('portalNextOf')(c2, ['2026-10-28', '2026-11-17']), null);
  assert.strictEqual(PJ(JSON.parse(PJ(P('portalNextOf')(c2, ['2026-11-17', '2026-10-28'])))), PJ({ d: '2026-11-17', n: '機場常用語' }));   // 順序不影響，看日期
  assert.strictEqual(P('portalNextOf')([{ progress: '沒上課有付錢', next: 'x' }, { next: '還沒上的課' }], ['2026-11-01', '2026-11-20']), null);   // 沒上課和沒填進度的列不算「最後一堂」
  assert.strictEqual(P('portalLogOf')(undefined, undefined).length, 0);
});
test('上課紀錄：最多 400 筆，留最新的', () => {
  const classes = [], dates = [];
  for(let i = 0; i < 450; i++){ classes.push({ progress: 'p' + i }); dates.push('2026-01-01'.slice(0, 8) + '01'); }
  dates.forEach((_, i) => { dates[i] = new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10); });
  const log = P('portalLogOf')(classes, dates);
  assert.strictEqual(log.length, 400); assert.strictEqual(log[399].p, 'p449'); assert.strictEqual(log[0].p, 'p50');
});
test('隱私：給學生頁的欄位只有這幾個，沒有收入、匯款、備註、其他學生', () => {
  assert.strictEqual(Object.keys(build('a')).sort().join(','), 'archived,lessons,log,name,next,pay,remaining,since,taught,tz,v');
  assert.strictEqual(PJ(build('a')).indexOf('Liz'), -1);
});

console.log('\n防止兩個裝置互相蓋掉');
const cloudSrc = between(html, 'const cloudSeenAt = {};', 'function scheduleDocRef(){');
const cctx = { Date: FakeDate, console: { log() {}, warn() {}, error() {} }, document: { getElementById() { return null; }, createElement() { return { style: {}, set innerHTML(v) {} }; }, body: { appendChild() {} } }, Object, JSON };
const cloud = vm.createContext(cctx);
vm.runInContext(cloudSrc, cloud);
console.log('\n作業狀態顯示（portal-publish.js）');
test('台灣日期：UTC 晚上 17:00 已經是台灣隔天', () => {
  assert.strictEqual(P('portalTwIso')(Date.UTC(2026, 10, 10, 17, 0)), '2026-11-11');
  assert.strictEqual(P('portalTwIso')(Date.UTC(2026, 10, 10, 15, 59)), '2026-11-10');
});
test('作業掛哪一堂：發出日期當天或之前最靠近的那一堂', () => {
  const R = P('portalHwRowIndex'), at = (y, m, d, h) => Date.UTC(y, m - 1, d, h || 4);   // UTC 04:00 = 台灣中午
  const rows = ['2026-11-02', '2026-11-09', '2026-11-16'];
  assert.strictEqual(R(at(2026, 11, 11), rows), 1);
  assert.strictEqual(R(at(2026, 11, 9), rows), 1);       // 發出當天剛好有課 → 掛當天
  assert.strictEqual(R(at(2026, 11, 20), rows), 2);
  assert.strictEqual(R(at(2026, 11, 1), rows), 0);       // 比第一堂還早 → 第一堂
});
test('作業掛哪一堂：列順序亂、同一天多堂、沒有日期、沒有課', () => {
  const R = P('portalHwRowIndex'), at = Date.UTC(2026, 10, 11, 4);
  assert.strictEqual(R(at, ['2026-11-16', '2026-11-09', '2026-11-02']), 1);
  assert.strictEqual(R(at, ['2026-11-09', '2026-11-09']), 1);
  assert.strictEqual(R(at, ['2026-11-09', null, '2026-11-20']), 0);
  assert.strictEqual(R(at, [null, null, null]), 2);
  assert.strictEqual(R(at, []), -1);
});
test('作業狀態文字：未交、已交待批改、已批改（含分數）', () => {
  const T = P('portalHwStatusText');
  assert.strictEqual(J2(T({ status: 'todo' })), PJ({ text: '未交', cls: 'todo' }));
  assert.strictEqual(J2(T({ status: 'submitted' })), PJ({ text: '已交，待批改', cls: 'submitted' }));
  assert.strictEqual(J2(T({ status: 'graded', result: { got: 8, max: 11 } })), PJ({ text: '已批改 8/11', cls: 'graded' }));
  assert.strictEqual(T({ status: 'graded' }).text, '已批改');
});
test('一位學生的多份作業：各自掛到對應的課', () => {
  const M = P('portalHwByRow'), rows = ['2026-11-02', '2026-11-09'];
  const m = M([{ wid: 'b', assignedAt: Date.UTC(2026, 10, 10, 4) }, { wid: 'a', assignedAt: Date.UTC(2026, 10, 3, 4) }], rows);
  assert.strictEqual(J2(Object.keys(m)), '["0","1"]');
  assert.strictEqual(m[0][0].wid, 'a'); assert.strictEqual(m[1][0].wid, 'b');
  assert.strictEqual(J2(M([], rows)), '{}');
});

(async () => {
  const db = { x: { updatedAt: 1000 } }, sets = [];
  cctx.window = { firebaseGetDoc: async ref => ({ exists: () => !!db[ref], data: () => db[ref] }), firebaseSetDoc: async (ref, pl) => { db[ref] = pl; sets.push(pl); } };
  const guard = (...a) => vm.runInContext('cloudGuardedSet', cloud)(...a);
  const seen = (...a) => vm.runInContext('cloudNoteSeen', cloud)(...a);
  seen('k', 1000, true);
  await testAsync('正常存檔', async () => { assert.strictEqual(await guard('k', '測試', 'x', { a: 1 }), true); });
  await testAsync('別的裝置剛更新過 → 不存', async () => {
    db.x = { updatedAt: FIXED + 5000 };
    const before = sets.length;
    assert.strictEqual(await guard('k', '測試', 'x', { a: 2 }), false);
    assert.strictEqual(sets.length, before);
  });
  await testAsync('收到最新版之後可以再存', async () => { seen('k', db.x.updatedAt, true); assert.strictEqual(await guard('k', '測試', 'x', { a: 3 }), true); });
  await testAsync('讀不到雲端時間（斷線）仍照常存', async () => {
    cctx.window.firebaseGetDoc = async () => { throw new Error('offline'); };
    assert.strictEqual(await guard('k', '測試', 'x', { a: 4 }), true);
  });

  console.log('\n更新學生頁（portal-publish.js 的寫入流程）');
  {
    const writes = [], deletes = [];
    let remoteIds = ['gone1', 'grp_abc'];   // grp_ 是後台建的群組成員，不能被清掉
    const fakeWin = {
      ledgerUid: 'U1', firebaseDb: {},
      firebaseDoc: (db, ...segs) => segs.join('/'), firebaseCollection: (db, ...segs) => segs.join('/'),
      firebaseGetDocs: async () => ({ forEach: f => remoteIds.forEach(id => f({ id })) }),
      firebaseWriteBatch: () => { const ops = []; return { set: (ref, data) => ops.push(['set', ref, data]), delete: ref => ops.push(['del', ref]), commit: async () => ops.forEach(o => (o[0] === 'set' ? writes.push([o[1], o[2]]) : deletes.push(o[1]))) }; },
      ttGetStatus: () => ({ loaded: true, hasData: true }),
      ttGetOccurrencesInRange: () => [{ title: 'Pedro', date: '2026-10-28', startTime: '10:00', endTime: '11:00', allDay: false }]
    };
    web.window = fakeWin; web.document = { getElementById: () => null, visibilityState: 'visible', addEventListener() {} };
    web.setInterval = () => 0; web.setTimeout = () => 0; web.navigator = {}; web.Promise = Promise;
    vm.runInContext([
      fn(html, 'ymdStr'), fn(html, 'renewTodayISO'), fn(html, 'renewCountdownOf'),
      'var stdCloudLoaded = true; var studentInfo = { Pedro: { nat: "mx-city" } }; var TZ_LIST = [{ id: "mx-city", tz: "America/Mexico_City" }];',
      'stdDb = { a: { isArchived: false, basic: { name: "Pedro", payMode: "package" }, classes: [{ time: "2026/9/1 1000-1100", prepaidInput: "4" }] }, b: { isArchived: false, basic: { name: "Liz", payMode: "single" }, classes: [] } };'
    ].join('\n'), web);
    vm.runInContext(fs.readFileSync(path.join(root, 'portal-publish.js'), 'utf8'), web);
    const publish = () => web.window.portalPublishNow();

    fakeWin.ttGetStatus = () => ({ loaded: true, hasData: false });
    await publish();
    await testAsync('TimeTree 還沒同步成功：不寫任何東西（免得把空的課表蓋上去）', async () => {
      assert.strictEqual(writes.length, 0); assert.ok(/TimeTree/.test(web.window.portalStatus.text), web.window.portalStatus.text);
    });
    fakeWin.ttGetStatus = () => ({ loaded: true, hasData: true });
    await publish();
    await testAsync('第一次：每位在學學生寫一份；日誌已經沒有的學生從學生頁清掉', async () => {
      assert.strictEqual(writes.length, 2); assert.deepStrictEqual(deletes, ['portal/U1/students/gone1']);
      assert.strictEqual(writes[0][0], 'portal/U1/students/a');
      assert.strictEqual(writes[0][1].tz, 'America/Mexico_City'); assert.strictEqual(writes[0][1].lessons.length, 1);
      assert.ok(writes[0][1].updatedAt > 0);
    });
    writes.length = 0;
    await publish();
    await testAsync('沒有任何變動：不再寫（省雲端額度）', async () => { assert.strictEqual(writes.length, 0); assert.ok(/最新/.test(web.window.portalStatus.text)); });
    vm.runInContext('stdDb.b.basic.payMode = "package"; stdDb.b.classes = [{ time: "2026/9/1 1000-1100", prepaidInput: "2" }];', web);
    await publish();
    await testAsync('只有 Liz 的付費方式變了：只重寫 Liz 那一份', async () => {
      assert.strictEqual(writes.length, 1); assert.strictEqual(writes[0][0], 'portal/U1/students/b'); assert.strictEqual(writes[0][1].remaining, 2);
    });
    web.console = { log() {}, warn() {}, error() {} };   // 這一項會故意失敗，不要印出一長串錯誤
    fakeWin.firebaseWriteBatch = () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); };
    vm.runInContext('stdDb.b.basic.payMode = "single";', web);
    await publish();
    await testAsync('規則還沒加（permission-denied）：顯示看得懂的提示，不當掉', async () => { assert.ok(/規則/.test(web.window.portalStatus.text), web.window.portalStatus.text); });

    console.log('\n讀取作業狀態、備課提醒（portal-publish.js）');
    {
      const T0 = Date.UTC(2026, 8, 2, 4);   // 2026/9/2 台灣中午
      const hwDocs = { 'portal/U1/students/a/hw': [
        { id: 'w1', title: '把字句練習', assignedAt: T0, status: 'submitted' },
        { id: 'w2', title: '被字句練習', assignedAt: T0 + 1000, status: 'graded', result: { got: 8, max: 11 } }] };
      fakeWin.firebaseGetDocs = async col => ({ forEach: f => (hwDocs[col] || []).forEach(d => f({ id: d.id, data: () => d })) });
      vm.runInContext([fn(html, 'genMissingPrepReminder'), 'function escapeHtml(s){ return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }'].join('\n') + '\nstdDb.a.classes = [{ time: "2026/9/1 1000-1100", next: "第二課" }];', web);
      const before = vm.runInContext('genMissingPrepReminder()', web).join('');
      await testAsync('還沒讀到作業：最新一堂的作業空白，備課提醒會點名', async () => { assert.ok(/Pedro/.test(before), before); });
      await web.window.portalHwRefresh();
      await testAsync('讀到作業：每位在學學生各讀一次，只存有作業的學生', async () => {
        assert.deepStrictEqual(Object.keys(web.window.portalHw), ['a']); assert.strictEqual(web.window.portalHw.a.length, 2);
        assert.strictEqual(web.window.portalHw.a[0].title, '把字句練習');
      });
      await testAsync('作業掛到發出前最近的那一堂課，狀態文字正確', async () => {
        const m = web.window.portalHwMap('a');
        assert.deepStrictEqual(Object.keys(m), ['0']); assert.strictEqual(m[0].length, 2);
        const h = web.window.portalHwBlockHtml(m[0]);
        assert.ok(h.includes('把字句練習：已交，待批改') && h.includes('被字句練習：已批改 8/11') && h.includes('hw-ic submitted') && (h.match(/hw-ic /g) || []).length === 1, h);
        assert.ok(web.window.portalHwBlockHtml([{ status: 'todo' }, { status: 'submitted' }, { status: 'graded' }]).includes('hw-ic todo'));
        assert.ok(web.window.portalHwBlockHtml([{ status: 'graded' }, { status: 'graded' }]).includes('hw-ic graded'));
        assert.ok(/待批改/.test(web.window.portalHwChipHtml(m[0])));
      });
      await testAsync('學生頁有發作業就算有填：備課提醒不再點名（下次進度有填）', async () => {
        assert.ok(web.window.portalHwOnLastRow('a'));
        assert.ok(!/Pedro/.test(vm.runInContext('genMissingPrepReminder()', web).join('')));
      });
      await testAsync('作業標題有特殊字元：顯示時會被跳脫', async () => {
        const h = web.window.portalHwBlockHtml([{ title: '<b>x</b>', status: 'todo' }]);
        assert.ok(!h.includes('<b>x'), h);
      });
      fakeWin.firebaseGetDocs = async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); };
      await web.window.portalHwRefresh();
      await testAsync('規則還沒加：不當掉，之前讀到的狀態還在', async () => { assert.strictEqual(web.window.portalHw.a.length, 2); });
    }
  }

  console.log('\n搜尋課程（lesson-search.js）');
const sctx = vm.createContext({ Date: FakeDate, String, Object, Array, Math, JSON, Map, Number, parseInt, isNaN, RegExp });
vm.runInContext([
  fn(html, 'stdLocalIso'), fn(html, 'stdParseMD'), fn(html, 'stdResolveDates'), fn(html, 'stdClassDates'), fn(html, 'stdIsFutureTime'),
  'function stdCompareStudentNames(a, b){ return String(a).localeCompare(String(b)); }',
  'function escapeHtml(s){ return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }',
  fs.readFileSync(path.join(root, 'lesson-search.js'), 'utf8')
].join('\n'), sctx);
const SDB = {
  a: { basic: { name: 'Ana' }, classes: [
    { time: '9/1 1000-1100', progress: '把字句（一）', next: '補語' },
    { time: '10/20 1000-1100', progress: '复习：把书放在桌上，结果补语', homework: '造句' },
    { time: '10/30 1000-1100', progress: '把字句（二）' },
    { time: '10/22 1000', progress: '比較', next: '把字句', status: '很累' } ] },
  b: { basic: { name: 'Beto' }, classes: [ { time: '10/23 1000', progress: '學過「過」跟把' } ] },
  c: { isArchived: true, basic: { name: 'Carla' }, classes: [ { time: '8/1 1000', progress: '把字句' } ] }
};
const find = (q, o) => vm.runInContext('(function(db,q,o){ return stdSearchRun(db, stdSearchTerms(q), o); })', sctx)(SDB, q, Object.assign({ fields: ['progress'], archived: false }, o));
const brief = r => JSON.parse(JSON.stringify(r.map(s => [s.id, s.taught, s.upcoming, s.last, s.lessons.map(l => l.index)])));
test('預設只找課程進度、不含無緣；最近上過的排前面，尚未上的另外算', () => {
  assert.deepStrictEqual(brief(find('把')), [['b', 1, 0, '2026-10-23', [0]], ['a', 2, 1, '2026-10-20', [2, 1, 0]]]);
});
test('勾「下次進度」才找得到那一欄；勾「包含無緣」才列出無緣學生', () => {
  assert.deepStrictEqual(brief(find('把', { fields: ['progress', 'next'] }))[1][4], [2, 3, 1, 0]);
  assert.deepStrictEqual(brief(find('把', { archived: true })).map(x => x[0]), ['b', 'a', 'c']);
  assert.strictEqual(find('把', { fields: [] }).length, 0);
  assert.strictEqual(find('   ').length, 0);
});
test('繁簡一起找：打繁體找得到簡體，打簡體找得到繁體', () => {
  ['結果補語', '结果补语', '複習', '复习', '放在桌上'].forEach(q => assert.deepStrictEqual(brief(find(q))[0][4], [1], q));
  ['过', '過'].forEach(q => assert.strictEqual(find(q)[0].id, 'b', q));
  ['学过', '學過'].forEach(q => assert.strictEqual(find(q).length, 1, q));
});
test('常見容易漏的字：为/為/爲、什么/什麼、着/著、里/裡/裏、台/臺、发/發/髮', () => {
  const n = x => vm.runInContext('stdSearchNorm', sctx)(x).text;
  [['因為', '因为', '因爲'], ['什麼', '什么'], ['看著', '看着'], ['裡面', '里面', '裏面'], ['臺灣', '台灣', '台湾'], ['發現', '发现'], ['頭髮', '头发'], ['麵', '面'], ['後', '后'], ['説話', '說話', '说话'], ['線', '綫', '线']]
    .forEach(g => g.forEach(x => assert.strictEqual(n(x), n(g[0]), x + ' 應該等於 ' + g[0])));
});
test('兩個詞（含全形空格）要在同一堂都出現，可以分散在不同欄位', () => {
  assert.deepStrictEqual(brief(find('把　結果'))[0][4], [1]);
  assert.strictEqual(find('把 比較').length, 0);
  assert.deepStrictEqual(brief(find('把 比較', { fields: ['progress', 'next'] }))[0][4], [3]);
  assert.strictEqual(find('復習 造句', { fields: ['progress', 'homework'] }).length, 1);
});
test('標色標在原文上（原本的字不會被換掉）、大小寫與全形不影響、特殊字元會跳脫', () => {
  const snip = (t, q) => vm.runInContext('(function(t,q){ return stdSearchSnippet(t, stdSearchTerms(q)); })', sctx)(t, q);
  assert.strictEqual(snip('複習<b>結果', '复习 结果'), '<mark>複習</mark>&lt;b&gt;<mark>結果</mark>');
  assert.strictEqual(snip('𠮷 ＨＳＫ２ 考試', 'hsk2'), '𠮷 <mark>ＨＳＫ２</mark> 考試');
  const long = snip('一'.repeat(200) + '把' + '二'.repeat(200), '把');
  assert.ok(long.startsWith('…') && long.endsWith('…') && long.includes('<mark>把</mark>') && long.length < 140);
});

console.log('\n教材同步（MaterialsSync.gs 的純計算）');
  const MS = (() => { const c = vm.createContext({ String, Object, Array, Math, JSON }); vm.runInContext(['msNormName', 'msMatchFolders', 'msBuildFiles', 'msToFs', 'msBuildDoc'].map(n => fn(ms, n)).join('\n'), c); return n => c[n]; })();
  test('資料夾對學生：大小寫、空白、全形不影響；對不到和同名不猜', () => {
    const r = MS('msMatchFolders')([{ id: '1', name: ' alberto(mx) ' }, { id: '2', name: 'Ａna' }, { id: '3', name: 'Zed' }, { id: '4', name: 'Liz' }],
      { s1: 'Alberto(MX)', s2: 'Ana', s3: 'Liz', s4: 'liz' });
    assert.strictEqual(JSON.stringify(r.matched.map(x => [x.folder.id, x.sid])), JSON.stringify([['1', 's1'], ['2', 's2']]));
    assert.strictEqual(JSON.stringify(r.unmatched), JSON.stringify(['Zed']));
    assert.strictEqual(JSON.stringify(r.ambiguous), JSON.stringify(['Liz']));
  });
  test('資料夾對學生：名字後面多了字（唯一）會對到；對照可手動指定，一個資料夾可對兩位', () => {
    const st = { s1: 'Mirna', s2: 'Anita', s3: 'Alberto(MX)', s4: 'Liz', s5: 'Juan', s6: 'Ana' };
    const r = MS('msMatchFolders')([{ id: '1', name: 'Mirna米娜' }, { id: '2', name: 'Anita西班牙文' }, { id: '3', name: 'Alberto墨西哥' }, { id: '4', name: 'Liz&Juan' }, { id: '5', name: 'Anabel' }], st,
      { 'Alberto墨西哥': 'Alberto(MX)', 'Liz&Juan': ['Liz', 'Juan'] });
    assert.strictEqual(JSON.stringify(r.matched.map(x => [x.folder.id, x.sid])), JSON.stringify([['1', 's1'], ['2', 's2'], ['3', 's3'], ['4', 's4'], ['4', 's5'], ['5', 's6']]));
    const r2 = MS('msMatchFolders')([{ id: '9', name: 'Liz&Juan' }], st);
    assert.strictEqual(JSON.stringify(r2.matched.map(x => x.sid)), JSON.stringify(['s4']));
    const r3 = MS('msMatchFolders')([{ id: '8', name: 'Alberto墨西哥' }], { a: 'Albert', b: 'Alber' });
    assert.strictEqual(JSON.stringify(r3.ambiguous), JSON.stringify(['Alberto墨西哥']));
  });
  test('檔案清單：去掉 .pdf、只收 Google https 連結、新的在前', () => {
    const f = MS('msBuildFiles')([{ name: 'L1.pdf', url: 'https://drive.google.com/file/d/a/view', ms: 10 }, { name: 'L2.PDF', url: 'https://drive.google.com/file/d/b/view', ms: 20 },
      { name: 'x', url: 'http://drive.google.com/x', ms: 99 }, { name: 'y', url: 'https://evil.com/', ms: 99 }, null]);
    assert.strictEqual(JSON.stringify(f.map(x => [x.n, x.t])), JSON.stringify([['L2', 20], ['L1', 10]]));
  });
  test('寫進 Firestore 的格式：數字用 integerValue 字串、陣列和欄位位置正確', () => {
    const d = MS('msBuildDoc')([{ name: 'L1.pdf', url: 'https://drive.google.com/file/d/a/view', ms: 10 }], 123);
    assert.strictEqual(d.fields.updatedAt.integerValue, '123');
    assert.strictEqual(d.fields.v.integerValue, '1');
    const first = d.fields.files.arrayValue.values[0].mapValue.fields;
    assert.strictEqual(first.n.stringValue, 'L1'); assert.strictEqual(first.t.integerValue, '10');
    assert.strictEqual(MS('msBuildDoc')([], 1).fields.files.arrayValue.values.length, 0);
  });

  console.log('\n舊資料（old-records.js）');
  const octx = vm.createContext({ String, Object, Array, Math, JSON, Map, Set, Number, parseInt, isNaN, RegExp, Date: FakeDate });
  vm.runInContext([
    'function stdCompareStudentNames(a, b){ return String(a).localeCompare(String(b)); }',
    fs.readFileSync(path.join(root, 'lesson-search.js'), 'utf8'),
    fs.readFileSync(path.join(root, 'old-records.js'), 'utf8')
  ].join('\n'), octx);
  // 假資料：版面和舊的 Excel 一樣（名單、兩區、中間重貼的欄位名稱、名字列的備註）
  const sheet = rows => rows.map(r => r.slice());
  const AOA = sheet([
    ['', 'Ana', 'Beto', 'Cora'],
    ['名字', 'Ana', '', 'Ana的媽媽', '名字', 'Beto', 'Cora', 'Dino'],
    ['年齡', '30', '', '', '年齡', '', '', ''],
    ['國籍', '', '智利', '', '國籍', '秘魯', '', '巴西'],
    ['興趣', '唱歌', '', '', '興趣', '', '', '足球'],
    ['基本狀況', '剛開始', '', '', '基本狀況', '', '', ''],
    ['', '預付4堂', '', '', '', '', '', ''],
    ['', '4', '3', '2', '', '', '', ''],
    ['時間', '3/4        1000', '3/11 1000', '3/18 1000', '時間', '5/1', '5/2', '5/3'],
    ['價格', '10', '10', '10', '價格', '12', '12', '12'],
    ['累積時數', '1', '2', '3', '累積時數', '試教', '2', '3'],
    ['課程進度', '拼音', '把字句', '', '課程進度', '你好', '把', ''],
    ['', '聲調', '', '', '', '', '', ''],
    ['下次進度', '', '', '复习', '下次進度', '', '', ''],
    ['作業', '', '', '', '作業', '', '', ''],
    ['上課狀況', '很好', '', '', '上課狀況', '', '', ''],
    ['名字', 'Eva'],
    ['時間', '6/1'],
    ['課程進度', '結果補語']
  ]);
  const parse = a => JSON.parse(JSON.stringify(vm.runInContext('stdOldParseSheet', octx)(a, '舊1')));
  test('照名字欄分學生：名單、堂數重新算、基本資料多的算新學生；其他名字格併到前一位當備註', () => {
    const r = parse(AOA);
    assert.deepStrictEqual(r.map(x => [x.name, x.lessons.length, x.notes]), [['Ana', 3, ['Ana的媽媽']], ['Beto', 1, []], ['Cora', 1, []], ['Dino', 1, []], ['Eva', 1, []]]);
  });
  test('內容照檔案：多列合併、備註列歸到那一堂、中間重貼的欄位名稱跳過、日期不改年份', () => {
    const a = parse(AOA)[0];
    assert.deepStrictEqual(a.lessons[0], { m: '預付4堂 ／ 4', t: '3/4 1000', p: '10', h: '1', g: '拼音\n聲調', s: '很好' });
    assert.deepStrictEqual(a.lessons[2], { m: '2', t: '3/18 1000', p: '10', h: '3', n: '复习' });
    assert.deepStrictEqual(a.info, { 年齡: '30', 國籍: '智利', 興趣: '唱歌', 基本狀況: '剛開始' });
    assert.strictEqual(a.sheet, '舊1');
    assert.deepStrictEqual(parse([['課表', 'x'], ['名字', 'y']]), []);
  });
  test('舊資料搜尋：繁簡一起找、只找勾的欄位、同名加編號、由後往前列', () => {
    const students = [
      { name: 'Ana', lessons: [{ t: '3/1', g: '把字句' }, { t: '3/8', n: '把' }, { t: '3/15', g: '把（二）' }] },
      { name: 'Ana', lessons: [{ t: '4/1', g: '结果补语' }] }];
    const run = (q, f) => JSON.parse(JSON.stringify(vm.runInContext('(function(s,q,f){ return stdOldSearch(s, stdSearchTerms(q), f); })', octx)(students, q, f)));
    assert.deepStrictEqual(run('把', ['progress']).map(x => [x.name, x.lessons.map(l => l.index)]), [['Ana（1）', [2, 0]]]);
    assert.deepStrictEqual(run('把', ['progress', 'next'])[0].lessons.map(l => l.time), ['3/15', '3/8', '3/1']);
    assert.deepStrictEqual(run('結果補語', ['progress']).map(x => [x.si, x.name]), [[1, 'Ana（2）']]);
    assert.strictEqual(run('把', []).length, 0);
  });

  vm.runInContext(['stdParseMD', 'stdResolveDates'].map(n => fn(html, n)).join('\n'), octx);
  const run2 = (code, ...args) => JSON.parse(JSON.stringify(vm.runInContext(code, octx)(...args)));
  test('舊資料編輯後整理：空格子去掉、整堂清空就刪掉那一堂', () => {
    const r = run2('stdOldCleanStudent', { name: ' Ana ', sheet: '舊1', notes: ['', '備 '], info: { 年齡: ' 30 ', 國籍: '' }, extra: ['  '],
      lessons: [{ t: '3/1', g: ' 把 ' }, { t: '', g: '  ', m: '' }, { s: '好' }] });
    assert.deepStrictEqual(r, { name: 'Ana', sheet: '舊1', notes: ['備'], info: { 年齡: '30' }, extra: [], lessons: [{ t: '3/1', g: '把' }, { s: '好' }] });
  });
  test('舊資料搬回在學：欄位對應、預付欄空白、備註不遺失、只有數字的預付倒數不帶', () => {
    const r = run2('stdOldToStudent', { name: 'Ana', sheet: '舊1', notes: ['Ana的媽媽'], extra: ['晚上\n上課'], info: { 年齡: '30', 念過中文嗎: '沒有', 基本狀況: '剛開始' },
      lessons: [{ m: '預付4堂 ／ 4', t: '3/4\n1000', p: '10', h: '1', g: '拼音', n: '聲調', w: '寫字', s: '很好' }, { m: '3', t: '45453', g: '把' }, { m: '下次調漲' }] });
    assert.strictEqual(r.isArchived, false);
    assert.deepStrictEqual([r.basic.name, r.basic.age, r.basic.studied, r.basic.hobby], ['Ana', '30', '沒有', '']);
    assert.strictEqual(r.basic.status, '剛開始\n舊備註（名字旁）：Ana的媽媽\n舊備註（其他）：晚上 ／ 上課\n舊備註（課堂旁）：下次調漲');
    assert.deepStrictEqual(r.classes, [
      { time: '3/4 1000', price: '10', hours: '1', prepaidInput: '', progress: '拼音', next: '聲調', homework: '寫字', status: '很好\n舊備註：預付4堂' },
      { time: '2024/6/10', price: '', hours: '', prepaidInput: '', progress: '把', next: '', homework: '', status: '' }]);
  });
  test('搬回在學的年份：問最後一堂沒寫年份的那列，往前推並存起來', () => {
    const cls = ['11/5 1000', '12/20', 'X', '1/8', '停課'].map(time => ({ time }));
    assert.strictEqual(run2('stdOldYearRow', cls), 3);
    const out = run2('(function(c){ const r = stdOldDateClasses(c, 3, 2023); return { c, r }; })', cls);
    assert.deepStrictEqual(out.c.map(x => x.ymd || ''), ['2022-11-05', '2022-12-20', '', '2023-01-08', '']);
    assert.deepStrictEqual(out.r, { first: '2022-11-05', last: '2023-01-08' });
    assert.strictEqual(run2('stdOldYearRow', [{ time: '3/1' }, { time: '2024/3/8' }]), -1);
    assert.strictEqual(run2('stdOldYearRow', [{ time: '停課' }]), -1);
  });

  const merge = (a, b, o) => run2('stdOldMergePlan', a, b, o);
  const mA = { name: 'Ana', sheet: '舊1', notes: ['備A'], info: { 年齡: '30', 目標: 'HSK3' }, extra: [], lessons: [{ t: '12/20', g: 'A1' }, { t: 'X' }, { t: '1/10', g: 'A2' }] };
  const mB = { name: 'Beto', sheet: '舊2', notes: [], info: { 目標: '旅行', 國籍: '智利' }, extra: ['x'], lessons: [{ t: '2023/12/25 1000', g: 'B1' }, { t: '2024/3/1', g: 'B2' }] };
  test('合併：兩邊時間能確定就照時間排、補上年份、沒日期的跟著前一堂；原本兩筆不變', () => {
    const before = JSON.stringify([mA, mB]);
    assert.strictEqual(merge(mA, mB, { keep: 'a' }).student, null);
    const r = merge(mA, mB, { keep: 'a', yearA: '2024' });
    assert.strictEqual(r.byTime, true);
    assert.deepStrictEqual(r.student.lessons.map(c => c.t), ['2023/12/20', 'X', '2023/12/25 1000', '2024/1/10', '2024/3/1']);
    assert.deepStrictEqual([r.first, r.last], ['2023-12-20', '2024-03-01']);
    assert.strictEqual(JSON.stringify([mA, mB]), before);
    assert.strictEqual(merge(mA, mB, { yearA: '2999' }).ta.bad, true);
  });
  test('合併：基本資料和備註兩邊都留、可選名字、另一個名字記在備註', () => {
    const s = merge(mA, mB, { keep: 'b', first: 'a' }).student;
    assert.strictEqual(s.name, 'Beto');
    assert.deepStrictEqual(s.info, { 年齡: '30', 國籍: '智利', 目標: 'HSK3\n旅行' });
    assert.deepStrictEqual([s.notes, s.extra, s.sheet], [['備A', 'Ana'], ['x'], '舊1、舊2']);
  });
  test('合併：時間不能確定時照選的順序；一樣的課只放一次，再合併一次不會重複', () => {
    assert.deepStrictEqual(merge(mA, mB, { first: 'b' }).student.lessons.map(c => c.g || c.t), ['B1', 'B2', 'A1', 'X', 'A2']);
    const once = merge(mA, mB, { yearA: '2024' }).student;
    const again = merge(once, mB, {});
    assert.deepStrictEqual([again.byTime, again.skipped, again.student.lessons.length], [true, 2, 5]);
    assert.deepStrictEqual(again.student.info, once.info);
    assert.strictEqual(merge(mA, mA, { first: 'a' }).student.lessons.length, 4);
  });

  /* ---------- Zoom 自動建立會議 ---------- */
  const zmSrc = fs.readFileSync(path.join(root, 'apps-script', 'ZoomMeetings.gs'), 'utf8');
  const zm = vm.createContext({ Date, String, Object, Array, Number, parseInt, isNaN, RegExp });
  vm.runInContext(fn(wr, 'wrResolveTitle') + '\n' + between(zmSrc, 'const ZM_DAYS', '// ---------- Firestore') + '\nthis.plan = zmPlan;', zm);
  const now = Date.parse('2026-12-15T09:00:00+08:00');
  const students = { a: { basic: { name: 'Ana' } }, b: { basic: { name: 'Alberto(MX)', ttKeys: 'Alberto墨西哥' } } };
  const ev = (key, date, time, title, extra) => Object.assign({ key, date, startTime: time, endTime: '23:00', title, allDay: false }, extra);
  const link = (date, start, extra) => Object.assign({ id: '1', url: 'u', topic: 'Ana', date, start, minutes: 60 }, extra);
  const plan = (events, links, marks) => JSON.parse(JSON.stringify(zm.plan(events, marks || {}, students, links || {}, now)));
  const one = (date, time) => [ev('k', date, time, 'Ana', { endTime: String(+time.slice(0, 2) + 1).padStart(2, '0') + time.slice(2) })];
  test('Zoom：只建未來 7 天內、還沒開始的課', () => {
    const p = plan([ev('past', '2026-12-15', '08:00', 'Ana'), ev('in', '2026-12-22', '08:00', 'Ana'), ev('out', '2026-12-22', '10:00', 'Ana')]);
    assert.deepStrictEqual(p.create.map(w => w.key), ['in']);
  });
  test('Zoom：整天行程、請假、沒上課有付錢不建；認不出的列出來', () => {
    const p = plan([ev('d', '2026-12-16', '', 'Ana', { allDay: true }), ev('l', '2026-12-16', '10:00', 'Ana'), ev('p', '2026-12-16', '11:00', 'Ana'), ev('x', '2026-12-16', '12:00', '看牙')], {}, { l: { leave: true }, p: { paidAbsence: true } });
    assert.deepStrictEqual([p.create, p.unmatched.length], [[], 1]);
  });
  test('Zoom：會議名稱沿用現在 Zoom 上的叫法、長度照課表', () => {
    const p = plan([ev('k', '2026-12-16', '10:00', 'Alberto墨西哥', { endTime: '11:30' })]);
    assert.deepStrictEqual([p.create[0].topic, p.create[0].minutes], ['Alberto', 90]);
  });
  test('Zoom：建過且沒變動 → 什麼都不做', () => {
    const p = plan(one('2026-12-16', '10:00'), { k: link('2026-12-16', '10:00') });
    assert.deepStrictEqual([p.create, p.update, p.remove, p.forget], [[], [], [], []]);
  });
  test('Zoom：改時間（就算移到 7 天以後）→ 改同一個會議', () => {
    const p = plan(one('2026-12-30', '14:00'), { k: link('2026-12-16', '10:00') });
    assert.deepStrictEqual([p.create.length, p.update[0].date, p.remove.length], [0, '2026-12-30', 0]);
  });
  test('Zoom：課取消或請假 → 刪掉還沒上的會議', () => {
    assert.deepStrictEqual(plan([], { k: link('2026-12-16', '10:00') }).remove, ['k']);
    assert.deepStrictEqual(plan(one('2026-12-16', '10:00'), { k: link('2026-12-16', '10:00') }, { k: { leave: true } }).remove, ['k']);
  });
  test('Zoom：已經開始或上完的課不刪；超過一天只清紀錄', () => {
    const p = plan([], { now: link('2026-12-15', '08:30'), old: link('2026-12-13', '10:00') });
    assert.deepStrictEqual([p.remove, p.forget], [[], ['old']]);
  });

  console.log('\n課表新增學生 → 詢問是否建立學生上課狀況檔案');
  {
    const ctx = vm.createContext({ Object, String, confirm: () => true });
    vm.runInContext([
      'var stdCloudLoaded = true; var stdDb = { a: { isArchived: false, basic: { name: "Alexa" } }, b: { isArchived: true, basic: { name: "Megan" } } };',
      fn(html, 'stdNameKey'), fn(html, 'stdShouldOfferFile'), fn(html, 'stdOfferCreateFile'),
      'var created = []; function stdCreateFromSchedule(n){ created.push(n); }'
    ].join('\n'), ctx);
    const offer = (n, was) => ctx.stdShouldOfferFile(n, was);
    test('全新名字 → 要問', () => assert.strictEqual(offer('Pedro', false), true));
    test('名字前後有空白也算同一個名字（不重複問）', () => assert.strictEqual(offer(' Alexa ', false), false));
    test('已有在學檔案 → 不問', () => assert.strictEqual(offer('Alexa', false), false));
    test('檔案在「無緣的學生」→ 不問（也不會自動恢復）', () => assert.strictEqual(offer('Megan', false), false));
    test('請假標記 X、空名字 → 不問', () => { assert.strictEqual(offer('X', false), false); assert.strictEqual(offer('  ', false), false); });
    test('課表上本來就有這個名字（多排一堂課）→ 不問', () => assert.strictEqual(offer('Pedro', true), false));
    test('雲端資料還沒載入完 → 不問', () => { ctx.stdCloudLoaded = false; assert.strictEqual(offer('Pedro', false), false); ctx.stdCloudLoaded = true; });
    test('按確定 → 建立檔案；按取消 → 不建立', () => {
      ctx.stdOfferCreateFile('Pedro', false);
      assert.strictEqual(JSON.stringify(ctx.created), '["Pedro"]');
      ctx.confirm = () => false; ctx.stdOfferCreateFile('Lucia', false);
      assert.strictEqual(JSON.stringify(ctx.created), '["Pedro"]');
    });
  }

  console.log('\n年度回顧（annual-review.js）');
  {
    const ctx = vm.createContext({ Object, String, Number, Math, Array, Set, parseFloat, isNaN });
    vm.runInContext(fs.readFileSync(path.join(root, 'annual-review.js'), 'utf8'), ctx);
    const c = (time, ymd, extra) => Object.assign({ time, ymd, progress: '把' }, extra || {});
    const src = {
      today: '2026-10-24', classDates: cs => cs.map(x => x.ymd), isFuture: () => false,
      startMin: web.stdZoomStartMin, endMin: web.stdZoomEndMin, tzOf: id => id,
      goals: { 115: 1000 }, studentInfo: { A: { nat: 'mx' } },
      incomeData: { '2026-03-01': ['600', '600', ''], '2026-04-01': ['500'], '2025-10-24': ['1000'], '2025-10-25': ['9999'] },
      stdDb: {
        a: { basic: { name: 'A', nationality: '墨西哥', startDate: '2024-02-01' }, classes: [
          c('3/1 1000-1130', '2026-03-01'), c('3/1 1400-1430', '2026-03-01'), c('5/2 1000-1100', '2025-05-02'),
          c('4/1 1000-1100', '2026-04-01', { progress: '沒上課有付錢' }), c('4/2 1000-1100', '2026-04-02', { pending: true }), c('12/1 1000-1100', '2026-12-01')] },
        b: { basic: { name: 'B' }, classes: [c('6/1 1000-1100', '2026-06-01')] },
        z: { basic: { name: 'Z' }, classes: [c('6/1 1000-1100', '2023-06-01')] }
      }
    };
    const r = ctx.arCompute(2026, src);
    test('只算今年、已到、已確認、有上課的課', () => assert.strictEqual(r.lessons, 3));
    test('時數照上課時間算', () => assert.strictEqual(r.hours, 3));
    test('這一年沒上課的學生不算', () => assert.strictEqual(r.students, 2));
    test('最忙的月份與日子', () => assert.deepStrictEqual([r.busiestMonth, r.busiestDay.d, r.busiestDay.n], [3, '2026-03-01', 2]));
    test('收入，去年只比到同一天', () => assert.deepStrictEqual([r.income, r.prevIncome, r.avg], [1700, 1000, 567]));
    test('達成目標的月數', () => assert.strictEqual(r.goalMonths, 1));
    test('新學生、沒填起始日、沒填國籍', () => assert.strictEqual(JSON.stringify([r.newcomers, r.noStartDate, r.noCountry]), '[["B"],["B"],["B"]]'));
    test('收入最高月份', () => assert.strictEqual(JSON.stringify(r.bestMonth), '{"m":3,"v":1200}'));
    test('達標月份列表', () => assert.strictEqual(JSON.stringify(r.goalList), '[3]'));
    test('里程碑：學生滿 2 年以上、今年第一堂，最多 5 筆，依日期排', () => {
      const t = r.milestones.map(m => m.t + ':' + m.d);
      assert.strictEqual(JSON.stringify(t), '["anniv:2026-02-01","first:2026-03-01"]');
      assert.ok(r.milestones.length <= 5);
    });
    test('里程碑：跟某位學生上滿 100 堂、累計整千堂', () => {
      const many = []; for (let i = 0; i < 100; i++) many.push(c('1/1 1000-1100', '2026-01-' + String(1 + i % 28).padStart(2, '0')));
      const inc = {}; for (let i = 0; i < 1000; i++) inc['2026-02-' + String(1 + i % 28).padStart(2, '0')] = (inc['2026-02-' + String(1 + i % 28).padStart(2, '0')] || []).concat('1');
      const r2 = ctx.arCompute(2026, Object.assign({}, src, { stdDb: { a: { basic: { name: 'A' }, classes: many } }, incomeData: inc }));
      const types = r2.milestones.map(m => m.t);
      assert.ok(types.includes('stu') && types.includes('total'));
    });
    test('西文版國名：中國、秘魯（兩種寫法）都有翻譯', () => {
      const src = fs.readFileSync(path.join(root, 'annual-review.js'), 'utf8');
      const map = vm.runInNewContext('(' + src.match(/ES_COUNTRY = (\{.*?\});/)[1] + ')');
      assert.deepStrictEqual(['中國', '秘魯', '祕魯'].map(k => map[k]), ['China', 'Perú', 'Perú']);
    });
    test('完全沒資料不會壞', () => assert.strictEqual(ctx.arCompute(2026, Object.assign({}, src, { stdDb: {}, incomeData: {} })).lessons, 0));
  }

  console.log('\n' + (failed ? '有 ' + failed + ' 項沒通過（通過 ' + passed + ' 項）' : '全部通過（' + passed + ' 項）') + '\n');
  process.exit(failed ? 1 : 0);
})();
