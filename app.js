(() => {
"use strict";
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const D = s => new Date(String(s).slice(0, 10) + "T00:00:00");
const addDays = (s, n) => { const x = D(s); x.setDate(x.getDate() + n); return ymd(x); };
const diffDays = (a, b) => Math.round((D(a) - D(b)) / 864e5);
const lastDay = (y, m) => new Date(y, m, 0).getDate(); // m: 1~12
const md = s => { const x = D(s); return `${x.getMonth() + 1}/${x.getDate()}`; };
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const won = n => Math.round(Number(n) || 0).toLocaleString("ko-KR") + "원";
const man = n => { n = Math.round(Number(n) || 0); return Math.abs(n) >= 10000 ? (n / 10000).toFixed(n % 10000 ? 1 : 0).replace(/\.0$/, "") + "만" : n.toLocaleString("ko-KR"); };
const dday = n => n === 0 ? "D-DAY" : n > 0 ? `D-${n}` : `D+${-n}`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
function toast(t){ const el = document.createElement("div"); el.className = "toast"; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); }
const LS = { get(k, d){ try { const v = localStorage.getItem("hub:" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v){ try { localStorage.setItem("hub:" + k, JSON.stringify(v)); } catch (e) {} } };
const lsRaw = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }; // 같은 도메인의 다른 앱 설정 (예: cs:goal)
const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.length > 48 ? u.slice(0, 45) + "…" : u}</a>`);

// ---------- 고정 목록 ----------
const APPS = [
  { k: "money", name: "Money", url: "../moneybook/", emoji: "📖", glow: "#3D6BFF" },
  { k: "bar", name: "Home Bar", url: "../homebar/", emoji: "🍸", glow: "#E39B3B" },
  { k: "career", name: "Career", url: "../career-study/", emoji: "💼", glow: "#5B82FF" },
  { k: "living", name: "Living", url: "../home-living/", emoji: "🏠", glow: "#2FD3A0" },
  { k: "hobby", name: "Hobby", url: "../play-hobby/", emoji: "🎮", glow: "#FF4F8B" },
  { k: "market", name: "Pulse", url: "../market/", emoji: "📈", glow: "#FF5C7A" },
];
const DEFAULT_ROUTINES = [{ id: "water", name: "물 2L", icon: "💧" }, { id: "vitamin", name: "영양제", icon: "💊" }, { id: "workout", name: "운동", icon: "🏃" }, { id: "sleepenv", name: "수면 환경 세팅", icon: "🌙" }];
const COND = [[20, "😫"], [40, "😕"], [60, "😐"], [80, "🙂"], [100, "🤩"]];
const CATS = { 개인: "t-ev", 커플: "t-couple", 면접: "t-interview", 기타: "t-etc" };
const FILTERS = [["ev", "직접 일정", "t-ev"], ["work", "근무", "t-work"], ["fixed", "고정비", "t-fixed"], ["career", "커리어", "t-interview"]];
const INTERVIEW = ["1차면접", "최종면접"];
// Money📖 기본값 (moneybook app.js와 같게)
const PRESETS = { basic: { wants: 30 }, saver: { wants: 20 }, tight: { wants: 30 } };

// ---------- 서버 ----------
const CFG = window.MONEYBOOK_CONFIG || {};
const sb = (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
const S = {
  view: LS.get("view", "dash"), user: null, booted: false, err: "",
  logs: LS.get("logs", []), events: LS.get("events", []), notes: LS.get("notes", []),
  ext: LS.get("ext", {}), extErr: {},
  q: "", insight: LS.get("insight", null), ibusy: false,
  calMode: LS.get("calMode", "month"), cur: today(), sel: today(), filt: LS.get("filt", { ev: true, work: true, fixed: true, career: true }),
  nkind: LS.get("nkind", "memo"), showDone: false,
};
const cache = () => { LS.set("logs", S.logs); LS.set("events", S.events); LS.set("notes", S.notes); LS.set("ext", S.ext); };
async function token(force){
  if (force) { const { data } = await sb.auth.refreshSession(); if (data && data.session) return data.session.access_token; }
  const { data } = await sb.auth.getSession(); return data.session && data.session.access_token;
}
// 로그인이 만료됐으면(401) 한 번 새로 고쳐서 다시 보내고, 그래도 안 되면 로그인 화면으로
let expiredShown = false;
async function aiFetch(body){
  const go = async t => fetch(CFG.supabaseUrl + "/functions/v1/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t, apikey: CFG.supabaseAnonKey }, body: JSON.stringify(body) });
  let res = await go(await token());
  if (res.status === 401) {
    const t = await token(true).catch(() => null);
    if (t) res = await go(t);
    if (res.status === 401 && !expiredShown) { expiredShown = true; toast("로그인이 만료됐어요. 다시 로그인해 주세요."); try { await sb.auth.signOut(); } catch (e) {} S.user = null; render(); }
  }
  return res;
}
async function ai(body){
  const res = await aiFetch(body);
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "AI에 연결하지 못했어요");
  return j;
}
const missing = e => e && /does not exist|schema cache|relation/i.test(e.message);
async function loadAll(){
  if (!sb || !S.user) return;
  const t = today(), monthStart = t.slice(0, 8) + "01", since = addDays(t, -120);
  const q = {
    logs: sb.from("hub_daily_logs").select("*").gte("day", since).order("day", { ascending: false }),
    events: sb.from("hub_events").select("*").gte("day", addDays(t, -400)).order("day").order("start_time", { nullsFirst: true }),
    notes: sb.from("hub_notes").select("*").order("pinned", { ascending: false }).order("created_at", { ascending: false }),
    settings: sb.from("settings").select("data").maybeSingle(),
    tx: sb.from("transactions").select("d,type,cat,amt,fixed_id,deleted").gte("d", monthStart).eq("deleted", false),
    quizzes: sb.from("study_quizzes").select("answers,created_at").order("created_at", { ascending: false }).limit(40),
    wrong: sb.from("study_wrong_notes").select("mastered,last_reviewed_at"),
    jobs: sb.from("study_jobs").select("id,company,position,status,deadline"),
    ings: sb.from("living_ingredients").select("id,name,qty,storage,expires_on"),
    sups: sb.from("living_supplies").select("id,name,purchased_on,cycle_days"),
    bar: sb.from("homebar").select("data").maybeSingle(),
    matches: sb.from("hobby_wr_matches").select("champion,result,played_on,kills,deaths,assists").order("played_on", { ascending: false }).order("created_at", { ascending: false }).limit(20),
    songs: sb.from("hobby_songs").select("title,artist,key_shift,favorite"),
    champs: sb.from("hobby_wr_champs").select("champion,role"),
  };
  const keys = Object.keys(q), res = await Promise.all(Object.values(q));
  const R = Object.fromEntries(keys.map((k, i) => [k, res[i]]));
  for (const k of ["logs", "events", "notes"]) if (R[k].error) { S.err = missing(R[k].error) ? "서버에 hub_ 테이블이 아직 없어요. Supabase SQL Editor에서 supabase/hub.sql을 실행해 주세요." : R[k].error.message; render(); return; }
  S.err = ""; S.logs = R.logs.data; S.events = R.events.data; S.notes = R.notes.data;
  S.extErr = {};
  const ext = {};
  for (const k of keys.slice(3)) { if (R[k].error) { S.extErr[k] = missing(R[k].error) ? "테이블 없음" : R[k].error.message; ext[k] = S.ext[k] ?? null; } else ext[k] = R[k].data; }
  ext.settings = ext.settings && ext.settings.data ? ext.settings.data : ext.settings;
  ext.bar = ext.bar && ext.bar.data ? ext.bar.data : ext.bar;
  S.ext = ext; cache(); softRender();
}
async function dbErr(r, msg){ if (r.error) { toast(msg + ": " + r.error.message); return true; } return false; }
// Home Bar 레시피 엔진(같은 도메인의 ../homebar/bar.js)을 불러와서 오늘의 칵테일 계산
function loadBarEngine(){ if (window.HB) return; const s = document.createElement("script"); s.src = "../homebar/bar.js?t=" + Math.floor(Date.now() / 36e5); s.onload = () => softRender(); s.onerror = () => {}; document.head.appendChild(s); }

// ---------- 루틴·수면 기록 ----------
const routineList = () => { const l = S.logs.find(x => x.day <= today() && (x.routines || []).length); return l ? l.routines.map(r => ({ id: r.id, name: r.name, icon: r.icon })) : DEFAULT_ROUTINES; };
// 날짜별 하루 기록 (취침 모드는 오늘 밤 환경을 '내일' 기록에 미리 저장해요 — 내일 아침 컨디션과 짝이 맞게)
function logFor(day){
  let l = S.logs.find(x => x.day === day);
  if (!l) { l = { day, routines: routineList().map(r => ({ ...r, done: false })), condition: null, sleep_hours: null, room_temp: null, humidity: null, alcohol: false, caffeine: false, memo: "" }; S.logs.unshift(l); S.logs.sort((a, b) => b.day.localeCompare(a.day)); }
  return l;
}
const todayLog = () => logFor(today());
const saveTimers = {};
function saveLog(day = today()){
  cache(); clearTimeout(saveTimers[day]);
  saveTimers[day] = setTimeout(async () => {
    if (!sb || !S.user) return;
    const l = logFor(day);
    const row = { user_id: S.user.id, day: l.day, routines: l.routines, condition: l.condition, sleep_hours: l.sleep_hours, room_temp: l.room_temp, humidity: l.humidity, alcohol: !!l.alcohol, caffeine: !!l.caffeine, memo: l.memo || "" };
    const r = await sb.from("hub_daily_logs").upsert(row, { onConflict: "user_id,day" }).select().single();
    if (!(await dbErr(r, "기록을 저장하지 못했어요"))) { Object.assign(l, r.data); cache(); }
  }, 500);
}
const ratio = l => l && l.routines && l.routines.length ? l.routines.filter(r => r.done).length / l.routines.length : 0;
function streak(){
  const by = Object.fromEntries(S.logs.map(l => [l.day, l]));
  let d = today(), n = 0;
  if (ratio(by[d]) < 1) d = addDays(d, -1); // 오늘은 아직 진행 중
  while (by[d] && ratio(by[d]) === 1) { n++; d = addDays(d, -1); }
  return n;
}
function week(){
  const by = Object.fromEntries(S.logs.map(l => [l.day, l])), len = routineList().length || 1;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6));
  let done = 0, total = 0;
  const bars = days.map(d => { const l = by[d]; const t = l && l.routines.length ? l.routines.length : len, k = l ? l.routines.filter(r => r.done).length : 0; done += k; total += t; return { d, r: k / t }; });
  return { bars, rate: total ? done / total : 0 };
}
function sleepStats(){
  const L = S.logs.filter(l => l.condition != null);
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const best = (fn, minN = 2) => { const g = {}; L.forEach(l => { const k = fn(l); if (k == null) return; (g[k] = g[k] || []).push(l.condition); }); const e = Object.entries(g).filter(([, v]) => v.length >= minN).map(([k, v]) => ({ k, avg: avg(v), n: v.length })).sort((a, b) => b.avg - a.avg); return e[0] || null; };
  const t = best(l => l.room_temp == null ? null : Math.round(Number(l.room_temp)));
  const h = best(l => l.humidity == null ? null : Math.floor(l.humidity / 10) * 10);
  const s = best(l => l.sleep_hours == null ? null : Math.round(Number(l.sleep_hours)));
  const alc = avg(L.filter(l => l.alcohol).map(l => l.condition)), noAlc = avg(L.filter(l => !l.alcohol).map(l => l.condition));
  const caf = avg(L.filter(l => l.caffeine).map(l => l.condition)), noCaf = avg(L.filter(l => !l.caffeine).map(l => l.condition));
  return { n: L.length, avg: avg(L.map(l => l.condition)), temp: t, hum: h, sleep: s, alcoholDiff: alc != null && noAlc != null ? Math.round(alc - noAlc) : null, caffeineDiff: caf != null && noCaf != null ? Math.round(caf - noCaf) : null };
}

// ---------- 다른 앱 요약 계산 ----------
function moneySummary(){
  const st = S.ext.settings, tx = S.ext.tx || [];
  if (!st || !st.cats) return null;
  const now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, day = now.getDate(), last = lastDay(y, m);
  const cats = st.cats || [], group = id => (cats.find(c => c.id === id) || { group: "living" }).group; // Money📖 catById와 같게: 모르는 카테고리는 생활비
  const livingSet = cats.filter(c => c.group === "living").reduce((a, c) => a + (c.budget || 0), 0);
  const budget = livingSet || (st.income || 0) * ((st.preset === "custom" && st.split ? st.split : PRESETS[st.preset] || PRESETS.basic).wants / 100);
  const used = tx.filter(x => x.type !== "in" && group(x.cat) === "living").reduce((a, x) => a + Number(x.amt), 0);
  const daysLeft = last - day + 1, left = budget - used, perDay = Math.max(0, left) / daysLeft;
  // 7일 안 고정비 (이번 달 이미 기록된 고정비 제외, 다음 달로 넘어가는 구간 포함)
  const paid = new Set(tx.filter(x => x.fixed_id).map(x => x.fixed_id));
  const soon = [];
  for (let i = 0; i <= 7; i++) {
    const d = addDays(today(), i), dd = D(d), lm = lastDay(dd.getFullYear(), dd.getMonth() + 1);
    const thisMonth = dd.getFullYear() === y && dd.getMonth() + 1 === m;
    for (const f of st.fixed || []) if (Math.min(f.day, lm) === dd.getDate() && !(thisMonth && paid.has(f.id))) soon.push({ ...f, date: d, in: i });
  }
  // Money📖 자산: 30일 안 만기
  const assets = st.assets || [], total = assets.reduce((a, x) => a + (x.bal || 0), 0);
  const mature = assets.filter(a => a.maturity && a.maturity >= today() && a.maturity <= addDays(today(), 30)).map(a => ({ ...a, in: diffDays(a.maturity, today()) })).sort((a, b) => a.in - b.in);
  return { budget, used, left, perDay, daysLeft, soon, soonSum: soon.reduce((a, f) => a + (f.amount || 0), 0), assetTotal: total, mature };
}
function careerSummary(){
  const Q = S.ext.quizzes, W = S.ext.wrong, J = S.ext.jobs;
  if (!Q && !J) return null;
  const isToday = ts => ts && ymd(new Date(ts)) === today();
  let n = 0; for (const q of Q || []) for (const a of Object.values(q.answers || {})) if (isToday(a.at)) n++;
  n += (W || []).filter(w => isToday(w.last_reviewed_at)).length;
  const goal = Number(lsRaw("cs:goal", 20)) || 20;
  const ups = [
    ...(J || []).filter(j => INTERVIEW.includes(j.status) && j.deadline && j.deadline >= today()).map(j => ({ title: `${j.company} ${j.status}`, day: j.deadline })),
    ...S.events.filter(e => e.category === "면접" && e.day >= today()).map(e => ({ title: e.title, day: e.day, time: e.start_time })),
  ].sort((a, b) => a.day.localeCompare(b.day));
  const deadlines = (J || []).filter(j => !INTERVIEW.includes(j.status) && !["합격", "불합격"].includes(j.status) && j.deadline && j.deadline >= today()).sort((a, b) => a.deadline.localeCompare(b.deadline));
  return { done: n, goal, wrongLeft: (W || []).filter(w => !w.mastered).length, next: ups[0] || null, deadline: deadlines[0] || null };
}
function livingSummary(){
  const I = S.ext.ings, P = S.ext.sups; if (!I && !P) return null;
  const urgent = (I || []).filter(x => x.expires_on && diffDays(x.expires_on, today()) <= 3).map(x => ({ ...x, d: diffDays(x.expires_on, today()) })).sort((a, b) => a.d - b.d);
  const due = (P || []).map(s => ({ ...s, d: diffDays(addDays(s.purchased_on, s.cycle_days), today()) })).filter(s => s.d <= 7).sort((a, b) => a.d - b.d);
  return { urgent, due };
}
// 홈바 재고 + Home & Living 냉장고 재료(레몬·탄산수 등, 유통기한 지난 것 제외)
function barStock(){
  const data = S.ext.bar || {}, t = today();
  const fridge = window.HB && window.HB.fridgeAsItems ? window.HB.fridgeAsItems((S.ext.ings || []).filter(f => (f.qty == null || Number(f.qty) > 0) && (!f.expires_on || f.expires_on >= t))) : [];
  return [...(data.items || []), ...fridge];
}
function cocktail(){
  const data = S.ext.bar; if (!data || !window.HB) return null;
  const ok = window.HB.RECIPES.filter(r => window.HB.check(r, barStock()).ok);
  if (!ok.length) return { none: true };
  const seed = [...today()].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
  const r = ok[seed % ok.length];
  return { r, count: ok.length };
}
function wrSummary(){
  const M = S.ext.matches; if (!M || !M.length) return null;
  const w = M.filter(m => m.result === "승").length;
  return { n: M.length, w, rate: w / M.length, last: M.slice(0, 10) };
}

// ---------- 화면: 공통 ----------
const NAV = [["dash", "🛰", "대시보드"], ["cal", "🗓", "캘린더"], ["notes", "📝", "인박스"]];
function renderNav(){
  $("#gnav").innerHTML = `<div class="brand"><img src="icons/icon-192.png" alt="Life Hub"></div>` + NAV.map(([k, i, l]) => `<button data-view="${k}" aria-current="${S.view === k}"><span class="ic">${i}</span><span>${l}</span></button>`).join("")
    + (S.user ? `<button data-act="echo" title="에코 열기 (⌘K)"><span class="ic">🎙️</span><span>에코</span></button>` : "")
    + (S.user ? `<button data-act="logout" title="로그아웃" style="margin-top:auto"><span class="ic">⏻</span><span>로그아웃</span></button>` : "");
}
const errBox = () => S.err ? `<div class="glass pad" style="border-color:rgba(255,92,122,.5);margin-bottom:14px"><p class="err">${esc(S.err)}</p></div>` : "";
function clockText(){ const n = new Date(); return `${n.getFullYear()}.${pad(n.getMonth() + 1)}.${pad(n.getDate())} ${["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][n.getDay()]} · ${pad(n.getHours())}:${pad(n.getMinutes())}`; }
const greet = () => { const h = new Date().getHours(); return h < 5 ? "늦은 밤이에요" : h < 11 ? "좋은 아침이에요" : h < 17 ? "좋은 오후예요" : h < 22 ? "좋은 저녁이에요" : "오늘 하루 수고했어요"; };

// ---------- 대시보드 ----------
function viewDash(){
  const dock = APPS.map(a => `<a class="app-ic" href="${a.url}" title="${a.name}" aria-label="${a.name} 열기" style="--g:${a.glow}"><span class="tile">${a.emoji}<img src="${a.url}icons/icon-192.png" alt="" onerror="this.remove()"></span><span class="lbl">${a.name}</span></a>`).join("");
  return `<header class="glass hbar">
    <div class="hgreet"><div class="hud">LIFE HUB // PERSONAL OS</div><b>${greet()}</b><span class="clock" id="clock">${clockText()}</span></div>
    <nav class="dock" aria-label="앱 런처">${dock}</nav>
    <div class="hsearch"><label class="search"><span aria-hidden="true">⌕</span><input id="q" placeholder="통합 검색: 메모, 일정, 식재료, 애창곡, 챔피언…" value="${esc(S.q)}" autocomplete="off"><kbd class="kbd">/</kbd></label><div id="sres">${searchHtml()}</div></div>
  </header>
  ${errBox()}
  <div class="bento">
    <div class="bmain">${routineWidget()}${sleepWidget()}</div>
    <aside class="bside"><div class="hud row spread"><span>LINKED APPS // LIVE</span><button class="guest-btn" data-act="guest" title="손님 모드 (Control + Option + G)">${document.body.classList.contains("guest") ? "🔒 손님 모드 켜짐" : "👁 손님 모드"}</button></div><div class="wpair">${moneyWidget()}${marketWidget()}</div>${careerWidget()}${livingHobbyWidget()}</aside>
  </div>`;
}
function routineWidget(){
  const l = todayLog(), st = streak(), w = week(), doneN = l.routines.filter(r => r.done).length;
  return `<section class="glass hero">
    <div class="row spread"><div><div class="hud">DAILY ROUTINE</div><h2 style="margin:2px 0 0">오늘의 루틴 <small class="num">${doneN}/${l.routines.length}</small></h2></div>
      <div class="row"><span class="streak" title="모든 루틴을 끝낸 연속 일수"><span class="fire">🔥</span><span class="num">${st}</span><span class="note" style="color:inherit">일 연속</span></span><button class="btn sm ghost" data-act="routineEdit">편집</button></div></div>
    <div class="routines">${l.routines.map((r, i) => `<button class="rt ${r.done ? "done" : ""}" data-rt="${i}" aria-pressed="${!!r.done}"><span class="e">${esc(r.icon || "✔️")}</span><b>${esc(r.name)}</b><span class="note">${r.done ? "완료" : "탭해서 완료"}</span></button>`).join("")}</div>
    <div class="grid" style="gap:8px"><div class="row spread"><span class="note">이번 주 달성률</span><b class="num" style="color:var(--cyan)">${Math.round(w.rate * 100)}%</b></div>
      <div class="prog"><i style="width:${w.rate * 100}%"></i></div>
      <div class="week">${w.bars.map(b => `<div class="${b.d === today() ? "today" : ""}"><i><s style="height:${b.r * 100}%"></s></i>${DOW[D(b.d).getDay()]}</div>`).join("")}</div></div>
  </section>`;
}
const SL = { condition: [0, 100, 5, 60], sleep_hours: [0, 12, 0.5, 7.5], room_temp: [15, 32, 0.5, 22], humidity: [20, 90, 5, 50] };
const fmtLog = (k, v) => k === "sleep_hours" ? Number(v).toFixed(1) + "h" : k === "room_temp" ? Number(v).toFixed(1) + "°C" : k === "humidity" ? Math.round(v) + "%" : String(Math.round(v));
const fillPct = (k, v) => { const [mn, mx] = SL[k]; return ((v - mn) / (mx - mn) * 100).toFixed(1) + "%"; };
function sliderHtml(k, label, val){
  const [mn, mx, step, def] = SL[k], v = val ?? def;
  return `<div class="slider ${val == null ? "is-def" : ""}" id="${k}-w"><div class="row"><span class="label">${label}</span><span><span class="defl">DEFAULT</span> <output id="${k}-o">${fmtLog(k, v)}</output></span></div><input type="range" id="${k}" data-log="${k}" min="${mn}" max="${mx}" step="${step}" value="${v}" style="--fill:${fillPct(k, v)}" aria-label="${label}"></div>`;
}
function sleepWidget(){
  const l = todayLog(), st = sleepStats(), ins = S.insight;
  return `<section class="glass pad grid" style="gap:16px">
    <div class="row spread"><div><div class="hud">SLEEP · CONDITION</div><h2 style="margin:2px 0 0">수면 & 컨디션 퀵 로그 <small>오늘 아침 기준</small></h2></div><span class="note num">${st.n}일 누적</span></div>
    <div class="row" style="gap:18px;align-items:center;flex-wrap:nowrap">
      <div class="gauge ${l.condition == null ? "ready" : ""}" style="--p:${l.condition ?? 0}"><span>${l.condition == null ? `<b class="rd">READY</b><span class="hud" style="font-size:9px">LOG · 0–100</span>` : `<b>${l.condition}</b><span class="note">/100</span>`}</span></div>
      <div class="grid" style="gap:10px;flex:1;min-width:0"><div class="cond">${COND.map(([v, e]) => `<button data-cond="${v}" aria-pressed="${l.condition === v}" aria-label="컨디션 ${v}">${e}<small>${v}</small></button>`).join("")}</div>
        ${sliderHtml("condition", "기상 컨디션", l.condition)}</div>
    </div>
    <div class="grid g3">${sliderHtml("sleep_hours", "수면 시간", l.sleep_hours)}${sliderHtml("room_temp", "방 온도", l.room_temp)}${sliderHtml("humidity", "습도", l.humidity)}</div>
    <div class="tog"><button data-tog="alcohol" aria-pressed="${!!l.alcohol}">🍺 전날 음주</button><button data-tog="caffeine" aria-pressed="${!!l.caffeine}">☕ 오후 카페인</button></div>
    <div class="brief">
      <div class="row spread"><span class="hud">AI CONDITION INSIGHT</span><button class="btn sm" data-act="insight" ${S.ibusy || st.n < 3 ? "disabled" : ""}>${S.ibusy ? "분석 중…" : ins ? "다시 분석" : "AI 브리핑"}</button></div>
      ${S.ibusy ? `<span class="typing"><i></i><i></i><i></i></span>` : ins ? `<div class="head">▸ ${esc(ins.headline)}</div>
        <div class="kv"><div><span class="note">최적 온도</span><b>${esc(ins.best_temp || "—")}</b></div><div><span class="note">최적 습도</span><b>${esc(ins.best_humidity || "—")}</b></div><div><span class="note">기록</span><b>${ins.n}일</b></div></div>
        ${ins.best_combo ? `<div>🧩 ${esc(ins.best_combo)}</div>` : ""}${(ins.findings || []).length ? `<ul>${ins.findings.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}${ins.tip ? `<div class="note">🌙 오늘 밤: ${esc(ins.tip)}</div>` : ""}<div class="note num" style="font-size:11px">${esc(ins.at)} 분석</div>`
      : st.n >= 2 ? `<div class="kv"><div><span class="note">최고 온도</span><b>${st.temp ? st.temp.k + "℃" : "—"}</b></div><div><span class="note">최고 습도</span><b>${st.hum ? `${st.hum.k}~${+st.hum.k + 9}%` : "—"}</b></div><div><span class="note">평균 컨디션</span><b>${Math.round(st.avg)}</b></div></div>
        ${st.alcoholDiff != null ? `<div class="note">🍺 음주한 다음 날 컨디션 ${st.alcoholDiff > 0 ? "+" : ""}${st.alcoholDiff}점</div>` : ""}${st.n < 3 ? `<div class="note">3일 이상 기록하면 AI 브리핑을 받을 수 있어요.</div>` : ""}`
      : `<div class="note">매일 아침 컨디션·수면·온습도를 기록하면 가장 잘 잔 날의 조건을 찾아 줘요.</div>`}
    </div>
  </section>`;
}
async function runInsight(){
  const st = sleepStats(); S.ibusy = true; render();
  try {
    const logs = S.logs.filter(l => l.condition != null).slice(0, 60).map(l => ({ day: l.day, condition: l.condition, sleep: l.sleep_hours, temp: l.room_temp, humidity: l.humidity, alcohol: l.alcohol, caffeine: l.caffeine, done: (l.routines || []).filter(r => r.done).map(r => r.name) }));
    const j = await ai({ mode: "hub_insight", logs, stats: { 평균컨디션: st.avg && Math.round(st.avg), 최고온도: st.temp, 최고습도: st.hum, 최고수면: st.sleep, 음주차이: st.alcoholDiff, 카페인차이: st.caffeineDiff } });
    const r = j.result || {};
    S.insight = { headline: String(r.headline || ""), best_temp: r.best_temp ? String(r.best_temp) : null, best_humidity: r.best_humidity ? String(r.best_humidity) : null, best_combo: String(r.best_combo || ""), findings: (Array.isArray(r.findings) ? r.findings : []).map(String).slice(0, 3), tip: String(r.tip || ""), n: logs.length, at: `${md(today())} ${pad(new Date().getHours())}:${pad(new Date().getMinutes())}` };
    LS.set("insight", S.insight);
  } catch (e) { toast(e.message); }
  S.ibusy = false; render();
}
const wErr = k => S.extErr[k] ? `<span class="pill r">${esc(S.extErr[k])}</span>` : "";
// ---------- 손님 모드: 돈·커리어 위젯을 가려요 (Control + Option + G) ----------
function toggleGuest(on){
  const v = on === undefined ? !document.body.classList.contains("guest") : on;
  document.body.classList.toggle("guest", v); localStorage.setItem("hub:guest", v ? "1" : "");
  document.querySelectorAll(".guest-btn").forEach(b => b.textContent = v ? "🔒 손님 모드 켜짐" : "👁 손님 모드");
  if (on === undefined) toast(v ? "손님 모드: 돈·커리어 정보를 가렸어요" : "손님 모드를 껐어요");
}
if (localStorage.getItem("hub:guest")) document.addEventListener("DOMContentLoaded", () => toggleGuest(true));
window.addEventListener("keydown", e => { if (e.ctrlKey && e.altKey && e.code === "KeyG") { e.preventDefault(); toggleGuest(); } });
setInterval(() => { if (document.visibilityState === "visible" && document.getElementById("mkt")) loadMarket(false); }, 60e3);
// ---------- 시장 위젯 (지연 시세 · 정보용) ----------
const MK_BASE = [["^KS11", "코스피"], ["^KQ11", "코스닥"], ["^IXIC", "나스닥"], ["^GSPC", "S&P 500"], ["KRW=X", "원/달러"]];
// 관심 종목: Market 앱과 같은 목록(계정 user_metadata.market_watch), 없으면 이 기기 저장값
const mkWatch = () => { const m = S.user && S.user.user_metadata && S.user.user_metadata.market_watch; if (Array.isArray(m)) return m.slice(0, 6); try { return JSON.parse(localStorage.getItem("hub:mkt:watch") || "[]"); } catch (e) { return []; } };
const MK = { q: {}, at: 0, err: "", busy: false };
async function loadMarket(force){
  if (MK.busy || (!force && Date.now() - MK.at < 5 * 60e3) || !S.user) return;
  MK.busy = true;
  try {
    const r = await aiFetch({ mode: "market", symbols: [...new Set([...MK_BASE.map(x => x[0]), ...mkWatch(), ...mkAlerts().filter(a => a.on).map(a => a.sym)])] });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || "시세를 못 불러왔어요");
    MK.q = {}; (j.quotes || []).forEach(x => { MK.q[x.sym] = x; if (x.sym && /\.(KS|KQ)$/.test(x.sym)) MK.q[x.sym.slice(0, 6)] = x; });
    MK.at = Date.now(); MK.err = "";
    checkMkAlerts();
  } catch (e) { MK.err = e.message || "시세 오류"; }
  MK.busy = false;
  const el = document.getElementById("mkt"); if (el) el.outerHTML = marketWidget();
}
// Pulse 가격 알림: 같은 계정의 market_alerts를 아이맥처럼 켜 둔 Life Hub에서도 확인해요 (한 번 알리면 꺼짐)
const mkAlerts = () => { const m = S.user && S.user.user_metadata && S.user.user_metadata.market_alerts; return Array.isArray(m) ? m : []; };
function checkMkAlerts(){
  const L = mkAlerts().map(a => ({ ...a })); let hit = [];
  for (const a of L) {
    if (!a.on) continue; const x = MK.q[a.sym]; if (!x || x.error || x.price == null) continue;
    if (a.op === ">=" ? x.price >= a.price : x.price <= a.price) { a.on = false; a.hitAt = new Date().toISOString(); a.hitPrice = x.price; hit.push({ a, x }); }
  }
  if (!hit.length || !sb) return;
  sb.auth.updateUser({ data: { market_alerts: L } }).then(({ data }) => { if (data && data.user) S.user = data.user; }).catch(() => {});
  const h = new Date().getHours();
  hit.forEach(({ a, x }) => {
    const nm = (x.name || a.sym).slice(0, 20), msg = `${nm} ${a.op === ">=" ? "목표가에 도달했어요" : "설정한 가격 아래로 내려왔어요"} · 지금 ${x.price.toLocaleString("ko-KR")}`;
    toast("🔔 " + msg);
    try { if ("Notification" in window && Notification.permission === "granted") new Notification("Pulse 가격 알림", { body: msg, icon: "../market/icons/icon-192.png" }); } catch (e) {}
    if (h >= 8 && h < 22 && window.Echo && window.Echo.say) window.Echo.say(`가격 알림이에요. ${msg}`); // 밤에는 말하지 않아요
  });
}
// 한국 종목 이름: Pulse의 상장 종목 목록을 같이 써요
const KRXN = new Map(); let krxLoaded = false;
function krxName(s){ const c = (String(s).match(/^(\d{6})(\.(KS|KQ))?$/) || [])[1]; if (!c) return null; if (!krxLoaded) { krxLoaded = true; fetch("../market/krx.json").then(r => r.json()).then(L => { L.forEach(([k, n]) => KRXN.set(k, n)); const el = document.getElementById("mkt"); if (el) el.outerHTML = marketWidget(); }).catch(() => {}); } return KRXN.get(c) || null; }
function spark(a, up){
  if (!a || a.length < 2) return "";
  const lo = Math.min(...a), hi = Math.max(...a), W = 110, Hh = 24, k = hi - lo || 1;
  return `<svg class="spark" viewBox="0 0 ${W} ${Hh}" aria-hidden="true"><polyline fill="none" stroke="${up ? "var(--red)" : "#5B9BFF"}" stroke-width="1.5" points="${a.map((v, i) => `${(i / (a.length - 1) * W).toFixed(1)},${(Hh - 1 - (v - lo) / k * (Hh - 2)).toFixed(1)}`).join(" ")}"/></svg>`;
}
function mkRow(sym, label){
  const x = MK.q[sym];
  if (!x || x.error) return `<a class="mk-row" href="../market/#/s/${encodeURIComponent(sym)}"><span>${esc(label)}</span><span class="note">${x && x.error ? "코드를 찾지 못했어요" : "—"}</span></a>`;
  const up = x.chg >= 0, fx = sym.endsWith("=X");
  const dec = sym.startsWith("^") || fx || x.price < 1000; // 지수·환율은 소수 둘째 자리까지
  const price = x.price.toLocaleString("ko-KR", { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
  return `<a class="mk-row" href="../market/#/s/${encodeURIComponent(sym)}" title="Pulse에서 차트 보기"><span class="mk-n">${esc(label)}</span>${spark(x.spark, up)}<span class="num mk-p">${price}${fx ? "원" : ""}</span><span class="num mk-c ${up ? "up" : "dn"}">${up ? "▲" : "▼"} ${Math.abs(x.chg * 100).toFixed(2)}%</span></a>`;
}
function marketWidget(){
  setTimeout(() => loadMarket(false), 0);
  const w = mkWatch();
  const t = MK.at ? new Date(MK.at) : null;
  return `<div class="glass wd glow mkt" id="mkt" style="--g:#FF5A7A"><div class="wh"><a href="../market/" style="color:inherit;text-decoration:none"><b>📈 Pulse</b></a><span class="hud">${t ? `${pad(t.getHours())}:${pad(t.getMinutes())} 기준` : "DELAYED"}</span></div>
    ${MK.err && !MK.at ? `<span class="note">${esc(MK.err)}</span>` : ""}
    ${MK_BASE.map(([s, l]) => mkRow(s, l)).join("")}
    ${w.length ? `<div class="mk-sep"></div>${w.map(s => mkRow(s, (krxName(s) || (MK.q[s] && !MK.q[s].error ? MK.q[s].name : s)).slice(0, 14))).join("")}` : ""}
    <div class="row spread mk-foot"><span class="note" style="font-size:11px">15~20분 지연 · 정보용</span><button class="mk-edit" data-act="mkEdit" title="관심 종목 편집">＋ 관심 종목</button></div></div>`;
}
// 돈 금액: 평소엔 ••• 로 가리고, 마우스를 올리면 보여요 (손님 모드에선 계속 가림)
const amt = (n, short) => { const t = short ? man(n) + "원" : won(n); return `<span class="amt"><span class="real">${t}</span><span class="mask" aria-hidden="true">${t.replace(/[0-9]/g, "•").replace(/만/g, "•")}</span></span>`; };
function moneyWidget(){
  const m = moneySummary();
  return `<a class="glass wd glow private money" href="../moneybook/" style="--g:#3D6BFF"><div class="wh"><b>📖 Money</b><span class="hud">BUDGET</span></div>
    <div class="priv" title="마우스를 올리면 금액이 보여요">${m ? `<div class="row spread" style="align-items:flex-end"><div><span class="note">오늘 쓸 수 있는 생활비</span><div class="metric">${amt(m.perDay)}</div></div><span class="note num" style="text-align:right">남은 ${amt(m.left, true)}<br>${m.daysLeft}일 남음</span></div>
      <div><div class="mini" style="margin-bottom:6px"><span>이번 달 생활비 사용</span><span class="num">${m.budget ? Math.round(Math.min(1, m.used / m.budget) * 100) : 0}%</span></div><div class="prog"><i style="width:${m.budget ? Math.min(100, m.used / m.budget * 100) : 0}%"></i></div></div>
      <div class="mini"><span>7일 내 고정비 ${m.soon.length}건</span><span>${amt(m.soonSum)}</span></div>
      ${m.mature.slice(0, 1).map(a => `<div class="mini"><span>🌱 ${esc(a.name)} 만기 <span class="pill a">${a.in === 0 ? "오늘" : dday(a.in)}</span></span><span>${amt(a.bal || 0)}</span></div>`).join("")}
      ${m.soon.slice(0, 2).map(f => `<div class="mini"><span>${esc(f.name)} <span class="pill a">${f.in === 0 ? "오늘" : dday(f.in)}</span></span><span>${amt(f.amount)}</span></div>`).join("")}`
    : `<span class="note">${wErr("settings") || "Money📖에서 월급·예산을 설정하면 여기 요약이 떠요."}</span>`}</div><span class="guest-l">🔒 손님 모드</span></a>`;
}
function careerWidget(){
  const c = careerSummary();
  if (!c) return `<a class="glass wd glow" href="../career-study/" style="--g:#5B82FF"><div class="wh"><b>💼 Career</b><span class="hud">STUDY</span></div><span class="note">${wErr("quizzes") || "Career & Study 데이터가 아직 없어요."}</span></a>`;
  const r = Math.min(1, c.done / c.goal), nd = c.next ? diffDays(c.next.day, today()) : null;
  return `<a class="glass wd glow private" href="../career-study/" style="--g:#5B82FF"><div class="wh"><b>💼 Career</b><span class="hud">STUDY · JOB</span></div><span class="guest-l">🔒 손님 모드</span>
    <div class="row spread" style="align-items:flex-end"><div><span class="note">오늘의 문제 풀이</span><div class="metric">${c.done}<small> / ${c.goal}</small></div></div><span class="note num">오답 ${c.wrongLeft}개</span></div>
    <div class="prog"><i style="width:${r * 100}%"></i></div>
    ${c.next ? `<div class="mini"><span>🎤 ${esc(c.next.title)}${c.next.time ? ` ${esc(c.next.time)}` : ""}</span><span class="pill v">${dday(nd)}</span></div>` : `<div class="mini"><span>예정된 면접</span><span>없음</span></div>`}
    ${c.deadline ? `<div class="mini"><span>📌 ${esc(c.deadline.company)} 마감</span><span class="pill c">${dday(diffDays(c.deadline.deadline, today()))}</span></div>` : ""}</a>`;
}
function livingHobbyWidget(){
  const l = livingSummary(), c = cocktail(), w = wrSummary();
  const living = !l ? `<span class="note">${wErr("ings") || "Home & Living 데이터가 아직 없어요."}</span>`
    : `<div class="row" style="gap:6px">${[...l.urgent.slice(0, 3).map(x => `<span class="pill ${x.d <= 0 ? "r" : "a"}">🥬 ${esc(x.name)} ${x.d < 0 ? `+${-x.d}` : dday(x.d)}</span>`), ...l.due.slice(0, 2).map(x => `<span class="pill ${x.d <= 0 ? "r" : "c"}">🧴 ${esc(x.name)} ${x.d <= 0 ? "교체" : dday(x.d)}</span>`)].join("") || `<span class="note">급한 재료·소모품 없음 ✓</span>`}</div>`;
  const bar = c && c.r ? `<b>${esc(c.r.name)}</b> <span class="note">${esc(c.r.ings.filter(g => g.ml).map(g => window.HB.kindLabel(g.k)).join(" · "))}</span>`
    : c && c.none ? `<span class="note">지금 재고로 만들 수 있는 잔이 없어요</span>` : `<span class="note">${S.ext.bar ? "레시피 불러오는 중…" : wErr("bar") || "Home Bar 재고 없음"}</span>`;
  const wr = w ? `<b class="num" style="color:${w.rate >= .5 ? "var(--lime)" : "var(--red)"}">${Math.round(w.rate * 100)}%</b> <span class="note num">${w.w}W ${w.n - w.w}L</span><span class="wl">${w.last.map(m => `<i class="${m.result === "승" ? "w" : "l"}" title="${esc(m.champion)}"></i>`).join("")}</span>` : `<span class="note">${wErr("matches") || "전적 없음"}</span>`;
  return `<div class="glass wd" style="--g:#2FD3A0"><div class="wh"><b>🏠 Living & 🎮 Hobby</b><span class="hud">TONIGHT</span></div>
    <a class="sub" href="../home-living/"><span class="note">유통기한 3일 이내 <b class="num" style="color:${l && l.urgent.length ? "var(--amber)" : "inherit"}">${l ? l.urgent.length : 0}</b> · 교체할 소모품 <b class="num">${l ? l.due.length : 0}</b></span>${living}</a>
    <a class="sub" href="../homebar/"><span class="note">🍸 오늘의 칵테일${c && c.r ? ` <span class="num">(${c.count}잔 가능)</span>` : ""}</span><span>${bar}</span></a>
    <a class="sub" href="../play-hobby/"><span class="note">🎮 와일드리프트 최근 ${w ? w.n : 0}판</span><span class="row" style="gap:8px">${wr}</span></a></div>`;
}

// ---------- 통합 검색 ----------
function searchResults(){
  const q = S.q.trim().toLowerCase(); if (!q) return [];
  const hit = s => String(s || "").toLowerCase().includes(q), out = [];
  APPS.forEach(a => hit(a.name) && out.push({ ic: a.emoji, t: a.name, sub: "앱 열기", href: a.url }));
  S.notes.forEach(n => hit(n.body) && out.push({ ic: n.kind === "todo" ? "☑" : "📝", t: n.body.split("\n")[0].slice(0, 60), sub: n.kind === "todo" ? "할 일" : "메모", act: "notes" }));
  S.events.forEach(e => (hit(e.title) || hit(e.place) || hit(e.memo)) && out.push({ ic: "🗓", t: e.title, sub: `${md(e.day)}${e.start_time ? " " + e.start_time : ""} 일정`, act: "cal:" + e.day }));
  (S.ext.ings || []).forEach(x => hit(x.name) && out.push({ ic: "🥬", t: x.name, sub: `냉장고 · ${x.storage}${x.expires_on ? " · " + md(x.expires_on) + "까지" : ""}`, href: "../home-living/" }));
  (S.ext.sups || []).forEach(x => hit(x.name) && out.push({ ic: "🧴", t: x.name, sub: "소모품", href: "../home-living/" }));
  (S.ext.songs || []).forEach(x => (hit(x.title) || hit(x.artist)) && out.push({ ic: "🎤", t: `${x.title} - ${x.artist}`, sub: `애창곡 · ${x.key_shift ? (x.key_shift > 0 ? "+" : "") + x.key_shift : "원키"}`, href: "../play-hobby/" }));
  (S.ext.champs || []).forEach(x => hit(x.champion) && out.push({ ic: "🎮", t: x.champion, sub: `챔피언 노트 · ${x.role}`, href: "../play-hobby/" }));
  (S.ext.jobs || []).forEach(x => (hit(x.company) || hit(x.position)) && out.push({ ic: "💼", t: x.company, sub: `${x.position || ""} · ${x.status}`, href: "../career-study/" }));
  ((S.ext.bar && S.ext.bar.items) || []).forEach(x => hit(x.name) && out.push({ ic: "🍾", t: x.name, sub: "홈바 재고", href: "../homebar/" }));
  return out.slice(0, 12);
}
function searchHtml(){
  if (!S.q.trim()) return "";
  const r = searchResults();
  return `<div class="glass sres" style="margin-top:8px">${r.length ? r.map(x => x.href ? `<a href="${x.href}"><span>${x.ic} ${esc(x.t)}</span><span class="note">${esc(x.sub)}</span></a>` : `<button data-go="${esc(x.act)}"><span>${x.ic} ${esc(x.t)}</span><span class="note">${esc(x.sub)}</span></button>`).join("") : `<span class="note" style="padding:8px 12px">"${esc(S.q)}" 결과가 없어요</span>`}</div>`;
}

// ---------- 캘린더 ----------
function itemsIn(from, to, F = S.filt){
  const out = [], st = S.ext.settings || {};
  if (F.ev) S.events.forEach(e => e.day >= from && e.day <= to && out.push({ day: e.day, time: e.start_time || "", end: e.end_time || "", title: e.title, sub: e.place, tag: CATS[e.category] || "t-ev", cat: e.category, id: e.id }));
  const months = []; for (let d = from.slice(0, 7) + "-01"; d <= to; d = addDays(d, lastDay(D(d).getFullYear(), D(d).getMonth() + 1))) months.push(d.slice(0, 7));
  if (F.work && st.work && st.work.shifts) {
    const jobs = Object.fromEntries((st.work.jobs || []).map(j => [j.id, j]));
    months.forEach(ym => (st.work.shifts[ym] || []).forEach(s => s.date >= from && s.date <= to && out.push({ day: s.date, time: s.start || "", end: s.end || "", title: `${(jobs[s.job] || {}).name || "근무"} 근무`, sub: "Money 근무 스케줄", tag: "t-work" })));
  }
  if (F.fixed) (st.assets || []).forEach(a => { if (a.maturity && a.maturity >= from && a.maturity <= to) out.push({ day: a.maturity, time: "", title: `🌱 ${a.name} 만기`, sub: `Money 자산 · 잔액 ${won(a.bal || 0)}`, tag: "t-fixed" }); });
  if (F.fixed) months.forEach(ym => { const [y, m] = ym.split("-").map(Number), lm = lastDay(y, m); (st.fixed || []).forEach(f => { const d = `${ym}-${pad(Math.min(f.day, lm))}`; if (d >= from && d <= to) out.push({ day: d, time: "", title: `💸 ${f.name}`, sub: `고정비 출금 ${won(f.amount)}`, tag: "t-fixed" }); }); });
  if (F.career) (S.ext.jobs || []).forEach(j => { if (!j.deadline || j.deadline < from || j.deadline > to || ["합격", "불합격"].includes(j.status)) return; const iv = INTERVIEW.includes(j.status); out.push({ day: j.deadline, time: "", title: iv ? `🎤 ${j.company} ${j.status}` : `📌 ${j.company} 마감`, sub: `${j.position || ""} · Career`, tag: iv ? "t-interview" : "t-career" }); });
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.time || "99").localeCompare(b.time || "99"));
}
function viewCal(){
  const cur = D(S.cur), y = cur.getFullYear(), m = cur.getMonth() + 1;
  let from, to, title;
  if (S.calMode === "month") { const first = new Date(y, m - 1, 1); from = addDays(ymd(first), -first.getDay()); to = addDays(from, 41); title = `${y}.${pad(m)}`; }
  else { from = addDays(S.cur, -cur.getDay()); to = addDays(from, 6); title = `${md(from)} – ${md(to)}`; }
  const items = itemsIn(from, to), by = {}; items.forEach(x => (by[x.day] = by[x.day] || []).push(x));
  const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const grid = S.calMode === "month"
    ? `<div class="cal">${DOW.map(d => `<div class="dow">${d}</div>`).join("")}${days.map(d => { const x = D(d), list = by[d] || []; return `<button class="cell ${x.getMonth() + 1 !== m ? "out" : ""} ${d === today() ? "today" : ""} ${d === S.sel ? "sel" : ""}" data-day="${d}"><span class="d ${x.getDay() === 0 ? "sun" : x.getDay() === 6 ? "sat" : ""}">${x.getDate()}</span>${list.slice(0, 3).map(e => `<span class="ev ${e.tag}">${esc(e.time ? e.time + " " : "")}${esc(e.title)}</span>`).join("")}${list.length > 3 ? `<span class="note" style="font-size:10px">+${list.length - 3}</span>` : ""}</button>`; }).join("")}</div>`
    : `<div class="weekv">${days.map(d => { const x = D(d), list = by[d] || []; return `<button class="col ${d === today() ? "cell today" : ""}" data-day="${d}" style="text-align:left;color:inherit;font:inherit"><span class="hud" style="color:${x.getDay() === 0 ? "var(--red)" : "var(--cyan)"}">${DOW[x.getDay()]} ${x.getDate()}</span>${list.map(e => `<span class="ev ${e.tag}">${esc(e.time ? e.time + " " : "")}${esc(e.title)}</span>`).join("") || `<span class="note" style="font-size:11px">—</span>`}</button>`; }).join("")}</div>`;
  const sel = itemsIn(S.sel, S.sel), sx = D(S.sel);
  return `<div class="row spread" style="align-items:flex-end;margin-bottom:14px"><div><div class="hud">ALL-IN-ONE CALENDAR</div><h1>올인원 캘린더</h1></div>
    <div class="row"><button class="btn primary" data-act="evScan">📸 캡처로 등록</button><button class="btn" data-act="evNew">＋ 일정</button></div></div>
  ${errBox()}
  <section class="glass pad grid" style="gap:14px">
    <div class="row spread"><div class="row"><button class="btn sm" data-calnav="-1" aria-label="이전">‹</button><b class="num" style="font-size:20px;min-width:120px;text-align:center">${title}</b><button class="btn sm" data-calnav="1" aria-label="다음">›</button><button class="btn sm ghost" data-calnav="0">오늘</button></div>
      <div class="chips"><button data-calmode="month" aria-pressed="${S.calMode === "month"}">월간</button><button data-calmode="week" aria-pressed="${S.calMode === "week"}">주간</button></div></div>
    <div class="chips">${FILTERS.map(([k, l, t]) => `<button data-filt="${k}" aria-pressed="${!!S.filt[k]}"><span class="dot ${t}"></span> ${l}</button>`).join("")}</div>
    ${grid}
  </section>
  <section class="glass pad" style="margin-top:14px"><h2>${sx.getMonth() + 1}월 ${sx.getDate()}일 ${DOW[sx.getDay()]}요일 <small><button class="btn sm" data-act="evNewSel">＋ 이날 일정</button></small></h2>
    <div class="agenda">${sel.length ? sel.map(e => `<${e.id ? `button data-ev="${esc(e.id)}"` : "div"} class="ag"><span class="dot ${e.tag}"></span><span style="min-width:0"><b>${esc(e.title)}</b>${e.sub ? `<div class="note">${esc(e.sub)}</div>` : ""}</span><span class="tm">${e.time ? esc(e.time) + (e.end ? "–" + esc(e.end) : "") : "종일"}</span></${e.id ? "button" : "div"}>`).join("") : `<p class="note" style="margin:0">일정이 없어요.</p>`}</div></section>`;
}
let MOD = null;
const blankEv = day => ({ on: true, title: "", day: day || S.sel || today(), start_time: "", end_time: "", place: "", category: "개인", memo: "" });
function evFields(e, p){
  return `<div class="field"><label class="label" for="${p}title">제목</label><input id="${p}title" value="${esc(e.title)}" placeholder="예: 치과 스케일링"></div>
    <div class="grid g3"><div class="field"><label class="label" for="${p}day">날짜</label><input id="${p}day" type="date" value="${esc(e.day)}"></div>
      <div class="field"><label class="label" for="${p}st">시작</label><input id="${p}st" type="time" value="${esc(e.start_time || "")}"></div>
      <div class="field"><label class="label" for="${p}et">끝</label><input id="${p}et" type="time" value="${esc(e.end_time || "")}"></div></div>
    <div class="grid g2"><div class="field"><label class="label" for="${p}place">장소</label><input id="${p}place" value="${esc(e.place)}"></div>
      <div class="field"><label class="label" for="${p}cat">분류</label><select id="${p}cat">${Object.keys(CATS).map(c => `<option ${e.category === c ? "selected" : ""}>${c}</option>`).join("")}</select></div></div>
    <div class="field"><label class="label" for="${p}memo">메모</label><input id="${p}memo" value="${esc(e.memo)}"></div>`;
}
function readEv(e, p){
  const g = k => $("#" + p + k); if (!g("title")) return e;
  Object.assign(e, { title: g("title").value.trim(), day: g("day").value || today(), start_time: g("st").value || "", end_time: g("et").value || "", place: g("place").value.trim(), category: g("cat").value, memo: g("memo").value.trim() });
  const c = g("on"); if (c) e.on = c.checked;
  return e;
}
const evRow = (e, source) => ({ title: e.title, day: e.day, start_time: e.start_time || null, end_time: e.end_time || null, place: e.place || "", category: e.category, memo: e.memo || "", source });
function evModal(){
  return `<div class="modal" data-act="close"><div class="glass box" role="dialog" aria-label="일정">
    <div class="row spread"><b style="font-size:18px">${MOD.id ? "일정 수정" : "새 일정"}</b><button class="btn sm ghost" data-act="closeBtn">닫기</button></div>
    ${evFields(MOD.d, "ev-")}
    <div class="row spread">${MOD.id ? `<button class="btn danger" data-act="evDel">삭제</button>` : "<span></span>"}<button class="btn primary" data-act="evSave">저장</button></div></div></div>`;
}
async function saveEv(){
  const e = readEv(MOD.d, "ev-"); if (!e.title) { toast("제목을 입력해 주세요"); return; }
  const r = MOD.id ? await sb.from("hub_events").update(evRow(e, e.source || "manual")).eq("id", MOD.id).select().single() : await sb.from("hub_events").insert(evRow(e, "manual")).select().single();
  if (await dbErr(r, "저장하지 못했어요")) return;
  if (MOD.id) S.events = S.events.map(x => x.id === MOD.id ? r.data : x); else S.events.push(r.data);
  S.sel = r.data.day; S.cur = r.data.day; cache(); MOD = null; renderModal(); render(); toast("일정을 저장했어요");
}
function shrink(file){
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), img = new Image(); img.onload = () => { const s = Math.min(1, 1200 / img.width, 4000 / img.height); const c = document.createElement("canvas"); c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL("image/jpeg", .82)); }; img.onerror = () => rej(new Error("이미지를 열지 못했어요")); img.src = u; });
}
function scanModal(){
  const head = `<div class="row spread"><b style="font-size:18px">📸 캡처로 일정 등록</b><button class="btn sm ghost" data-act="closeBtn">닫기</button></div>`;
  if (!MOD.items) return `<div class="modal" data-act="close"><div class="glass box" role="dialog" aria-label="캡처로 일정 등록">${head}
    <p class="note" style="margin:0">카톡 대화나 예약·확인 문자 캡처를 최대 4장 올리면 AI(GLM-5.3-Flash)가 날짜·시간·장소·제목을 읽어요. 저장 전에 고칠 수 있어요.</p>
    <div class="shots">${MOD.shots.map((s, i) => `<div class="shot"><img src="${s}" alt="캡처 ${i + 1}"><button data-shotdel="${i}" aria-label="캡처 지우기">×</button></div>`).join("")}
      ${MOD.shots.length < 4 ? `<label class="shot" style="display:grid;place-items:center;cursor:pointer;border-style:dashed"><span style="font-size:26px;color:var(--muted)">＋</span><input type="file" id="sc-file" accept="image/*" multiple hidden></label>` : ""}</div>
    <button class="btn primary" data-act="scanRun" ${MOD.busy || !MOD.shots.length ? "disabled" : ""}>${MOD.busy ? "AI가 읽는 중… (10~30초)" : "✦ AI로 일정 읽기"}</button>
    <p class="note" style="margin:0">캡처 이미지가 Z.ai로 전송돼요.</p></div></div>`;
  const on = MOD.items.filter(x => x.on).length;
  return `<div class="modal" data-act="close"><div class="glass box" role="dialog" aria-label="캡처로 일정 등록">${head}
    ${MOD.items.map((e, i) => `<div class="evform"><label class="row" style="gap:10px;font-weight:800"><input type="checkbox" id="sc${i}-on" ${e.on ? "checked" : ""} style="width:20px;height:20px;accent-color:#00F0FF"> 일정 ${i + 1}</label>${evFields(e, `sc${i}-`)}</div>`).join("")}
    <div class="row spread"><button class="btn ghost" data-act="scanBack">다시 캡처</button><button class="btn primary" data-act="scanSave" ${on ? "" : "disabled"}>${on}개 등록</button></div></div></div>`;
}
async function scanRun(){
  MOD.busy = true; renderModal();
  try {
    const j = await ai({ mode: "hub_event_scan", images: MOD.shots });
    if (!MOD) return;
    const T = s => /^\d{2}:\d{2}$/.test(s || "") ? s : "";
    MOD.items = (j.result?.events || []).filter(e => e && e.title).map(e => ({ on: true, title: String(e.title).slice(0, 80), day: /^\d{4}-\d{2}-\d{2}$/.test(e.day || "") ? e.day : today(), start_time: T(e.start_time), end_time: T(e.end_time), place: String(e.place || "").slice(0, 80), category: CATS[e.category] ? e.category : "개인", memo: String(e.memo || "").slice(0, 200) }));
    if (!MOD.items.length) { MOD.items = null; toast("일정을 찾지 못했어요. 날짜·시간이 보이게 다시 캡처해 주세요."); }
  } catch (e) { toast(e.message); }
  if (MOD) { MOD.busy = false; renderModal(); }
}
async function scanSave(btn){
  MOD.items.forEach((e, i) => readEv(e, `sc${i}-`));
  const pick = MOD.items.filter(e => e.on && e.title); if (!pick.length) return; btn.disabled = true;
  const r = await sb.from("hub_events").insert(pick.map(e => evRow(e, "ai"))).select();
  if (await dbErr(r, "등록하지 못했어요")) { btn.disabled = false; return; }
  S.events.push(...r.data); S.sel = S.cur = r.data[0].day; cache(); MOD = null; renderModal(); S.view = "cal"; render(); toast(`${r.data.length}개 일정을 등록했어요`);
}

