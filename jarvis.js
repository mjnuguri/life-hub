// 에코(ECHO) — Life Hub 음성·단축키 AI 어시스턴트 (내부 이름·모드는 jarvis 그대로)
// 호출: ⌘K / Ctrl+K / ⌥Space, 또는 ?echo=1 (예전 ?jarvis=1도 동작) (미니 HUD + 음성 인식 자동 시작)
// 음성: 브라우저 내장 Web Speech API (SpeechRecognition + SpeechSynthesis), 의도 파싱: ai 함수 jarvis 모드(GLM-5.3-Flash)
(() => {
"use strict";
const H = () => window.HubCore;
const $j = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const TTS = window.speechSynthesis;
const store = { get(k, d){ try { const v = localStorage.getItem("hub:jv:" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v){ try { localStorage.setItem("hub:jv:" + k, JSON.stringify(v)); } catch (e) {} } };

const J = { open: false, mini: false, state: "idle", muted: store.get("muted", false), rec: null, finalText: "", level: 0, typing: null, undo: null, autoListen: false };
const APP_URL = { money: "../moneybook/", bar: "../homebar/", career: "../career-study/", living: "../home-living/", hobby: "../play-hobby/" };
const APP_NAME = { money: "가계부", bar: "홈바", career: "커리어 앱", living: "홈 앤 리빙", hobby: "플레이 앤 하비", calendar: "캘린더", notes: "인박스", dashboard: "대시보드" };
const MONEY_DEFAULT_CATS = [["food", "식비"], ["cafe", "카페·간식"], ["trans", "교통"], ["shop", "쇼핑"], ["home", "생활용품"], ["fun", "문화·여가"], ["health", "의료·건강"], ["gift", "경조사·선물"], ["etc", "기타"]].map(([id, name]) => ({ id, name }));
const HINTS = ["좋은 아침", "잘 준비할게", "집 스피커 음악 틀어 줘", "우유 사기 할 일에 추가해 줘", "할 일 뭐 남았어?", "오늘 날씨 어때?", "오늘 점심 뭐 먹지?", "오늘 쓸 수 있는 생활비 얼마야?", "방금 편의점에서 4,500원 현대카드로 썼어", "오늘 물 2L 마셨어", "오늘 컨디션 85점이야", "오늘 일정 알려줘", "내일 오후 3시에 강남역 약속 추가해 줘", "냉장고 재료로 야식 추천해 줘", "오늘 마실 하이볼 하나 추천해 줘", "가계부 열어줘"];
const STATUS = { idle: "STANDBY", listening: "LISTENING", thinking: "PROCESSING", speaking: "RESPONDING", error: "ATTENTION" };

// ---------- 화면 ----------
function mount(){
  if ($j("#jarvis")) return;
  const el = document.createElement("div");
  el.id = "jarvis"; el.className = "jv"; el.hidden = true;
  el.innerHTML = `<div class="jv-panel" role="dialog" aria-modal="true" aria-label="에코 음성 비서">
    <div class="jv-top"><div><div class="hud">ECHO // VOICE INTERFACE</div><b class="jv-status" id="jv-status">STANDBY</b></div>
      <div class="row" style="gap:6px"><button class="jv-ic" data-jv="sc" aria-label="단축어 설정" title="단축어 설정">⚡</button><button class="jv-ic" id="jv-mute" aria-label="음성 답변 켜기/끄기"></button><button class="jv-ic" data-jv="close" aria-label="닫기">✕</button></div></div>
    <button class="jv-core" id="jv-core" aria-label="눌러서 말하기">
      <canvas id="jv-wave" width="640" height="640" aria-hidden="true"></canvas>
      <span class="ring r1"></span><span class="ring r2"></span><span class="ring r3"></span>
      <span class="reactor"><i></i><b id="jv-core-label">TAP</b></span>
    </button>
    <div class="jv-say" aria-live="polite"><div class="jv-user" id="jv-user"></div><div class="jv-ai" id="jv-ai"></div><div class="jv-acts" id="jv-acts"></div></div>
    <form class="jv-input" id="jv-form" onsubmit="return false"><input id="jv-text" placeholder="말하거나 입력하세요 (Enter)" autocomplete="off"><button type="button" class="jv-ic" data-jv="mic" aria-label="음성 입력">🎙</button></form>
    <div class="jv-hints">${HINTS.map(h => `<button data-jvhint="${esc(h)}">${esc(h)}</button>`).join("")}</div>
    <div class="jv-foot note"><label class="jv-vsel">🗣 <select id="jv-voice" aria-label="에코 목소리"></select></label><label class="jv-vsel" title="그날 처음 에코를 부르면 날씨·일정·생활비·할 일을 먼저 알려줘요"><input type="checkbox" id="jv-brief" ${store.get("autoBrief", true) ? "checked" : ""}> 아침 브리핑</label><button class="jv-link" data-jv="sc" title="단축어 앱과 연결">⚡ 단축어</button><span>⌘K · ⌥Space · Esc</span><button class="jv-link" data-jv="dash" id="jv-dash">대시보드로 ›</button></div>
  </div>`;
  document.body.appendChild(el);
  paintMute(); paintVoices();
}
function paintMute(){ const b = $j("#jv-mute"); if (b) { b.textContent = J.muted ? "🔇" : "🔊"; b.setAttribute("aria-pressed", String(J.muted)); b.title = J.muted ? "음성 답변 꺼짐" : "음성 답변 켜짐"; } }
function setState(s, label){
  J.state = s; const el = $j("#jarvis"); if (!el) return;
  el.dataset.state = s;
  $j("#jv-status").textContent = label || STATUS[s] || s.toUpperCase();
  $j("#jv-core-label").textContent = s === "listening" ? "LIVE" : s === "thinking" ? "· · ·" : s === "speaking" ? "VOICE" : SR ? "TAP" : "TYPE";
}
function typeOut(el, text, speed = 18){
  clearInterval(J.typing); el.textContent = ""; let i = 0;
  J.typing = setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(J.typing); }, speed);
}
function openJarvis(opts = {}){
  mount(); stopWake(); clearTimeout(J.autoClose); J.viaWake = !!opts.wake;
  const el = $j("#jarvis"); J.open = true; J.mini = !!opts.mini; el.hidden = false;
  document.body.classList.toggle("jv-mini", J.mini);
  $j("#jv-dash").hidden = !J.mini;
  $j("#jv-user").textContent = ""; $j("#jv-acts").innerHTML = "";
  if (!$j("#jv-ai").textContent) typeOut($j("#jv-ai"), greeting());
  setState("idle"); startLoop(); refreshVoices();
  if (opts.brief !== false && shouldBrief()) { runBriefing().then(() => { if (J.open && opts.listen !== false) listen(); else armAutoClose(); }); return; }
  if (opts.listen !== false) listen(); else if (!opts.wake) $j("#jv-text").focus();
}
function closeJarvis(){
  stopListen(); if (TTS) TTS.cancel(); stopAudio();
  J.open = false; const el = $j("#jarvis"); if (el) el.hidden = true;
  if (J.mini) { J.mini = false; document.body.classList.remove("jv-mini"); dropParam(); }
  J.viaWake = false; clearTimeout(J.autoClose); resumeWake();
}
function dropParam(){ const u = new URL(location.href); if (u.searchParams.has("jarvis") || u.searchParams.has("echo")) { u.searchParams.delete("jarvis"); u.searchParams.delete("echo"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); } }
function greeting(){ const h = new Date().getHours(); return `${h < 12 ? "좋은 아침입니다" : h < 18 ? "좋은 오후입니다" : "좋은 저녁입니다"}. 에코입니다. 무엇을 도와드릴까요?`; }

// ---------- 아크 리액터 + 오디오 웨이브 ----------
let raf = 0;
function startLoop(){
  cancelAnimationFrame(raf);
  const cv = $j("#jv-wave"), ctx = cv.getContext("2d"), N = 120, W = cv.width, C = W / 2;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const draw = t => {
    if (!J.open) return;
    const target = { idle: .12, listening: .55, thinking: .3, speaking: .7, error: .2 }[J.state] || .12;
    J.level += (target + (J.state === "listening" || J.state === "speaking" ? J.pulse || 0 : 0) - J.level) * .08;
    J.pulse = (J.pulse || 0) * .9;
    if (!J.analyser && J.state === "speaking" && J.audio && !J.audio.paused) J.pulse = .25 + Math.random() * .4;
    if (J.analyser && J.state === "speaking" && (J.ctxPlaying || (J.audio && !J.audio.paused))) { J.analyser.getByteTimeDomainData(J.abuf); let sum = 0; for (const v of J.abuf) sum += (v - 128) * (v - 128); J.pulse = Math.min(.9, Math.sqrt(sum / J.abuf.length) / 40); }
    ctx.clearRect(0, 0, W, W);
    const base = W * .3, time = reduce ? 0 : t / 1000;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2 - Math.PI / 2;
      const n = Math.sin(i * .35 + time * 3.1) * .5 + Math.sin(i * .13 - time * 2.2) * .35 + Math.sin(i * .9 + time * 5.3) * .15;
      const amp = Math.max(.04, (n * .5 + .5) * J.level) * W * .16;
      const x1 = C + Math.cos(a) * base, y1 = C + Math.sin(a) * base, x2 = C + Math.cos(a) * (base + amp), y2 = C + Math.sin(a) * (base + amp);
      const g = ctx.createLinearGradient(x1, y1, x2, y2);
      g.addColorStop(0, J.state === "thinking" ? "rgba(162,107,255,.9)" : "rgba(0,240,255,.95)"); g.addColorStop(1, "rgba(61,123,255,.05)");
      ctx.strokeStyle = g; ctx.lineWidth = 3.2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}

// ---------- 음성 인식(STT) ----------
function listen(){
  if (!J.open) return;
  sess("auto");
  if (TTS) TTS.cancel(); stopAudio();
  if (!SR) { setState("idle", "TEXT MODE"); typeOut($j("#jv-ai"), "이 브라우저는 음성 인식을 지원하지 않습니다. 아래에 입력해 주세요."); $j("#jv-text").focus(); return; }
  stopListen();
  const rec = new SR(); J.rec = rec; J.finalText = "";
  rec.lang = "ko-KR"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  rec.onstart = () => { setState("listening"); $j("#jv-user").textContent = ""; };
  rec.onresult = e => {
    let interim = "", fin = "";
    for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript; }
    J.pulse = .45;
    if (fin) J.finalText += fin;
    $j("#jv-user").textContent = (J.finalText + interim).trim();
  };
  rec.onerror = e => {
    if (e.error === "no-speech") { setState("idle"); typeOut($j("#jv-ai"), "말씀이 들리지 않았습니다. 가운데를 눌러 다시 말씀해 주세요."); armAutoClose(4000); }
    else if (e.error === "not-allowed" || e.error === "service-not-allowed") { setState("error", "MIC BLOCKED"); typeOut($j("#jv-ai"), "마이크를 쓸 수 없습니다. 가운데를 눌러 다시 시도하거나, 브라우저 설정에서 마이크를 허용해 주세요."); }
    else if (e.error !== "aborted") { setState("error"); typeOut($j("#jv-ai"), "음성 인식에 실패했습니다. 다시 시도하거나 입력해 주세요."); }
  };
  rec.onend = () => { J.rec = null; J.micAt = Date.now(); dlog("마이크 끝"); const t = J.finalText.trim(); if (t) handle(t); else if (J.state === "listening") setState("idle"); };
  try { rec.start(); } catch (e) { setState("idle", "TAP TO TALK"); typeOut($j("#jv-ai"), "가운데를 눌러 말씀해 주세요."); }
}
function stopListen(){ if (J.rec) { try { J.rec.onend = null; J.rec.abort(); } catch (e) {} J.rec = null; } }

// ---------- 음성 합성(TTS): 차분한 중저음 ----------
// 남성 목소리 우선: macOS의 한국어 Reed·Eddy·Rocko·Grandpa, 그 밖의 남성 목소리 → 없으면 첫 한국어 목소리
const MALE_ORDER = [/^reed\b/i, /^eddy\b/i, /^rocko\b/i, /minsu|injoon|jinho|hyunsu|male|남성/i, /^grandpa\b/i];
const FEMALE = /yuna|유나|sora|소라|flo\b|sandy|shelley|grandma|google|female|여성/i;
let voice = null, koVoices = [];
const isMale = v => !!v && !FEMALE.test(v.name);
// 브라우저(특히 Safari)는 목소리 목록을 늦게·나눠서 주고 voiceschanged도 안 보내는 경우가 있어 여러 번 다시 읽어요.
// 남성 한국어 목소리가 끝내 없으면, 기본 목소리를 낮은 톤으로 읽는 '낮은 톤'을 기본으로 써요.
let deep = false;
const AZ_VOICES = [["ko-KR-InJoonNeural", "InJoon · 차분한 남성"], ["ko-KR-HyunsuNeural", "Hyunsu · 부드러운 남성"], ["ko-KR-BongJinNeural", "BongJin · 중후한 남성"], ["ko-KR-GookMinNeural", "GookMin · 젊은 남성"]];
let azVoice = null, azState = "unknown"; // unknown | ok | off(서버 키 미설정)
function pickVoice(){
  if (!TTS) return;
  koVoices = TTS.getVoices().filter(v => /^ko/i.test(v.lang) || /korean|한국/i.test(v.name));
  const saved = store.get("voice", "");
  voice = null; deep = false;
  azVoice = saved.startsWith("az:") ? saved.slice(3) : !saved ? AZ_VOICES[0][0] : null; // 처음엔 Azure InJoon
  if (saved.startsWith("deep:")) { voice = koVoices.find(v => v.name === saved.slice(5)) || null; deep = !!voice; }
  if (!voice && saved) voice = koVoices.find(v => v.name === saved) || null;
  if (!voice) for (const re of MALE_ORDER) { voice = koVoices.find(v => re.test(v.name)); if (voice) break; }
  if (!voice) { voice = koVoices[0] || null; deep = !!voice; } // 남성 목소리가 없으면 낮은 톤
  paintVoices();
}
const shortName = v => v.name.replace(/\s*\(.*\)$/, "");
function paintVoices(){
  const sel = $j("#jv-voice"); if (!sel) return;
  const males = koVoices.filter(isMale), females = koVoices.filter(v => !isMale(v));
  const opt = (val, label, on) => `<option value="${esc(val)}" ${on ? "selected" : ""}>${esc(label)}</option>`;
  const azOff = azState === "off";
  sel.innerHTML = `<optgroup label="자연스러운 목소리 · Azure${azOff ? " (서버 키 미설정)" : ""}">${AZ_VOICES.map(([v, l]) => `<option value="az:${v}" ${azOff ? "disabled" : ""} ${azVoice === v && !azOff ? "selected" : ""}>${l}</option>`).join("")}</optgroup>`
    + (!koVoices.length ? `<optgroup label="브라우저 목소리 없음"></optgroup>` : (males.length ? `<optgroup label="남성">${males.map(v => opt(v.name, shortName(v), voice === v && !deep && !(azVoice && !azOff))).join("")}</optgroup>` : `<optgroup label="남성 목소리 없음 (이 브라우저)"></optgroup>`)
    + `<optgroup label="낮은 톤">${females.map(v => opt("deep:" + v.name, shortName(v) + " · 낮은 톤", voice === v && deep && !(azVoice && !azOff))).join("")}</optgroup>`
    + `<optgroup label="기본 톤">${females.map(v => opt(v.name, shortName(v), voice === v && !deep && !(azVoice && !azOff))).join("")}</optgroup>`);
  sel.disabled = false;
  sel.title = `이 브라우저의 한국어 목소리 ${koVoices.length}개 · 남성 ${males.length}개`;
}
let voicePoll = 0;
function refreshVoices(){
  if (!TTS) return; clearInterval(voicePoll); let n = 0, last = -1;
  const tick = () => { const c = TTS.getVoices().length; if (c !== last) { last = c; pickVoice(); } if (++n > 16) clearInterval(voicePoll); };
  tick(); voicePoll = setInterval(tick, 400);
}
if (TTS) { pickVoice(); if ("onvoiceschanged" in TTS) TTS.onvoiceschanged = pickVoice; else TTS.addEventListener?.("voiceschanged", pickVoice); }
function browserSpeak(text, res){
  if (!TTS) { setState("idle"); res(); return; }
  TTS.cancel(); sess("playback");
  const u = new SpeechSynthesisUtterance(text.replace(/[•·]/g, ", "));
  u.lang = "ko-KR"; if (voice) u.voice = voice; u.rate = deep ? 1.03 : 1.08; u.pitch = deep ? .5 : isMale(voice) ? .92 : .78; u.volume = 1;
  dlog("브라우저 목소리 " + (voice ? voice.name : "기본"));
  u.onstart = () => { dlog("브라우저 목소리 시작"); setState("speaking"); };
  u.onboundary = () => { J.pulse = .5; };
  u.onend = u.onerror = () => { if (J.state === "speaking") setState("idle"); res(); };
  TTS.speak(u);
  setTimeout(() => { if (!TTS.speaking && J.state !== "speaking") { setState("idle"); res(); } }, 1500); // 자동재생이 막힌 경우
}
// Azure 뉴럴 음성: 서버(ai 함수 tts 모드)에서 mp3를 받아 재생, 실제 소리 크기로 웨이브를 움직여요
const azCache = new Map();
let audioCtx = null;
// 아이폰·아이패드: 무음 스위치를 켜 두면 Web Audio로 보낸 소리는 꺼져 버리고, 손으로 누르기 전엔 재생이 막혀요.
// 그래서 iOS에선 오디오를 Web Audio에 연결하지 않고(웨이브는 흉내만), 처음 화면을 누를 때 재생 권한을 미리 풀어 둬요.
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const IPAD = IOS && !/iPhone|iPod/.test(navigator.userAgent);
const BOOST = 6; // 아이패드 증폭 배수
function audioEl(){
  if (J.audio) return J.audio;
  const a = new Audio(); a.preload = "auto"; a.setAttribute("playsinline", ""); J.audio = a;
  if (IOS) return a;
  try { const AC = window.AudioContext || window.webkitAudioContext; audioCtx = new AC(); const src = audioCtx.createMediaElementSource(a), an = audioCtx.createAnalyser(); an.fftSize = 256; src.connect(an); an.connect(audioCtx.destination); J.analyser = an; J.abuf = new Uint8Array(an.fftSize); } catch (e) {}
  return a;
}
// 아이패드: <audio> 재생은 권한이 자주 막히고(NotAllowedError), 마이크를 쓴 뒤엔 소리가 아주 작아져요.
// → 웹 오디오로 직접 재생(화면을 한 번 누르면 계속 허용) + 압축·증폭·리미터로 크게
let ctxIn = null;
const bufCache = new Map();
function ctxOut(){
  if (ctxIn) return ctxIn;
  const AC = window.AudioContext || window.webkitAudioContext; audioCtx = audioCtx || new AC();
  const comp = audioCtx.createDynamicsCompressor(); comp.threshold.value = -32; comp.knee.value = 12; comp.ratio.value = 8; comp.attack.value = .003; comp.release.value = .2;
  const gain = audioCtx.createGain(); gain.gain.value = BOOST; J.gain = gain;
  const lim = audioCtx.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .1;
  const an = audioCtx.createAnalyser(); an.fftSize = 256;
  comp.connect(gain); gain.connect(lim); lim.connect(an); an.connect(audioCtx.destination); J.analyser = an; J.abuf = new Uint8Array(an.fftSize);
  return ctxIn = comp;
}
function unlockCtx(){
  try { ctxOut(); sess("playback");
    if (audioCtx.state !== "running") {
      audioCtx.resume().then(() => dlog("오디오 켜짐")).catch(e => dlog("오디오 켜기 실패 " + (e && e.name)));
      const b = audioCtx.createBuffer(1, 1, 22050), src = audioCtx.createBufferSource(); src.buffer = b; src.connect(audioCtx.destination); src.start(0);
    }
  } catch (e) { dlog("오디오 준비 실패 " + e.message); }
}
async function ctxPlay(url){
  const inN = ctxOut(); sess("playback");
  if (audioCtx.state !== "running") { try { await audioCtx.resume(); } catch (e) {} }
  dlog(`재생 시도(웹오디오 · 증폭 ${BOOST}배) · 세션 ${navigator.audioSession ? navigator.audioSession.type : "없음"} · 오디오 ${audioCtx.state}`);
  if (audioCtx.state !== "running") { tapToHear(url); return; }
  let buf = bufCache.get(url);
  if (!buf) { const ab = await (await fetch(url)).arrayBuffer(); buf = await new Promise((ok, no) => audioCtx.decodeAudioData(ab, ok, no)); bufCache.set(url, buf); if (bufCache.size > 20) bufCache.delete(bufCache.keys().next().value); }
  stopAudio();
  const src = audioCtx.createBufferSource(); src.buffer = buf; src.connect(inN); J.srcNode = src; J.ctxPlaying = true;
  setState("speaking"); dlog("재생 시작 " + buf.duration.toFixed(1) + "초");
  return new Promise(res => { src.onended = () => { J.ctxPlaying = false; if (J.srcNode === src) J.srcNode = null; if (J.state === "speaking") setState("idle"); res(); }; src.start(); });
}
// iPadOS·iOS 16.4+: 소리 세션을 '재생'으로 바꿔야 무음 모드(제어 센터 종 모양)에서도 들려요. 듣기 전엔 다시 '자동'으로.
function sess(t){ try { if (navigator.audioSession && navigator.audioSession.type !== t) { navigator.audioSession.type = t; return true; } } catch (e) {} return false; }
// 마이크를 쓰던 직후엔 iPad가 '통화 모드'(작은 소리·에코 제거)로 남아 있어요 → 마이크를 완전히 끄고 잠깐 기다렸다 재생
async function toSpeaker(){ sess("playback"); }
// 소리 진단 기록: 에코에게 '소리 진단'이라고 입력하면 보여줘요
const DLOG = [];
function dlog(m){ const d = new Date(); DLOG.push(`${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")} ${m}`); if (DLOG.length > 14) DLOG.shift(); }
function silentWav(){ // 0.05초짜리 무음 WAV
  const n = 400, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}
let silentUrl = null, unlocked = false;
function unlockAudio(){
  if (J.state === "speaking") return;
  const a = audioEl();
  if (!a.paused) return;
  silentUrl = silentUrl || silentWav();
  a.src = silentUrl; a.play().then(() => { if (!unlocked) dlog("소리 권한 풀림"); unlocked = true; }).catch(e => dlog("권한 풀기 실패 " + (e && e.name)));
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  if (TTS && !unlocked && IOS) { try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; TTS.speak(u); } catch (e) {} }
}
["touchend", "pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, () => { if (IPAD) unlockCtx(); else if (!unlocked || IOS) unlockAudio(); }, { capture: true, passive: true }));
function tapToHear(url){ // 재생이 막혔을 때: 한 번 누르면 바로 들려줘요
  J.pendingAudio = url; const box = $j("#jv-acts"); if (!box) return;
  box.querySelector("[data-jv=hear]")?.remove();
  box.insertAdjacentHTML("afterbegin", `<button class="btn sm" data-jv="hear">🔊 눌러서 듣기</button>`);
  setState("idle", "TAP TO HEAR");
}
function stopAudio(){ if (J.audio) { J.audio.pause(); J.audio.onended = null; } if (J.srcNode) { const n = J.srcNode; J.srcNode = null; J.ctxPlaying = false; n.onended = null; try { n.stop(); } catch (e) {} } }
async function azureSpeak(text){
  const C = H(), k = azVoice + "|" + text;
  let url = azCache.get(k);
  if (!url) {
    const { data } = await C.sb.auth.getSession(); const tok = data.session && data.session.access_token;
    const cfg = window.MONEYBOOK_CONFIG || {};
    const res = await fetch(cfg.supabaseUrl + "/functions/v1/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, apikey: cfg.supabaseAnonKey }, body: JSON.stringify({ mode: "tts", text, voice: azVoice }) });
    if (!res.ok) { const j = await res.json().catch(() => ({})); const err = new Error(j.error || "Azure 음성을 받지 못했어요"); err.code = res.status; throw err; }
    const blob = await res.blob(); dlog(`Azure 음성 받음 ${Math.round(blob.size / 1024)}KB ${blob.type}`);
    url = URL.createObjectURL(blob); azCache.set(k, url);
    if (azCache.size > 40) { const [fk, fu] = azCache.entries().next().value; URL.revokeObjectURL(fu); azCache.delete(fk); }
  }
  azState = "ok";
  if (IPAD) return ctxPlay(url);
  const a = audioEl(); stopAudio(); await toSpeaker(); a.src = url;
  if (audioCtx && audioCtx.state === "suspended") { try { await audioCtx.resume(); } catch (e) {} }
  return new Promise((res, rej) => {
    dlog(`재생 시도 · 세션 ${navigator.audioSession ? navigator.audioSession.type : "없음"} · 볼륨 ${a.volume} · 증폭 ${J.gain ? J.gain.gain.value + "배" : "없음"} · 오디오 ${audioCtx ? audioCtx.state : "-"}`);
    a.onplaying = () => { dlog("재생 시작"); setState("speaking"); };
    a.onended = () => { dlog("재생 끝 " + (a.duration || 0).toFixed(1) + "초"); if (J.state === "speaking") setState("idle"); res(); };
    a.onerror = () => { dlog("재생 오류 " + (a.error && a.error.code)); rej(new Error("재생 실패")); };
    a.play().catch(e => { dlog("play 거부 " + (e && e.name)); if (e && e.name === "NotAllowedError") { tapToHear(url); res(); } else rej(new Error(`재생 실패 (${e && e.name || "?"})`)); });
  });
}
// 소리 내 읽기 전 다듬기: 이름·약어를 한 글자씩 읽지 않게 (ECHO·E.C.H.O. → 에코, 예전 J.A.R.V.I.S.도 에코로)
function speechText(t){
  return String(t || "")
    .replace(/J\.?\s*A\.?\s*R\.?\s*V\.?\s*I\.?\s*S\.?|자비스/gi, "에코").replace(/\bE\.?\s*C\.?\s*H\.?\s*O\b\.?/gi, "에코")
    .replace(/Life\s*Hub/gi, "라이프 허브").replace(/Home\s*&\s*Living/gi, "홈 앤 리빙").replace(/Play\s*&\s*Hobby/gi, "플레이 앤 하비")
    .replace(/Career\s*&\s*Study/gi, "커리어 앤 스터디").replace(/Home\s*Bar/gi, "홈바").replace(/\bMoney\b/g, "머니")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s{2,}/g, " ").trim();
}
let azWarned = false;
function speak(text){
  text = speechText(text);
  return new Promise(async res => {
    if (J.muted || !text) { setState("idle"); res(); return; }
    if (TTS) TTS.cancel();
    if (azVoice && azState !== "off" && H() && H().S.user) {
      try { await azureSpeak(text); res(); return; }
      catch (e) {
        dlog("Azure 실패 → 브라우저 목소리: " + e.message);
        if (e.code === 501) { azState = "off"; paintVoices(); }
        else if (!azWarned) { azWarned = true; H().toast(`${e.message} · 브라우저 목소리로 읽어요`); }
        if (J.state === "speaking") setState("idle");
      }
    }
    browserSpeak(text, res);
  });
}
// ---------- 날씨 (Open-Meteo: 무료·키 없음) ----------
// 위치: 말한 지역 → 저장된 내 위치 → 브라우저 위치(처음 한 번 허용) → 서울. 좌표는 소수 둘째 자리(약 1km)로만 저장해요.
const SEOUL = { lat: 37.57, lon: 126.98, name: "서울" };
const WMO = c => c === 0 ? "맑음" : c <= 2 ? "구름 조금" : c === 3 ? "흐림" : c <= 48 ? "안개" : c <= 57 ? "이슬비" : c <= 67 ? "비" : c <= 77 ? "눈" : c <= 82 ? "소나기" : c <= 86 ? "눈보라" : "뇌우";
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); }; // 은/는
const degK = t => { const n = Math.round(t); return n < 0 ? `영하 ${-n}도` : `${n}도`; };
const dustGrade = (pm10, pm25) => { const g10 = pm10 == null ? 0 : pm10 <= 30 ? 1 : pm10 <= 80 ? 2 : pm10 <= 150 ? 3 : 4, g25 = pm25 == null ? 0 : pm25 <= 15 ? 1 : pm25 <= 35 ? 2 : pm25 <= 75 ? 3 : 4; return ["", "좋음", "보통", "나쁨", "매우 나쁨"][Math.max(g10, g25)] || ""; };
function myCoords(){
  const saved = store.get("geo", null); if (saved) return Promise.resolve(saved);
  if (!navigator.geolocation) return Promise.resolve(SEOUL);
  return new Promise(res => navigator.geolocation.getCurrentPosition(
    p => { const g = { lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), name: "계신 곳" }; store.set("geo", g); res(g); },
    () => res(SEOUL), { timeout: 6000, maximumAge: 3600e3 }));
}
// 주요 지역 좌표 (Open-Meteo 한글 검색은 같은 이름의 작은 마을을 먼저 주는 경우가 많아서 직접 둠)
const PLACES = {
  서울: [37.57, 126.98], 부산: [35.18, 129.08], 대구: [35.87, 128.6], 인천: [37.46, 126.71], 광주: [35.16, 126.85], 대전: [36.35, 127.38], 울산: [35.54, 129.31], 세종: [36.48, 127.29],
  수원: [37.26, 127.03], 성남: [37.42, 127.13], 분당: [37.38, 127.12], 판교: [37.39, 127.11], 용인: [37.24, 127.18], 고양: [37.66, 126.83], 일산: [37.68, 126.77], 부천: [37.5, 126.78], 안양: [37.39, 126.92], 의정부: [37.74, 127.03], 남양주: [37.64, 127.22], 화성: [37.2, 126.83], 평택: [36.99, 127.11], 파주: [37.76, 126.78], 김포: [37.62, 126.72], 하남: [37.54, 127.21],
  춘천: [37.88, 127.73], 강릉: [37.75, 128.88], 속초: [38.21, 128.59], 원주: [37.34, 127.92], 청주: [36.64, 127.49], 천안: [36.81, 127.15], 전주: [35.82, 127.15], 여수: [34.76, 127.66], 목포: [34.81, 126.39], 순천: [34.95, 127.49],
  포항: [36.02, 129.34], 경주: [35.86, 129.22], 안동: [36.57, 128.73], 구미: [36.12, 128.34], 창원: [35.23, 128.68], 김해: [35.23, 128.89], 진주: [35.18, 128.11], 통영: [34.85, 128.43], 거제: [34.88, 128.62],
  제주: [33.5, 126.53], 서귀포: [33.25, 126.56],
  강남: [37.5, 127.03], 서초: [37.48, 127.03], 송파: [37.51, 127.11], 잠실: [37.51, 127.1], 홍대: [37.56, 126.92], 마포: [37.56, 126.91], 신촌: [37.56, 126.94], 여의도: [37.52, 126.92], 종로: [37.57, 126.98], 명동: [37.56, 126.99], 성수: [37.54, 127.06], 건대: [37.54, 127.07], 이태원: [37.53, 126.99], 용산: [37.53, 126.97], 노원: [37.65, 127.06], 강서: [37.55, 126.85], 구로: [37.5, 126.89], 해운대: [35.16, 129.16], 서면: [35.16, 129.06],
};
async function placeCoords(place){
  if (!place) return myCoords();
  const key = place.replace(/\s+/g, "").replace(/(특별시|광역시|특별자치시|특별자치도|시|구|동|역)$/, "");
  const hit = Object.keys(PLACES).find(k => key === k || key.startsWith(k));
  if (hit) return { lat: PLACES[hit][0], lon: PLACES[hit][1], name: place.replace(/\s+/g, "") };
  // 목록에 없으면 검색: 국내 결과 중 인구가 많은 곳을 우선
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=10&language=ko&format=json`).then(x => x.json()).catch(() => null);
  const list = (r && r.results) || [];
  const g = list.filter(x => /^PPL/.test(x.feature_code || "")).sort((a, b) => (b.population || 0) - (a.population || 0))[0] || list[0];
  return g ? { lat: g.latitude, lon: g.longitude, name: place } : null;
}
async function fetchWeather(g){
  const q = `latitude=${g.lat}&longitude=${g.lon}&timezone=Asia%2FSeoul`;
  const [w, a] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m&hourly=precipitation_probability,weather_code,temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3`).then(x => x.json()),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10,pm2_5`).then(x => x.json()).catch(() => null),
  ]);
  return { g, w, a };
}
// 대화 맥락용 짧은 요약 (30분 캐시) — "오늘 뭐 먹지?" 같은 추천에 날씨를 반영해요
let wxCache = null;
async function weatherBrief(){
  if (wxCache && Date.now() - wxCache.at < 30 * 60e3) return wxCache.text;
  const g = store.get("geo", null); if (!g) return "";
  try { const { w, a } = await fetchWeather(g); const c = w.current, d = w.daily;
    wxCache = { at: Date.now(), text: `${WMO(c.weather_code)}, ${Math.round(c.temperature_2m)}℃(체감 ${Math.round(c.apparent_temperature)}℃), 오늘 최고 ${Math.round(d.temperature_2m_max[0])}℃ 최저 ${Math.round(d.temperature_2m_min[0])}℃, 강수확률 ${d.precipitation_probability_max[0]}%, 미세먼지 ${dustGrade(a?.current?.pm10, a?.current?.pm2_5) || "모름"}` };
    return wxCache.text; } catch (e) { return ""; }
}
async function weatherSay(p){
  const C = H(), g = await placeCoords(String(p.place || "").trim());
  if (!g) return { say: `${p.place} 지역을 찾지 못했습니다. 도시 이름으로 다시 말씀해 주세요.` };
  const { w, a } = await fetchWeather(g), c = w.current, d = w.daily, where = g.name;
  let idx = 0; const when = String(p.when || "now");
  if (when === "tomorrow") idx = 1; else if (/^\d{4}-\d{2}-\d{2}$/.test(when)) idx = Math.max(0, Math.min(2, C.diffDays(when, C.today())));
  const hi = d.temperature_2m_max[idx], lo = d.temperature_2m_min[idx], rain = d.precipitation_probability_max[idx];
  let say;
  if (idx === 0) {
    const dust = dustGrade(a?.current?.pm10, a?.current?.pm2_5);
    say = `지금 ${josa(where, "은", "는")} ${WMO(c.weather_code)}, ${degK(c.temperature_2m)}이고 체감 온도는 ${degK(c.apparent_temperature)}입니다. 오늘 최고 ${degK(hi)}, 최저 ${degK(lo)}${dust ? `, 미세먼지는 ${dust}` : ""}입니다.`;
    // 남은 시간 중 비 올 확률이 50% 이상인 첫 시각
    const nowH = new Date().getHours(), todayStr = C.today();
    const k = w.hourly.time.findIndex((t, i) => t.startsWith(todayStr) && +t.slice(11, 13) >= nowH && w.hourly.precipitation_probability[i] >= 50);
    if (k >= 0) { const h = +w.hourly.time[k].slice(11, 13); say += ` ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시쯤부터 ${w.hourly.weather_code[k] >= 71 && w.hourly.weather_code[k] <= 86 ? "눈" : "비"} 소식이 있으니 우산을 챙기세요.`; }
    else if (rain >= 50) say += ` 비 올 확률이 ${rain}퍼센트라 우산을 챙기시는 게 좋겠습니다.`;
    else say += c.apparent_temperature <= 0 ? " 많이 추우니 따뜻하게 입으세요." : c.apparent_temperature <= 8 ? " 쌀쌀하니 겉옷을 챙기세요." : c.apparent_temperature >= 30 ? " 더우니 물을 자주 드세요." : "";
    if (dust === "나쁨" || dust === "매우 나쁨") say += " 미세먼지가 나쁘니 마스크를 챙기세요.";
  } else {
    say = `${idx === 1 ? "내일" : "모레"}${where === "계신 곳" ? "은" : " " + josa(where, "은", "는")} ${WMO(d.weather_code[idx])}, 최고 ${degK(hi)}, 최저 ${degK(lo)}이고 비 올 확률은 ${rain}퍼센트입니다.${rain >= 50 ? " 우산을 챙기세요." : ""}`;
  }
  wxCache = null;
  return { say, acts: (g === SEOUL && !p.place) ? `<button class="btn sm ghost" data-jv="geo">📍 내 위치로 날씨 받기</button>` : "" };
}

// ---------- 단축어 (아이폰·아이패드·맥 '단축어' 앱 실행) ----------
// 단축어 앱에 같은 이름으로 만들어 두면, 에코가 shortcuts://run-shortcut 으로 실행해요. 기기마다 따로 저장해요.
const SC_PRESETS = [{ name: "집 음악 켜기", desc: "집 홈팟 스피커에서 음악 틀기" }, { name: "집 음악 끄기", desc: "집 홈팟 스피커 음악 끄기·정지" }];
const shortcuts = () => store.get("shortcuts", SC_PRESETS);
const scUrl = (name, input) => `shortcuts://run-shortcut?name=${encodeURIComponent(name)}${input ? `&input=text&text=${encodeURIComponent(input)}` : ""}`;
const scBtn = (name, input = "") => `<button class="btn sm" data-jvsc="${esc(name)}" data-jvin="${esc(input)}">⚡ ${esc(name)} 실행</button>`;
function runShortcut(name, input){ dlog("단축어 실행 " + name); location.href = scUrl(name, input); }
function scManager(){
  const list = shortcuts();
  return `<div class="jv-sc">${list.map((x, i) => `<div class="jv-sc-row"><div><b>${esc(x.name)}</b><small>${esc(x.desc || "")}</small></div><button class="btn sm ghost" data-jvsc="${esc(x.name)}" data-jvin="" title="지금 실행해 보기">▶</button><button class="btn sm ghost" data-jv="sc-del" data-i="${i}" title="목록에서 빼기">✕</button></div>`).join("") || `<p class="note">연결된 단축어가 없어요.</p>`}
  <div class="jv-sc-add"><input id="jv-sc-name" placeholder="단축어 이름 (단축어 앱과 똑같이)" autocomplete="off"><input id="jv-sc-desc" placeholder="언제 쓰나요? 예: 거실 조명 끄기" autocomplete="off"><button class="btn sm" data-jv="sc-add">＋ 추가</button></div></div>`;
}
function openScManager(){
  clearInterval(J.typing); stopListen(); J.viaWake = false; clearTimeout(J.autoClose);
  $j("#jv-user").textContent = "단축어 설정";
  $j("#jv-ai").textContent = "단축어 앱에 아래와 똑같은 이름으로 단축어를 만들어 두면, '에코야, 집 스피커 음악 틀어 줘'처럼 말해서 실행할 수 있어요. ▶로 바로 시험해 보세요.";
  $j("#jv-acts").innerHTML = scManager(); setState("idle");
}

