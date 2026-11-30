// Life Hub 스탠바이 — 옆 화면(맥북)에 띄워 두는 '멀리서 흘끗 보는' 화면
// 주소 뒤에 ?mode=standby 를 붙이면 켜져요. 큰 시계 · 날씨 · 다음 일정 카운트다운 · 남은 루틴/할 일 · 에코 오브
// 밤(22시~6시)엔 호박색 밤 장면(달 모양·일출까지 남은 밤·별, 시간이 갈수록 어두워짐), 화면 꺼짐 방지(Wake Lock)는 밤낮 모두, 번인 방지로 1분마다 몇 픽셀씩 움직여요.
(() => {
"use strict";
const ON = !!window.LH_STANDBY || new URLSearchParams(location.search).get("mode") === "standby"; // standby.html(전용 앱) 또는 ?mode=standby
const H = () => window.HubCore;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const night = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 6;
// 밤 밝기: 22시 0.9 → 02시 0.22까지 서서히 어두워지고, 05시부터 06시까지 다시 조금 밝아져요
function nightDim(d = new Date()){
  const t = ((d.getHours() + 2) % 24) + d.getMinutes() / 60; // 22시 = 0, 06시 = 8
  if (t < 4) return +(0.9 - t / 4 * 0.68).toFixed(3);
  if (t < 7) return 0.22;
  return +(0.22 + (t - 7) * 0.4).toFixed(3);
}

// ---------- 날씨 (Open-Meteo, 키 없음) ----------
const WX = c => c === 0 ? ["☀️", "맑음"] : c <= 2 ? ["🌤", "구름 조금"] : c === 3 ? ["☁️", "흐림"] : c <= 48 ? ["🌫", "안개"] : c <= 57 ? ["🌦", "이슬비"] : c <= 67 ? ["🌧", "비"] : c <= 77 ? ["🌨", "눈"] : c <= 82 ? ["🌦", "소나기"] : c <= 86 ? ["🌨", "눈보라"] : ["⛈", "뇌우"];
const dark = h => h >= 19 || h < 6;
const wxIc = (c, h) => dark(h) && c <= 2 ? (c === 0 ? "🌙" : "☁️") : WX(c)[0]; // 밤 시간엔 해 대신 달
const hLabel = h => h === 0 ? "자정" : h === 12 ? "정오" : `${h < 12 ? "오전" : "오후"} ${h % 12}시`;
const dust = (pm10, pm25) => { const a = pm10 == null ? 0 : pm10 <= 30 ? 1 : pm10 <= 80 ? 2 : pm10 <= 150 ? 3 : 4, b = pm25 == null ? 0 : pm25 <= 15 ? 1 : pm25 <= 35 ? 2 : pm25 <= 75 ? 3 : 4; return ["", "좋음", "보통", "나쁨", "매우 나쁨"][Math.max(a, b)] || ""; };
let wx = null, wxAt = 0;
function coords(){ try { const g = JSON.parse(localStorage.getItem("hub:jv:geo") || "null"); if (g && g.lat) return g; } catch (e) {} return { lat: 37.57, lon: 126.98, name: "서울" }; }
async function loadWx(){
  if (Date.now() - wxAt < 15 * 60e3 && wx) return;
  const g = coords();
  try {
    const [w, a] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.lat}&longitude=${g.lon}&current=temperature_2m,apparent_temperature,weather_code&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=Asia%2FSeoul&forecast_days=2`).then(r => r.json()),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${g.lat}&longitude=${g.lon}&current=pm10,pm2_5&timezone=Asia%2FSeoul`).then(r => r.json()).catch(() => null),
    ]);
    wx = { w, a, place: g.name || "계신 곳" }; wxAt = Date.now(); paint();
  } catch (e) { /* 다음 주기에 다시 */ }
}
function wxHtml(){
  if (!wx || !wx.w || !wx.w.current) return `<div class="sb-wx sb-card"><span class="note">날씨를 불러오는 중…</span></div>`;
  const { w, a } = wx, c = w.current, label = WX(c.weather_code)[1], ic = wxIc(c.weather_code, new Date().getHours());
  const nowKey = `${H().today()}T${pad(new Date().getHours())}:00`;
  const i0 = Math.max(0, w.hourly.time.indexOf(nowKey));
  const hours = [1, 2, 3, 4, 5, 6].map(k => i0 + k).filter(i => w.hourly.time[i]).map(i => { const h = +w.hourly.time[i].slice(11, 13), p = w.hourly.precipitation_probability[i]; return `<div class="sb-h"><span>${hLabel(h)}</span><b>${wxIc(w.hourly.weather_code[i], h)}</b><span class="num">${Math.round(w.hourly.temperature_2m[i])}°</span><small class="${p >= 50 ? "wet" : ""}">${p}%</small></div>`; }).join("");
  const d = dust(a?.current?.pm10, a?.current?.pm2_5);
  return `<div class="sb-wx sb-card">
    <div class="sb-wx-now"><span class="sb-wx-ic">${ic}</span><div><div class="sb-temp num">${Math.round(c.temperature_2m)}°</div><div class="sb-wx-sub">${esc(wx.place)} · ${label} · 체감 ${Math.round(c.apparent_temperature)}°</div>
    <div class="sb-wx-sub">최고 ${Math.round(w.daily.temperature_2m_max[0])}° · 최저 ${Math.round(w.daily.temperature_2m_min[0])}°${d ? ` · 미세먼지 <b class="dust-${["좋음", "보통", "나쁨", "매우 나쁨"].indexOf(d)}">${d}</b>` : ""}</div></div></div>
    <div class="sb-hours">${hours}</div></div>`;
}