// ---------- 인박스 ----------
function viewNotes(){
  const todos = S.notes.filter(n => n.kind === "todo"), open = todos.filter(n => !n.done), done = todos.filter(n => n.done);
  const memos = S.notes.filter(n => n.kind === "memo").sort((a, b) => (b.pinned - a.pinned) || String(b.created_at).localeCompare(String(a.created_at)));
  const todoRow = n => `<div class="todo ${n.done ? "done" : ""}"><button class="ck" data-done="${esc(n.id)}" aria-label="${n.done ? "완료 취소" : "완료"}">${n.done ? "✓" : ""}</button><span class="tx">${linkify(n.body)}</span><button class="icbtn" data-ndel="${esc(n.id)}" aria-label="삭제">✕</button></div>`;
  return `<div style="margin-bottom:14px"><div class="hud">QUICK INBOX</div><h1>빠른 메모 · 할 일</h1><p class="lead">떠오른 생각, 링크, 해야 할 일을 일단 던져 두세요.</p></div>
  ${errBox()}
  <div class="grid" style="gap:10px;margin-bottom:18px">
    <div class="chips"><button data-nkind="memo" aria-pressed="${S.nkind === "memo"}">📝 메모</button><button data-nkind="todo" aria-pressed="${S.nkind === "todo"}">☑ 할 일</button></div>
    <form class="glass compose glow" onsubmit="return false"><textarea id="n-in" rows="1" placeholder="${S.nkind === "todo" ? "할 일 입력 후 Enter" : "메모·링크 입력 후 Enter (Shift+Enter 줄바꿈)"}"></textarea><button class="btn primary sm" data-act="nAdd" aria-label="추가">＋</button></form>
  </div>
  <section class="glass pad" style="margin-bottom:16px"><h2>☑ 할 일 <small class="num">${open.length}개 남음</small></h2>
    ${open.length ? open.map(todoRow).join("") : `<p class="note" style="margin:0">남은 할 일이 없어요 ✓</p>`}
    ${done.length ? `<details style="margin-top:10px" ${S.showDone ? "open" : ""}><summary class="note" style="cursor:pointer" data-act="toggleDone">완료 ${done.length}개</summary>${done.map(todoRow).join("")}<button class="btn sm ghost" data-act="clearDone" style="margin-top:8px">완료 항목 비우기</button></details>` : ""}</section>
  <div class="hud" style="margin-bottom:10px">MEMOS · ${memos.length}</div>
  ${memos.length ? `<div class="notes">${memos.map(n => `<article class="glass memo glow ${n.pinned ? "pin" : ""}"><div class="tx">${linkify(n.body)}</div>
      <div class="row spread"><span class="note num" style="font-size:11px">${md(String(n.created_at).slice(0, 10))}</span><span class="row" style="gap:2px"><button class="icbtn" data-pin="${esc(n.id)}" aria-label="${n.pinned ? "고정 해제" : "고정"}">${n.pinned ? "📌" : "📍"}</button><button class="icbtn" data-nedit="${esc(n.id)}" aria-label="수정">✎</button><button class="icbtn" data-ndel="${esc(n.id)}" aria-label="삭제">✕</button></span></div></article>`).join("")}</div>`
    : `<div class="glass empty">아직 메모가 없어요.</div>`}`;
}
async function addNote(){
  const el = $("#n-in"), body = (el.value || "").trim(); if (!body) return;
  el.value = "";
  const r = await sb.from("hub_notes").insert({ kind: S.nkind, body }).select().single();
  if (await dbErr(r, "저장하지 못했어요")) { el.value = body; return; }
  S.notes.unshift(r.data); cache(); render(); const n = $("#n-in"); if (n) n.focus();
}
async function updNote(id, patch){
  const n = S.notes.find(x => x.id === id); if (!n) return; Object.assign(n, patch); cache(); render();
  const r = await sb.from("hub_notes").update(patch).eq("id", id); if (r.error) toast("저장하지 못했어요: " + r.error.message);
}
function noteModal(){
  return `<div class="modal" data-act="close"><div class="glass box" role="dialog" aria-label="메모 수정">
    <div class="row spread"><b style="font-size:18px">메모 수정</b><button class="btn sm ghost" data-act="closeBtn">닫기</button></div>
    <div class="field"><textarea id="ne-body" rows="8">${esc(MOD.d.body)}</textarea></div>
    <div class="row spread"><button class="btn ghost" data-act="toTodo">할 일로 바꾸기</button><button class="btn primary" data-act="noteSave">저장</button></div></div></div>`;
}
function routineModal(){
  return `<div class="modal" data-act="close"><div class="glass box" role="dialog" aria-label="루틴 편집">
    <div class="row spread"><b style="font-size:18px">루틴 편집</b><button class="btn sm ghost" data-act="closeBtn">닫기</button></div>
    <p class="note" style="margin:0">최소한으로 지킬 루틴만 남겨 두세요. 바꾼 목록은 오늘부터 적용돼요.</p>
    ${MOD.list.map((r, i) => `<div class="row" style="flex-wrap:nowrap"><input class="in" id="rt-ic-${i}" value="${esc(r.icon)}" style="width:64px;text-align:center" aria-label="아이콘"><input class="in" id="rt-nm-${i}" value="${esc(r.name)}" aria-label="루틴 이름"><button class="btn sm danger" data-rtdel="${i}" aria-label="삭제">✕</button></div>`).join("")}
    <button class="btn sm ghost" data-act="rtAdd" style="align-self:flex-start">＋ 루틴 추가</button>
    <div class="row" style="justify-content:flex-end"><button class="btn primary" data-act="rtSave">저장</button></div></div></div>`;
}
const readRt = () => MOD.list.forEach((r, i) => { r.icon = ($(`#rt-ic-${i}`) || {}).value ?? r.icon; r.name = ($(`#rt-nm-${i}`) || {}).value ?? r.name; });

