/* ============================================================
   🗂️ 舊資料：很早以前停課學生的 Excel 紀錄（可修改、刪一位、搬回在學學生）
   - 在「無緣的學生」最右邊的「舊資料」分頁選 Excel，程式直接讀原本的版面。
   - 存在雲端另一格 users/{uid}/ttMeta/oldRecords（只有本人讀得到），
     不放在學生資料 studentRecords 裡；「完整備份」會包含它。
   - 日期照檔案寫的顯示，不推算年份。
   這個檔案裡不放任何學生資料。

   Excel 版面：A 欄是欄位名稱（名字、年齡…時間、價格…上課狀況），一欄是一堂課，
   學生由左往右接在一起，名字寫在他第一堂那一欄；一個分頁可以上下疊好幾區。
============================================================ */
const OLD_INFO_LABELS = ['年齡', '國籍', '職業', '興趣', '念過中文嗎', '念了多久', '為什麼想學中文', '目標', '基本狀況'];
const OLD_LESSON_LABELS = [['時間', 't'], ['價格', 'p'], ['累積時數', 'h'], ['課程進度', 'g'], ['下次進度', 'n'], ['作業', 'w'], ['上課狀況', 's']];
const OLD_COLUMNS = [['t', '時間'], ['p', '價格'], ['h', '累積時數'], ['m', '備註'], ['g', '課程進度'], ['n', '下次進度'], ['w', '作業'], ['s', '上課狀況']];
const OLD_SEARCH_KEYS = { progress: 'g', homework: 'w', next: 'n', status: 's' };
const OLD_MAX_BYTES = 1000000;   // 雲端一格約 1MB
const OLD_CONFLICT_MSG = '⚠ 舊資料在別的裝置（或別的分頁）剛改過，為了不蓋掉，這次沒有存。請記下要改的內容，按「取消」後再改一次。';

/* ---------- 讀 Excel ---------- */

/* aoa＝整個分頁的格子（字串），[列][欄]，從 A1 開始。回傳這個分頁裡的學生 */
function stdOldParseSheet(aoa, sheetName){
    const cell = (r, c) => String((aoa[r] && aoa[r][c] != null) ? aoa[r][c] : '').replace(/\r\n?/g, '\n').trim();
    const rowCount = aoa.length;
    const colCount = aoa.reduce((m, row) => Math.max(m, row ? row.length : 0), 0);
    const nameRows = [];
    for(let r = 0; r < rowCount; r++) if(cell(r, 0) === '名字') nameRows.push(r);
    if(!nameRows.length) return [];

    // 第一區上面的名單（用來認出哪些名字格是學生）
    const index = new Set();
    for(let r = 0; r < nameRows[0]; r++) for(let c = 0; c < colCount; c++){ const v = cell(r, c); if(v) index.add(v.toLowerCase()); }

    const out = [];
    nameRows.forEach((top, bi) => {
        const end = bi + 1 < nameRows.length ? nameRows[bi + 1] : rowCount;   // 不含
        const at = {};
        for(let r = top + 1; r < end; r++){ const a = cell(r, 0); if(a && !(a in at)) at[a] = r; }
        if(!('時間' in at)) return;
        const timeRow = at['時間'];

        // 每個欄位名稱佔哪幾列（到下一個欄位名稱之前）
        const span = (labels, limit) => {
            const found = labels.filter(l => l in at).sort((a, b) => at[a] - at[b]);
            const res = {};
            found.forEach((l, i) => {
                const stop = i + 1 < found.length ? at[found[i + 1]] : limit;
                res[l] = [];
                for(let r = at[l]; r < stop; r++) res[l].push(r);
            });
            return res;
        };
        const infoSpan = span(OLD_INFO_LABELS, timeRow);
        const lessonSpan = span(OLD_LESSON_LABELS.map(x => x[0]), end);
        // 「基本狀況」只算自己那一列；它和「時間」之間是每一堂的備註（預付幾堂、倒數…）
        const infoRows = Object.keys(infoSpan).reduce((a, l) => a.concat(infoSpan[l]), []);
        let memoStart;
        if('基本狀況' in at){ infoSpan['基本狀況'] = [at['基本狀況']]; memoStart = at['基本狀況'] + 1; }
        else memoStart = infoRows.length ? Math.max.apply(null, infoRows) + 1 : top + 1;
        const memoRows = [];
        for(let r = memoStart; r < timeRow; r++) memoRows.push(r);

        const join = (rows, c, sep) => rows.map(r => cell(r, c)).filter(Boolean).join(sep || '\n');

        // 一欄一欄分給學生
        const groups = [];
        let cur = null;
        for(let c = 1; c < colCount; c++){
            const nm = cell(top, c);
            if(nm === '名字' || cell(timeRow, c) === '時間') continue;   // 中間重貼的欄位名稱
            if(nm){
                const hours = ('累積時數' in at) ? cell(at['累積時數'], c) : '';
                const restart = /^(試教|试教|試聽|试听)/.test(hours) || (/^\d+(\.\d+)?$/.test(hours) && Number(hours) <= 1);
                const filled = OLD_INFO_LABELS.filter(l => (l in at) && cell(at[l], c)).length;
                const accounting = /^(預付|预付|付款|錢包|钱包|已經上|已经上|剩餘|剩余)/.test(nm);
                // 名單裡有、堂數從頭算、或填了好幾項基本資料＝新學生；不然是上一位的備註（中文名、生日、家長名字…）
                if(!cur || (!accounting && (index.has(nm.toLowerCase()) || restart || filled >= 2))){
                    cur = { name: nm.replace(/\s+/g, ' '), cols: [], notes: [] };
                    groups.push(cur);
                } else if(cur.notes.indexOf(nm) < 0) cur.notes.push(nm);
            }
            if(!cur){
                const used = memoRows.concat(Object.keys(lessonSpan).reduce((a, l) => a.concat(lessonSpan[l]), [])).some(r => cell(r, c));
                if(!used) continue;
                cur = { name: '（沒寫名字）', cols: [], notes: [] };
                groups.push(cur);
            }
            cur.cols.push(c);
        }

        groups.forEach(g => {
            const info = {}, extra = [];
            const addExtra = v => { if(v && extra.indexOf(v) < 0) extra.push(v); };
            Object.keys(infoSpan).sort((a, b) => at[a] - at[b]).forEach(l => {
                g.cols.forEach(c => {
                    const v = join(infoSpan[l], c);
                    if(!v) return;
                    if(!(l in info)) info[l] = v;                // 名字那一欄優先，沒有就用右邊第一個
                    else if(info[l] !== v) addExtra(v);
                });
            });
            const lessons = [];
            g.cols.forEach(c => {
                const o = {};
                const memo = join(memoRows, c, ' ／ ');
                if(memo) o.m = memo;
                OLD_LESSON_LABELS.forEach(([label, key]) => {
                    if(!lessonSpan[label]) return;
                    let v = join(lessonSpan[label], c);
                    if(key === 't') v = v.replace(/[ \t\u3000]{2,}/g, ' ');   // 時間欄裡一長串空格縮成一格
                    if(v) o[key] = v;
                });
                if(Object.keys(o).length) lessons.push(o);
            });
            out.push({ name: g.name, sheet: sheetName, notes: g.notes, info, extra, lessons });
        });
    });
    return out;
}

