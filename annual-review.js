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
  @media (min-width:640px){
    .ar-nav{justify-content:center;min-height:14px}
    .ar-nav button{position:absolute;top:50%;transform:translateY(-50%)}
    .ar-nav button[data-s="-1"]{left:calc(50% - 220px - 58px)}
    .ar-nav button[data-s="1"]{left:calc(50% + 220px + 14px)}
  }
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

  function slides(r) {
    const s = [];
    s.push(['今年的你', r.year + ' 年，你上了', '<div class="ar-big">' + num(r.lessons) + '</div><div class="ar-u">堂中文課</div>' +
      row('講了大約', num(r.hours) + ' 小時') + row('陪了', r.students + ' 位學生') +
      (r.firstLesson ? row('第一堂課', md(r.firstLesson.d) + '，' + esc(r.firstLesson.name)) : '')]);
    s.push(['最忙的時候', r.busiestMonth ? r.busiestMonth + ' 月是你最忙的一個月' : '這一年還沒有上課紀錄',
      r.busiestMonth ? '<div class="ar-big">' + r.maxMonth + '</div><div class="ar-u">那個月的堂數</div>' +
      row('最忙的一天', md(r.busiestDay.d) + '，' + r.busiestDay.n + ' 堂') + row('有上課的日子', Object.keys(r.byDay).length + ' 天') + heat(r) : '']);
    let diff = '';
    if (r.prevIncome) {
      const p = Math.round((r.income / r.prevIncome - 1) * 100);
      diff = row(r.ongoing ? '跟去年同一天為止比' : '跟前一年比', (p >= 0 ? '多 ' : '少 ') + Math.abs(p) + '%');
    }
    s.push(['收入', '這一年你賺了', '<div class="ar-big" style="font-size:46px">' + num(r.income) + '</div><div class="ar-u">元</div>' +
      diff + (r.goal ? row('達成每月目標 ' + num(r.goal), r.goalMonths + ' 個月') : '') + row('平均一堂', num(r.avg) + ' 元')]);
    s.push(['你的學生', '最常見到你的 5 個人',
      r.top.map((t, i) => '<div class="ar-item">' + (i + 1) + '.　' + esc(t.name) + '<span style="float:right">' + t.count + ' 堂</span><div class="ar-bar" style="width:' + Math.round(t.count / r.top[0].count * 100) + '%"></div></div>').join('') +
      row('今年新來', r.newcomers.length + ' 位') +
      (r.longest ? row('陪你最久', esc(r.longest.name) + '（' + r.longest.first.slice(0, 4) + ' 年開始）') : '')]);
    s.push(['你的世界地圖', r.countries.length ? '你教到 ' + r.countries.length + ' 個國家的人' : '還沒有填國籍的學生',
      r.countries.map(c => '<div class="ar-item">' + esc(c[0]) + '<span style="float:right">' + c[1] + ' 位</span><div class="ar-bar" style="width:' + Math.round(c[1] / r.countries[0][1] * 100) + '%"></div></div>').join('') +
      (r.zones ? row('橫跨', r.zones + ' 個時區') : '')]);
    const ms = r.milestones.map(m => '<div class="ar-item">🏁 ' + md(m.d) + '<br><b>日誌裡的第 ' + num(m.n) + ' 堂課</b>，跟 ' + esc(m.name) + ' 上的</div>')
      .concat(r.anniversaries.map(a => '<div class="ar-item">🌱 ' + md(a.d) + '<br><b>跟 ' + esc(a.name) + ' 滿 ' + a.years + ' 年</b></div>'));
    s.push(['里程碑', ms.length ? '這一年值得記得的日子' : '這一年還沒有里程碑', ms.join('')]);
    return s;
  }


  /* ---------- 下載成 IG 限動圖（1080×1920） ---------- */
  const ES_MONTH = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const ES_COUNTRY = { '墨西哥':'México','西班牙':'España','秘魯':'Perú','秘鲁':'Perú','智利':'Chile','阿根廷':'Argentina','哥倫比亞':'Colombia','哥伦比亚':'Colombia','瓜地馬拉':'Guatemala','危地马拉':'Guatemala','哥斯大黎加':'Costa Rica','巴拿馬':'Panamá','巴拿马':'Panamá','委內瑞拉':'Venezuela','委内瑞拉':'Venezuela','厄瓜多':'Ecuador','厄瓜多爾':'Ecuador','玻利維亞':'Bolivia','烏拉圭':'Uruguay','巴拉圭':'Paraguay','薩爾瓦多':'El Salvador','宏都拉斯':'Honduras','洪都拉斯':'Honduras','尼加拉瓜':'Nicaragua','古巴':'Cuba','多明尼加':'República Dominicana','波多黎各':'Puerto Rico','美國':'Estados Unidos','美国':'Estados Unidos','加拿大':'Canadá','巴西':'Brasil','德國':'Alemania','法國':'Francia','英國':'Reino Unido','義大利':'Italia','日本':'Japón','台灣':'Taiwán','臺灣':'Taiwán','菲律賓':'Filipinas' };
  const pl = (n, one, many) => num(n) + '\u00a0' + (n === 1 ? one : many);
  const TXT = {
    zh: {
      date: md, lessons: n => num(n) + ' 堂', people: n => n + ' 位', who: i => '學生 ' + i,
      k: ['今年的我', '最忙的時候', '收入', '我的學生', '我的世界地圖', '里程碑'],
      h1: y => y + ' 年，我上了', u1: '堂中文課', hours: '講了大約', hoursV: n => num(n) + ' 小時', taught: '陪了', first: '第一堂課',
      h2: m => m + ' 月是我最忙的一個月', u2: '那個月的堂數', day: '最忙的一天', days: '有上課的日子', daysV: n => n + ' 天',
      h3: '這一年我賺了', u3: '元', goal: '達成每月目標', goalV: n => n + ' 個月', avg: '平均一堂', avgV: n => num(n) + ' 元',
      h4: n => n > 1 ? '最常見到我的 ' + n + ' 個人' : '最常見到我的人', fresh: '今年新來', longest: '陪我最久', since: y => y + ' 年開始',
      h5: n => '我教到 ' + n + ' 個國家的人', zones: '橫跨', zonesV: n => n + ' 個時區', country: c => c,
      h6: '這一年值得記得的日子', nth: n => '第 ' + num(n) + ' 堂課', withWho: x => '跟 ' + x + ' 上的', anniv: (x, n) => '跟 ' + x + ' 滿 ' + n + ' 年'
    },
    es: {
      date: d => +d.slice(8, 10) + '\u00a0de\u00a0' + ES_MONTH[+d.slice(5, 7) - 1],
      lessons: n => pl(n, 'clase', 'clases'), people: n => pl(n, 'persona', 'personas'), who: i => 'Estudiante\u00a0' + i,
      k: ['MI AÑO', 'MI MES MÁS INTENSO', 'INGRESOS', 'MIS ESTUDIANTES', 'MI MAPA', 'MOMENTOS'],
      h1: y => 'En ' + y + ' di', u1: 'clases de chino', hours: 'Hablé unas', hoursV: n => pl(n, 'hora', 'horas'), taught: 'Enseñé a', first: 'Primera clase',
      h2: m => ES_MONTH[m - 1][0].toUpperCase() + ES_MONTH[m - 1].slice(1) + ' fue\nmi mes más intenso', u2: 'clases en un solo mes', day: 'Mi día récord', days: 'Días con clase', daysV: n => pl(n, 'día', 'días'),
      h3: 'Este año gané', u3: 'dólares taiwaneses', goal: 'Meta mensual cumplida', goalV: n => pl(n, 'mes', 'meses'), avg: 'Promedio por clase', avgV: n => num(n),
      h4: n => n > 1 ? 'Las ' + n + ' personas\ncon las que más hablé' : 'La persona\ncon la que más hablé', fresh: 'Nuevos este año', longest: 'Más tiempo conmigo', since: y => 'desde\u00a0' + y,
      h5: n => n > 1 ? 'Mis estudiantes\nson de ' + n + ' países' : 'Mis estudiantes\nson de 1 país', zones: 'Repartidos en', zonesV: n => pl(n, 'huso horario', 'husos horarios').replace('huso horario', 'huso\u00a0horario').replace('husos horarios', 'husos\u00a0horarios'),
      country: c => ES_COUNTRY[c] || c,
      h6: 'Días para recordar\nde este año', nth: n => 'Clase número ' + num(n), withWho: x => 'con ' + x, anniv: (x, n) => pl(n, 'año', 'años') + ' con ' + x
    }
  };
  function shareSlides(r, lang, pub) {
    const L = TXT[lang], ids = {}; let next = 1;
    r.top.forEach(t => { ids[t.name] = next++; });
    const who = n => { if (!pub) return esc(n); if (!ids[n]) ids[n] = next++; return L.who(ids[n]); };
    const head = (i, h) => '<div class="x-k">' + L.k[i] + '</div><div class="x-h">' + esc(h).replace(/\n/g, '<br>') + '</div>';
    const big = (v, u) => '<div class="x-big">' + v + '</div><div class="x-u">' + u + '</div>';
    const rw = (a, b) => '<div class="x-row"><span>' + a + '</span><b>' + b + '</b></div>';
    const bar = (a, b, f) => '<div class="x-item"><div class="x-line"><span>' + a + '</span><span>' + b + '</span></div><div class="x-bar" style="width:' + Math.round(f * 100) + '%"></div></div>';
    const out = [];
    out.push(head(0, L.h1(r.year)) + big(num(r.lessons), L.u1) + rw(L.hours, L.hoursV(r.hours)) + rw(L.taught, L.people(r.students)) +
      (r.firstLesson && !pub ? rw(L.first, L.date(r.firstLesson.d)) : ''));
    if (r.busiestMonth) {
      let g = '', col = '', k = 0;
      const d = new Date(r.year, 0, 1), cell = v => {
        col += '<i style="background:' + (v < 0 ? 'transparent' : ['#eee8da', '#d5dfcf', '#abc2a3', '#7f9f76', '#4f7048'][v]) + '"></i>';
        if (++k % 7 === 0) { g += '<div>' + col + '</div>'; col = ''; }
      };
      for (let i = 0; i < (d.getDay() + 6) % 7; i++) cell(-1);
      while (d.getFullYear() === r.year) {
        const n = r.byDay[stdLocalIso(d)] || 0;
        cell(n ? Math.min(4, Math.ceil(n / r.busiestDay.n * 4)) : 0);
        d.setDate(d.getDate() + 1);
      }
      if (col) g += '<div>' + col + '</div>';
      out.push(head(1, L.h2(r.busiestMonth)) + big(r.maxMonth, L.u2) + rw(L.day, L.date(r.busiestDay.d)) + rw(L.days, L.daysV(Object.keys(r.byDay).length)) + '<div class="x-grid">' + g + '</div>');
    } else out.push(null);
    out.push(pub ? null : head(2, L.h3) + big('<span style="font-size:76px">' + num(r.income) + '</span>', L.u3) +
      (r.goal ? rw(L.goal, L.goalV(r.goalMonths)) : '') + rw(L.avg, L.avgV(r.avg)));
    out.push(r.top.length ? head(3, L.h4(r.top.length)) + r.top.map(t => bar(who(t.name), L.lessons(t.count), t.count / r.top[0].count)).join('') +
      rw(L.fresh, L.people(r.newcomers.length)) + (r.longest ? rw(L.longest, pub ? L.since(r.longest.first.slice(0, 4)) : esc(r.longest.name)) : '') : null);
    out.push(r.countries.length ? head(4, L.h5(r.countries.length)) + r.countries.slice(0, 7).map(c => bar(esc(L.country(c[0])), L.people(c[1]), c[1] / r.countries[0][1])).join('') +
      (r.zones > 1 ? rw(L.zones, L.zonesV(r.zones)) : '') : null);
    const ms = r.milestones.map(m => [L.date(m.d), L.nth(m.n), L.withWho(who(m.name))])
      .concat(r.anniversaries.map(a => [L.date(a.d), L.anniv(who(a.name), a.years), ''])).slice(0, 6);
    out.push(ms.length ? head(5, L.h6) + ms.map(m => '<div class="x-item"><div class="x-d">' + m[0] + '</div><b>' + m[1] + '</b>' + (m[2] ? '<div class="x-s">' + m[2] + '</div>' : '') + '</div>').join('') : null);
    return out;
  }
  const xcss = `
  .x-page{position:fixed;left:-10000px;top:0;width:540px;height:960px;box-sizing:border-box;background:#f3efe6;padding:92px 34px 100px;display:flex;flex-direction:column;color:#4a3d2e;font-family:"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif}
  .x-card{flex:1;box-sizing:border-box;background:#fffdf8;border:1px solid #e4ddcd;border-radius:28px;padding:34px 34px;display:flex;flex-direction:column;justify-content:center}
  .x-foot{position:absolute;left:0;right:0;bottom:56px;text-align:center;font-size:15px;color:#8a7a66}
  .x-k{font-size:15px;letter-spacing:.14em;color:#8a7a66;margin-bottom:12px}
  .x-h{font-size:30px;font-weight:700;line-height:1.35;margin-bottom:26px}
  .x-big{font-size:104px;font-weight:700;line-height:1.1;color:#a04b3f}
  .x-u{font-size:19px;color:#7b6b57;margin:8px 0 28px}
  .x-row{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:14px 0;border-top:1px solid #eee7d9;font-size:19px}
  .x-row b{text-align:right}
  .x-item{padding:11px 0;border-top:1px solid #eee7d9;font-size:19px;line-height:1.4}
  .x-line{display:flex;justify-content:space-between;gap:12px}
  .x-bar{height:9px;border-radius:9px;background:#8fae86;margin-top:8px}
  .x-d,.x-s{font-size:16px;color:#8a7a66}
  .x-grid{display:flex;gap:1.5px;margin-top:22px}
  .x-grid div{display:flex;flex-direction:column;gap:1.5px}
  .x-grid i{display:block;width:5.7px;height:5.7px;border-radius:1.5px}`;
  async function exportImages(r, opt, status) {
    if (typeof html2canvas !== 'function') { status('下載工具還沒載入，重新整理再試一次'); return; }
    const all = shareSlides(r, opt.lang, opt.pub);
    const want = (opt.all ? all.map((h, i) => i) : [opt.page]).filter(i => all[i]);
    if (!want.length) { status(opt.pub && opt.page === 2 ? '公開版不含收入這頁，要存的話把「公開版」關掉' : '這一頁沒有資料可以存'); return; }
    let n = 0;
    for (const i of want) {
      status('製作中… ' + (++n) + ' / ' + want.length);
      const el = document.createElement('div');
      el.className = 'x-page';
      el.innerHTML = '<div class="x-card"><div>' + all[i] + '</div></div><div class="x-foot">@cadadiaunosminutos_ben_chino</div>';
      document.body.appendChild(el);
      try {
        const cv = await html2canvas(el, { scale: 2, backgroundColor: '#f3efe6', logging: false });
        const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (opt.lang === 'es' ? 'resumen ' : 'review ') + r.year + ' ' + (i + 1) + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } finally { el.remove(); }
      await new Promise(ok => setTimeout(ok, 450));
    }
    status('存好了，在「下載」資料夾');
  }
  function openDownload() {
    const t = ov.querySelector('.ar-track');
    const page = Math.round(t.scrollLeft / t.clientWidth);
    const year = +ov.querySelector('select').value;
    const d = document.createElement('div');
    d.className = 'ar-dl';
    d.innerHTML = '<form><h3>下載成限動圖</h3>' +
      '<label><input type="radio" name="scope" value="one" checked> 這一頁</label><label><input type="radio" name="scope" value="all"> 全部</label><hr>' +
      '<label><input type="radio" name="lang" value="es" checked> Español</label><label><input type="radio" name="lang" value="zh"> 中文</label><hr>' +
      '<label><input type="checkbox" name="pub" checked> 公開版（不含收入、不顯示學生名字）</label>' +
      '<div class="ar-dl-msg"></div><div class="ar-dl-btns"><button type="button" data-c>取消</button><button class="go">下載</button></div></form>';
    ov.appendChild(d);
    d.querySelector('[data-c]').onclick = () => d.remove();
    d.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, b = f.querySelector('.go');
      b.disabled = true;
      const msg = m => { f.querySelector('.ar-dl-msg').textContent = m; };
      try { await exportImages(compute(year), { all: f.scope.value === 'all', lang: f.lang.value, pub: f.pub.checked, page }, msg); }
      catch (err) { console.error(err); msg('下載失敗，再試一次'); }
      b.disabled = false;
    };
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
      '</select><div style="display:flex;gap:8px"><button type="button" data-dl>⬇️ 下載</button><button type="button" data-x>關閉</button></div></div><div class="ar-track">' +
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
    ov.querySelector('[data-dl]').onclick = openDownload;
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
  style.textContent = css + xcss + `
  .ar-dl{position:absolute;inset:0;background:rgba(60,48,30,.35);display:flex;align-items:center;justify-content:center;padding:16px}
  .ar-dl form{width:min(340px,100%);box-sizing:border-box;background:#fffdf8;border-radius:20px;padding:20px}
  .ar-dl h3{margin:0 0 10px;font-size:17px}
  .ar-dl label{display:block;padding:9px 0;font-size:15px}
  .ar-dl hr{border:0;border-top:1px solid #eee7d9;margin:6px 0}
  .ar-dl-msg{font-size:13px;color:#a04b3f;min-height:20px;margin:8px 0}
  .ar-dl-btns{display:flex;justify-content:flex-end;gap:8px}
  .ar-dl button{padding:9px 18px;border-radius:999px;border:1px solid #d8cfbd;background:#fff;color:#5b4a37;font-size:14px;cursor:pointer}
  .ar-dl button.go{background:#a04b3f;border-color:#a04b3f;color:#fff}
  .ar-dl button:disabled{opacity:.5}`;
  document.head.appendChild(style);
  /* 入口：電腦版在「設定」左邊，手機版在「更多」選單的「設定」上面 */
  const setBtn = document.getElementById('settingsBtn');
  if (setBtn) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tab-btn tab-extra'; b.id = 'arEntry';
    b.innerHTML = '<span class="ti">🎁</span> <span class="tl">年度回顧</span>';
    b.onclick = window.openAnnualReview;
    setBtn.parentNode.insertBefore(b, setBtn);
  }
  const setItem = document.getElementById('settingsMenuItem');
  if (setItem) {
    const m = document.createElement('button');
    m.type = 'button'; m.id = 'arMenuItem';
    m.textContent = '🎁 年度回顧';
    m.onclick = () => { if (typeof closeTabMore === 'function') closeTabMore(); window.openAnnualReview(); };
    setItem.parentNode.insertBefore(m, setItem);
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