// ---------- 일정 ----------
const minutesOf = t => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
function untilText(min){ if (min < 1) return "곧 시작"; const h = Math.floor(min / 60), m = min % 60; return h ? `${h}시간 ${m ? m + "분 " : ""}후` : `${m}분 후`; }
function agenda(){
  const C = H(), t = C.today(), tm = C.addDays(t, 1), now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const items = C.itemsIn(t, tm, { ev: true, work: true, fixed: true, career: true });
  const upcoming = items.filter(x => x.time && (x.day > t || minutesOf(x.time) >= nowMin - 0) && !(x.day === t && x.end && minutesOf(x.end) < nowMin));
  const ongoing = items.find(x => x.day === t && x.time && x.end && minutesOf(x.time) <= nowMin && minutesOf(x.end) > nowMin);
  const next = upcoming.find(x => !(x === ongoing) && (x.day > t || minutesOf(x.time) > nowMin));
  return { t, tm, items, next, ongoing, nowMin };
}
function nextHtml(g){
  const C = H();
  if (g.ongoing) return `<div class="sb-next sb-card is-now"><div class="hud">NOW</div><div class="sb-next-t">${esc(g.ongoing.title)}</div><div class="sb-next-s">${g.ongoing.time}–${g.ongoing.end} · ${minutesOf(g.ongoing.end) - g.nowMin}분 남음</div></div>`;
  if (!g.next) return `<div class="sb-next sb-card"><div class="hud">NEXT</div><div class="sb-next-t dim">남은 일정이 없어요</div><div class="sb-next-s">오늘 하루 수고했어요</div></div>`;
  const n = g.next, mins = (n.day > g.t ? 1440 : 0) + minutesOf(n.time) - g.nowMin;
  return `<div class="sb-next sb-card${mins <= 60 ? " soon" : ""}"><div class="hud">NEXT · ${n.day > g.t ? "내일" : "오늘"} ${n.time}</div><div class="sb-next-t">${esc(n.title)}</div><div class="sb-next-s"><b class="num">${untilText(mins)}</b>${n.sub ? ` · ${esc(n.sub)}` : ""}</div></div>`;
}
function listHtml(g){
  const rows = g.items.filter(x => x.day === g.t).slice(0, 6);
  if (!rows.length) return "";
  return `<div class="sb-list sb-card"><div class="hud">TODAY</div>${rows.map(x => { const past = x.time && minutesOf(x.end || x.time) < g.nowMin; return `<div class="sb-li${past ? " past" : ""}"><span class="num">${x.time || "종일"}</span><span>${esc(x.title)}</span></div>`; }).join("")}</div>`;
}
function doHtml(){
  const C = H(), rts = C.todayLog().routines, left = rts.map((r, i) => ({ r, i })).filter(x => !x.r.done);
  const todos = C.S.notes.filter(n => n.kind === "todo" && !n.done).slice(0, 3);
  const rt = left.length ? left.map(({ r, i }) => `<button class="sb-chip" data-rt="${i}" title="눌러서 완료">${r.icon || "•"} ${esc(r.name)}</button>`).join("") : `<span class="sb-done">✓ 오늘 루틴 완료 · ${C.streak()}일 연속</span>`;
  const td = todos.map(n => `<button class="sb-todo" data-done="${esc(n.id)}" title="눌러서 완료"><i></i>${esc(String(n.body || n.text || "").split("\n")[0].slice(0, 40))}</button>`).join("");
  return `<div class="sb-do sb-card"><div class="hud">ROUTINE ${rts.length - left.length}/${rts.length}</div><div class="sb-chips">${rt}</div>${td ? `<div class="hud" style="margin-top:14px">TO DO</div>${td}` : ""}</div>`;
}