/* SheetJS 讀進來的整本 Excel → { students, sheets:[有讀到的分頁] }。沒有「名字」「時間」版面的分頁會跳過 */
function stdOldParseWorkbook(wb, XLSXLib){
    const students = [], sheets = [];
    (wb.SheetNames || []).forEach(name => {
        const ws = wb.Sheets[name];
        if(!ws || !ws['!ref']) return;
        const range = XLSXLib.utils.decode_range(ws['!ref']);
        range.s = { r: 0, c: 0 };
        const aoa = XLSXLib.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true, range });
        const found = stdOldParseSheet(aoa, name);
        if(found.length){ sheets.push(name); students.push.apply(students, found); }
    });
    return { students, sheets };
}

function stdOldCountLessons(students){
    return students.reduce((n, s) => n + s.lessons.length, 0);
}

/* 畫面上的名字：同名的在後面加（1）（2），照檔案裡出現的順序 */
function stdOldLabels(students){
    const total = {}, seen = {};
    students.forEach(s => { const k = s.name.toLowerCase(); total[k] = (total[k] || 0) + 1; });
    return students.map(s => {
        const k = s.name.toLowerCase();
        seen[k] = (seen[k] || 0) + 1;
        return total[k] > 1 ? s.name + '（' + seen[k] + '）' : s.name;
    });
}

/* 在舊資料裡找：規則和一般搜尋一樣（每個詞都要在勾選的欄位裡出現）。同一位學生的課由後往前列 */
function stdOldSearch(students, terms, fields){
    if(!terms.length || !fields.length) return [];
    const labels = stdOldLabels(students);
    const out = [];
    students.forEach((s, si) => {
        const lessons = [];
        s.lessons.forEach((c, index) => {
            const norms = fields.map(f => ({ f, text: c[OLD_SEARCH_KEYS[f]] || '' })).map(x => ({ f: x.f, text: x.text, t: stdSearchNorm(x.text).text }));
            if(!terms.every(t => norms.some(n => n.t.indexOf(t) >= 0))) return;
            const hits = norms.filter(n => terms.some(t => n.t.indexOf(t) >= 0)).map(n => ({ field: n.f, text: n.text }));
            lessons.push({ index, time: c.t || '', hits });
        });
        if(lessons.length) out.push({ si, name: labels[si], lessons: lessons.reverse() });
    });
    out.sort((a, b) => stdCompareStudentNames(a.name, b.name));
    return out;
}

/* ---------- 修改後整理、轉成一般學生 ---------- */

/* 去掉空白內容；整堂都清空的課就不留（等於刪掉那一堂） */
function stdOldCleanStudent(s){
    const text = v => String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim();
    const list = a => (Array.isArray(a) ? a : []).map(text).filter(Boolean);
    const info = {};
    OLD_INFO_LABELS.forEach(l => { const v = text(s.info && s.info[l]); if(v) info[l] = v; });
    const lessons = (Array.isArray(s.lessons) ? s.lessons : []).map(c => {
        const o = {};
        OLD_COLUMNS.forEach(([k]) => { const v = text(c && c[k]); if(v) o[k] = v; });
        return o;
    }).filter(o => Object.keys(o).length);
    return { name: text(s.name), sheet: text(s.sheet), notes: list(s.notes), info, extra: list(s.extra), lessons };
}

/* 時間欄搬到一般學生時：換行改成空格；Excel 把日期存成數字（例如 45453）的換回年/月/日 */
function stdOldTimeText(t){
    const v = String(t || '').replace(/\s*\n\s*/g, ' ').trim();
    if(/^4\d{4}$/.test(v)){
        const d = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000);
        return d.getUTCFullYear() + '/' + (d.getUTCMonth() + 1) + '/' + d.getUTCDate();
    }
    return v;
}

/* 舊資料的一位學生 → 「學生上課狀況」的格式。預付欄一律空白（舊的預付堂數不該跳出收款提醒） */
function stdOldToStudent(s){
    const line = v => String(v || '').replace(/\s*\n\s*/g, ' ／ ');
    const info = s.info || {};
    const remarks = [];
    if(info['基本狀況']) remarks.push(info['基本狀況']);
    if(s.notes && s.notes.length) remarks.push('舊備註（名字旁）：' + s.notes.join('、'));
    if(s.extra && s.extra.length) remarks.push('舊備註（其他）：' + s.extra.map(line).join('、'));
    const loose = [];
    const classes = [];
    (s.lessons || []).forEach(c => {
        // 備註裡只有數字的是預付倒數，不帶過去
        const memo = String(c.m || '').split(/\s*／\s*|\n/).filter(x => x.trim() && !/^-?\d+$/.test(x.trim())).join(' ／ ');
        if(!['t', 'p', 'h', 'g', 'n', 'w', 's'].some(k => c[k])){
            if(memo && loose.indexOf(memo) < 0) loose.push(memo);
            return;
        }
        classes.push({
            time: stdOldTimeText(c.t), price: line(c.p), hours: line(c.h), prepaidInput: '',
            progress: c.g || '', next: c.n || '', homework: c.w || '',
            status: [c.s || '', memo ? '舊備註：' + memo : ''].filter(Boolean).join('\n')
        });
    });
    if(loose.length) remarks.push('舊備註（課堂旁）：' + loose.join('、'));
    return {
        isArchived: false,
        basic: {
            name: s.name, age: line(info['年齡']), nationality: line(info['國籍']), occupation: line(info['職業']),
            hobby: line(info['興趣']), studied: line(info['念過中文嗎']), duration: line(info['念了多久']),
            reason: line(info['為什麼想學中文']), goal: line(info['目標']), status: remarks.join('\n')
        },
        classes
    };
}

/* 最後一堂「有月日、沒寫年份」的是第幾列（要問使用者年份的那一列）；都寫了年份或沒有日期就回傳 -1 */
function stdOldYearRow(classes){
    for(let i = classes.length - 1; i >= 0; i--){
        const p = stdParseMD(classes[i].time);
        if(p) return p.y ? -1 : i;
    }
    return -1;
}

