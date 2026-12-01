/* ============================================================
   🗂️ 舊資料：很早以前停課學生的 Excel 紀錄（只能查看、不能改）
   - 在「無緣的學生」最右邊的「舊資料」分頁選 Excel，程式直接讀原本的版面。
   - 存在雲端另一格 users/{uid}/ttMeta/oldRecords（只有本人讀得到），
     不放在學生資料 studentRecords 裡，也不在整理日誌的備份裡。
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

/* ---------- 雲端 ---------- */
let stdOld = { uid: null, unsub: null, status: 'idle', students: [], fileName: '', updatedAt: 0 };   // status: idle／loading／ready／error
let stdOldOpen = false;       // 現在是不是停在「舊資料」分頁
let stdOldSel = -1;           // 正在看第幾位
let stdOldPending = null;     // 選好檔案、還沒按確認上傳的內容
let stdOldMsg = '';
let stdOldBusy = false;
let stdOldFlash = null;       // { si, index }：從搜尋跳過來要框起來的那一堂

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
            if((d && d.updatedAt || 0) !== mine.updatedAt){ stdOldSel = -1; stdOldFlash = null; }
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
    stdOldSel = -1; stdOldPending = null; stdOldMsg = ''; stdOldBusy = false; stdOldFlash = null;
    ['stdOldBody', 'stdOldActions'].forEach(i => { const el = document.getElementById(i); if(el) el.innerHTML = ''; });
}

function stdOldChanged(){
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

/* ---------- 畫面 ---------- */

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
    if(stdOld.status === 'loading' || stdOld.status === 'idle'){ body.innerHTML = '<div class="std-old-msg">舊資料載入中…</div>'; return; }
    if(stdOld.status === 'error'){
        body.innerHTML = '<div class="std-old-msg">⚠ 舊資料讀不到，請確認網路和登入狀態。</div><button type="button" onclick="stdOldShow()">再試一次</button>';
        return;
    }
    const have = stdOld.students.length;
    if(stdOldPending){
        const p = stdOldPending;
        body.innerHTML = msg + '<div class="std-old-preview"><div>從「' + escapeHtml(p.fileName) + '」讀到 <b>' + p.students.length + ' 位學生、' + stdOldCountLessons(p.students) + ' 堂課</b>（分頁：' + escapeHtml(p.sheets.join('、')) + '）</div>' +
            (have ? '<div class="warn">上傳後會整份取代目前的舊資料（' + have + ' 位、' + stdOldCountLessons(stdOld.students) + ' 堂）。</div>' : '') +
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
    let html = msg + '<div class="std-old-sum">' + have + ' 位學生、' + stdOldCountLessons(stdOld.students) + ' 堂課。只能查看；日期照檔案寫的顯示。</div>' +
        '<div class="student-tabs std-old-names">' + order.map(i => '<button type="button" class="student-tab' + (i === stdOldSel ? ' active' : '') + '" onclick="stdOldSelect(' + i + ')">' + escapeHtml(labels[i]) + '</button>').join('') + '</div>';
    const s = stdOld.students[stdOldSel];
    if(!s) html += '<div class="std-old-empty">點上面的名字看上課紀錄</div>';
    else {
        const info = OLD_INFO_LABELS.filter(l => s.info && s.info[l]);
        html += '<div class="std-old-head"><b>' + escapeHtml(labels[stdOldSel]) + '</b><span>' + s.lessons.length + ' 堂　來自「' + escapeHtml(s.sheet) + '」</span></div>' +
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