// ---------- 명령 처리 ----------
function context(){
  const C = H(), S = C.S, st = S.ext.settings || {}, now = new Date();
  const cats = (st.cats || []).filter(c => c.name).map(c => ({ id: c.id, name: c.name }));
  const ings = (S.ext.ings || []).map(x => ({ n: x.name, d: x.expires_on ? C.diffDays(x.expires_on, C.today()) : null })).filter(x => x.d === null || x.d >= 0).sort((a, b) => (a.d ?? 999) - (b.d ?? 999)).slice(0, 40).map(x => x.d === null ? x.n : `${x.n}(D-${x.d})`);
  let cocktails = [];
  if (window.HB && (S.ext.bar || (S.ext.ings || []).length)) cocktails = window.HB.RECIPES.filter(r => window.HB.check(r, C.barStock()).ok).slice(0, 30).map(r => `${r.name}: ${r.ings.filter(g => g.ml).map(g => `${window.HB.kindLabel(g.k)} ${g.ml}ml`).join(", ")} [${r.tags.join("/")}]`);
  return {
    now: `${C.today()} (${C.DOW[now.getDay()]}요일) ${C.pad(now.getHours())}:${C.pad(now.getMinutes())}`,
    routines: C.todayLog().routines.map(r => ({ id: r.id, name: r.name, done: !!r.done })),
    shortcuts: shortcuts().map(x => `${x.name}: ${x.desc || ""}`),
    cats: cats.length ? cats : MONEY_DEFAULT_CATS, cards: (st.cards || []).map(c => c.name).filter(Boolean),
    ingredients: ings, cocktails,
  };
}
async function handle(text){
  const C = H();
  if (/^(소리|음성|목소리)\s*(진단|테스트)/.test(text.trim())) { // 소리 진단
    clearInterval(J.typing); stopListen(); $j("#jv-user").textContent = text; $j("#jv-acts").innerHTML = "";
    const info = [`기기 ${IOS ? "iOS/iPadOS" : "기타"} · 앱모드 ${matchMedia("(display-mode: standalone)").matches ? "홈화면" : "브라우저"}`, `세션 ${navigator.audioSession ? navigator.audioSession.type : "지원 안 함"} · ${IPAD ? "아이패드 웹오디오 " + (audioCtx ? audioCtx.state : "준비 전") : "권한 " + (unlocked ? "풀림" : "아직")} · 음소거버튼 ${J.muted ? "켜짐" : "꺼짐"}`, `목소리 ${azVoice ? "Azure " + azVoice : voice ? voice.name : "없음"} · Azure ${azState}`];
    $j("#jv-ai").textContent = [...info, "— 최근 기록 —", ...DLOG].join("\n"); $j("#jv-ai").style.whiteSpace = "pre-line";
    await speak("소리 테스트입니다. 이 말이 들리시나요?");
    $j("#jv-ai").textContent = [...info, "— 최근 기록 —", ...DLOG].join("\n");
    return;
  }
  $j("#jv-ai").style.whiteSpace = "";
  if (/^단축어\s*(설정|관리|연결|목록)/.test(text.trim())) { openScManager(); return; }
  stopListen(); J.lastText = text; $j("#jv-user").textContent = text; $j("#jv-acts").innerHTML = ""; J.undo = null;
  if (!C || !C.S.user) { setState("error"); typeOut($j("#jv-ai"), "먼저 로그인해 주세요."); return; }
  setState("thinking"); typeOut($j("#jv-ai"), "분석 중입니다…", 30);
  let r;
  const ctx = context(); ctx.weather = await Promise.race([weatherBrief(), new Promise(r => setTimeout(() => r(""), 1500))]);
  ctx.history = recentTurns();
  try { r = (await C.ai({ mode: "jarvis", text, context: ctx })).result; }
  catch (e) { setState("error"); typeOut($j("#jv-ai"), e.message); speak(e.message); return; }
  let out;
  try { out = await run(r.intent, r.params || {}, r.reply || ""); }
  catch (e) { out = { say: `실행하지 못했습니다. ${e.message}` }; }
  typeOut($j("#jv-ai"), out.say);
  $j("#jv-acts").innerHTML = out.acts || "";
  remember(text, r.intent, r.params, out.say);
  await speak(out.say);
  if (out.after) out.after();
  armAutoClose();
}
// 대화 기억: 직전 6턴을 15분 동안 기억해서 "그럼 그 전 경기는?", "내일은?" 같은 이어지는 질문을 알아들어요
J.turns = [];
function remember(user, intent, params, say){
  J.turns.push({ at: Date.now(), user, intent, params, answer: String(say || "").slice(0, 220) });
  J.turns = J.turns.slice(-6);
}
function recentTurns(){
  const t = Date.now() - 15 * 60e3; J.turns = J.turns.filter(x => x.at > t);
  return J.turns.map(({ user, intent, params, answer }) => ({ user, intent, params, answer }));
}
// ---- 아침 브리핑 ----
async function briefingSay(){
  const C = H(), S = C.S, parts = [], h = new Date().getHours();
  parts.push(h < 12 ? "좋은 아침입니다." : h < 18 ? "오늘 하루 브리핑입니다." : "오늘 저녁 브리핑입니다.");
  try { const g = store.get("geo", null) || SEOUL, { w, a } = await fetchWeather(g), c = w.current, d = w.daily;
    const dust = dustGrade(a?.current?.pm10, a?.current?.pm2_5);
    let ws = `날씨는 ${WMO(c.weather_code)}, 지금 ${degK(c.temperature_2m)}이고 오늘 최고 ${degK(d.temperature_2m_max[0])}, 최저 ${degK(d.temperature_2m_min[0])}입니다.`;
    if (d.precipitation_probability_max[0] >= 50) ws += ` 비 올 확률이 ${d.precipitation_probability_max[0]}퍼센트라 우산을 챙기세요.`;
    if (dust === "나쁨" || dust === "매우 나쁨") ws += ` 미세먼지가 ${dust}입니다.`;
    parts.push(ws);
  } catch (e) {}
  const items = C.itemsIn(C.today(), C.today(), { ev: true, work: true, fixed: true, career: true });
  parts.push(items.length ? `오늘 일정은 ${items.length}건, ${items.slice(0, 3).map(e => `${e.time ? spokenTime(e.time) + " " : ""}${e.title.replace(/^[^\w가-힣]+/u, "")}`).join(", ")}${items.length > 3 ? " 등" : ""}입니다.` : "오늘은 등록된 일정이 없습니다.");
  const m = C.moneySummary(); if (m) parts.push(m.left < 0 ? `이번 달 생활비는 ${C.won(-m.left)} 초과했습니다.` : `오늘 쓸 수 있는 생활비는 ${C.won(m.perDay)}입니다.`);
  const lv = C.livingSummary();
  if (lv) { const soon = lv.urgent.filter(x => x.d >= 0); if (soon.length) parts.push(`${soon.slice(0, 3).map(x => x.name).join(", ")}${soon.length > 3 ? " 등" : ""}의 유통기한이 임박했습니다.`); }
  const left = C.todayLog().routines.filter(r => !r.done); if (left.length) parts.push(`남은 루틴은 ${left.map(r => r.name).join(", ")}입니다.`);
  const todos = S.notes.filter(n => n.kind === "todo" && !n.done); if (todos.length) parts.push(`할 일이 ${todos.length}개 있습니다. ${todos.slice(0, 2).map(n => n.body.split("\n")[0].slice(0, 30)).join(", ")}${todos.length > 2 ? " 등" : ""}입니다.`);
  return parts.join(" ");
}
// ---- 취침 모드: 남은 루틴 → 내일 첫 일정·근무 → 내일 아침 날씨·옷차림 → 최적 온·습도 → 오늘 밤 환경 기록 ----
const outfit = t => t <= 0 ? "패딩이나 두꺼운 외투" : t <= 5 ? "두꺼운 코트와 목도리" : t <= 10 ? "코트나 니트" : t <= 16 ? "가벼운 겉옷" : t <= 22 ? "긴팔 정도" : "반팔";
async function bedtimeSay(){
  const C = H(), parts = ["오늘 하루 수고 많으셨습니다."], tom = C.addDays(C.today(), 1);
  const l = C.todayLog(), left = l.routines.filter(r => !r.done);
  parts.push(left.length ? `아직 ${josa(left.map(r => r.name).join(", "), "이", "가")} 남았습니다.` : `오늘 루틴은 모두 끝냈습니다. ${C.streak()}일 연속입니다.`);
  const items = C.itemsIn(tom, tom, { ev: true, work: true, fixed: true, career: true });
  const work = items.find(e => e.tag === "t-work"), first = items.find(e => e.tag !== "t-work" && e.time) || items.find(e => e.tag !== "t-work");
  if (work) parts.push(`내일은 ${work.title}가 ${work.time ? spokenTime(work.time) : ""}${work.end ? `부터 ${spokenTime(work.end)}까지` : ""} 있습니다.`.replace(" 가 ", "이 "));
  if (first) parts.push(`${work ? "그리고 " : "내일 "}첫 일정은 ${first.time ? spokenTime(first.time) + " " : ""}${first.title.replace(/^[^\w가-힣]+/u, "")}입니다.`);
  if (!items.length) parts.push("내일은 등록된 일정이 없습니다.");
  try {
    const g = store.get("geo", null) || SEOUL, { w } = await fetchWeather(g), d = w.daily;
    const k = w.hourly.time.findIndex(t => t === `${tom}T08:00`), mt = k >= 0 ? w.hourly.temperature_2m?.[k] : null;
    const morning = mt ?? d.temperature_2m_min[1];
    parts.push(`내일 아침은 ${WMO(k >= 0 ? w.hourly.weather_code[k] : d.weather_code[1])}, 아침 기온 ${degK(morning)}, 낮 최고 ${degK(d.temperature_2m_max[1])}입니다. ${outfit(morning)}을 챙기세요.${d.precipitation_probability_max[1] >= 50 ? ` 비 올 확률이 ${d.precipitation_probability_max[1]}퍼센트라 우산도 챙기세요.` : ""}`.replace(/([가-힣])을 챙기세요/, (m0, c) => (c.charCodeAt(0) - 0xAC00) % 28 ? m0 : `${c}를 챙기세요`));
  } catch (e) {}
  const st = C.sleepStats();
  parts.push(st.temp && st.hum ? `그동안 컨디션이 가장 좋았던 방 온도는 ${st.temp.k}도, 습도는 ${st.hum.k}에서 ${+st.hum.k + 9}퍼센트였습니다. 맞춰 두고 주무세요.` : "아직 수면 기록이 적어서 일반적으로 좋은 방 온도 20에서 22도, 습도 40에서 60퍼센트를 권해 드립니다.");
  parts.push("아래에 오늘 밤 방 환경을 기록해 두면 내일 아침 컨디션과 함께 분석합니다.");
  return parts.join(" ");
}
function bedtimeForm(){
  const C = H(), st = C.sleepStats(), nl = C.logFor(C.addDays(C.today(), 1)), today = C.todayLog();
  const t = nl.room_temp ?? today.room_temp ?? (st.temp ? +st.temp.k : 22), hm = nl.humidity ?? today.humidity ?? (st.hum ? +st.hum.k + 5 : 50);
  J.bed = { room_temp: t, humidity: hm, alcohol: !!nl.alcohol, caffeine: !!nl.caffeine };
  const sl = (k, label, v, mn, mx, step, unit) => `<div class="slider"><div class="row"><span class="label">${label}</span><output id="jb-${k}-o">${Number(v).toFixed(unit === "°C" ? 1 : 0)}${unit}</output></div><input type="range" data-jvbed="${k}" min="${mn}" max="${mx}" step="${step}" value="${v}" style="--fill:${((v - mn) / (mx - mn) * 100).toFixed(1)}%"></div>`;
  return `<div class="jv-bed"><div class="hud">TONIGHT · 내일 아침 기록에 저장</div>${sl("room_temp", "방 온도", t, 15, 32, 0.5, "°C")}${sl("humidity", "습도", hm, 20, 90, 5, "%")}
    <div class="tog"><button data-jvbedtog="alcohol" aria-pressed="${J.bed.alcohol}">🍺 오늘 음주</button><button data-jvbedtog="caffeine" aria-pressed="${J.bed.caffeine}">☕ 오후 카페인</button></div>
    <button class="btn primary" data-jv="bedsave">🌙 기록하고 잘게요</button></div>`;
}
function saveBedtime(){
  const C = H(), day = C.addDays(C.today(), 1), l = C.logFor(day);
  Object.assign(l, J.bed); C.saveLog(day); C.render();
  const msg = "내일 아침 기록에 저장했습니다. 편안한 밤 되세요.";
  $j("#jv-acts").innerHTML = ""; typeOut($j("#jv-ai"), msg); speak(msg).then(() => { J.viaWake = J.bedWake; armAutoClose(4000); });
}
// 하루 첫 호출(명령 없이 열었을 때)에는 자동으로 브리핑부터
const shouldBrief = () => store.get("autoBrief", true) && store.get("briefDay", "") !== H()?.today() && H()?.S.user;
async function runBriefing(user = "오늘의 브리핑"){
  const C = H(); store.set("briefDay", C.today());
  $j("#jv-user").textContent = user; $j("#jv-acts").innerHTML = ""; setState("thinking"); typeOut($j("#jv-ai"), "브리핑을 준비하고 있습니다…", 30);
  const say = await briefingSay();
  typeOut($j("#jv-ai"), say); $j("#jv-acts").innerHTML = `<button class="btn sm ghost" data-jvopen="calendar">캘린더</button><button class="btn sm ghost" data-jvopen="notes">할 일</button>`;
  remember(user, "briefing", {}, say);
  await speak(say);
}
// '에코'로 불러서 열린 창은 답한 뒤 조용하면 저절로 닫히고 다시 호출어를 기다려요 (시리처럼)
function armAutoClose(ms = 7000){
  clearTimeout(J.autoClose);
  if (!J.viaWake || !J.open) return;
  J.autoClose = setTimeout(() => { if (J.open && J.viaWake && J.state === "idle" && !($j("#jv-text").value || "").trim()) closeJarvis(); }, ms);
}
const spokenTime = t => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${m ? ` ${m}분` : ""}`; };
const spokenDay = d => { const C = H(), x = C.D(d), n = C.diffDays(d, C.today()); return n === 0 ? "오늘" : n === 1 ? "내일" : n === 2 ? "모레" : n === -1 ? "어제" : `${x.getMonth() + 1}월 ${x.getDate()}일 ${C.DOW[x.getDay()]}요일`; };
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
const okTime = t => /^\d{2}:\d{2}$/.test(t || "") ? t : null;

async function run(intent, p, reply){
  const C = H(), S = C.S, sb = C.sb;
  switch (intent) {
    case "money_today": {
      const m = C.moneySummary();
      if (!m) return { say: "Money 가계부의 월급과 예산 정보가 아직 없습니다. Money 앱에서 먼저 설정해 주세요." };
      let say = `오늘 쓸 수 있는 생활비는 ${C.won(m.perDay)}입니다. 이번 달 남은 생활비는 ${C.won(Math.max(0, m.left))}, 남은 기간은 ${m.daysLeft}일입니다.`;
      if (m.left < 0) say = `이번 달 생활비 예산을 ${C.won(-m.left)} 초과했습니다. 남은 ${m.daysLeft}일은 지출을 줄이시는 게 좋겠습니다.`;
      if (m.soon.length) say += ` 7일 안에 ${m.soon.slice(0, 3).map(f => f.name).join(", ")} 등 고정비 ${C.won(m.soonSum)}이 나갈 예정입니다.`;
      return { say };
    }
    case "money_add": {
      const amt = Math.round(Number(String(p.amount ?? "").replace(/[^\d.]/g, "")) || 0);
      if (amt <= 0) return { say: "금액을 알아듣지 못했습니다. 금액을 포함해서 다시 말씀해 주세요." };
      const cats = context().cats, cat = cats.some(c => c.id === p.cat) ? p.cat : (cats.some(c => c.id === "etc") ? "etc" : cats[0].id);
      const d = okDate(p.date) && p.date <= C.today() ? p.date : C.today();
      const row = { id: C.uid(), d, type: "out", cat, amt, memo: String(p.memo || "지출").slice(0, 60), method: String(p.method || "").slice(0, 30), fixed_id: null, sample: false, deleted: false };
      const r = await sb.from("transactions").insert(row).select("d,type,cat,amt,fixed_id,deleted,id").single();
      if (r.error) throw new Error(r.error.message);
      if (d.slice(0, 7) === C.today().slice(0, 7)) { S.ext.tx = [...(S.ext.tx || []), r.data]; C.cache(); C.render(); }
      J.undo = async () => { await sb.from("transactions").update({ deleted: true }).eq("id", row.id); S.ext.tx = (S.ext.tx || []).filter(x => x.id !== row.id); C.cache(); C.render(); };
      const catName = (cats.find(c => c.id === cat) || {}).name || cat;
      const m = C.moneySummary();
      return { say: `${row.memo} ${C.won(amt)}${row.method ? `, ${row.method}` : ""} 지출을 ${catName}로 기록했습니다.${m ? ` 오늘 쓸 수 있는 생활비는 이제 ${C.won(m.perDay)}입니다.` : ""}`, acts: undoBtn() + openBtn("money", "Money 열기") };
    }
    case "routine_done": {
      const l = C.todayLog(), ids = (Array.isArray(p.ids) ? p.ids : [p.ids]).map(String), done = p.done !== false;
      const hit = l.routines.filter(r => ids.includes(String(r.id)));
      if (!hit.length) return { say: `해당 루틴을 찾지 못했습니다. 오늘 루틴은 ${l.routines.map(r => r.name).join(", ")}입니다.` };
      const prev = hit.map(r => r.done); hit.forEach(r => r.done = done); C.saveLog(); C.render();
      J.undo = async () => { hit.forEach((r, i) => r.done = prev[i]); C.saveLog(); C.render(); };
      const k = l.routines.filter(r => r.done).length, all = k === l.routines.length;
      return { say: `${hit.map(r => r.name).join(", ")}${done ? " 완료로" : " 미완료로"} 기록했습니다. 오늘 루틴 ${l.routines.length}개 중 ${k}개 완료${all ? `, 모두 끝냈습니다. ${C.streak()}일 연속입니다` : ""}.`, acts: undoBtn() };
    }
    case "condition_log": {
      const l = C.todayLog(), prev = { ...l }, said = [];
      const num = (v, mn, mx) => { const n = Number(v); return isFinite(n) ? Math.min(mx, Math.max(mn, n)) : null; };
      if (p.condition != null && num(p.condition, 0, 100) != null) { l.condition = Math.round(num(p.condition, 0, 100)); said.push(`컨디션 ${l.condition}점`); }
      if (p.sleep_hours != null && num(p.sleep_hours, 0, 24) != null) { l.sleep_hours = num(p.sleep_hours, 0, 24); said.push(`수면 ${l.sleep_hours}시간`); }
      if (p.room_temp != null && num(p.room_temp, -10, 50) != null) { l.room_temp = num(p.room_temp, -10, 50); said.push(`방 온도 ${l.room_temp}도`); }
      if (p.humidity != null && num(p.humidity, 0, 100) != null) { l.humidity = Math.round(num(p.humidity, 0, 100)); said.push(`습도 ${l.humidity}퍼센트`); }
      if (typeof p.alcohol === "boolean") { l.alcohol = p.alcohol; said.push(p.alcohol ? "전날 음주" : "음주 없음"); }
      if (typeof p.caffeine === "boolean") { l.caffeine = p.caffeine; said.push(p.caffeine ? "오후 카페인" : "카페인 없음"); }
      if (!said.length) return { say: "기록할 값을 알아듣지 못했습니다. 예를 들어 컨디션 85점, 7시간 잤어처럼 말씀해 주세요." };
      C.saveLog(); C.render();
      J.undo = async () => { Object.assign(l, { condition: prev.condition, sleep_hours: prev.sleep_hours, room_temp: prev.room_temp, humidity: prev.humidity, alcohol: prev.alcohol, caffeine: prev.caffeine }); C.saveLog(); C.render(); };
      return { say: `${said.join(", ")}으로 오늘 기록을 업데이트했습니다.`, acts: undoBtn() };
    }
    case "schedule_query": {
      const from = okDate(p.date) ? p.date : C.today(), days = Math.min(31, Math.max(1, Number(p.days) || 1)), to = C.addDays(from, days - 1);
      const items = C.itemsIn(from, to, { ev: true, work: true, fixed: true, career: true });
      const when = days === 1 ? spokenDay(from) : `${spokenDay(from)}부터 ${days}일 동안`;
      if (!items.length) return { say: `${when} 등록된 일정이 없습니다.`, acts: openBtn("calendar", "캘린더 보기") };
      const list = items.slice(0, 6).map(e => `${days > 1 ? spokenDay(e.day) + " " : ""}${e.time ? spokenTime(e.time) + " " : ""}${e.title.replace(/^[^\w가-힣]+/u, "")}`);
      return { say: `${when} 일정은 ${items.length}건입니다. ${list.join(", ")}${items.length > 6 ? ` 외 ${items.length - 6}건` : ""}입니다.`, acts: openBtn("calendar", "캘린더 보기"), after: () => { S.sel = S.cur = from; } };
    }
    case "event_add": {
      const title = String(p.title || "").trim().slice(0, 80); if (!title) return { say: "일정 제목을 알아듣지 못했습니다. 다시 말씀해 주세요." };
      const row = { title, day: okDate(p.day) ? p.day : C.today(), start_time: okTime(p.start_time), end_time: okTime(p.end_time), place: String(p.place || "").slice(0, 80), category: ["개인", "커플", "면접", "기타"].includes(p.category) ? p.category : "개인", memo: "", source: "ai" };
      const r = await sb.from("hub_events").insert(row).select().single();
      if (r.error) throw new Error(r.error.message);
      S.events.push(r.data); C.cache(); C.render();
      J.undo = async () => { await sb.from("hub_events").delete().eq("id", r.data.id); S.events = S.events.filter(x => x.id !== r.data.id); C.cache(); C.render(); };
      return { say: `${spokenDay(row.day)}${row.start_time ? " " + spokenTime(row.start_time) : ""}${row.place ? `, ${row.place}` : ""}에 ${title} 일정을 추가했습니다.`, acts: undoBtn() + openBtn("calendar", "캘린더 보기"), after: () => { S.sel = S.cur = row.day; } };
    }
    case "fridge_recipe":
      if (!(S.ext.ings || []).length) return { say: "냉장고에 등록된 재료가 없습니다. Home & Living에서 재료를 먼저 등록해 주세요.", acts: openBtn("living", "냉장고 열기") };
      return { say: reply || "추천할 메뉴를 찾지 못했습니다.", acts: openBtn("living", "냉장고 열기") };
    case "bar_recommend":
      if (!S.ext.bar) return { say: "홈바 재고 정보가 없습니다. Home Bar에서 재고를 먼저 등록해 주세요.", acts: openBtn("bar", "홈바 열기") };
      return { say: reply || "지금 재고로 만들 수 있는 칵테일이 없습니다.", acts: openBtn("bar", "홈바 열기") };
    case "shortcut": {
      const list = shortcuts(), want = String(p.name || "").trim();
      const sc = list.find(x => x.name === want) || list.find(x => want && (x.name.includes(want) || want.includes(x.name)));
      if (!sc) return { say: list.length ? `맞는 단축어를 찾지 못했습니다. 지금 연결된 단축어는 ${list.map(x => x.name).join(", ")}입니다.` : "연결된 단축어가 없습니다. 단축어 설정에서 먼저 추가해 주세요.", acts: `<button class="btn sm ghost" data-jv="sc">⚡ 단축어 설정</button>` };
      const input = String(p.input || "").trim();
      return { say: reply || `${sc.name} 단축어를 실행하겠습니다.`, acts: scBtn(sc.name, input), after: () => setTimeout(() => runShortcut(sc.name, input), 150) };
    }
    case "open_app": {
      const app = String(p.app || "");
      if (APP_URL[app]) return { say: `${APP_NAME[app]} 열겠습니다.`, after: () => setTimeout(() => { location.href = APP_URL[app]; }, 200) };
      const v = { calendar: "cal", notes: "notes", dashboard: "dash" }[app];
      if (v) return { say: `${APP_NAME[app]} 열겠습니다.`, after: () => { closeJarvis(); C.setView(v); } };
      return { say: "어떤 앱을 열지 알아듣지 못했습니다. 가계부, 홈바, 커리어, 냉장고, 취미 중에서 말씀해 주세요." };
    }
    case "weather":
      try { return await weatherSay(p); } catch (e) { return { say: "날씨 정보를 가져오지 못했습니다. 잠시 후 다시 물어봐 주세요." }; }
    case "news": case "sports": case "web_search": case "fx": case "stock": {
      const kind = intent === "web_search" ? "search" : intent;
      try {
        const j = await C.ai({ mode: "live", kind, question: J.lastText || "", query: p.query || J.lastText || "", base: p.base, quote: p.quote, amount: p.amount, symbol: p.symbol, name: p.name, team_en: p.team_en, league: p.league, want: p.want });
        const acts = (j.sources || []).filter(x => /^https?:\/\//.test(x.link || "")).slice(0, 3).map(x => `<a class="btn sm ghost" href="${esc(x.link)}" target="_blank" rel="noopener">🔗 ${esc((x.source || x.title || "출처").slice(0, 18))}</a>`).join("");
        return { say: j.say || "정보를 찾지 못했습니다.", acts };
      } catch (e) { return { say: "실시간 정보를 가져오지 못했습니다. 잠시 후 다시 물어봐 주세요." }; }
    }
    case "note_add": {
      const kind = p.kind === "memo" ? "memo" : "todo";
      const items = (Array.isArray(p.items) ? p.items : [p.items || p.body]).map(x => String(x || "").trim()).filter(Boolean).slice(0, 10);
      if (!items.length) return { say: "무엇을 적을지 알아듣지 못했습니다. 다시 말씀해 주세요." };
      const r = await sb.from("hub_notes").insert(items.map(body => ({ kind, body: body.slice(0, 2000) }))).select();
      if (r.error) throw new Error(r.error.message);
      S.notes.unshift(...r.data); C.cache(); C.render();
      const ids = r.data.map(x => x.id);
      J.undo = async () => { await sb.from("hub_notes").delete().in("id", ids); S.notes = S.notes.filter(n => !ids.includes(n.id)); C.cache(); C.render(); };
      const open = S.notes.filter(n => n.kind === "todo" && !n.done).length;
      return { say: kind === "todo" ? `할 일에 ${items.join(", ")}을 추가했습니다. 남은 할 일은 ${open}개입니다.`.replace(/([가-힣])을 추가/, (m0, c) => (c.charCodeAt(0) - 0xAC00) % 28 ? m0 : `${c}를 추가`) : `메모했습니다. ${items[0].slice(0, 40)}${items.length > 1 ? ` 외 ${items.length - 1}개` : ""}.`, acts: undoBtn() + openBtn("notes", "인박스 보기") };
    }
    case "todo_query": {
      if (p.kind === "memo") { const ms = S.notes.filter(n => n.kind === "memo").slice(0, 3); return { say: ms.length ? `최근 메모는 ${ms.map(n => n.body.split("\n")[0].slice(0, 40)).join(", ")}입니다.` : "저장된 메모가 없습니다.", acts: openBtn("notes", "인박스 보기") }; }
      const ts = S.notes.filter(n => n.kind === "todo" && !n.done);
      return { say: ts.length ? `남은 할 일은 ${ts.length}개입니다. ${ts.slice(0, 5).map(n => n.body.split("\n")[0].slice(0, 30)).join(", ")}${ts.length > 5 ? " 등" : ""}입니다.` : "남은 할 일이 없습니다.", acts: openBtn("notes", "인박스 보기") };
    }
    case "bedtime": J.bedWake = J.viaWake; J.viaWake = false; return { say: await bedtimeSay(), acts: bedtimeForm() }; // 기록 창이 떠 있는 동안 자동으로 닫히지 않게
    case "briefing": store.set("briefDay", C.today()); return { say: await briefingSay(), acts: openBtn("calendar", "캘린더") + openBtn("notes", "할 일") };
    default: return { say: reply || "죄송합니다, 다시 말씀해 주세요." };
  }
}
const undoBtn = () => `<button class="btn sm ghost" data-jv="undo">↶ 실행 취소</button>`;
const openBtn = (app, label) => `<button class="btn sm" data-jvopen="${app}">${label}</button>`;

// ---------- 이벤트 ----------
document.addEventListener("click", async e => {
  if (e.target.closest("#jarvis")) clearTimeout(J.autoClose);
  const b = e.target.closest("[data-jv],[data-jvhint],[data-jvopen],[data-jvsc],#jv-core,#jv-mute");
  if (!b) { if (J.open && e.target.id === "jarvis" && !J.mini) closeJarvis(); return; }
  if (b.id === "jv-core") { if (J.state === "listening") stopListen(), setState("idle"); else listen(); return; }
  if (b.id === "jv-mute") { J.muted = !J.muted; store.set("muted", J.muted); paintMute(); if (J.muted) { if (TTS) TTS.cancel(); stopAudio(); } return; }
  if (b.dataset.jvhint) { handle(b.dataset.jvhint); return; }
  if (b.dataset.jvsc) { runShortcut(b.dataset.jvsc, b.dataset.jvin || ""); return; }
  if (b.dataset.jvopen) { const a = b.dataset.jvopen; if (APP_URL[a]) location.href = APP_URL[a]; else { closeJarvis(); H().setView({ calendar: "cal", notes: "notes" }[a] || "dash"); } return; }
  switch (b.dataset.jv) {
    case "close": closeJarvis(); break;
    case "dash": closeJarvis(); break;
    case "mic": listen(); break;
    case "sc": openScManager(); break;
    case "sc-del": { const l = shortcuts(); l.splice(+b.dataset.i, 1); store.set("shortcuts", l); $j("#jv-acts").innerHTML = scManager(); break; }
    case "sc-add": {
      const name = $j("#jv-sc-name").value.trim(), desc = $j("#jv-sc-desc").value.trim();
      if (!name) { $j("#jv-sc-name").focus(); break; }
      const l = shortcuts().filter(x => x.name !== name); l.push({ name, desc }); store.set("shortcuts", l); $j("#jv-acts").innerHTML = scManager(); H()?.toast(`'${name}' 단축어를 연결했어요`); break;
    }
    case "hear": { b.remove(); if (IPAD) { unlockCtx(); if (J.pendingAudio) ctxPlay(J.pendingAudio); break; } const a = audioEl(); sess("playback"); if (J.pendingAudio) { a.src = J.pendingAudio; a.onplaying = () => setState("speaking"); a.onended = () => { if (J.state === "speaking") setState("idle"); }; a.play().catch(() => {}); } break; }
    case "bedsave": saveBedtime(); break;
    case "geo": store.set("geo", null); wxCache = null; { const g = await myCoords(); b.remove(); if (g === SEOUL) typeOut($j("#jv-ai"), "위치 권한이 없어 서울 기준으로 알려드립니다. 브라우저 설정에서 위치를 허용해 주세요."); else handle("오늘 날씨 알려줘"); } break;
    case "undo": if (J.undo) { const u = J.undo; J.undo = null; await u(); b.remove(); typeOut($j("#jv-ai"), "방금 실행한 작업을 취소했습니다."); speak("취소했습니다."); } break;
  }
});
document.addEventListener("input", e => { const k = e.target.dataset && e.target.dataset.jvbed; if (!k || !J.bed) return; const v = Number(e.target.value); J.bed[k] = v; const [mn, mx] = k === "room_temp" ? [15, 32] : [20, 90]; e.target.style.setProperty("--fill", ((v - mn) / (mx - mn) * 100).toFixed(1) + "%"); const o = $j(`#jb-${k}-o`); if (o) o.textContent = k === "room_temp" ? v.toFixed(1) + "°C" : v + "%"; });
document.addEventListener("click", e => { const b = e.target.closest("[data-jvbedtog]"); if (!b || !J.bed) return; const k = b.dataset.jvbedtog; J.bed[k] = !J.bed[k]; b.setAttribute("aria-pressed", String(J.bed[k])); });
document.addEventListener("change", e => { if (e.target.id === "jv-brief") store.set("autoBrief", e.target.checked); });
document.addEventListener("pointerdown", e => { if (e.target.id === "jv-voice") pickVoice(); });
document.addEventListener("change", e => {
  if (e.target.id !== "jv-voice") return;
  const val = e.target.value; store.set("voice", val);
  if (val.startsWith("az:")) { azVoice = val.slice(3); azState = azState === "off" ? "off" : azState; }
  else { azVoice = null; deep = val.startsWith("deep:"); voice = koVoices.find(v => v.name === (deep ? val.slice(5) : val)) || voice; }
  if (J.muted) { J.muted = false; store.set("muted", false); paintMute(); }
  speak("안녕하세요. 이 목소리로 안내하겠습니다.");
});
document.addEventListener("keydown", e => {
  const k = (e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K");
  const opt = e.altKey && (e.code === "Space" || e.key === " " || e.key === " ");
  if (k || opt) { e.preventDefault(); if (J.open) { if (J.state === "listening") stopListen(), setState("idle"); else listen(); } else if (!(H() && H().isModalOpen())) openJarvis(); return; }
  if (!J.open) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeJarvis(); return; }
  if (e.key === "Enter" && (e.target.id === "jv-sc-name" || e.target.id === "jv-sc-desc") && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); $j("[data-jv=sc-add]")?.click(); return; }
  if (e.key === "Enter" && e.target.id === "jv-text" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); const t = e.target.value.trim(); if (t) { e.target.value = ""; handle(t); } }
}, true);