/* 用使用者填的年份往前推每一堂的日期，存進 ymd（之後不會跳「確認年份」）。回傳日期範圍 */
function stdOldDateClasses(classes, row, year){
    const res = stdResolveDates(classes.map((c, i) => ({ time: c.time, forceY: i === row ? year : undefined })));
    const dates = [];
    res.forEach((r, i) => {
        if(!r) return;
        if(r.src !== 'text') classes[i].ymd = r.iso;
        dates.push(r.iso);
    });
    dates.sort();
    return { first: dates[0] || '', last: dates[dates.length - 1] || '' };
}

/* ---------- 合併兩筆舊資料 ---------- */

/* 一筆紀錄的時間能不能確定。最後一堂有日期的沒寫年份時要填 year；
   能確定時回傳每堂的課（沒寫年份的補上年份）和排序用的日期（沒日期的課跟著它前一堂） */
function stdOldTimeline(s, year){
    const rows = s.lessons.map(c => ({ time: stdOldTimeText(c.t) }));
    if(!rows.some(r => stdParseMD(r.time))) return { ok: false, row: -1, has: false };
    const row = stdOldYearRow(rows);
    if(row >= 0){
        const v = String(year || '').trim();
        if(!v) return { ok: false, row, has: true };
        const p = stdParseMD(rows[row].time), y = Number(v);
        if(!/^\d{4}$/.test(v) || y < 2000 || new Date(y, p.mo - 1, p.da).getTime() > Date.now()) return { ok: false, row, has: true, bad: true };
        rows[row].forceY = y;
    }
    const res = stdResolveDates(rows);
    const lessons = s.lessons.map((c, i) => {
        if(!res[i]) return c;
        if(!stdParseMD(rows[i].time).y) return Object.assign({}, c, { t: res[i].iso.slice(0, 4) + '/' + String(c.t).trim() });
        return /^4\d{4}$/.test(String(c.t).trim()) ? Object.assign({}, c, { t: rows[i].time }) : c;
    });
    let carry = (res.find(Boolean) || {}).iso;
    const keys = res.map(r => { if(r) carry = r.iso; return carry; });
    const known = res.filter(Boolean).map(r => r.iso).sort();
    return { ok: true, row, has: true, lessons, keys, first: known[0], last: known[known.length - 1] };
}

/* 把 b 併進 a（兩筆原本的資料都不動，回傳新的一筆）。
   opts：{ keep:'a'|'b'（用誰的名字）, yearA, yearB, first:'a'|'b'（時間不能確定時哪一段排前面） }
   兩邊時間都能確定就照時間排；有日期而且內容完全一樣的課不重複放。排序方式還沒決定時 student 是 null */
function stdOldMergePlan(a, b, opts){
    const ta = stdOldTimeline(a, opts.yearA), tb = stdOldTimeline(b, opts.yearB);
    const byTime = ta.ok && tb.ok;
    const la = byTime ? ta.lessons : a.lessons, lb = byTime ? tb.lessons : b.lessons;
    const same = c => JSON.stringify(OLD_COLUMNS.map(([k]) => k === 't' ? stdOldTimeText(c.t) : String(c[k] || '').trim()));
    const left = new Map();
    la.forEach(c => { const k = same(c); left.set(k, (left.get(k) || 0) + 1); });
    const dup = lb.map(c => {
        const k = same(c);
        if(!stdParseMD(stdOldTimeText(c.t)) || !left.get(k)) return false;
        left.set(k, left.get(k) - 1);
        return true;
    });
    const out = { ta, tb, byTime, skipped: dup.filter(Boolean).length, student: null };
    let lessons;
    if(byTime){
        const all = la.map((c, i) => ({ c, key: ta.keys[i] })).concat(lb.map((c, i) => ({ c, key: tb.keys[i], dup: dup[i] })).filter(x => !x.dup));
        lessons = all.sort((x, y) => x.key < y.key ? -1 : x.key > y.key ? 1 : 0).map(x => x.c);
        out.first = ta.first < tb.first ? ta.first : tb.first;
        out.last = ta.last > tb.last ? ta.last : tb.last;
    } else {
        if(opts.first !== 'a' && opts.first !== 'b') return out;
        const rest = lb.filter((c, i) => !dup[i]);
        lessons = opts.first === 'a' ? la.concat(rest) : rest.concat(la);
    }
    const info = {};
    OLD_INFO_LABELS.forEach(l => {
        const x = (a.info && a.info[l]) || '', y = (b.info && b.info[l]) || '';
        const has = x.split('\n');
        const add = y.split('\n').filter(v => v && has.indexOf(v) < 0);
        const v = [x].concat(add).filter(Boolean).join('\n');
        if(v) info[l] = v;
    });
    const name = opts.keep === 'b' ? b.name : a.name;
    const uniq = list => list.filter((v, i) => v && list.indexOf(v) === i);
    out.student = stdOldCleanStudent({
        name,
        sheet: uniq([a.sheet, b.sheet].join('、').split('、')).join('、'),
        notes: uniq([].concat(a.notes || [], b.notes || [], [a.name, b.name])).filter(v => v !== name),
        info,
        extra: uniq([].concat(a.extra || [], b.extra || [])),
        lessons
    });
    return out;
}

/* ---------- 雲端 ---------- */
let stdOld = { uid: null, unsub: null, status: 'idle', students: [], fileName: '', updatedAt: 0 };   // status: idle／loading／ready／error
let stdOldOpen = false;       // 現在是不是停在「舊資料」分頁
let stdOldSel = -1;           // 正在看第幾位
let stdOldPending = null;     // 選好檔案、還沒按確認上傳的內容
let stdOldMsg = '';
let stdOldBusy = false;
let stdOldFlash = null;       // { si, index }：從搜尋跳過來要框起來的那一堂
let stdOldOwnWrite = 0;       // 自己剛寫上雲端的更新時間（自己改的不用跳回沒選名字）
let stdOldMerge = null;       // 合併中：{ si, other, keep, yearA, yearB, first, base, token }
let stdOldEdit = null;        // 編輯中：{ si, draft, base（開始編輯時雲端的更新時間）, dirty, token }

function stdOldRef(){
    if(!window.ledgerUid) return null;
    return window.firebaseDoc(window.firebaseDb, 'users', window.ledgerUid, 'ttMeta', 'oldRecords');
}