// ---------- 화면 ----------
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
function clockHtml(){
  const d = new Date(), h = d.getHours();
  return `<div class="sb-time num">${pad(h)}<i>:</i>${pad(d.getMinutes())}</div>
    <div class="sb-date">${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일 · ${h < 6 ? "편안한 밤" : h < 12 ? "좋은 아침" : h < 18 ? "좋은 오후" : h < 22 ? "좋은 저녁" : "편안한 밤"}이에요</div>`;
}
// ---------- 밤 장면: 실제 달 모양 · 일출까지 남은 밤 · 희미한 별 ----------
function moonPhase(d = new Date()){ const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14); return (((d - ref) / 864e5) % syn + syn) % syn / syn; }
const moonName = p => p < .03 || p > .97 ? "그믐" : p < .22 ? "초승달" : p < .28 ? "상현달" : p < .47 ? "차오르는 달" : p < .53 ? "보름달" : p < .72 ? "기우는 달" : p < .78 ? "하현달" : "그믐달";
function moonSvg(p){
  const r = 40, c = 50, rx = Math.abs(Math.cos(p * 2 * Math.PI)) * r, wax = p < .5;
  const limb = wax ? `M${c} ${c - r}A${r} ${r} 0 0 1 ${c} ${c + r}` : `M${c} ${c - r}A${r} ${r} 0 0 0 ${c} ${c + r}`;
  const sweep = wax ? (p < .25 ? 0 : 1) : (p < .75 ? 0 : 1);
  return `<svg viewBox="0 0 100 100" class="ns-moon" aria-hidden="true">
    <defs><radialGradient id="mg" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#F6D3A0"/><stop offset="1" stop-color="#C8894E"/></radialGradient>
    <filter id="mb"><feGaussianBlur stdDeviation="6"/></filter></defs>
    <circle cx="${c}" cy="${c}" r="${r + 6}" fill="#E9A867" opacity=".10" filter="url(#mb)"/>
    <circle cx="${c}" cy="${c}" r="${r}" fill="#2A2018"/>
    <path d="${limb}A${rx} ${r} 0 0 ${sweep} ${c} ${c - r}Z" fill="url(#mg)"/>
    <circle cx="${c - 12}" cy="${c - 8}" r="5" fill="#000" opacity=".07"/><circle cx="${c + 9}" cy="${c + 12}" r="7" fill="#000" opacity=".06"/><circle cx="${c + 14}" cy="${c - 14}" r="3" fill="#000" opacity=".07"/>
  </svg>`;
}
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function nightSpan(now = new Date()){
  // 밤의 시작(22:00)부터 일출까지
  const start = new Date(now); if (now.getHours() < 12) start.setDate(start.getDate() - 1); start.setHours(22, 0, 0, 0);
  let end = null;
  const sr = wx && wx.w && wx.w.daily && wx.w.daily.sunrise;
  if (sr) end = sr.map(x => new Date(x)).find(x => x > start);
  if (!end) { end = new Date(start); end.setDate(end.getDate() + 1); end.setHours(7, 30, 0, 0); }
  return { start, end, p: Math.min(1, Math.max(0, (now - start) / (end - start))) };
}
function arcHtml(){
  const now = new Date(), { start, end, p } = nightSpan(now);
  const W = 520, Hh = 120, cx = W / 2, R = 230, y0 = Hh - 6;
  const a = Math.PI * (1 - p), x = cx + Math.cos(a) * R, y = y0 - Math.sin(a) * (Hh - 26);
  const left = Math.max(0, Math.round((end - now) / 60000)), lh = Math.floor(left / 60), lm = left % 60;
  const pathD = `M${cx - R} ${y0}A${R} ${Hh - 26} 0 0 1 ${cx + R} ${y0}`;
  return `<div class="ns-arc">
    <svg viewBox="0 0 ${W} ${Hh}" aria-hidden="true">
      <path d="${pathD}" fill="none" stroke="#5A4330" stroke-width="1.2" stroke-dasharray="2 6" stroke-linecap="round"/>
      <path d="${pathD}" fill="none" stroke="#C99260" stroke-width="1.6" stroke-linecap="round" pathLength="1" stroke-dasharray="${p} 1"/>
      <line x1="${cx - R - 20}" x2="${cx + R + 20}" y1="${y0}" y2="${y0}" stroke="#3A2A1C" stroke-width="1"/>
      <circle cx="${x}" cy="${y}" r="9" fill="#E9A867" opacity=".15"/><circle cx="${x}" cy="${y}" r="3.6" fill="#F0C38E"/>
    </svg>
    <div class="ns-arc-l"><span>${hm(start)}</span><span>일출 ${hm(end)}</span></div>
    <div class="ns-left">해 뜨기까지 <b class="num">${lh ? lh + "시간 " : ""}${lm}분</b></div>
  </div>`;
}
function nightHtml(g){
  const d = new Date(), p = moonPhase(d), c = wx && wx.w && wx.w.current;
  const next = g.ongoing ? `지금 · ${esc(g.ongoing.title)}` : g.next ? `${g.next.day > g.t ? "내일" : "오늘"} ${g.next.time} · ${esc(g.next.title)}` : "";
  return `<div class="sb ns" id="sb">
    <canvas id="ns-stars" aria-hidden="true"></canvas>
    <div class="ns-top">${moonSvg(p)}<span class="ns-moon-l">${moonName(p)}</span></div>
    <div class="sb-time num">${pad(d.getHours())}<i>:</i>${pad(d.getMinutes())}</div>
    <div class="ns-date">${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일${c ? ` <span class="ns-dot">·</span> ${Math.round(c.temperature_2m)}° ${WX(c.weather_code)[1]}` : ""}</div>
    ${arcHtml()}
    ${next ? `<div class="ns-next">${next}</div>` : ""}
    <button class="sb-orb" data-sb="echo" title="에코 부르기" aria-label="에코 부르기"><canvas id="sb-orb" width="240" height="240"></canvas></button>
    <div class="sb-corner"><a href="./" class="sb-exit">대시보드 ›</a></div>
  </div>`;
}
// 별: 위치는 고정, 아주 천천히 반짝 (초당 8번만 그려서 가볍게)
let starT = 0, STARS = null;
function stars(){
  clearTimeout(starT);
  const cv = document.getElementById("ns-stars"); if (!cv) { starT = setTimeout(stars, 2000); return; }
  const W = cv.clientWidth, Hh = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
  if (!STARS) { let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; STARS = Array.from({ length: 90 }, () => ({ x: rnd(), y: Math.pow(rnd(), 1.4) * .85, r: .4 + rnd() * 1.1, ph: rnd() * 6.28, sp: .3 + rnd() * .7 })); }
  const ctx = cv.getContext("2d"), s = performance.now() / 1000;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, Hh);
  for (const st of STARS) { const a = .18 + .22 * (.5 + .5 * Math.sin(s * st.sp + st.ph)); ctx.fillStyle = `rgba(240,205,160,${a})`; ctx.beginPath(); ctx.arc(st.x * W, st.y * Hh, st.r, 0, 6.283); ctx.fill(); }
  starT = setTimeout(stars, 125);
}
function html(){
  const C = H(); if (!C || !C.S.user) return `<div class="sb"><div class="sb-left">${clockHtml()}</div></div>`;
  const g = agenda(), n = night();
  document.body.classList.toggle("sb-night", n);
  document.body.style.setProperty("--sb-dim", n ? nightDim() : 1);
  if (n) return nightHtml(g);
  return `<div class="sb" id="sb">
    <section class="sb-left">${clockHtml()}${n ? "" : wxHtml()}</section>
    <section class="sb-right">${nextHtml(g)}${n ? "" : listHtml(g) + doHtml()}</section>
    <button class="sb-orb" data-sb="echo" title="에코 부르기 (또는 '에코야')" aria-label="에코 부르기"><canvas id="sb-orb" width="240" height="240"></canvas></button>
    <div class="sb-corner"><a href="./" class="sb-exit">대시보드 ›</a></div>
  </div>`;
}
function paint(){ if (ON && H() && !(H().isModalOpen && H().isModalOpen())) H().render(); }

