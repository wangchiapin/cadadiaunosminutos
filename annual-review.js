/* 🎁 年度回顧：從日誌現有資料算出一年的回顧，一頁一個重點（手機左右滑）。
   只讀 incomeData / stdDb / studentInfo / monthlyGoals，不寫雲端，不影響 Apps Script。
   堂數、時數、學生：來自「學生上課狀況」（日期已到、已確認、不含「沒上課有付錢」）。
   收入：來自「每日收入紀錄」，跟每月統計同一份資料。 */

/* 純計算，不碰畫面（tests/run.js 會直接測這個函式） */
function arCompute(year, src) {
  const today = src.today, Y = String(year);
  const all = [], people = [], stuMs = [];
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
    mine.forEach((x, i) => { if ((i + 1) % 100 === 0 && x.d.startsWith(Y)) stuMs.push({ t: 'stu', d: x.d, n: i + 1, name }); });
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

  /* 收入：今年還沒過完時，跟去年「同一天為止」比才公平；另外把全部歷史依日期數過，找「累計整千堂」 */
  const ongoing = today.startsWith(Y);
  const cut = ongoing ? today.slice(4) : '-12-31';
  let income = 0, paid = 0, prev = 0, run = 0;
  const incMonth = Array(12).fill(0), totalMs = [];
  Object.keys(src.incomeData || {}).sort().forEach(d => {
    const mineYear = d.startsWith(Y + '-');
    const prevYear = d.startsWith((year - 1) + '-') && d.slice(4) <= cut;
    (src.incomeData[d] || []).forEach(v => {
      const n = parseFloat(v);
      if (isNaN(n) || String(v).trim() === '') return;
      run++;
      if (run % 1000 === 0 && mineYear) totalMs.push({ t: 'total', d, n: run });
      if (mineYear) { income += n; paid++; incMonth[+d.slice(5, 7) - 1] += n; }
      else if (prevYear) prev += n;
    });
  });
  const goal = Number((src.goals || {})[year - 1911]) || 0;
  const goalList = goal ? incMonth.map((v, i) => v >= goal ? i + 1 : 0).filter(Boolean) : [];
  const maxInc = Math.max(...incMonth);

  const countries = {}, noCountry = [], zones = new Set();
  active.forEach(p => {
    const c = String(p.basic.nationality || '').trim();
    if (c) countries[c] = (countries[c] || 0) + 1; else noCountry.push(p.name);
    const info = (src.studentInfo || {})[String(p.basic.feeName || '').trim() || p.name];
    const tz = info && info.nat && src.tzOf(info.nat);
    if (tz) zones.add(tz);
  });

  /* 里程碑：最多 5 筆。優先順序：累計整千堂 → 今年第 500 堂 → 學生滿 100 堂 → 學生滿 2 年以上 → 今年第一堂 */
  const y500 = [];
  for (let k = 500; k <= lessons.length; k += 500) y500.push({ t: 'y500', d: lessons[k - 1].d, n: k, name: lessons[k - 1].name });
  const anniv = active.filter(p => !p.archived && p.first).map(p => {
    const years = year - +p.first.slice(0, 4);
    return { t: 'anniv', name: p.name, n: years, d: Y + p.first.slice(4) };
  }).filter(a => a.n >= 2 && a.d <= today).sort((a, b) => b.n - a.n);
  const firstM = lessons[0] ? [{ t: 'first', d: lessons[0].d, name: lessons[0].name }] : [];
  const milestones = [].concat(totalMs, y500, stuMs.sort((a, b) => b.n - a.n), anniv, firstM).slice(0, 5)
    .sort((a, b) => a.d < b.d ? -1 : 1);

  return {
    year, ongoing,
    lessons: lessons.length,
    hours: Math.round(lessons.reduce((t, x) => t + x.min, 0) / 60),
    students: active.length,
    byDay, byMonth, busiestDay,
    busiestMonth: maxMonth ? byMonth.indexOf(maxMonth) + 1 : 0, maxMonth,
    income: Math.round(income), prevIncome: Math.round(prev), avg: paid ? Math.round(income / paid) : 0,
    bestMonth: maxInc > 0 ? { m: incMonth.indexOf(maxInc) + 1, v: Math.round(maxInc) } : null,
    goal, goalMonths: goalList.length, goalList,
    top: active.slice(0, 5).map(p => ({ name: p.name, count: p.count })),
    newcomers: active.filter(p => p.first.startsWith(Y)).map(p => p.name),
    noStartDate: active.filter(p => !p.typed).map(p => p.name),
    countries: Object.entries(countries).sort((a, b) => b[1] - a[1]),
    noCountry, zones: zones.size,
    milestones,
    years: [...new Set(all.map(x => +x.d.slice(0, 4)))].sort((a, b) => b - a)
  };
}