/* 第一次用到才讀雲端，之後有變動會自動更新（別的裝置重新上傳也看得到） */
function stdOldListen(){
    const uid = window.ledgerUid;
    if(!uid) return;
    if(stdOld.uid === uid && stdOld.unsub && stdOld.status !== 'error') return;
    if(stdOld.unsub) stdOld.unsub();
    stdOld = { uid, unsub: null, status: 'loading', students: [], fileName: '', updatedAt: 0 };
    const mine = stdOld;
    mine.unsub = window.firebaseOnSnapshot(stdOldRef(), snap => {
        if(stdOld !== mine) return;
        try {
            const d = snap.exists() ? snap.data() : null;
            const students = d && d.json ? JSON.parse(d.json).students : [];
            const at = (d && d.updatedAt) || 0;
            if(at !== mine.updatedAt && at !== stdOldOwnWrite){ stdOldSel = -1; stdOldFlash = null; }
            mine.students = Array.isArray(students) ? students : [];
            mine.fileName = (d && d.fileName) || '';
            mine.updatedAt = (d && d.updatedAt) || 0;
            mine.status = 'ready';
        } catch(e){ console.error(e); mine.status = 'error'; }
        stdOldChanged();
    }, err => {
        console.error(err);
        if(stdOld !== mine) return;
        mine.status = 'error';
        stdOldChanged();
    });
}

/* 登出時清掉 */
function stdOldReset(){
    if(stdOld.unsub) stdOld.unsub();
    stdOld = { uid: null, unsub: null, status: 'idle', students: [], fileName: '', updatedAt: 0 };
    stdOldSel = -1; stdOldPending = null; stdOldMsg = ''; stdOldBusy = false; stdOldFlash = null; stdOldEdit = null; stdOldMerge = null;
    ['stdOldBody', 'stdOldActions'].forEach(i => { const el = document.getElementById(i); if(el) el.innerHTML = ''; });
}

function stdOldChanged(){
    if(stdOldEdit && stdOld.status === 'ready' && stdOld.updatedAt !== stdOldEdit.base && !stdOldBusy) stdOldMsg = OLD_CONFLICT_MSG;
    if(stdOldMerge && stdOld.status === 'ready' && stdOld.updatedAt !== stdOldMerge.base && !stdOldBusy){
        stdOldMerge = null;
        stdOldMsg = '⚠ 舊資料剛在別處改過，合併取消了。要合併請重新選。';
    }
    stdOldRender();
    if(typeof stdSearchRefresh === 'function') stdSearchRefresh();
}

function stdOldPickFile(){
    const input = document.getElementById('stdOldFile');
    if(input){ input.value = ''; input.click(); }
}

function stdOldFileChosen(input){
    const file = input.files && input.files[0];
    if(!file) return;
    if(typeof XLSX === 'undefined'){ stdOldMsg = '⚠ 讀 Excel 的工具沒有載入成功，請重新整理頁面再試。'; stdOldRender(); return; }
    stdOldPending = null; stdOldMsg = '讀取中…'; stdOldRender();
    const reader = new FileReader();
    reader.onerror = () => { stdOldMsg = '⚠ 檔案讀不出來，請再選一次。'; stdOldRender(); };
    reader.onload = () => {
        try {
            const wb = XLSX.read(new Uint8Array(reader.result), { type: 'array' });
            const res = stdOldParseWorkbook(wb, XLSX);
            if(!res.students.length) stdOldMsg = '⚠ 這個檔案裡找不到 A 欄寫「名字」「時間」的版面，沒有讀到學生。';
            else { stdOldPending = { fileName: file.name, students: res.students, sheets: res.sheets }; stdOldMsg = ''; }
        } catch(e){ console.error(e); stdOldMsg = '⚠ 這個檔案打不開，請確認是 Excel 檔。'; }
        stdOldRender();
    };
    reader.readAsArrayBuffer(file);
}

function stdOldCancel(){
    stdOldPending = null; stdOldMsg = ''; stdOldRender();
}

async function stdOldUpload(){
    const ref = stdOldRef();
    if(!stdOldPending || !ref || stdOldBusy) return;
    const p = stdOldPending;
    const json = JSON.stringify({ students: p.students });
    const bytes = new TextEncoder().encode(json).length;
    if(bytes > OLD_MAX_BYTES){ stdOldMsg = '⚠ 資料太大（' + Math.round(bytes / 1024) + ' KB），超過雲端一格的上限，沒有上傳。請告訴 Claude 幫你拆開存放。'; stdOldRender(); return; }
    stdOldBusy = true; stdOldMsg = '上傳中…'; stdOldRender();
    try {
        await window.firebaseSetDoc(ref, { v: 1, json, fileName: p.fileName, students: p.students.length, lessons: stdOldCountLessons(p.students), updatedAt: Date.now() });
        stdOldPending = null; stdOldSel = -1; stdOldMsg = '✓ 已上傳。';
    } catch(e){
        console.error(e);
        stdOldMsg = '⚠ 上傳失敗：' + (e && e.code === 'permission-denied' ? '雲端權限不允許' : ((e && e.message) || e));
    }
    stdOldBusy = false;
    stdOldRender();
}

async function stdOldDelete(){
    const ref = stdOldRef();
    if(!ref || stdOldBusy) return;
    if(!confirm('要刪除雲端上的舊資料嗎？\n（你電腦裡的 Excel 檔不受影響，之後可以再上傳）')) return;
    stdOldBusy = true; stdOldMsg = '刪除中…'; stdOldRender();
    try { await window.firebaseDeleteDoc(ref); stdOldSel = -1; stdOldMsg = '已刪除舊資料。'; }
    catch(e){ console.error(e); stdOldMsg = '⚠ 刪除失敗：' + ((e && e.message) || e); }
    stdOldBusy = false;
    stdOldRender();
}

/* 改過的舊資料寫回雲端。base＝動手前看到的更新時間；雲端已經不是那一版就不寫，回傳 false */
async function stdOldWrite(students, base){
    const ref = stdOldRef();
    if(!ref) throw new Error('還沒登入');
    if(stdOld.updatedAt !== base) return false;
    const snap = await window.firebaseGetDoc(ref);
    if((snap.exists() ? ((snap.data() || {}).updatedAt || 0) : 0) !== base) return false;
    const json = JSON.stringify({ students });
    if(new TextEncoder().encode(json).length > OLD_MAX_BYTES) throw new Error('資料太大，超過雲端一格的上限');
    stdOldOwnWrite = Math.max(Date.now(), base + 1);
    await window.firebaseSetDoc(ref, { v: 1, json, fileName: stdOld.fileName, students: students.length, lessons: stdOldCountLessons(students), updatedAt: stdOldOwnWrite });
    return true;
}

async function stdOldDeleteStudent(){
    const si = stdOldSel, s = stdOld.students[si], base = stdOld.updatedAt;
    if(!s || stdOldBusy) return;
    const name = stdOldLabels(stdOld.students)[si];
    if(!confirm('要刪除「' + name + '」的舊資料嗎？（' + s.lessons.length + ' 堂）\n\n雲端上會刪掉、無法復原；Excel 檔不受影響，重新上傳同一份會再出現。')) return;
    stdOldBusy = true; stdOldMsg = '刪除中…'; stdOldRender();
    try {
        const ok = await stdOldWrite(stdOld.students.filter((x, i) => i !== si), base);
        stdOldMsg = ok ? '已刪除「' + name + '」。' : '⚠ 舊資料剛在別處改過，沒有刪除。請再點一次名字確認後重試。';
        if(ok) stdOldSel = -1;
    } catch(e){ console.error(e); stdOldMsg = '⚠ 刪除失敗：' + ((e && e.message) || e); }
    stdOldBusy = false;
    stdOldRender();
}