// ---------- 에코 오브 (숨 쉬듯 움직이는 원) ----------
let raf = 0;
function orb(){
  cancelAnimationFrame(raf);
  const draw = t => {
    const cv = document.getElementById("sb-orb"); if (!cv) { raf = requestAnimationFrame(draw); return; }
    const ctx = cv.getContext("2d"), W = cv.width, C = W / 2, s = t / 1000, n = night();
    ctx.clearRect(0, 0, W, W);
    const breathe = .5 + .5 * Math.sin(s * 1.1);
    const g = ctx.createRadialGradient(C, C, 4, C, C, W * .48);
    g.addColorStop(0, n ? `rgba(240,170,90,${.18 + .08 * breathe})` : `rgba(140,250,255,${.75 + .2 * breathe})`);
    g.addColorStop(.35, n ? "rgba(200,120,50,.10)" : "rgba(0,200,255,.45)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C, W * (.38 + .06 * breathe), 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = n ? `rgba(240,170,90,${.10 - k * .03})` : `rgba(0,240,255,${.35 - k * .09})`; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2, r = W * (.27 + k * .05) + Math.sin(a * 4 + s * (1.2 + k * .4)) * 4 + Math.sin(a * 7 - s * 1.7) * 2.5; const x = C + Math.cos(a) * r, y = C + Math.sin(a) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}

// ---------- 화면 꺼짐 방지(밤에도 켜 둠: 밤 장면은 아주 어두워서 눈부시지 않아요) ----------
let lock = null;
async function keepAwake(){
  const want = document.visibilityState === "visible";
  try {
    if (want && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
    else if (!want && lock) { await lock.release(); lock = null; }
  } catch (e) { lock = null; }
}

// ---------- 번인 방지: 1분마다 몇 픽셀씩 이동 ----------
function shift(){ const el = document.getElementById("sb"); if (!el) return; const m = new Date().getMinutes(); el.style.transform = `translate(${(m % 5) * 2 - 4}px, ${(Math.floor(m / 5) % 4) * 2 - 3}px)`; }

if (ON) {
  document.documentElement.classList.add("sb-mode");
  document.addEventListener("click", e => { if (e.target.closest("[data-sb=echo]") && window.Echo) window.Echo.open(); });
  let lastMin = -1;
  setInterval(() => {
    const d = new Date();
    if (d.getMinutes() !== lastMin) { lastMin = d.getMinutes(); paint(); shift(); keepAwake(); }
  }, 1000);
  setInterval(loadWx, 15 * 60e3);
  document.addEventListener("visibilitychange", keepAwake);
  document.addEventListener("click", keepAwake, { once: true }); // Safari는 처음 한 번 눌러야 허용하기도 해요
  window.addEventListener("hub:ready", () => { orb(); loadWx(); keepAwake(); });
}
// ---------- 밤 가림막 (대시보드 창: 23시~6시에 10분 동안 손대지 않으면 화면을 검게 덮어요) ----------
// 스탠바이가 화면 꺼짐을 막는 동안, 같이 켜져 있는 다른 모니터(아이맥)를 어둡게 두려는 용도예요.
if (!ON) {
  const IDLE = 10 * 60e3, isLate = (d = new Date()) => d.getHours() >= 23 || d.getHours() < 6;
  let last = Date.now(), cur = null;
  const show = () => {
    if (cur) return;
    cur = document.createElement("div"); cur.id = "night-curtain";
    cur.innerHTML = `<span>움직이면 다시 켜져요</span>`;
    document.body.appendChild(cur); requestAnimationFrame(() => cur && cur.classList.add("on"));
  };
  const hide = e => {
    last = Date.now();
    if (!cur) return;
    if (e && (e.type === "pointerdown" || e.type === "click" || e.type === "keydown")) { e.preventDefault(); e.stopPropagation(); } // 걷는 동작이 아래 버튼을 누르지 않게
    const c = cur; cur = null; c.classList.remove("on"); setTimeout(() => c.remove(), 400);
  };
  ["mousemove", "pointerdown", "click", "keydown", "wheel", "touchstart"].forEach(t => window.addEventListener(t, hide, { capture: true, passive: t === "mousemove" || t === "wheel" || t === "touchstart" }));
  setInterval(() => { if (!cur && isLate() && Date.now() - last > IDLE && document.visibilityState === "visible") show(); if (cur && !isLate()) hide(); }, 30e3);
  // Control + Option + N: 시간과 상관없이 바로 덮기 (잠들기 전·시험용)
  window.addEventListener("keydown", e => { if (e.ctrlKey && e.altKey && (e.code === "KeyN")) { e.preventDefault(); setTimeout(show, 300); } });
  window.NightCurtain = { show, hide };
}
window.Standby = { on: ON, html, after(){ shift(); if (night()) stars(); } };
})();
