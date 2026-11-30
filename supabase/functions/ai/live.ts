// 에코 실시간 정보: 뉴스·검색·경기 결과·환율·주가
// 뉴스/검색: 네이버 검색 API(비밀값 NAVER_CLIENT_ID / NAVER_CLIENT_SECRET) → 없으면 Google 뉴스 RSS(무료, 키 없음)
// 환율: open.er-api.com (무료, 키 없음) · 주가: Yahoo Finance 시세(무료, 비공식)
export type Item = { title: string; desc: string; date: string; source: string; link: string };
const UA = { "User-Agent": "Mozilla/5.0 (compatible; LifeHubEcho/1.0)" };
const unhtml = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const kdate = (d: string) => { const t = Date.parse(d); if (!t) return ""; const x = new Date(t + 9 * 3600e3); return `${x.getUTCMonth() + 1}/${x.getUTCDate()} ${String(x.getUTCHours()).padStart(2, "0")}:${String(x.getUTCMinutes()).padStart(2, "0")}`; };
async function timed(url: string, init: RequestInit = {}, ms = 7000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); } finally { clearTimeout(t); }
}

async function naver(kind: "news" | "webkr" | "blog", query: string, id: string, secret: string): Promise<Item[]> {
  const sort = kind === "news" ? "&sort=date" : "";
  const r = await timed(`https://openapi.naver.com/v1/search/${kind}.json?query=${encodeURIComponent(query)}&display=8${sort}`, { headers: { "X-Naver-Client-Id": id, "X-Naver-Client-Secret": secret } });
  if (!r.ok) throw new Error(`naver ${r.status}`);
  const j = await r.json();
  return (j.items || []).map((x: Record<string, string>) => ({ title: unhtml(x.title || ""), desc: unhtml(x.description || ""), date: kdate(x.pubDate || x.postdate || ""), source: kind === "news" ? (x.originallink ? new URL(x.originallink).hostname.replace(/^www\./, "") : "") : (x.bloggername || ""), link: x.originallink || x.link || "" }));
}
async function googleNews(query: string): Promise<Item[]> {
  const url = query ? `https://news.google.com/rss/search?q=${encodeURIComponent(query + " when:7d")}&hl=ko&gl=KR&ceid=KR:ko` : "https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko";
  const r = await timed(url, { headers: UA });
  if (!r.ok) throw new Error(`gnews ${r.status}`);
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 8).map((m) => {
    const g = (tag: string) => unhtml((m[1].match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)) || [])[1] || "");
    const title = g("title"), source = g("source");
    return { title: source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title, desc: "", date: kdate(g("pubDate")), source, link: g("link") };
  });
}
export async function searchItems(kind: string, query: string): Promise<{ items: Item[]; provider: string }> {
  const id = Deno.env.get("NAVER_CLIENT_ID"), secret = Deno.env.get("NAVER_CLIENT_SECRET");
  if (id && secret) {
    try {
      if (kind === "search") {
        const [w, b] = await Promise.all([naver("webkr", query, id, secret).catch(() => []), naver("blog", query, id, secret).catch(() => [])]);
        const items = [...w.slice(0, 4), ...b.slice(0, 4)];
        if (items.length) return { items, provider: "네이버" };
      } else {
        const items = await naver("news", query || "주요 뉴스", id, secret);
        if (items.length) return { items, provider: "네이버 뉴스" };
      }
    } catch (_) { /* 아래 Google 뉴스로 */ }
  }
  return { items: await googleNews(kind === "news" && /^(주요|오늘|최신)?\s*뉴스$/.test(query) ? "" : query), provider: "Google 뉴스" };
}

const CUR: Record<string, string> = { USD: "달러", JPY: "엔", EUR: "유로", CNY: "위안", GBP: "파운드", KRW: "원", VND: "동", THB: "바트", TWD: "대만 달러", HKD: "홍콩 달러", AUD: "호주 달러", CAD: "캐나다 달러", CHF: "스위스 프랑", SGD: "싱가포르 달러", PHP: "페소" };
const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); };
const num = (n: number, d = 0) => n.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: 0 });
export async function fx(base = "USD", quote = "KRW", amount?: number | null) {
  base = String(base || "USD").toUpperCase().slice(0, 3); quote = String(quote || "KRW").toUpperCase().slice(0, 3);
  const r = await timed(`https://open.er-api.com/v6/latest/${base}`);
  const j = await r.json();
  const rate = j?.rates?.[quote]; if (!rate) throw new Error("환율을 찾지 못했어요");
  const unit = base === "JPY" && quote === "KRW" && !amount ? 100 : 1; // 엔화는 100엔 기준
  const a = Number(amount) || unit, val = a * rate;
  const when = kdate(j.time_last_update_utc);
  return { say: `${josa(num(a) + (CUR[base] || base), "은", "는")} 약 ${num(val, val < 100 ? 2 : 0)}${CUR[quote] || quote}입니다. ${unit === 100 && a === 100 ? "" : `1${CUR[base] || base} 기준 ${num(rate, rate < 100 ? 2 : 1)}${CUR[quote] || quote}, `}${when} 기준 환율입니다.`, sources: [] };
}
export async function stock(symbol: string, name = "") {
  symbol = String(symbol || "").toUpperCase().replace(/[^A-Z0-9.^=-]/g, "").slice(0, 15);
  if (!symbol) throw new Error("종목을 찾지 못했어요");
  const r = await timed(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`, { headers: UA });
  if (!r.ok) throw new Error(`stock ${r.status}`);
  const m = (await r.json())?.chart?.result?.[0]?.meta; if (!m || !m.regularMarketPrice) throw new Error("시세를 찾지 못했어요");
  const p = m.regularMarketPrice, prev = m.chartPreviousClose || m.previousClose, ch = prev ? (p - prev) / prev * 100 : 0;
  const cur = m.currency === "KRW" ? "원" : m.currency === "USD" ? "달러" : ` ${m.currency}`;
  const t = new Date((m.regularMarketTime || 0) * 1000 + 9 * 3600e3), open = Date.now() / 1000 - (m.regularMarketTime || 0) < 20 * 60;
  const label = name || m.longName || m.shortName || symbol;
  return { say: `${label} 주가는 ${open ? "지금" : `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 마감 기준`} ${num(p, m.currency === "KRW" ? 0 : 2)}${cur}이고, 전일보다 ${Math.abs(ch).toFixed(2)}퍼센트 ${ch > 0.005 ? "올랐습니다" : ch < -0.005 ? "내렸습니다" : "변동이 거의 없습니다"}.`, sources: [{ title: `${label} 시세 (Yahoo Finance)`, link: `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}` }] };
}