function stdOldStartEdit(){
    const s = stdOld.students[stdOldSel];
    if(!s || stdOldBusy) return;
    const draft = JSON.parse(JSON.stringify(s));
    draft.info = draft.info || {}; draft.notes = draft.notes || []; draft.extra = draft.extra || [];
    stdOldEdit = { si: stdOldSel, draft, base: stdOld.updatedAt, dirty: false, token: String(Date.now()) };
    stdOldMsg = ''; stdOldFlash = null;
    stdOldRender();
}

function stdOldInput(ev){
    const el = ev.target;
    if(stdOldMerge && el && el.dataset && el.dataset.merge) return stdOldMergeInput(el.dataset.merge, el.value);
    if(!stdOldEdit || !el || !el.dataset) return;
    const d = stdOldEdit.draft, k = el.dataset;
    if(k.k === 'name') d.name = el.value;
    else if(k.k === 'notes') d.notes = el.value.split('\n');
    else if(k.info !== undefined) d.info[k.info] = el.value;
    else if(k.extra !== undefined) d.extra[Number(k.extra)] = el.value;
    else if(k.row !== undefined) d.lessons[Number(k.row)][k.col] = el.value;
    else return;
    stdOldEdit.dirty = true;
}

/* 離開編輯。有沒存的修改會先問；回傳 false＝使用者要留下來 */
function stdOldLeaveEdit(){
    if(stdOldEdit && stdOldEdit.dirty && !confirm('還有沒儲存的修改，要放棄嗎？')) return false;
    stdOldEdit = null;
    return true;
}

function stdOldCancelEdit(){
    if(stdOldBusy) return;
    const si = stdOldEdit ? stdOldEdit.si : -1, stale = stdOldEdit && stdOldEdit.base !== stdOld.updatedAt;
    if(!stdOldLeaveEdit()) return;
    stdOldSel = stale ? -1 : si;
    stdOldMsg = '';
    stdOldRender();
}

async function stdOldSaveEdit(){
    const ed = stdOldEdit;
    if(!ed || stdOldBusy) return;
    const clean = stdOldCleanStudent(ed.draft);
    if(!clean.name){ alert('名字不能空白。'); return; }
    stdOldBusy = true; stdOldMsg = '儲存中…'; stdOldRender();
    try {
        const ok = await stdOldWrite(stdOld.students.map((x, i) => i === ed.si ? clean : x), ed.base);
        if(ok){ stdOldEdit = null; stdOldSel = ed.si; stdOldMsg = '✓ 已儲存。'; }
        else stdOldMsg = OLD_CONFLICT_MSG;
    } catch(e){ console.error(e); stdOldMsg = '⚠ 儲存失敗：' + ((e && e.message) || e); }
    stdOldBusy = false;
    stdOldRender();
}

if(typeof window !== 'undefined' && window.addEventListener){
    window.addEventListener('beforeunload', ev => { if(stdOldEdit && stdOldEdit.dirty){ ev.preventDefault(); ev.returnValue = ''; } });
}

/* 「回到在學學生」：連上課紀錄一起搬 */
async function stdOldToActive(){
    const si = stdOldSel, s = stdOld.students[si], base = stdOld.updatedAt;
    if(!s || stdOldBusy) return;
    if(!stdCloudLoaded){ alert('學生資料還沒同步完成，請稍等幾秒再試。'); return; }
    const key = stdNameKey(s.name);
    if(Object.keys(stdDb).some(id => stdNameKey(stdDb[id].basic && stdDb[id].basic.name) === key) &&
        !confirm('日誌裡已經有叫「' + s.name + '」的學生了。\n還是要再新增一位嗎？')) return;
    const student = stdOldToStudent(s);
    const row = stdOldYearRow(student.classes);
    let year;
    if(row >= 0){
        const when = student.classes[row].time;
        const input = prompt('「' + s.name + '」最後一堂有寫日期的是「' + when + '」。\n這是哪一年？（例如 2024）');
        if(input === null) return;
        year = Number(String(input).trim());
        const p = stdParseMD(when);
        if(!/^\d{4}$/.test(String(input).trim()) || year < 2000 || new Date(year, p.mo - 1, p.da).getTime() > Date.now()){
            alert('年份要填 4 位數，而且那一天不能在未來。沒有搬過去。');
            return;
        }
    }
    const range = stdOldDateClasses(student.classes, row, year);
    if(!confirm('把「' + s.name + '」搬回「在學學生」？\n上課紀錄 ' + student.classes.length + ' 堂' +
        (range.first ? '，' + range.first.replace(/-/g, '/') + ' ～ ' + range.last.replace(/-/g, '/') : '') +
        '\n\n日期範圍不對的話請按「取消」，再按「編輯」在那幾堂的時間前面寫上年份（例如 2023/3/4）。')) return;
    const id = 'std_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const bytes = new TextEncoder().encode(JSON.stringify({ data: Object.assign({}, stdDb, { [id]: student }), notes: stdNotes, renewTpl: stdRenewTpl || null })).length;
    if(bytes > CLOUD_DOC_LIMIT * 0.95){ alert('學生資料的雲端空間快滿了，沒有搬過去。請告訴 Claude 處理。'); return; }
    stdOldBusy = true; stdOldMsg = '搬移中…'; stdOldRender();
    stdDb[id] = student;
    let saved = false;
    try { clearTimeout(stdSaveTimer); saved = await stdSaveDataNow(); }
    catch(e){ console.error(e); }
    if(!saved){
        delete stdDb[id];
        stdOldBusy = false; stdOldMsg = '⚠ 沒有存成功，所以沒有搬過去。請看畫面上的提示，或重新整理後再試。'; stdOldRender();
        return;
    }
    stdOldMsg = '';
    if(confirm('已經搬回「在學學生」。\n\n舊資料裡的這一筆要拿掉嗎？（建議拿掉，免得搜尋出現兩次）')){
        try {
            if(await stdOldWrite(stdOld.students.filter((x, i) => i !== si), base)) stdOldSel = -1;
            else alert('舊資料剛在別處改過，這一筆沒有拿掉。可以到「舊資料」手動刪除。');
        } catch(e){ console.error(e); alert('舊資料的這一筆沒有拿掉，可以到「舊資料」手動刪除。'); }
    }
    stdOldBusy = false;
    stdToggleView('active');
    stdCurrentId = id;
    stdUpdateDropdown();
    stdLoadStudentInfo();
    if(key && retired[key] && confirm('課表及學生設定的「無緣的學生」裡也有「' + key + '」。\n\n要一起恢復課程嗎？（只恢復名單，原本的上課時段需要自己重新排）')){
        delete retired[key];
        renderSched(); scheduleSave();
    }
}