(function () {
  if (typeof document === 'undefined') return;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Number(n).toLocaleString('en-US');
  const HANDLE = '@cadadiaunosminutos_ben_chino';
  const IMG = 'annual-review/';
  const ES_MONTH = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const ES_ABBR = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  const ES_COUNTRY = { '墨西哥':'México','西班牙':'España','秘魯':'Perú','祕魯':'Perú','秘鲁':'Perú','中國':'China','中国':'China','智利':'Chile','阿根廷':'Argentina','哥倫比亞':'Colombia','哥伦比亚':'Colombia','瓜地馬拉':'Guatemala','危地马拉':'Guatemala','哥斯大黎加':'Costa Rica','巴拿馬':'Panamá','巴拿马':'Panamá','委內瑞拉':'Venezuela','委内瑞拉':'Venezuela','厄瓜多':'Ecuador','厄瓜多爾':'Ecuador','玻利維亞':'Bolivia','烏拉圭':'Uruguay','巴拉圭':'Paraguay','薩爾瓦多':'El Salvador','宏都拉斯':'Honduras','洪都拉斯':'Honduras','尼加拉瓜':'Nicaragua','古巴':'Cuba','多明尼加':'República Dominicana','波多黎各':'Puerto Rico','美國':'Estados Unidos','美国':'Estados Unidos','加拿大':'Canadá','巴西':'Brasil','德國':'Alemania','法國':'Francia','英國':'Reino Unido','義大利':'Italia','日本':'Japón','台灣':'Taiwán','臺灣':'Taiwán','菲律賓':'Filipinas' };
  const NB = '\u00a0';
  const pl = (n, one, many) => num(n) + NB + (n === 1 ? one : many);
  const zhList = a => a.join('、') + ' 月';

  const TXT = {
    zh: {
      date: d => +d.slice(5, 7) + ' 月 ' + +d.slice(8, 10) + ' 日', who: i => '學生 ' + i, mon: m => m + '月',
      people: n => n + ' 位',
      k: ['今年的我', '最忙的時候', '收入', '我的學生', '我的世界地圖', '里程碑'],
      h1: y => y + ' 年，我上了', u1: '堂中文課', hours: '總上課時數', hoursV: n => num(n) + ' 小時', taught: '上課學生',
      h2: m => m + ' 月是我最忙的一個月', u2: '堂', day: '最忙的一天', dayV: (d, n) => TXT.zh.date(d) + '，' + n + ' 堂', days: '有上課的日子', daysV: n => n + ' 天',
      h3: '這一年我賺了', u3: '元', vs: '跟去年相比', vsV: p => (p >= 0 ? '多 ' : '少 ') + Math.abs(p) + '%',
      best: '收入最高月份', bestV: (m, v) => m + ' 月，' + num(v) + ' 元', goal: '達標月份', goalV: n => n + ' 個月', goalSub: l => zhList(l), avg: '平均一堂', avgV: n => num(n) + ' 元',
      h4: n => n > 1 ? '最常見到我的 ' + n + ' 個人' : '最常見到我的人', lessons: n => num(n) + ' 堂', fresh: '今年新學生',
      h5: n => '我教到 ' + n + ' 個國家的人', zones: '橫跨', zonesV: n => n + ' 個時區', country: c => c,
      h6: '這一年值得記得的日子', none6: '這一年還沒有里程碑', none2: '這一年還沒有上課紀錄', none5: '還沒有填國籍的學生',
      ms: m => ({
        total: ['累計第 ' + num(m.n) + ' 堂課', ''], y500: ['今年第 ' + num(m.n) + ' 堂課', '跟 {w} 上的'],
        stu: ['跟 {w} 上滿 ' + m.n + ' 堂', ''], anniv: ['跟 {w} 滿 ' + m.n + ' 年', ''], first: ['今年的第一堂課', '跟 {w} 上的']
      }[m.t])
    },
    es: {
      date: d => +d.slice(8, 10) + NB + 'de' + NB + ES_MONTH[+d.slice(5, 7) - 1], who: i => 'Estudiante' + NB + i, mon: m => ES_ABBR[m - 1],
      people: n => pl(n, 'persona', 'personas'),
      k: ['MI AÑO', 'MI MES MÁS INTENSO', 'INGRESOS', 'MIS ESTUDIANTES', 'MI MAPA', 'MOMENTOS'],
      h1: y => 'En ' + y + ' di', u1: 'clases de chino', hours: 'Horas de clase en total', hoursV: n => pl(n, 'hora', 'horas'), taught: 'Estudiantes',
      h2: m => ES_MONTH[m - 1][0].toUpperCase() + ES_MONTH[m - 1].slice(1) + ' fue\nmi mes más intenso', u2: 'clases', day: 'Mi día récord', dayV: (d, n) => TXT.es.date(d) + ', ' + n, days: 'Días con clase', daysV: n => pl(n, 'día', 'días'),
      h3: 'Este año gané', u3: 'NT$', vs: 'Frente al año pasado', vsV: p => (p >= 0 ? '+' : '−') + Math.abs(p) + NB + '%',
      best: 'Mes con más ingresos', bestV: (m, v) => ES_MONTH[m - 1][0].toUpperCase() + ES_MONTH[m - 1].slice(1) + ', NT$' + NB + num(v), goal: 'Meses con meta cumplida', goalV: n => String(n), goalSub: l => l.map(m => ES_ABBR[m - 1]).join(', '), avg: 'Promedio por clase', avgV: n => 'NT$' + NB + num(n),
      h4: n => n > 1 ? 'Las ' + n + ' personas\ncon las que más hablé' : 'La persona\ncon la que más hablé', lessons: n => pl(n, 'clase', 'clases'), fresh: 'Estudiantes nuevos',
      h5: n => n > 1 ? 'Mis estudiantes\nson de ' + n + ' países' : 'Mis estudiantes\nson de 1 país', zones: 'Repartidos en', zonesV: n => pl(n, 'huso' + NB + 'horario', 'husos' + NB + 'horarios'),
      country: c => ES_COUNTRY[c] || c,
      h6: 'Días para recordar\nde este año', none6: 'Aún no hay momentos', none2: 'Aún no hay clases', none5: 'Aún no hay países',
      ms: m => ({
        total: ['Clase número ' + num(m.n) + NB + 'en total', ''], y500: ['Mi clase ' + num(m.n) + ' del año', 'con {w}'],
        stu: [pl(m.n, 'clase', 'clases') + ' con {w}', ''], anniv: [pl(m.n, 'año', 'años') + ' con {w}', ''], first: ['Mi primera clase del año', 'con {w}']
      }[m.t])
    }
  };

  const css = `
  .ar-ov{position:fixed;inset:0;z-index:100000;background:#f3efe6;display:flex;flex-direction:column;color:#4a3d2e;font-family:"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif}
  .ar-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:calc(10px + env(safe-area-inset-top)) 14px 6px}
  .ar-top .g{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .ar-top select,.ar-top button{font-size:14px;padding:7px 12px;border-radius:999px;border:1px solid #d8cfbd;background:#fffdf8;color:#5b4a37;cursor:pointer}
  .ar-top label{font-size:14px;display:flex;align-items:center;gap:5px}
  .ar-track{flex:1;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;min-height:0}
  .ar-track::-webkit-scrollbar{display:none}
  .ar-slide{flex:0 0 100%;scroll-snap-align:center;scroll-snap-stop:always;display:flex;align-items:center;justify-content:center}
  .ar-fit{position:relative;overflow:hidden;border-radius:6px;box-shadow:0 2px 16px rgba(60,48,30,.12)}
  .ar-fit .x-page{position:absolute;left:0;top:0;transform-origin:0 0}
  .ar-nav{display:flex;align-items:center;justify-content:space-between;padding:8px 16px calc(14px + env(safe-area-inset-bottom))}
  .ar-nav button{width:44px;height:44px;border-radius:50%;border:1px solid #d8cfbd;background:#fffdf8;font-size:20px;color:#5b4a37;cursor:pointer}
  .ar-nav button:disabled{opacity:.3}
  .ar-dots{display:flex;gap:7px}.ar-dots i{width:7px;height:7px;border-radius:50%;background:#d8cfbd}.ar-dots i.on{background:#a04b3f}
  @media (min-width:640px){
    .ar-nav{justify-content:center;min-height:14px}
    .ar-nav button{position:absolute;top:50%;transform:translateY(-50%)}
    .ar-nav button[data-s="-1"]{left:calc(50% - var(--w,540px)/2 - 60px)}
    .ar-nav button[data-s="1"]{left:calc(50% + var(--w,540px)/2 + 16px)}
  }
  .ar-play{position:fixed;inset:0;z-index:100001;background:#f3efe6;display:flex;align-items:center;justify-content:center;overflow:hidden}
  .ar-play .ar-fit{box-shadow:none;border-radius:0}
  .ar-play .ar-fit .x-page{transition:opacity .5s}
  .ar-play .px{position:absolute;top:10px;right:10px;opacity:.25;padding:6px 12px;border-radius:999px;border:1px solid #d8cfbd;background:#fffdf8;color:#5b4a37;cursor:pointer;font-size:13px}
  .ar-play .px:hover{opacity:1}
  .ar-dl{position:absolute;inset:0;z-index:5;background:rgba(60,48,30,.35);display:flex;align-items:center;justify-content:center;padding:16px}
  .ar-dl form{width:min(340px,100%);box-sizing:border-box;background:#fffdf8;border-radius:20px;padding:20px}
  .ar-dl h3{margin:0 0 10px;font-size:17px}
  .ar-dl label{display:block;padding:9px 0;font-size:15px}
  .ar-dl .info{font-size:13px;color:#7b6b57;line-height:1.6;margin:6px 0}
  .ar-dl .warn{font-size:13px;color:#a04b3f;line-height:1.6;margin:6px 0;font-weight:700}
  .ar-dl-msg{font-size:13px;color:#a04b3f;min-height:20px;margin:8px 0}
  .ar-dl-btns{display:flex;justify-content:flex-end;gap:8px}
  .ar-dl button{padding:9px 18px;border-radius:999px;border:1px solid #d8cfbd;background:#fff;color:#5b4a37;font-size:14px;cursor:pointer}
  .ar-dl button.go{background:#a04b3f;border-color:#a04b3f;color:#fff}
  .ar-dl button:disabled{opacity:.5}
  .ar-pop{position:fixed;z-index:9000;left:50%;transform:translateX(-50%);bottom:calc(90px + env(safe-area-inset-bottom));width:min(340px,calc(100% - 32px));box-sizing:border-box;background:#fffdf8;border:1px solid #e4ddcd;border-radius:18px;padding:18px;box-shadow:0 8px 28px rgba(60,48,30,.18);text-align:center;color:#4a3d2e}
  .ar-pop p{margin:0 0 14px;font-size:16px;font-weight:700}
  .ar-pop button{padding:9px 18px;border-radius:999px;border:1px solid #d8cfbd;background:#fff;color:#5b4a37;font-size:14px;margin:0 4px;cursor:pointer}
  .ar-pop button.go{background:#a04b3f;border-color:#a04b3f;color:#fff}

  /* ===== 圖卡本體：固定 540×675（IG 輪播 4:5，下載時放大 2 倍＝1080×1350） ===== */
  .x-page{width:540px;height:675px;box-sizing:border-box;background:#f3efe6;padding:26px;color:#4a3d2e;overflow:hidden;font-family:"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif}
  .x-card{position:relative;height:100%;box-sizing:border-box;background:#fffdf8;border:1px solid #e4ddcd;border-radius:26px;padding:30px 38px 0;overflow:hidden}
  .x-card>*{position:relative;z-index:1}
  .x-card>.x-fxc,.x-card>.x-fxs{position:absolute;inset:0;z-index:0;pointer-events:none}
  .x-head{display:flex;justify-content:space-between;align-items:flex-start;height:150px}
  .x-ht{flex:1;padding-top:14px;min-width:0}
  .x-ch{height:150px;width:auto;flex:none;margin-right:-8px}
  .x-k{font-size:13px;letter-spacing:.14em;color:#8a7a66;margin-bottom:8px}
  .x-h{font-size:25px;font-weight:700;line-height:1.3}
  .x-body{height:402px}
  .x-bigrow{display:flex;align-items:flex-end;gap:10px;margin:0 0 8px}
  .x-big{font-size:88px;font-weight:700;line-height:1;color:#a04b3f;font-variant-numeric:tabular-nums}
  .x-u{font-size:19px;color:#7b6b57;padding-bottom:9px;white-space:nowrap}
  .x-row{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:9px 0;border-top:1px solid #eee7d9;font-size:17px}
  .x-row b{text-align:right}
  .x-sub{display:block;font-size:13px;color:#8a7a66;font-weight:400;margin-top:2px}
  .x-item{padding:8px 0;border-top:1px solid #eee7d9;font-size:17px;line-height:1.4}
  .x-line{display:flex;justify-content:space-between;gap:12px}
  .x-bar{height:8px;border-radius:9px;background:#8fae86;margin-top:6px}
  .x-tight .x-item{padding:5px 0;font-size:16px}.x-tight .x-bar{height:7px;margin-top:4px}.x-tight .x-row{padding:7px 0}
  .x-d,.x-s{font-size:14px;color:#8a7a66}
  .x-cal{display:grid;grid-template-columns:repeat(6,1fr);gap:10px 12px;margin-top:10px}
  .x-ml{font-size:11px;color:#8a7a66;margin-bottom:3px}
  .x-mg{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;align-content:start}
  .x-mg i{display:block;aspect-ratio:1;border-radius:2px}
  .x-foot{position:absolute!important;left:0;right:0;bottom:15px;text-align:center;font-size:12px;color:#8a7a66}

  /* ===== 動畫（只有 .anim 的圖卡才有；下載用的圖卡沒有，畫面就是動畫最後的樣子） ===== */
  @keyframes arUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
  @keyframes arGrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
  @keyframes arPop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:none}}
  @keyframes arChIn{from{opacity:0;transform:translateY(34px) scale(.7)}to{opacity:1;transform:none}}
  @keyframes arBob{0%,100%{transform:translateY(0) rotate(-1.5deg)}50%{transform:translateY(-8px) rotate(1.5deg)}}
  .x-page.anim .a{opacity:0}
  .x-page.anim .x-bar{transform:scaleX(0);transform-origin:left}
  .x-page.anim .x-mg i{opacity:0}
  .x-page.anim .x-ch{opacity:0}
  .x-page.anim.on .a{animation:arUp .6s both;animation-delay:calc(var(--i,0)*.13s + .12s)}
  .x-page.anim.on .x-bar{animation:arGrow .9s both cubic-bezier(.2,.8,.2,1);animation-delay:calc(var(--i,0)*.13s + .5s)}
  .x-page.anim.on .x-mg i{animation:arPop .35s both;animation-delay:calc(.5s + var(--k,0)*6ms)}
  .x-page.anim.on .x-ch{animation:arChIn .7s .1s both,arBob 2.6s 1s ease-in-out infinite}
  @media (prefers-reduced-motion:reduce){
    .x-page.anim .a,.x-page.anim .x-bar,.x-page.anim .x-mg i,.x-page.anim .x-ch{opacity:1!important;transform:none!important;animation:none!important}
    .x-fxc{display:none}
  }
  .x-fxs{display:none}
  .x-page.fin .x-fxs{display:block}
  .x-fxs b{position:absolute;display:block;opacity:.8}`;

  /* ---------- 資料 → 每一頁的內容 ---------- */
  function buildSlides(r, lang, pub) {
    const L = TXT[lang], ids = {}; let nextId = 1;
    r.top.forEach(t => { ids[t.name] = nextId++; });
    const who = n => { if (!pub) return esc(n); if (!ids[n]) ids[n] = nextId++; return L.who(ids[n]); };
    const head = (i, h) => '<div class="x-k a">' + L.k[i] + '</div><div class="x-h a">' + esc(h).replace(/\n/g, '<br>') + '</div>';
    const big = (v, u, raw) => '<div class="x-bigrow a"><span class="x-big"' + (raw ? ' style="font-size:' + (raw.size) + 'px"' : '') + '><span class="cnt" data-v="' + (raw ? raw.v : '') + '">' + v + '</span></span><span class="x-u">' + u + '</span></div>';
    const rw = (a, b, sub) => '<div class="x-row a"><span>' + a + '</span><b>' + b + (sub ? '<span class="x-sub">' + sub + '</span>' : '') + '</b></div>';
    const bar = (a, b, f) => '<div class="x-item a"><div class="x-line"><span>' + a + '</span><span>' + b + '</span></div><div class="x-bar" style="width:' + Math.round(f * 100) + '%"></div></div>';
    const S = [];
    /* 1 */ S.push({ ch: 'cheer', fx: true, html: head(0, L.h1(r.year)) + '@@' +
      big(num(r.lessons), L.u1, { v: r.lessons, size: 88 }) + rw(L.hours, L.hoursV(r.hours)) + rw(L.taught, L.people(r.students)) });
    /* 2 */ if (r.busiestMonth) {
      let cal = '', k = 0;
      for (let m = 0; m < 12; m++) {
        const d = new Date(r.year, m, 1); let cells = '';
        for (let i = 0; i < (d.getDay() + 6) % 7; i++) cells += '<i></i>';
        while (d.getMonth() === m) {
          const n = r.byDay[stdLocalIso(d)] || 0;
          const lv = n ? Math.min(4, Math.ceil(n / r.busiestDay.n * 4)) : 0;
          cells += '<i style="--k:' + (k++) + ';background:' + ['#eee8da', '#d5dfcf', '#abc2a3', '#7f9f76', '#4f7048'][lv] + '"></i>';
          d.setDate(d.getDate() + 1);
        }
        cal += '<div><div class="x-ml">' + L.mon(m + 1) + '</div><div class="x-mg">' + cells + '</div></div>';
      }
      S.push({ ch: 'dizzy', html: head(1, L.h2(r.busiestMonth)) + '@@' + big(r.maxMonth, L.u2, { v: r.maxMonth, size: 76 }) +
        rw(L.day, L.dayV(r.busiestDay.d, r.busiestDay.n)) + rw(L.days, L.daysV(Object.keys(r.byDay).length)) + '<div class="x-cal a">' + cal + '</div>' });
    } else S.push({ ch: 'dizzy', html: head(1, L.none2) + '@@' });
    /* 3 */ if (pub) S.push(null); else {
      let rows = '';
      if (r.prevIncome) rows += rw(L.vs, L.vsV(Math.round((r.income / r.prevIncome - 1) * 100)));
      if (r.bestMonth) rows += rw(L.best, L.bestV(r.bestMonth.m, r.bestMonth.v));
      if (r.goal) rows += rw(L.goal, L.goalV(r.goalMonths), r.goalMonths ? L.goalSub(r.goalList) : '');
      rows += rw(L.avg, L.avgV(r.avg));
      S.push({ ch: 'proud', fx: true, html: head(2, L.h3) + '@@' + big(num(r.income), L.u3, { v: r.income, size: 70 }) + rows });
    }
    /* 4 */ S.push(r.top.length ? { ch: 'thanks', html: head(3, L.h4(r.top.length)) + '@@' +
      r.top.map(t => bar(who(t.name), L.lessons(t.count), t.count / r.top[0].count)).join('') + rw(L.fresh, L.people(r.newcomers.length)) } : null);
    /* 5 */ S.push(r.countries.length ? { ch: 'happy', html: head(4, L.h5(r.countries.length)) + '@@' +
      (r.countries.length > 6 ? '<div class="x-tight">' : '<div>') + r.countries.slice(0, 8).map(c => bar(esc(L.country(c[0])), L.people(c[1]), c[1] / r.countries[0][1])).join('') + (r.zones > 1 ? rw(L.zones, L.zonesV(r.zones)) : '') + '</div>' } : null);
    /* 6 */ S.push({ ch: 'laugh', fx: r.milestones.length > 0, html: head(5, r.milestones.length ? L.h6 : L.none6) + '@@' +
      r.milestones.map(m => { const t = L.ms(m); return '<div class="x-item a"><div class="x-d">' + L.date(m.d) + '</div><b>' + t[0].replace('{w}', m.name ? who(m.name) : '') + '</b>' +
        (t[1] ? '<div class="x-s">' + t[1].replace('{w}', m.name ? who(m.name) : '') + '</div>' : '') + '</div>'; }).join('') });
    return S.filter(Boolean);
  }

  /* 靜態彩帶（下載圖用，畫在卡片左右邊緣，不壓到字） */
  function confetti() {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const col = ['#a04b3f', '#c39a45', '#8fae86', '#4678b4', '#b36a7a'];
    let h = '';
    for (let i = 0; i < 26; i++) {
      const left = rnd() < .5, x = left ? 6 + rnd() * 14 : 478 + rnd() * 14, y = 16 + rnd() * 540, s = 5 + rnd() * 6;
      h += '<b style="left:' + x.toFixed(0) + 'px;top:' + y.toFixed(0) + 'px;width:' + s.toFixed(0) + 'px;height:' + (rnd() < .5 ? s : s * 2.2).toFixed(0) + 'px;background:' + col[i % 5] + ';border-radius:' + (rnd() < .4 ? '50%' : '2px') + ';transform:rotate(' + (rnd() * 180).toFixed(0) + 'deg)"></b>';
    }
    return h;
  }
  function pageEl(sl, lang, final) {
    const el = document.createElement('div');
    el.className = 'x-page ' + (final ? 'fin' : 'anim');
    const [h, b] = sl.html.split('@@');
    el.innerHTML = '<div class="x-card">' + (sl.fx ? (final ? '<div class="x-fxs">' + confetti() + '</div>' : '<canvas class="x-fxc" width="976" height="1246"></canvas>') : '') +
      '<div class="x-head"><div class="x-ht">' + h + '</div><img class="x-ch" alt="" src="' + IMG + sl.ch + '.png"></div><div class="x-body">' + b + '</div><div class="x-foot">' + HANDLE + '</div></div>';
    el.querySelectorAll('.a').forEach((e, i) => e.style.setProperty('--i', i));
    return el;
  }

  /* ---------- 動畫控制：數字跳動、煙火 ---------- */
  const timers = new WeakMap();
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function stopFx(el) {
    const t = timers.get(el); if (t) { t.stop = true; cancelAnimationFrame(t.raf); timers.delete(el); }
    el.querySelectorAll('.cnt').forEach(c => { c.textContent = c.dataset.final || c.textContent; });
    const cv = el.querySelector('.x-fxc'); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  }
  function activate(el) {
    stopFx(el); el.classList.remove('on');
    void el.offsetWidth; el.classList.add('on');
    if (reduced()) return;
    const st = { stop: false, raf: 0 }; timers.set(el, st);
    const t0 = performance.now();
    const cnts = [...el.querySelectorAll('.cnt')].filter(c => c.dataset.v !== '');
    cnts.forEach(c => { if (!c.dataset.final) c.dataset.final = c.textContent; c.textContent = '0'; });
    const cv = el.querySelector('.x-fxc'), g = cv && cv.getContext('2d'), parts = [];
    const colors = ['#a04b3f', '#c39a45', '#8fae86', '#4678b4', '#b36a7a', '#e7c36a'];
    let nextBurst = 700, bursts = 0;
    const tick = now => {
      if (st.stop) return;
      const t = now - t0;
      cnts.forEach(c => { const p = Math.min(1, t / 1300), e = 1 - Math.pow(1 - p, 3); c.textContent = p >= 1 ? c.dataset.final : num(Math.round(c.dataset.v * e)); });
      if (g) {
        if (t > nextBurst && bursts < 6) {
          bursts++; nextBurst += 520;
          const cx = (80 + Math.random() * 330) * 2, cy = (50 + Math.random() * 190) * 2, col = colors[bursts % colors.length];
          for (let i = 0; i < 34; i++) { const a = Math.PI * 2 * i / 34, v = 2.2 + Math.random() * 3.2; parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col: Math.random() < .3 ? '#e7c36a' : col }); }
        }
        g.clearRect(0, 0, cv.width, cv.height);
        parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .06; p.vx *= .985; p.life -= .011; if (p.life > 0) { g.globalAlpha = p.life; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, 3.6 * p.life + 1, 0, 7); g.fill(); } });
        g.globalAlpha = 1;
      }
      if (t < 5000) st.raf = requestAnimationFrame(tick);
    };
    st.raf = requestAnimationFrame(tick);
  }

  /* ---------- 主畫面 ---------- */
  const state = { lang: 'zh', pub: false };
  let ov = null, cur = 0, pages = [], resizeH = null;
  function compute(year) {
    return arCompute(year, {
      today: stdLocalIso(new Date()), stdDb, incomeData, studentInfo, goals: monthlyGoals,
      classDates: stdClassDates, isFuture: stdIsFutureTime, startMin: stdZoomStartMin, endMin: stdZoomEndMin,
      tzOf: id => { const e = tzEntryById(id); return e && e.tz; }
    });
  }
  function close() {
    if (!ov) return;
    pages.forEach(stopFx); ov.remove(); ov = null; pages = [];
    document.removeEventListener('keydown', key); window.removeEventListener('resize', resizeH);
  }
  function key(e) {
    if (document.querySelector('.ar-play')) return;
    if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
  }
  function go(step) { const t = ov.querySelector('.ar-track'); t.scrollTo({ left: (Math.round(t.scrollLeft / t.clientWidth) + step) * t.clientWidth, behavior: 'smooth' }); }
  function fit() {
    if (!ov) return;
    const t = ov.querySelector('.ar-track');
    const W = Math.max(240, Math.min(t.clientWidth - 24, (t.clientHeight - 8) * .8, 640));
    ov.style.setProperty('--w', W + 'px');
    ov.querySelectorAll('.ar-fit').forEach(f => { f.style.width = W + 'px'; f.style.height = W * 1.25 + 'px'; f.firstChild.style.transform = 'scale(' + W / 540 + ')'; });
  }
  function render(year) {
    const r = compute(year), S = buildSlides(r, state.lang, state.pub);
    const years = [...new Set([year, ...r.years])].sort((a, b) => b - a);
    pages.forEach(stopFx);
    ov.innerHTML = '<div class="ar-top"><div class="g"><select data-y>' + years.map(y => '<option' + (y === year ? ' selected' : '') + '>' + y + '</option>').join('') + '</select>' +
      '<select data-l><option value="zh"' + (state.lang === 'zh' ? ' selected' : '') + '>中文</option><option value="es"' + (state.lang === 'es' ? ' selected' : '') + '>Español</option></select>' +
      '<label><input type="checkbox" data-p' + (state.pub ? ' checked' : '') + '>公開版</label></div>' +
      '<div class="g"><button type="button" data-play>▶ 播放</button><button type="button" data-dl>⬇️ 下載</button><button type="button" data-x>關閉</button></div></div>' +
      '<div class="ar-track">' + S.map(() => '<div class="ar-slide"><div class="ar-fit"></div></div>').join('') + '</div>' +
      '<div class="ar-nav"><button type="button" data-s="-1" aria-label="上一頁">‹</button><div class="ar-dots">' + S.map(() => '<i></i>').join('') + '</div><button type="button" data-s="1" aria-label="下一頁">›</button></div>';
    const fits = ov.querySelectorAll('.ar-fit');
    pages = S.map((sl, i) => { const el = pageEl(sl, state.lang, false); fits[i].appendChild(el); return el; });
    ov._S = S; ov._year = year; ov._r = r;
    const t = ov.querySelector('.ar-track');
    const sync = () => {
      const i = Math.max(0, Math.min(S.length - 1, Math.round(t.scrollLeft / t.clientWidth)));
      ov.querySelectorAll('.ar-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
      ov.querySelector('[data-s="-1"]').disabled = i <= 0; ov.querySelector('[data-s="1"]').disabled = i >= S.length - 1;
      if (i !== cur || !pages[i].classList.contains('on')) { pages.forEach((p, k) => { if (k !== i) { stopFx(p); p.classList.remove('on'); } }); cur = i; activate(pages[i]); }
    };
    t.addEventListener('scroll', sync);
    fit(); cur = -1; sync();
    ov.querySelector('[data-y]').onchange = e => { cur = 0; render(+e.target.value); };
    ov.querySelector('[data-l]').onchange = e => { state.lang = e.target.value; render(year); };
    ov.querySelector('[data-p]').onchange = e => { state.pub = e.target.checked; render(year); };
    ov.querySelector('[data-x]').onclick = close;
    ov.querySelector('[data-play]').onclick = () => play(S);
    ov.querySelector('[data-dl]').onclick = openDownload;
    ov.querySelectorAll('[data-s]').forEach(b => b.onclick = () => go(+b.dataset.s));
  }
  window.openAnnualReview = function () {
    close();
    ov = document.createElement('div'); ov.className = 'ar-ov';
    document.body.appendChild(ov);
    document.addEventListener('keydown', key);
    resizeH = fit; window.addEventListener('resize', resizeH);
    cur = 0; render(new Date().getFullYear());
  };

  /* ---------- 自動播放（給螢幕錄影用：全螢幕、一頁一頁自動換） ---------- */
  function play(S) {
    const box = document.createElement('div'); box.className = 'ar-play';
    box.innerHTML = '<button class="px" type="button">結束（Esc）</button>';
    document.body.appendChild(box);
    try { box.requestFullscreen && box.requestFullscreen(); } catch (e) {}
    const W = () => Math.min(innerWidth, innerHeight * .8);
    let i = 0, alive = true, timer = 0, curEl = null;
    const stop = () => { alive = false; clearTimeout(timer); if (curEl) stopFx(curEl); box.remove(); removeEventListener('keydown', onKey, true); document.fullscreenElement && document.exitFullscreen && document.exitFullscreen(); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); stop(); } };
    addEventListener('keydown', onKey, true);
    box.querySelector('.px').onclick = stop;
    const show = () => {
      if (!alive) return;
      const old = box.querySelector('.ar-fit');
      const f = document.createElement('div'); f.className = 'ar-fit';
      const el = pageEl(S[i], state.lang, false); f.appendChild(el); box.appendChild(f);
      f.style.cssText = 'position:absolute;width:' + W() + 'px;height:' + W() * 1.25 + 'px'; el.style.transform = 'scale(' + W() / 540 + ')'; el.style.opacity = 0;
      void el.offsetWidth; el.style.opacity = 1;
      if (curEl) stopFx(curEl); activate(el); curEl = el;
      if (old) setTimeout(() => old.remove(), 600);
      i++;
      if (i < S.length) timer = setTimeout(show, 5200);
    };
    show();
  }

  /* ---------- 下載成 IG 輪播圖（1080×1350，4:5） ---------- */
  async function exportImages(S, year, scope, page, status) {
    if (typeof html2canvas !== 'function') { status('下載工具還沒載入，重新整理再試一次'); return; }
    const want = scope === 'all' ? S.map((x, i) => i) : [page];
    let n = 0;
    for (const i of want) {
      status('製作中… ' + (++n) + ' / ' + want.length);
      const el = pageEl(S[i], state.lang, true);
      el.style.cssText = 'position:fixed;left:-10000px;top:0';
      document.body.appendChild(el);
      try {
        await Promise.all([...el.querySelectorAll('img')].map(im => im.decode ? im.decode().catch(() => {}) : 0));
        const cv = await html2canvas(el, { scale: 2, backgroundColor: '#f3efe6', logging: false, useCORS: true });
        const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (state.lang === 'es' ? 'resumen ' : 'review ') + year + ' ' + (i + 1) + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } finally { el.remove(); }
      await new Promise(ok => setTimeout(ok, 450));
    }
    status('存好了，在「下載」資料夾（1080×1350）');
  }
  function openDownload() {
    const t = ov.querySelector('.ar-track'), S = ov._S, year = ov._year;
    const page = Math.max(0, Math.min(S.length - 1, Math.round(t.scrollLeft / t.clientWidth)));
    const d = document.createElement('div'); d.className = 'ar-dl';
    d.innerHTML = '<form><h3>下載成輪播圖</h3><label><input type="radio" name="scope" value="one" checked> 這一頁</label><label><input type="radio" name="scope" value="all"> 全部 ' + S.length + ' 頁</label>' +
      '<div class="info">尺寸 1080×1350（IG 輪播 4:5）· ' + (state.lang === 'es' ? 'Español' : '中文') + ' · ' + (state.pub ? '公開版' : '私人版') + '<br>下載的圖是動畫最後的樣子。要動畫請按「▶ 播放」再用螢幕錄影。</div>' +
      (state.pub ? '' : '<div class="warn">⚠ 目前是私人版（有收入、學生名字）。要發 IG 請先取消、打勾上面的「公開版」。</div>') +
      '<div class="ar-dl-msg"></div><div class="ar-dl-btns"><button type="button" data-c>取消</button><button class="go">下載</button></div></form>';
    ov.appendChild(d);
    d.querySelector('[data-c]').onclick = () => d.remove();
    d.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, b = f.querySelector('.go'); b.disabled = true;
      const msg = m => { f.querySelector('.ar-dl-msg').textContent = m; };
      try { await exportImages(S, year, f.scope.value, page, msg); } catch (err) { console.error(err); msg('下載失敗，再試一次'); }
      b.disabled = false;
    };
  }

  const style = document.createElement('style');
  style.textContent = css;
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
    m.type = 'button'; m.id = 'arMenuItem'; m.textContent = '🎁 年度回顧';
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