// ---------- 모달·인증·렌더 ----------
function renderModal(){
  const root = $("#modalRoot"); if (!MOD) { root.innerHTML = ""; return; }
  root.innerHTML = { ev: evModal, scan: scanModal, note: noteModal, routine: routineModal }[MOD.type]();
}
function closeModal(){ MOD = null; renderModal(); if (renderPending) { renderPending = false; render(); } }
function viewAuth(){
  return `<div class="auth"><div class="glass"><img src="icons/icon-192.png" alt=""><div><div class="hud">LIFE HUB // SIGN IN</div><h1 style="margin:2px 0 0">Life Hub</h1><p class="note" style="margin:4px 0 0">Money📖 등 다섯 앱과 같은 계정으로 로그인해요.</p></div>
    <form class="grid" onsubmit="return false"><div class="field"><label class="label" for="au-email">이메일</label><input id="au-email" type="email" autocomplete="email" autocapitalize="off"></div>
    <div class="field"><label class="label" for="au-pw">비밀번호</label><input id="au-pw" type="password" autocomplete="current-password"></div>
    ${S.authErr ? `<p class="err">${esc(S.authErr)}</p>` : ""}<button class="btn primary" data-act="login" type="submit">로그인</button></form></div></div>`;
}
let renderPending = false;
function softRender(){ const a = document.activeElement; if (MOD || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { renderPending = true; return; } render(); }
document.addEventListener("focusout", () => { if (renderPending && !MOD) setTimeout(() => { const a = document.activeElement; if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { renderPending = false; render(); } }, 0); });
function render(){
  const needAuth = sb && !S.user && S.booted;
  $("#app").hidden = !!needAuth; $("#authRoot").innerHTML = needAuth ? viewAuth() : "";
  if (needAuth) return;
  if (window.Standby && window.Standby.on) { $("#gnav").innerHTML = ""; $("#main").innerHTML = window.Standby.html(); window.Standby.after(); return; } // 옆 화면용 스탠바이(?mode=standby)
  renderNav();
  $("#main").innerHTML = ({ dash: viewDash, cal: viewCal, notes: viewNotes }[S.view] || viewDash)();
}
setInterval(() => { const c = $("#clock"); if (c) c.textContent = clockText(); }, 20000);

// ---------- 이벤트 ----------
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act],[data-view],[data-rt],[data-cond],[data-tog],[data-go],[data-day],[data-calnav],[data-calmode],[data-filt],[data-ev],[data-shotdel],[data-nkind],[data-done],[data-ndel],[data-pin],[data-nedit],[data-rtdel]");
  if (!b) return;
  const d = b.dataset;
  if (d.view) { S.view = d.view; LS.set("view", S.view); render(); window.scrollTo(0, 0); return; }
  if (d.rt !== undefined) { const l = todayLog(), r = l.routines[+d.rt]; r.done = !r.done; render(); saveLog(); if (r.done && l.routines.every(x => x.done)) toast(`🔥 오늘 루틴 완료! ${streak()}일 연속`); return; }
  if (d.cond) { todayLog().condition = +d.cond; render(); saveLog(); return; }
  if (d.tog) { const l = todayLog(); l[d.tog] = !l[d.tog]; render(); saveLog(); return; }
  if (d.go) { if (d.go === "notes") S.view = "notes"; else { S.view = "cal"; S.sel = S.cur = d.go.slice(4); } S.q = ""; LS.set("view", S.view); render(); window.scrollTo(0, 0); return; }
  if (d.day) { S.sel = d.day; render(); return; }
  if (d.calnav !== undefined) { const n = +d.calnav; if (!n) S.cur = S.sel = today(); else if (S.calMode === "month") { const c = D(S.cur); S.cur = ymd(new Date(c.getFullYear(), c.getMonth() + n, 1)); } else S.cur = addDays(S.cur, 7 * n); render(); return; }
  if (d.calmode) { S.calMode = d.calmode; LS.set("calMode", S.calMode); S.cur = S.sel; render(); return; }
  if (d.filt) { S.filt[d.filt] = !S.filt[d.filt]; LS.set("filt", S.filt); render(); return; }
  if (d.ev) { const ev = S.events.find(x => x.id === d.ev); if (ev) { MOD = { type: "ev", id: ev.id, d: { ...ev, start_time: ev.start_time || "", end_time: ev.end_time || "" } }; renderModal(); } return; }
  if (d.shotdel !== undefined) { MOD.shots.splice(+d.shotdel, 1); renderModal(); return; }
  if (d.nkind) { S.nkind = d.nkind; LS.set("nkind", S.nkind); render(); const n = $("#n-in"); if (n) n.focus(); return; }
  if (d.done) { const n = S.notes.find(x => x.id === d.done); if (n) updNote(n.id, { done: !n.done }); return; }
  if (d.pin) { const n = S.notes.find(x => x.id === d.pin); if (n) updNote(n.id, { pinned: !n.pinned }); return; }
  if (d.ndel) { if (!confirm("삭제할까요?")) return; S.notes = S.notes.filter(x => x.id !== d.ndel); cache(); render(); await sb.from("hub_notes").delete().eq("id", d.ndel); return; }
  if (d.nedit) { const n = S.notes.find(x => x.id === d.nedit); if (n) { MOD = { type: "note", id: n.id, d: { ...n } }; renderModal(); } return; }
  if (d.rtdel !== undefined) { readRt(); MOD.list.splice(+d.rtdel, 1); renderModal(); return; }
  switch (d.act) {
    case "close": if (e.target === b) closeModal(); break;
    case "closeBtn": closeModal(); break;
    case "routineEdit": MOD = { type: "routine", list: todayLog().routines.map(r => ({ ...r })) }; renderModal(); break;
    case "rtAdd": readRt(); MOD.list.push({ id: uid(), name: "", icon: "✨", done: false }); renderModal(); { const n = $(`#rt-nm-${MOD.list.length - 1}`); if (n) n.focus(); } break;
    case "rtSave": { readRt(); const list = MOD.list.filter(r => r.name.trim()).map(r => ({ id: r.id, name: r.name.trim().slice(0, 20), icon: (r.icon || "✨").trim().slice(0, 4), done: !!r.done })); if (!list.length) { toast("루틴을 하나 이상 남겨 주세요"); break; } todayLog().routines = list; S.logs.filter(l => l.day > today()).forEach(l => { l.routines = list.map(r => ({ ...r, done: false })); saveLog(l.day); }); closeModal(); render(); saveLog(); toast("루틴을 저장했어요"); break; }
    case "insight": runInsight(); break;
    case "evNew": MOD = { type: "ev", id: null, d: blankEv(today()) }; renderModal(); break;
    case "evNewSel": MOD = { type: "ev", id: null, d: blankEv(S.sel) }; renderModal(); break;
    case "evSave": b.disabled = true; await saveEv(); if (b.isConnected) b.disabled = false; break;
    case "evDel": { if (!confirm("이 일정을 지울까요?")) break; const id = MOD.id; S.events = S.events.filter(x => x.id !== id); cache(); closeModal(); render(); await sb.from("hub_events").delete().eq("id", id); toast("지웠어요"); break; }
    case "evScan": MOD = { type: "scan", shots: [], busy: false, items: null }; renderModal(); break;
    case "scanRun": scanRun(); break;
    case "scanBack": MOD.items = null; renderModal(); break;
    case "scanSave": scanSave(b); break;
    case "nAdd": addNote(); break;
    case "toggleDone": S.showDone = !S.showDone; break;
    case "clearDone": { const ids = S.notes.filter(n => n.kind === "todo" && n.done).map(n => n.id); if (!ids.length || !confirm(`완료한 할 일 ${ids.length}개를 지울까요?`)) break; S.notes = S.notes.filter(n => !ids.includes(n.id)); cache(); render(); await sb.from("hub_notes").delete().in("id", ids); break; }
    case "noteSave": { const body = $("#ne-body").value.trim(); if (!body) { toast("내용을 입력해 주세요"); break; } const id = MOD.id; closeModal(); updNote(id, { body }); break; }
    case "toTodo": { const id = MOD.id, body = $("#ne-body").value.trim(); closeModal(); updNote(id, { kind: "todo", body, done: false }); toast("할 일로 옮겼어요"); break; }
    case "echo": window.Echo && window.Echo.open(); break;
    case "guest": toggleGuest(); break;
    case "mkEdit": {
      const cur = mkWatch().join(", ");
      const v = prompt("관심 종목 코드를 쉼표로 적어 주세요 (최대 6개)\n한국 주식은 6자리 숫자, 미국 주식은 영문 코드예요.\n예: 005930(삼성전자), 000660(SK하이닉스), AAPL(애플), TSLA(테슬라)", cur);
      if (v === null) break;
      const list = v.split(/[,\s]+/).map(x => x.trim().toUpperCase()).filter(x => /^[\^A-Z0-9.=\-]{1,16}$/.test(x)).slice(0, 6);
      localStorage.setItem("hub:mkt:watch", JSON.stringify(list));
      if (sb && S.user) sb.auth.updateUser({ data: { market_watch: list } }).then(({ data }) => { if (data && data.user) { S.user = data.user; loadMarket(true); } }).catch(() => {});
      loadMarket(true); toast(list.length ? `관심 종목 ${list.length}개를 저장했어요` : "관심 종목을 비웠어요"); break;
    }
    case "logout": try { await sb.auth.signOut(); } catch (err) {} S.user = null; render(); break;
    case "login": {
      const email = $("#au-email").value.trim(), pw = $("#au-pw").value; b.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) { S.authErr = /Invalid login/i.test(error.message) ? "이메일 또는 비밀번호가 맞지 않아요." : error.message; render(); }
      break;
    }
  }
});
document.addEventListener("input", e => {
  const el = e.target;
  if (el.dataset.log) { const k = el.dataset.log, v = Number(el.value), l = todayLog(); l[k] = v; const o = $(`#${k}-o`); if (o) o.textContent = fmtLog(k, v);
    el.style.setProperty("--fill", fillPct(k, v)); const w = $(`#${k}-w`); if (w) w.classList.remove("is-def");
    if (k === "condition") { const g = document.querySelector(".gauge"); if (g) { g.classList.remove("ready"); g.style.setProperty("--p", v); g.querySelector("span").innerHTML = `<b>${v}</b><span class="note">/100</span>`; } document.querySelectorAll("[data-cond]").forEach(x => x.setAttribute("aria-pressed", String(+x.dataset.cond === v))); }
    saveLog(); return; }
  if (el.id === "q") { S.q = el.value; $("#sres").innerHTML = searchHtml(); return; }
  if (el.id === "n-in") { el.style.height = "auto"; el.style.height = Math.min(200, el.scrollHeight) + "px"; }
});
document.addEventListener("change", async e => {
  const el = e.target;
  if (el.id === "sc-file") { const fs = [...(el.files || [])]; el.value = ""; for (const f of fs.slice(0, 4 - MOD.shots.length)) { try { MOD.shots.push(await shrink(f)); } catch (err) { toast(err.message); } } renderModal(); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { if (MOD) closeModal(); else if (S.q) { S.q = ""; render(); } }
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && e.target.id === "n-in") { e.preventDefault(); addNote(); }
  if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || "")) && !MOD) { e.preventDefault(); if (S.view !== "dash") { S.view = "dash"; render(); } const q = $("#q"); if (q) q.focus(); }
});
window.addEventListener("online", loadAll);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !MOD) loadAll(); });

// 음성 비서 에코(jarvis.js)가 같은 상태·저장 함수를 쓰도록 내보내요
window.HubCore = { S, get sb(){ return sb; }, ai, aiFetch, barStock, todayLog, logFor, saveLog, streak, sleepStats, moneySummary, livingSummary, cocktail, itemsIn, render, cache, APPS, today, addDays, diffDays, D, DOW, pad, won, md, uid, toast, isModalOpen: () => !!MOD,
  setView(v){ S.view = v; LS.set("view", v); render(); window.scrollTo(0, 0); } };
function boot(){
  S.booted = !sb; render(); loadBarEngine();
  window.dispatchEvent(new Event("hub:ready"));
  if (sb) sb.auth.onAuthStateChange((ev, session) => setTimeout(() => { S.booted = true; if (session && session.user) { if (!S.user || S.user.id !== session.user.id) { S.user = session.user; render(); loadAll(); window.dispatchEvent(new Event("hub:login")); } } else { S.user = null; render(); } }, 0));
  if ("serviceWorker" in navigator) {
    const had = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !reloaded && !MOD && !S.ibusy) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  }
}
boot();
})();