/* ---------- 合併：畫面和按鈕 ---------- */
function stdOldStartMerge(){
    if(stdOldBusy || stdOld.students.length < 2 || !stdOld.students[stdOldSel]) return;
    stdOldMerge = { si: stdOldSel, other: -1, keep: 'a', yearA: '', yearB: '', first: '', base: stdOld.updatedAt, token: String(Date.now()) };
    stdOldMsg = ''; stdOldFlash = null;
    stdOldRender();
}

function stdOldCancelMerge(){
    if(stdOldBusy) return;
    stdOldMerge = null; stdOldMsg = '';
    stdOldRender();
}

function stdOldMergeInput(field, value){
    const m = stdOldMerge;
    if(stdOldBusy) return;
    if(field === 'other'){
        const other = Number(value);
        if(other === m.other) return;
        Object.assign(m, { other, keep: 'a', yearB: '', first: '', token: m.token + '.' });
        stdOldRender();
        return;
    }
    if(m[field] === value) return;
    m[field] = value;
    stdOldMergeResult();   // 只更新下面的結果，打字中的欄位不重畫
}

/* 排序結果那一塊 */
function stdOldMergeResult(){
    const m = stdOldMerge, box = document.getElementById('stdOldMergeResult');
    if(!m || !box) return;
    const a = stdOld.students[m.si], b = stdOld.students[m.other];
    if(!b){ box.innerHTML = ''; return; }
    const labels = stdOldLabels(stdOld.students);
    const p = stdOldMergePlan(a, b, m);
    const day = iso => String(iso || '').replace(/-/g, '/');
    const range = (t, i) => t.ok ? '<div>「' + escapeHtml(labels[i]) + '」：' + day(t.first) + ' ～ ' + day(t.last) + '</div>'
        : t.bad ? '<div class="warn">「' + escapeHtml(labels[i]) + '」的年份要填 4 位數，而且那一天不能在未來。</div>' : '';
    let html = range(p.ta, m.si) + range(p.tb, m.other);
    if(p.byTime) html += '<div><b>✓ 會照時間順序排列</b>（沒寫年份的時間會補上年份）。日期範圍不對的話，先不要合併。</div>';
    else html += '<div><b>時間還沒辦法確定</b>。可以在上面填年份讓它照時間排，或直接選哪一段排前面：</div>' +
        [['a', m.si], ['b', m.other]].map(([v, i]) => '<label class="std-old-radio"><input type="radio" name="stdOldFirst" data-merge="first" value="' + v + '"' + (m.first === v ? ' checked' : '') + '>「' + escapeHtml(labels[i]) + '」的課排前面</label>').join('');
    if(p.skipped) html += '<div>有 ' + p.skipped + ' 堂兩邊內容完全一樣，只放一次。</div>';
    box.innerHTML = html;
}

function stdOldMergeHtml(){
    const m = stdOldMerge, labels = stdOldLabels(stdOld.students);
    const a = stdOld.students[m.si], b = stdOld.students[m.other];
    const order = labels.map((n, i) => i).filter(i => i !== m.si).sort((x, y) => stdCompareStudentNames(labels[x], labels[y]) || x - y);
    const radio = (v, label) => '<label class="std-old-radio"><input type="radio" name="stdOldKeep" data-merge="keep" value="' + v + '"' + (m.keep === v ? ' checked' : '') + '>' + escapeHtml(label) + '</label>';
    const side = (s, i, field) => {
        const times = s.lessons.map(c => ({ time: stdOldTimeText(c.t) }));
        const dated = times.filter(r => stdParseMD(r.time));
        const row = stdOldYearRow(times);
        return '<div class="std-old-side"><div><b>' + escapeHtml(labels[i]) + '</b>　' + s.lessons.length + ' 堂' +
            (dated.length ? '　第一堂 ' + escapeHtml(dated[0].time) + '　最後一堂 ' + escapeHtml(dated[dated.length - 1].time) : '　沒有看得懂的日期') + '</div>' +
            (row >= 0 ? '<label>「' + escapeHtml(times[row].time) + '」是哪一年？<input type="text" inputmode="numeric" maxlength="4" placeholder="例如 2024，不確定就空著" data-merge="' + field + '" value="' + escapeHtml(m[field]) + '"></label>' : '') + '</div>';
    };
    const dis = stdOldBusy ? ' disabled' : '';
    return '<div class="std-old-merge" data-merge-form="' + m.token + '">' +
        '<div class="std-old-head"><b>合併舊資料</b><span>把另一筆的紀錄併進「' + escapeHtml(labels[m.si]) + '」。另一筆會留著，要自己刪。</span></div>' +
        '<label>要併進來的是哪一筆？<select data-merge="other"><option value="-1">請選擇</option>' +
        order.map(i => '<option value="' + i + '"' + (i === m.other ? ' selected' : '') + '>' + escapeHtml(labels[i]) + '（' + stdOld.students[i].lessons.length + ' 堂）</option>').join('') + '</select></label>' +
        (b ? (a.name !== b.name ? '<div>合併後的名字：' + radio('a', a.name) + radio('b', b.name) + '</div>' : '') +
            side(a, m.si, 'yearA') + side(b, m.other, 'yearB') + '<div id="stdOldMergeResult"></div>' : '') +
        '<div class="std-old-btns">' + (b ? '<button type="button" class="primary" onclick="stdOldDoMerge()"' + dis + '>確認合併</button>' : '') +
        '<button type="button" onclick="stdOldCancelMerge()"' + dis + '>取消</button></div></div>';
}