// ?echo=1 (또는 ?jarvis=1) → 로그인되면 미니 HUD를 띄우고 바로 듣기 시작
function fromUrl(){
  const q = new URLSearchParams(location.search); if (!q.has("echo") && !q.has("jarvis")) return;
  const go = () => { const C = H(); if (C && C.S.user && !J.open) openJarvis({ mini: true }); };
  window.addEventListener("hub:login", go); setTimeout(go, 400);
}
// ---------- 호출어 '에코' 상시 대기 (켜 두면 화면이 열려 있는 동안 계속 들어요) ----------
// Chrome은 듣는 동안 음성을 Google 서버로, Safari는 Apple 서버로 보내 글자로 바꿔요. 그래서 기본은 꺼짐이고, 탭이 안 보이면 멈춰요.
const WAKE_RE = /(에코|애코|에꼬|애꼬|echo)/i;
const W = { on: store.get("wake", false), rec: null, alive: false, heard: false, backoff: 400, err: "", fails: 0, needTap: false };
function wakePill(){
  let el = $j("#wake-pill");
  if (!el) { el = document.createElement("button"); el.id = "wake-pill"; el.className = "wake-pill"; document.body.appendChild(el); }
  const C = H(), show = C && C.S.user && !J.mini && !!SR;
  el.hidden = !show;
  const st = !W.on ? "off" : W.err ? "err" : W.heard ? "heard" : W.alive ? "on" : "wait";
  el.dataset.st = st;
  el.innerHTML = `<i></i><span>${{ off: "🎙 '에코' 호출 꺼짐 · 눌러서 켜기", on: "'에코'라고 불러 보세요 · 눌러서 끄기", heard: "듣고 있어요…", wait: "호출 대기 준비 중…", err: W.err }[st]}</span>`;
  el.title = W.on ? "누르면 호출어 듣기를 꺼요" : "누르면 '에코'라고 불러서 깨울 수 있어요 (마이크 사용)";
  el.setAttribute("aria-pressed", String(W.on));
}
function canWake(){ const C = H(); return W.on && !W.needTap && SR && C && C.S.user && !J.open && document.visibilityState === "visible"; }
function startWake(){
  if (!canWake() || W.rec) { wakePill(); return; }
  sess("auto"); const rec = new SR(); W.rec = rec; W.heard = false;
  rec.lang = "ko-KR"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
  rec.onstart = () => { W.alive = true; W.err = ""; W.backoff = 400; W.fails = 0; wakePill(); };
  // 아이패드·아이폰은 손으로 누르지 않으면 듣기를 시작하지 않는 경우가 많아요 → 3초 안에 시작 안 되면 '눌러서 시작'으로
  setTimeout(() => { if (W.rec === rec && !W.alive) { W.rec = null; rec.onend = null; try { rec.abort(); } catch (e) {} needTap(); } }, 3000);
  rec.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i], t = r[0].transcript || "", m = t.match(WAKE_RE);
      if (!m) continue;
      if (!W.heard) { W.heard = true; wakePill(); }
      if (!r.isFinal) continue;
      // "에코야 오늘 일정 알려줘" → 호출어 뒤의 명령만 꺼내요
      const cmd = t.slice(m.index + m[0].length).replace(/^[\s,.!?~]*(야|아|씨|님)?[\s,.!?~]*/, "").trim();
      wakeUp(cmd); return;
    }
  };
  rec.onerror = e => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") { W.err = "마이크 허용 필요 · 눌러서 다시"; W.on = false; store.set("wake", false); }
    else if (e.error === "network") W.backoff = Math.min(10000, W.backoff * 2);
  };
  rec.onend = () => { const was = W.alive; W.rec = null; W.alive = false; W.heard = false;
    if (!was && ++W.fails >= 2) { needTap(); return; } // 시작도 못 하고 끝나길 반복하면 눌러서 다시
    wakePill(); if (canWake()) setTimeout(startWake, W.backoff); };
  try { rec.start(); } catch (e) { W.rec = null; needTap(); }
}
function needTap(){ W.needTap = true; W.alive = false; W.fails = 0; W.err = "눌러서 호출 대기 시작"; wakePill(); }
function stopWake(){ if (W.rec) { const r = W.rec; W.rec = null; r.onend = null; try { r.abort(); } catch (e) {} } W.alive = false; W.heard = false; wakePill(); }
function resumeWake(){ if (W.on) W.needTap = false, setTimeout(startWake, IOS ? 0 : 500); else wakePill(); }
function chime(){
  try { const AC = window.AudioContext || window.webkitAudioContext, ac = audioCtx || new AC(); if (!audioCtx) audioCtx = ac; ac.resume?.();
    [[880, 0], [1320, .09]].forEach(([f, t]) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.type = "sine"; g.gain.setValueAtTime(0, ac.currentTime + t); g.gain.linearRampToValueAtTime(.12, ac.currentTime + t + .02); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + .16); o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .18); });
  } catch (e) {}
}
function wakeUp(cmd){
  stopWake(); chime();
  if (cmd && cmd.length > 1) { openJarvis({ wake: true, listen: false, brief: false }); handle(cmd); }
  else if (shouldBrief()) openJarvis({ wake: true });
  else { openJarvis({ wake: true, listen: false }); typeOut($j("#jv-ai"), "네, 말씀하세요."); setTimeout(listen, 250); }
}
function toggleWake(){
  W.on = !W.on; W.err = ""; store.set("wake", W.on);
  if (W.on) { startWake(); H()?.toast("'에코'라고 부르면 대답해요. 이 화면이 열려 있는 동안 듣고 있어요."); } else stopWake();
  wakePill();
}
document.addEventListener("click", e => {
  if (!e.target.closest("#wake-pill")) return;
  if (W.on && (W.needTap || !W.alive)) { W.needTap = false; W.err = ""; W.fails = 0; stopWake(); startWake(); return; } // 누른 순간에 바로 시작(아이패드)
  toggleWake();
});
// 호출 대기를 켜 두면 앱을 열거나 돌아올 때 자동으로 다시 들어요. 끄고 싶을 땐 아래 알약을 눌러요(기기마다 기억).
const autoWake = () => resumeWake();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") autoWake(); else stopWake(); });
window.addEventListener("hub:login", () => { wakePill(); autoWake(); });
setTimeout(() => { wakePill(); autoWake(); }, 600);

window.Echo = window.Jarvis = { open: openJarvis, close: closeJarvis, toggleWake };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fromUrl); else fromUrl();
})();
