/* 🎁 年度回顧：從日誌現有資料算出一年的回顧，一頁一個重點（手機左右滑）。
   只讀 incomeData / stdDb / studentInfo / monthlyGoals，不寫雲端，不影響 Apps Script。
   堂數、時數、學生：來自「學生上課狀況」（日期已到、已確認、不含「沒上課有付錢」）。
   收入：來自「每日收入紀錄」，跟每月統計同一份資料。 */

/* 純計算，不碰畫面（tests/run.js 會直接測這個函式） */
function arCompute(year, src) {
  const today = src.today, Y = String(year);
  const all = [], people = [];
  Object.values(src.stdDb || {}).forEach(st => {
    if (!st) return;
    const b = st.basic || {}, name = String(b.name || '').trim() || '（沒有名字）';
    const classes = st.classes || [], dates = src.classDates(classes);
    const mine = [];
    classes.forEach((c, i) => {
      const d = dates[i];
      if (!c || !d || c.pending) return;
      const p = String(c.progress || '').trim();
      if (p === '沒上課有付錢') return;
      if (d > today || (d === today && src.isFuture(c.time))) return;
      const s = src.startMin(c.time), e = src.endMin(c.time);
      let min = (s !== null && e !== null) ? e - s : 60;
      if (min <= 0) min += 1440;
      if (min > 360) min = 60;
      mine.push({ d, min, name });
    });
    mine.sort((a, b) => a.d < b.d ? -1 : 1);
    all.push(...mine);
    const inYear = mine.filter(x => x.d.startsWith(Y));
    const typed = /^\d{4}-\d{2}-\d{2}$/.test(b.startDate || '') ? b.startDate : '';
    people.push({
      name, basic: b, archived: !!st.isArchived,
      first: typed || (mine[0] ? mine[0].d : ''), typed: !!typed,
      last: mine.length ? mine[mine.length - 1].d : '', count: inYear.length
    });
  });
  all.sort((a, b) => a.d < b.d ? -1 : 1);
  const lessons = all.filter(x => x.d.startsWith(Y));
  const active = people.filter(p => p.count > 0).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));

  const byDay = {}, byMonth = Array(12).fill(0);
  lessons.forEach(x => { byDay[x.d] = (byDay[x.d] || 0) + 1; byMonth[+x.d.slice(5, 7) - 1]++; });
  let busiestDay = null;
  Object.keys(byDay).sort().forEach(d => { if (!busiestDay || byDay[d] > busiestDay.n) busiestDay = { d, n: byDay[d] }; });
  const maxMonth = Math.max(...byMonth);

  /* 收入：今年還沒過完時，跟去年「同一天為止」比才公平 */
  const ongoing = today.startsWith(Y);
  const cut = ongoing ? today.slice(4) : '-12-31';
  let income = 0, paid = 0, prev = 0;
  const incMonth = Array(12).fill(0);
  Object.keys(src.incomeData || {}).forEach(d => {
    const mineYear = d.startsWith(Y + '-');
    const prevYear = d.startsWith((year - 1) + '-') && d.slice(4) <= cut;
    if (!mineYear && !prevYear) return;
    (src.incomeData[d] || []).forEach(v => {
      const n = parseFloat(v);
      if (isNaN(n) || String(v).trim() === '') return;
      if (mineYear) { income += n; paid++; incMonth[+d.slice(5, 7) - 1] += n; }
      else prev += n;
    });
  });
  const goal = Number((src.goals || {})[year - 1911]) || 0;

  const countries = {}, noCountry = [], zones = new Set();
  active.forEach(p => {
    const c = String(p.basic.nationality || '').trim();
    if (c) countries[c] = (countries[c] || 0) + 1; else noCountry.push(p.name);
    const info = (src.studentInfo || {})[String(p.basic.feeName || '').trim() || p.name];
    const tz = info && info.nat && src.tzOf(info.nat);
    if (tz) zones.add(tz);
  });

  const milestones = [];
  all.forEach((x, i) => {
    if ((i + 1) % 500 === 0 && x.d.startsWith(Y)) milestones.push({ n: i + 1, d: x.d, name: x.name });
  });
  const anniversaries = active.filter(p => !p.archived && p.first).map(p => {
    const years = year - +p.first.slice(0, 4);
    return { name: p.name, years, d: Y + p.first.slice(4) };
  }).filter(a => a.years >= 1 && a.d <= today).sort((a, b) => b.years - a.years);

  const dated = active.filter(p => p.first).sort((a, b) => a.first < b.first ? -1 : 1);
  return {
    year, ongoing,
    lessons: lessons.length,
    hours: Math.round(lessons.reduce((t, x) => t + x.min, 0) / 60),
    students: active.length,
    byDay, byMonth, busiestDay,
    busiestMonth: maxMonth ? byMonth.indexOf(maxMonth) + 1 : 0, maxMonth,
    income: Math.round(income), prevIncome: Math.round(prev), avg: paid ? Math.round(income / paid) : 0,
    goal, goalMonths: goal ? incMonth.filter(v => v >= goal).length : 0,
    top: active.slice(0, 5).map(p => ({ name: p.name, count: p.count })),
    newcomers: active.filter(p => p.first.startsWith(Y)).map(p => p.name),
    longest: dated.length ? { name: dated[0].name, first: dated[0].first } : null,
    noStartDate: active.filter(p => !p.typed).map(p => p.name),
    countries: Object.entries(countries).sort((a, b) => b[1] - a[1]),
    noCountry, zones: zones.size,
    milestones, anniversaries,
    firstLesson: lessons[0] || null,
    years: [...new Set(all.map(x => +x.d.slice(0, 4)))].sort((a, b) => b - a)
  };
}

