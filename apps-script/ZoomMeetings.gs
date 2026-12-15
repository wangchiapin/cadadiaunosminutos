/* 華語教學日誌：照 TimeTree「課表」自動建立 Zoom 會議（一堂課一個會議、一個連結）
   - 跟 Code.gs、WeeklyReport.gs 放在同一個 Apps Script 專案（用到 getAccessToken、fsValueToJs、wrResolveTitle、loadTtMarks）。
   - 指令碼屬性要新增：ZOOM_ACCOUNT_ID、ZOOM_CLIENT_ID、ZOOM_CLIENT_SECRET、ZOOM_USER_EMAIL（Zoom 登入信箱）
   - 先執行 previewZoomMeetings()（只列出，不建立），沒問題再 syncZoomMeetings()，最後 installZoomMeetingsTrigger()。
   - 連結寫在 users/{uid}/zoomNotes/_links（網頁唯讀，沿用 Zoom 摘要的權限）。 */

const ZM_DAYS = 7;                 // 建立未來幾天的課
const ZM_MAX_STALE_HOURS = 24;     // TimeTree 超過這麼久沒匯入就整個不動
// Zoom 上的會議名稱跟日誌名字不一樣的學生（Zoom 摘要是靠會議名稱對學生的）
const ZM_TOPIC_NAMES = { 'Alberto(MX)': 'Alberto', 'Juan&Liz': 'Liz' };

function zmStartMs(date, time) { return Date.parse(date + 'T' + time + ':00+08:00'); }

function zmMinutes(start, end) {
  if (!end) return 60;
  const p = function (t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); };
  let m = p(end) - p(start);
  if (m <= 0) m += 1440;
  return m;
}

/* 只做計算：比對「TimeTree 的課」和「已經建過的會議」，回傳要做哪些事 */
function zmPlan(events, marks, students, links, nowMs) {
  const plan = { create: [], update: [], remove: [], forget: [], unmatched: [] };
  const limit = nowMs + ZM_DAYS * 86400000;
  const byKey = {};
  events.forEach(function (ev) { byKey[ev.key] = ev; });

  // 這堂課現在該有會議的內容；回傳 null＝不該有（刪掉了、整天行程、請假、認不出學生）
  function describe(ev) {
    if (!ev || ev.allDay || !ev.startTime) return null;
    const mk = marks[ev.key] || {};
    if (mk.leave || mk.paidAbsence) return null;
    const hit = wrResolveTitle(students, ev.title);
    if (!hit) return null;
    const name = String(students[hit.id].basic.name || '').trim();
    return { key: ev.key, topic: ZM_TOPIC_NAMES[name] || name, date: ev.date, start: ev.startTime, minutes: zmMinutes(ev.startTime, ev.endTime) };
  }

  events.forEach(function (ev) {
    if (ev.allDay || !ev.startTime || links[ev.key]) return;
    const at = zmStartMs(ev.date, ev.startTime);
    if (at <= nowMs || at > limit) return;
    const mk = marks[ev.key] || {};
    if (mk.leave || mk.paidAbsence) return;
    const want = describe(ev);
    if (want) plan.create.push(want);
    else plan.unmatched.push(ev.date + ' ' + ev.startTime + ' ' + ev.title);
  });

  Object.keys(links).forEach(function (key) {
    const old = links[key];
    const want = describe(byKey[key]);
    const oldEnd = zmStartMs(old.date, old.start) + old.minutes * 60000;
    if (want && zmStartMs(want.date, want.start) > nowMs) {
      // 課還在：時間、長度或名稱有變就改同一個會議（連結不變）
      if (want.date !== old.date || want.start !== old.start || want.minutes !== old.minutes || want.topic !== old.topic) plan.update.push(want);
    } else if (oldEnd < nowMs - 86400000) {
      plan.forget.push(key);       // 上完超過一天：只清掉紀錄，不刪 Zoom 上的東西
    } else if (!want && zmStartMs(old.date, old.start) > nowMs) {
      plan.remove.push(key);       // 還沒上的課被取消或請假
    }
  });
  return plan;
}

// ---------- Firestore ----------
function zmLoad() {
  const props = PropertiesService.getScriptProperties();
  const projectId = props.getProperty('FIREBASE_PROJECT_ID');
  const uid = props.getProperty('MONEYBOOK_UID');
  const root = 'https://firestore.googleapis.com/v1/projects/' + projectId + '/databases/(default)/documents/';
  const headers = { Authorization: 'Bearer ' + getAccessToken() };

  function read(path, optional) {
    const res = UrlFetchApp.fetch(root + path, { headers: headers, muteHttpExceptions: true });
    if (optional && res.getResponseCode() === 404) return {};
    if (res.getResponseCode() !== 200) throw new Error('讀取 ' + path + ' 失敗：' + res.getContentText());
    const fields = JSON.parse(res.getContentText()).fields || {};
    const out = {};
    Object.keys(fields).forEach(function (k) { out[k] = fsValueToJs(fields[k]); });
    return out;
  }

  const tt = read('users/' + uid + '/ttSync/state');
  const linkPath = 'users/' + uid + '/zoomNotes/_links';
  const saved = read(linkPath, true);
  return {
    events: tt.events || [],
    lastSyncMs: tt.lastSyncMs || 0,
    marks: loadTtMarks(root + 'users/' + uid + '/', headers),
    students: read('studentRecords/' + uid).data || {},
    links: saved.json ? JSON.parse(saved.json) : {},
    save: function (links) {
      const res = UrlFetchApp.fetch(root + linkPath, {
        method: 'patch', contentType: 'application/json', headers: headers, muteHttpExceptions: true,
        payload: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(links) }, updatedAt: { integerValue: String(Date.now()) } } })
      });
      if (res.getResponseCode() !== 200) throw new Error('儲存連結失敗：' + res.getContentText());
    }
  };
}