async function stdOldDoMerge(){
    const m = stdOldMerge;
    if(!m || stdOldBusy) return;
    const a = stdOld.students[m.si], b = stdOld.students[m.other];
    if(!a || !b || a === b) return;
    const p = stdOldMergePlan(a, b, m);
    if(!p.byTime && (p.ta.bad || p.tb.bad)){ alert('年份要填 4 位數，而且那一天不能在未來。不確定的話請清空。'); return; }
    if(!p.student){ alert('請先填年份，或選哪一段的課排前面。'); return; }
    const labels = stdOldLabels(stdOld.students);
    if(!confirm('把「' + labels[m.other] + '」（' + b.lessons.length + ' 堂）併進「' + labels[m.si] + '」（' + a.lessons.length + ' 堂）？\n合併後共 ' + p.student.lessons.length + ' 堂，' +
        (p.byTime ? '照時間順序排列。' : '「' + labels[m.first === 'a' ? m.si : m.other] + '」的課排前面。') +
        '\n\n「' + labels[m.other] + '」那一筆會留著。這個動作沒有「復原」按鈕。')) return;
    const students = stdOld.students.map((x, i) => i === m.si ? p.student : x);
    stdOldBusy = true; stdOldMsg = '合併中…'; stdOldRender();
    try {
        if(await stdOldWrite(students, m.base)){
            const after = stdOldLabels(students);
            stdOldMerge = null; stdOldSel = m.si;
            stdOldMsg = '✓ 已合併到「' + after[m.si] + '」（' + p.student.lessons.length + ' 堂）。「' + after[m.other] + '」（' + b.lessons.length + ' 堂）還在，確認沒問題後請點它的名字，自己按「刪除這位學生」。';
        } else { stdOldMerge = null; stdOldMsg = '⚠ 舊資料剛在別處改過，沒有合併。請重新選。'; }
    } catch(e){ console.error(e); stdOldMsg = '⚠ 合併失敗：' + ((e && e.message) || e); }
    stdOldBusy = false;
    stdOldRender();
}

/* ---------- 完整備份 ---------- */
/* 沒有舊資料回傳 null；讀不到會丟出錯誤 */
async function stdOldBackupRead(){
    const snap = await window.firebaseGetDoc(stdOldRef());
    const d = snap.exists() ? snap.data() : null;
    if(!d || !d.json) return null;
    return { fileName: d.fileName || '', students: JSON.parse(d.json).students || [] };
}
async function stdOldBackupRestore(b){
    const students = b.students.map(stdOldCleanStudent);
    await window.firebaseSetDoc(stdOldRef(), { v: 1, json: JSON.stringify({ students }), fileName: String(b.fileName || ''), students: students.length, lessons: stdOldCountLessons(students), updatedAt: Date.now() });
    stdOldEdit = null; stdOldSel = -1;
}

/* ---------- 畫面 ---------- */

function stdOldEditHtml(){
    const d = stdOldEdit.draft;
    const area = (attr, v) => {
        const text = String(v || '');
        const rows = Math.min(8, text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 16)), 0));
        return '<textarea rows="' + rows + '" ' + attr + '>' + escapeHtml(text) + '</textarea>';
    };
    const dis = stdOldBusy ? ' disabled' : '';
    const buttons = '<div class="std-old-btns"><button type="button" class="primary" onclick="stdOldSaveEdit()"' + dis + '>儲存</button><button type="button" onclick="stdOldCancelEdit()"' + dis + '>取消</button></div>';
    return '<div data-edit="' + stdOldEdit.token + '"><div class="std-old-head"><b>編輯舊資料</b><span>把一堂的格子全部清空，儲存後那一堂就會刪掉</span></div>' + buttons +
        '<dl class="std-old-info std-old-form"><div><dt>名字</dt><dd><input type="text" data-k="name" value="' + escapeHtml(d.name || '') + '"></dd></div>' +
        OLD_INFO_LABELS.map(l => '<div><dt>' + l + '</dt><dd>' + area('data-info="' + l + '"', d.info[l]) + '</dd></div>').join('') +
        '<div><dt>名字旁的備註（一行一個）</dt><dd>' + area('data-k="notes"', d.notes.join('\n')) + '</dd></div>' +
        d.extra.map((v, i) => '<div><dt>其他備註 ' + (i + 1) + '</dt><dd>' + area('data-extra="' + i + '"', v) + '</dd></div>').join('') + '</dl>' +
        '<div class="std-old-wrap"><table class="std-old-table editing"><thead><tr>' + OLD_COLUMNS.map(([k, label]) => '<th class="o-' + k + '">' + label + '</th>').join('') + '</tr></thead><tbody>' +
        d.lessons.map((c, i) => '<tr>' + OLD_COLUMNS.map(([k, label]) => '<td class="o-' + k + '" data-label="' + label + '">' + area('data-row="' + i + '" data-col="' + k + '" aria-label="' + label + '"', c[k]) + '</td>').join('') + '</tr>').join('') +
        '</tbody></table></div>' + buttons + '</div>';
}

/* 按「舊資料」分頁 */
function stdOldShow(){
    stdOldOpen = true;
    stdCurrentId = null;
    stdOldMsg = '';
    stdOldListen();
    stdUpdateDropdown();
    stdLoadStudentInfo();
}

function stdOldHide(){
    stdOldOpen = false;
    stdOldPending = null;
    stdOldMerge = null;
    stdOldMsg = '';
    const card = document.getElementById('stdOldCard');
    if(card) card.style.display = 'none';
}

/* 由 stdLoadStudentInfo 呼叫。回傳 true＝現在顯示的是舊資料 */
function stdOldSync(){
    const on = stdCurrentView === 'archived' && stdOldOpen;
    const card = document.getElementById('stdOldCard');
    if(card) card.style.display = on ? '' : 'none';
    if(stdCurrentView === 'archived') ['stdBtnRestoreStudent', 'stdBtnPermDeleteStudent'].forEach(i => {
        const el = document.getElementById(i);
        if(el) el.style.display = on ? 'none' : 'inline-block';
    });
    if(!on) return false;
    ['stdBasicInfoCard', 'stdClassRecordCard', 'stdEmptyHint'].forEach(i => {
        const el = document.getElementById(i);
        if(el) el.style.display = 'none';
    });
    stdOldRender();
    return true;
}

function stdOldSelect(si){
    if(stdOldBusy) return;
    stdOldSel = si;
    stdOldFlash = null;
    stdOldMsg = '';
    stdOldRender();
}

function stdOldTableHtml(s){
    const cols = OLD_COLUMNS.filter(([k]) => k !== 'm' || s.lessons.some(c => c.m));
    return '<div class="std-old-wrap" tabindex="-1"><table class="std-old-table"><thead><tr>' +
        cols.map(([k, label]) => '<th class="o-' + k + '">' + label + '</th>').join('') + '</tr></thead><tbody>' +
        s.lessons.map((c, i) => '<tr data-old="' + i + '"' + (stdOldFlash && stdOldFlash.si === stdOldSel && stdOldFlash.index === i ? ' class="hit"' : '') + '>' +
            cols.map(([k, label]) => '<td class="o-' + k + '" data-label="' + label + '">' + escapeHtml(c[k] || '') + '</td>').join('') + '</tr>').join('') +
        '</tbody></table></div>';
}