(function () {
  if (typeof document === 'undefined') return;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Number(n).toLocaleString('en-US');
  const md = d => +d.slice(5, 7) + ' 月 ' + +d.slice(8, 10) + ' 日';

  const css = `
  .ar-entry{display:block;width:100%;box-sizing:border-box;margin:0 0 12px;padding:11px;border-radius:12px;border:1px solid var(--forest-line,#ddd5c4);background:#fffdf8;color:#5b4a37;font-size:14px;font-weight:700;cursor:pointer}
  .ar-ov{position:fixed;inset:0;z-index:100000;background:#f3efe6;display:flex;flex-direction:column;color:#4a3d2e}
  .ar-top{display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) 14px 6px}
  .ar-top select,.ar-top button{font-size:14px;padding:7px 12px;border-radius:999px;border:1px solid #d8cfbd;background:#fffdf8;color:#5b4a37}
  .ar-track{flex:1;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;min-height:0}
  .ar-track::-webkit-scrollbar{display:none}
  .ar-slide{flex:0 0 100%;scroll-snap-align:center;scroll-snap-stop:always;box-sizing:border-box;padding:6px 16px;display:flex;justify-content:center}
  .ar-card{width:100%;max-width:440px;box-sizing:border-box;background:#fffdf8;border:1px solid #e4ddcd;border-radius:22px;padding:26px 22px;overflow-y:auto;display:flex;flex-direction:column}
  .ar-in{margin:auto 0}
  .ar-k{font-size:13px;letter-spacing:.16em;color:#8a7a66;margin-bottom:8px}
  .ar-h{font-size:23px;font-weight:700;margin:0 0 22px;line-height:1.4}
  .ar-big{font-size:58px;font-weight:700;line-height:1.05;color:#a04b3f;font-variant-numeric:tabular-nums}
  .ar-u{font-size:14px;color:#7b6b57;margin:4px 0 22px}
  .ar-row{display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-top:1px solid #eee7d9;font-size:15px}
  .ar-row b{text-align:right}
  .ar-note{font-size:12px;color:#998974;margin-top:16px;line-height:1.6}
  .ar-grid{display:grid;grid-template-rows:repeat(7,1fr);grid-auto-flow:column;grid-auto-columns:1fr;gap:2px;margin:18px 0 4px}
  .ar-grid i{aspect-ratio:1;border-radius:2px;background:#eee8da}
  .ar-grid i.l1{background:#d5dfcf}.ar-grid i.l2{background:#abc2a3}.ar-grid i.l3{background:#7f9f76}.ar-grid i.l4{background:#4f7048}
  .ar-grid i.x{background:transparent}
  .ar-bar{height:7px;border-radius:9px;background:#8fae86;margin-top:6px}
  .ar-item{padding:10px 0;border-top:1px solid #eee7d9;font-size:15px}
  .ar-nav{display:flex;align-items:center;justify-content:space-between;padding:8px 16px calc(14px + env(safe-area-inset-bottom))}
  .ar-nav button{width:44px;height:44px;border-radius:50%;border:1px solid #d8cfbd;background:#fffdf8;font-size:20px;color:#5b4a37;cursor:pointer}
  .ar-nav button:disabled{opacity:.3}
  .ar-dots{display:flex;gap:7px}.ar-dots i{width:7px;height:7px;border-radius:50%;background:#d8cfbd}.ar-dots i.on{background:#a04b3f}
  .ar-pop{position:fixed;z-index:9000;left:50%;transform:translateX(-50%);bottom:calc(90px + env(safe-area-inset-bottom));width:min(340px,calc(100% - 32px));box-sizing:border-box;background:#fffdf8;border:1px solid #e4ddcd;border-radius:18px;padding:18px;box-shadow:0 8px 28px rgba(60,48,30,.18);text-align:center;color:#4a3d2e}
  .ar-pop p{margin:0 0 14px;font-size:16px;font-weight:700}
  .ar-pop button{padding:9px 18px;border-radius:999px;border:1px solid #d8cfbd;background:#fff;color:#5b4a37;font-size:14px;margin:0 4px;cursor:pointer}
  .ar-pop button.go{background:#a04b3f;border-color:#a04b3f;color:#fff}`;

  function compute(year) {
    return arCompute(year, {
      today: stdLocalIso(new Date()),
      stdDb, incomeData, studentInfo, goals: monthlyGoals,
      classDates: stdClassDates, isFuture: stdIsFutureTime,
      startMin: stdZoomStartMin, endMin: stdZoomEndMin,
      tzOf: id => { const e = tzEntryById(id); return e && e.tz; }
    });
  }

  function heat(r) {
    let h = '';
    const d = new Date(r.year, 0, 1);
    for (let i = 0; i < (d.getDay() + 6) % 7; i++) h += '<i class="x"></i>';
    while (d.getFullYear() === r.year) {
      const k = r.year + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const n = r.byDay[k] || 0;
      h += '<i class="l' + (n ? Math.min(4, Math.ceil(n / Math.max(1, r.busiestDay.n) * 4)) : 0) + '"></i>';
      d.setDate(d.getDate() + 1);
    }
    return '<div class="ar-grid">' + h + '</div>';
  }
  const row = (a, b) => '<div class="ar-row"><span>' + a + '</span><b>' + b + '</b></div>';
  const missing = (label, names) => names.length ? '<div class="ar-note">' + label + '：' + names.map(esc).join('、') + '</div>' : '';

  function slides(r) {
    const s = [];
    s.push(['今年的你', r.year + ' 年，你上了', '<div class="ar-big">' + num(r.lessons) + '</div><div class="ar-u">堂中文課</div>' +
      row('講了大約', num(r.hours) + ' 小時') + row('陪了', r.students + ' 位學生') +
      (r.firstLesson ? row('第一堂課', md(r.firstLesson.d) + '，' + esc(r.firstLesson.name)) : '') +
      (r.ongoing ? '<div class="ar-note">算到今天為止</div>' : '')]);
    s.push(['最忙的時候', r.busiestMonth ? r.busiestMonth + ' 月是你最忙的一個月' : '這一年還沒有上課紀錄',
      r.busiestMonth ? '<div class="ar-big">' + r.maxMonth + '</div><div class="ar-u">那個月的堂數</div>' +
      row('最忙的一天', md(r.busiestDay.d) + '，' + r.busiestDay.n + ' 堂') + row('有上課的日子', Object.keys(r.byDay).length + ' 天') + heat(r) : '']);
    let diff = '';
    if (r.prevIncome) {
      const p = Math.round((r.income / r.prevIncome - 1) * 100);
      diff = row(r.ongoing ? '跟去年同一天為止比' : '跟前一年比', (p >= 0 ? '多 ' : '少 ') + Math.abs(p) + '%');
    }
    s.push(['收入', '這一年你賺了', '<div class="ar-big" style="font-size:46px">' + num(r.income) + '</div><div class="ar-u">元</div>' +
      diff + (r.goal ? row('達成每月目標 ' + num(r.goal), r.goalMonths + ' 個月') : '') + row('平均一堂', num(r.avg) + ' 元') +
      '<div class="ar-note">跟「每月統計」用同一份每日收入紀錄</div>']);
    s.push(['你的學生', '最常見到你的 5 個人',
      r.top.map((t, i) => '<div class="ar-item">' + (i + 1) + '.　' + esc(t.name) + '<span style="float:right">' + t.count + ' 堂</span><div class="ar-bar" style="width:' + Math.round(t.count / r.top[0].count * 100) + '%"></div></div>').join('') +
      row('今年新來', r.newcomers.length + ' 位') +
      (r.longest ? row('陪你最久', esc(r.longest.name) + '（' + r.longest.first.slice(0, 4) + ' 年開始）') : '') +
      missing('沒填起始上課日期，先用第一筆上課紀錄算', r.noStartDate)]);
    s.push(['你的世界地圖', r.countries.length ? '你教到 ' + r.countries.length + ' 個國家的人' : '還沒有填國籍的學生',
      r.countries.map(c => '<div class="ar-item">' + esc(c[0]) + '<span style="float:right">' + c[1] + ' 位</span><div class="ar-bar" style="width:' + Math.round(c[1] / r.countries[0][1] * 100) + '%"></div></div>').join('') +
      (r.zones ? row('橫跨', r.zones + ' 個時區') : '') + missing('這幾位沒填國籍，沒算進來', r.noCountry)]);
    const ms = r.milestones.map(m => '<div class="ar-item">🏁 ' + md(m.d) + '<br><b>日誌裡的第 ' + num(m.n) + ' 堂課</b>，跟 ' + esc(m.name) + ' 上的</div>')
      .concat(r.anniversaries.map(a => '<div class="ar-item">🌱 ' + md(a.d) + '<br><b>跟 ' + esc(a.name) + ' 滿 ' + a.years + ' 年</b></div>'));
    s.push(['里程碑', ms.length ? '這一年值得記得的日子' : '這一年還沒有里程碑', ms.join('')]);
    return s;
  }

  let ov = null;
  function close() { if (ov) { ov.remove(); ov = null; document.removeEventListener('keydown', key); } }
  function key(e) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  }
  function go(step) {
    const t = ov.querySelector('.ar-track');
    t.scrollTo({ left: (Math.round(t.scrollLeft / t.clientWidth) + step) * t.clientWidth, behavior: 'smooth' });
  }
  function render(year) {
    const r = compute(year), s = slides(r);
    const years = [...new Set([year, ...r.years])].sort((a, b) => b - a);
    ov.innerHTML = '<div class="ar-top"><select>' + years.map(y => '<option' + (y === year ? ' selected' : '') + '>' + y + '</option>').join('') +
      '</select><button type="button" data-x>關閉</button></div><div class="ar-track">' +
      s.map(x => '<div class="ar-slide"><div class="ar-card"><div class="ar-in"><div class="ar-k">' + x[0] + '</div><h2 class="ar-h">' + x[1] + '</h2>' + x[2] + '</div></div></div>').join('') +
      '</div><div class="ar-nav"><button type="button" data-s="-1" aria-label="上一頁">‹</button><div class="ar-dots">' + s.map(() => '<i></i>').join('') +
      '</div><button type="button" data-s="1" aria-label="下一頁">›</button></div>';
    const t = ov.querySelector('.ar-track');
    const sync = () => {
      const i = Math.round(t.scrollLeft / t.clientWidth);
      ov.querySelectorAll('.ar-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
      ov.querySelector('[data-s="-1"]').disabled = i <= 0;
      ov.querySelector('[data-s="1"]').disabled = i >= s.length - 1;
    };
    t.addEventListener('scroll', sync); sync();
    ov.querySelector('select').onchange = e => render(+e.target.value);
    ov.querySelector('[data-x]').onclick = close;
    ov.querySelectorAll('[data-s]').forEach(b => b.onclick = () => go(+b.dataset.s));
  }
  window.openAnnualReview = function () {
    close();
    ov = document.createElement('div');
    ov.className = 'ar-ov';
    document.body.appendChild(ov);
    document.addEventListener('keydown', key);
    render(new Date().getFullYear());
  };

  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  const panel = document.querySelector('.side-col .stats-panel');
  if (panel) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ar-entry'; b.id = 'arEntry';
    b.textContent = '🎁 年度回顧';
    b.onclick = window.openAnnualReview;
    panel.parentNode.insertBefore(b, panel);
  }

  /* 12 月：等雲端學生資料載入後跳一張小卡，按過任一個按鈕這一年就不再跳 */
  const now = new Date();
  if (now.getMonth() === 11) {
    const k = 'arSeen_' + now.getFullYear();
    let seen = false;
    try { seen = !!localStorage.getItem(k); } catch (e) {}
    if (!seen) {
      const timer = setInterval(() => {
        if (typeof stdCloudLoaded === 'undefined' || !stdCloudLoaded) return;
        clearInterval(timer);
        const p = document.createElement('div');
        p.className = 'ar-pop';
        p.innerHTML = '<p>🎁 你的 ' + now.getFullYear() + ' 年度回顧好了</p><button type="button">先不要</button><button type="button" class="go">看看</button>';
        const done = () => { try { localStorage.setItem(k, '1'); } catch (e) {} p.remove(); };
        const [no, yes] = p.querySelectorAll('button');
        no.onclick = done;
        yes.onclick = () => { done(); window.openAnnualReview(); };
        document.body.appendChild(p);
      }, 1500);
    }
  }
})();