// ---------- Zoom ----------
function zmToken() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ZOOM_CLIENT_ID'), secret = props.getProperty('ZOOM_CLIENT_SECRET'), account = props.getProperty('ZOOM_ACCOUNT_ID');
  if (!id || !secret || !account || !props.getProperty('ZOOM_USER_EMAIL')) throw new Error('指令碼屬性少了 ZOOM_ 開頭的其中一個');
  const res = UrlFetchApp.fetch('https://zoom.us/oauth/token?grant_type=account_credentials&account_id=' + encodeURIComponent(account), {
    method: 'post', headers: { Authorization: 'Basic ' + Utilities.base64Encode(id + ':' + secret) }, muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('Zoom 登入失敗：' + res.getContentText());
  return JSON.parse(res.getContentText()).access_token;
}

function zmCall(token, method, path, body) {
  const opt = { method: method, headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  const res = UrlFetchApp.fetch('https://api.zoom.us/v2' + path, opt);
  const text = res.getContentText();
  return { code: res.getResponseCode(), text: text, json: text ? JSON.parse(text) : {} };
}

function zmBody(want) {
  return { topic: want.topic, type: 2, start_time: want.date + 'T' + want.start + ':00', timezone: 'Asia/Taipei', duration: want.minutes };
}

// ---------- 執行 ----------
function zmLog(plan) {
  const line = function (w) { return w.date + ' ' + w.start + '（' + w.minutes + ' 分）' + w.topic; };
  Logger.log('要建立 ' + plan.create.length + ' 個：\n' + plan.create.map(line).join('\n'));
  Logger.log('要改時間 ' + plan.update.length + ' 個：\n' + plan.update.map(line).join('\n'));
  Logger.log('要刪除 ' + plan.remove.length + ' 個');
  if (plan.unmatched.length) Logger.log('認不出學生、不會建立：\n' + plan.unmatched.join('\n'));
}

function previewZoomMeetings() {
  const d = zmLoad();
  zmLog(zmPlan(d.events, d.marks, d.students, d.links, Date.now()));
}

function syncZoomMeetings() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const d = zmLoad();
    if (!d.events.length || Date.now() - d.lastSyncMs > ZM_MAX_STALE_HOURS * 3600000) {
      throw new Error('TimeTree 資料是空的或太舊，這次不動 Zoom');
    }
    const plan = zmPlan(d.events, d.marks, d.students, d.links, Date.now());
    zmLog(plan);
    plan.forget.forEach(function (key) { delete d.links[key]; });
    if (!plan.create.length && !plan.update.length && !plan.remove.length) {
      if (plan.forget.length) d.save(d.links);
      return;
    }
    const token = zmToken();
    const user = encodeURIComponent(PropertiesService.getScriptProperties().getProperty('ZOOM_USER_EMAIL'));
    const errors = [];
    const create = function (want) {
      const res = zmCall(token, 'post', '/users/' + user + '/meetings', zmBody(want));
      if (res.code !== 201) { errors.push('建立 ' + want.topic + ' ' + want.date + '：' + res.text); return; }
      d.links[want.key] = { id: String(res.json.id), url: res.json.join_url, topic: want.topic, date: want.date, start: want.start, minutes: want.minutes };
      d.save(d.links);   // 每建一個就存，中途失敗下次才不會重複建
    };
    plan.create.forEach(create);
    plan.update.forEach(function (want) {
      const old = d.links[want.key];
      const res = zmCall(token, 'patch', '/meetings/' + old.id, zmBody(want));
      if (res.code === 404) { delete d.links[want.key]; create(want); return; }   // Zoom 上被手動刪了
      if (res.code !== 204) { errors.push('修改 ' + want.topic + ' ' + want.date + '：' + res.text); return; }
      d.links[want.key] = { id: old.id, url: old.url, topic: want.topic, date: want.date, start: want.start, minutes: want.minutes };
    });
    plan.remove.forEach(function (key) {
      const res = zmCall(token, 'delete', '/meetings/' + d.links[key].id);
      if (res.code !== 204 && res.code !== 404) { errors.push('刪除 ' + d.links[key].topic + '：' + res.text); return; }
      delete d.links[key];
    });
    d.save(d.links);
    if (errors.length) throw new Error(errors.join('\n'));
  } finally {
    lock.releaseLock();
  }
}

function installZoomMeetingsTrigger() {
  removeZoomMeetingsTrigger();
  ScriptApp.newTrigger('syncZoomMeetings').timeBased().everyHours(1).create();
}

function removeZoomMeetingsTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncZoomMeetings') ScriptApp.deleteTrigger(t);
  });
}