function stdOldRender(){
    const body = document.getElementById('stdOldBody');
    const actions = document.getElementById('stdOldActions');
    if(!body || !actions || !stdOldOpen) return;
    const msg = stdOldMsg ? '<div class="std-old-msg">' + escapeHtml(stdOldMsg) + '</div>' : '';
    actions.innerHTML = '';
    if(stdOldEdit){
        // 編輯中不重畫表單（免得打字到一半游標跑掉），只更新上面的訊息和按鈕狀態
        if(!body.querySelector('[data-edit="' + stdOldEdit.token + '"]')) body.innerHTML = '<div id="stdOldEditMsg"></div>' + stdOldEditHtml();
        const box = document.getElementById('stdOldEditMsg');
        if(box) box.innerHTML = msg;
        body.querySelectorAll('.std-old-btns button').forEach(b => { b.disabled = stdOldBusy; });
        return;
    }
    if(stdOldMerge){
        // 跟編輯一樣：同一個表單不整個重畫，只更新訊息和按鈕狀態
        if(!body.querySelector('[data-merge-form="' + stdOldMerge.token + '"]')){ body.innerHTML = '<div id="stdOldMergeMsg"></div>' + stdOldMergeHtml(); stdOldMergeResult(); }
        const box = document.getElementById('stdOldMergeMsg');
        if(box) box.innerHTML = msg;
        body.querySelectorAll('.std-old-btns button').forEach(b => { b.disabled = stdOldBusy; });
        return;
    }
    if(stdOld.status === 'loading' || stdOld.status === 'idle'){ body.innerHTML = '<div class="std-old-msg">舊資料載入中…</div>'; return; }
    if(stdOld.status === 'error'){
        body.innerHTML = '<div class="std-old-msg">⚠ 舊資料讀不到，請確認網路和登入狀態。</div><button type="button" onclick="stdOldShow()">再試一次</button>';
        return;
    }
    const have = stdOld.students.length;
    if(stdOldPending){
        const p = stdOldPending;
        body.innerHTML = msg + '<div class="std-old-preview"><div>從「' + escapeHtml(p.fileName) + '」讀到 <b>' + p.students.length + ' 位學生、' + stdOldCountLessons(p.students) + ' 堂課</b>（分頁：' + escapeHtml(p.sheets.join('、')) + '）</div>' +
            (have ? '<div class="warn">上傳後會整份取代目前的舊資料（' + have + ' 位、' + stdOldCountLessons(stdOld.students) + ' 堂），你在日誌裡改過、刪過的也會被蓋掉。</div>' : '') +
            '<div class="std-old-list">' + stdOldLabels(p.students).map(n => '<span>' + escapeHtml(n) + '</span>').join('') + '</div>' +
            '<div class="btns"><button type="button" class="primary" onclick="stdOldUpload()"' + (stdOldBusy ? ' disabled' : '') + '>確認上傳</button>' +
            '<button type="button" onclick="stdOldCancel()"' + (stdOldBusy ? ' disabled' : '') + '>取消</button></div></div>';
        return;
    }
    if(!have){
        body.innerHTML = msg + '<div class="std-old-empty"><div>還沒有舊資料。選一次以前的 Excel 紀錄，之後電腦和手機都看得到。</div>' +
            '<button type="button" class="primary" onclick="stdOldPickFile()">選擇 Excel 檔</button></div>';
        return;
    }
    actions.innerHTML = '<button type="button" onclick="stdOldPickFile()">重新選檔</button><button type="button" class="danger" onclick="stdOldDelete()">刪除舊資料</button>';
    const labels = stdOldLabels(stdOld.students);
    const order = labels.map((n, i) => i).sort((a, b) => stdCompareStudentNames(labels[a], labels[b]) || a - b);
    const oldWrap = body.querySelector('.std-old-names');
    const namesScroll = oldWrap ? oldWrap.scrollTop : 0;
    let html = msg + '<div class="std-old-sum">' + have + ' 位學生、' + stdOldCountLessons(stdOld.students) + ' 堂課。日期照檔案寫的顯示。</div>' +
        '<div class="student-tabs std-old-names">' + order.map(i => '<button type="button" class="student-tab' + (i === stdOldSel ? ' active' : '') + '" onclick="stdOldSelect(' + i + ')">' + escapeHtml(labels[i]) + '</button>').join('') + '</div>';
    const s = stdOld.students[stdOldSel];
    if(!s) html += '<div class="std-old-empty">點上面的名字看上課紀錄</div>';
    else {
        const info = OLD_INFO_LABELS.filter(l => s.info && s.info[l]);
        html += '<div class="std-old-head"><b>' + escapeHtml(labels[stdOldSel]) + '</b><span>' + s.lessons.length + ' 堂　來自「' + escapeHtml(s.sheet) + '」</span></div>' +
            '<div class="std-old-btns"><button type="button" onclick="stdOldStartEdit()">✏️ 編輯</button>' +
            '<button type="button" class="primary" onclick="stdOldToActive()"' + (stdOldBusy ? ' disabled' : '') + '>回到在學學生</button>' +
            (have > 1 ? '<button type="button" onclick="stdOldStartMerge()">合併另一筆</button>' : '') +
            '<button type="button" class="danger" onclick="stdOldDeleteStudent()"' + (stdOldBusy ? ' disabled' : '') + '>刪除這位學生</button></div>' +
            (s.notes && s.notes.length ? '<div class="std-old-note">名字旁的備註：' + escapeHtml(s.notes.join('、')) + '</div>' : '') +
            (info.length ? '<dl class="std-old-info">' + info.map(l => '<div><dt>' + l + '</dt><dd>' + escapeHtml(s.info[l]) + '</dd></div>').join('') + '</dl>' : '') +
            (s.extra && s.extra.length ? '<details class="std-old-extra"><summary>其他備註（' + s.extra.length + '）</summary>' + s.extra.map(v => '<div>' + escapeHtml(v) + '</div>').join('') + '</details>' : '') +
            stdOldTableHtml(s);
    }
    body.innerHTML = html;
    const names = body.querySelector('.std-old-names');
    if(names) names.scrollTop = namesScroll;
}

/* 搜尋結果的「看這堂」 */
function stdOldGo(si, index){
    const s = stdOld.students[si];
    if(!s || !s.lessons[index]){ stdSearchRender(); return; }
    if(!stdOldLeaveEdit()) return;
    stdOldMerge = null;
    stdToggleView('archived');
    stdOldSel = si;
    stdOldFlash = { si, index };
    stdOldShow();
    setTimeout(() => {
        const row = document.querySelector('#stdOldBody tr[data-old="' + index + '"]');
        if(row) row.scrollIntoView({ block: 'center' });
    }, 150);
    const mine = stdOldFlash;
    setTimeout(() => {
        if(stdOldFlash !== mine) return;
        stdOldFlash = null;
        document.querySelectorAll('#stdOldBody tr.hit').forEach(x => x.classList.remove('hit'));
    }, 4000);
}
