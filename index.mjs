// Deal Hunter Cloud — Chrome khula rakhne ki zaroorat nahi.
// Server (GitHub Actions / VPS) par roz 10 baje IST scan, har ghante 2 photo post,
// hafte me ek item sirf ek baar.
import fs from "node:fs";

const BOT_TOKEN = process.env.BOT_TOKEN;
const CHAT_ID = process.env.CHAT_ID;
const CUELINKS_KEY = process.env.CUELINKS_KEY || "";
const EARNKARO_API_KEY = process.env.EARNKARO_API_KEY || "";
const STATE_FILE = new URL("./state.json", import.meta.url);

const DISCOUNT_FACET = "p%5B%5D=facets.discount_range_v1%255B%255D%3D70%2525%2Bor%2Bmore";
const flipkartSearch = (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}&${DISCOUNT_FACET}&sort=price_asc`;
const MYNTRA_70 = "rf=Discount+Range%3A70.0_100.0_70.0+TO+100.0&sort=price_asc";
const AMAZON_70 = "rh=p_n_pct-off-with-tax%3A27060457031&s=price-asc-rank";
export const PRESETS = [
  `https://www.flipkart.com/mens-footwear/pr?sid=osp,cil&${DISCOUNT_FACET}&sort=price_asc`,
  `https://www.myntra.com/men-tshirts?${MYNTRA_70}`,
  `https://www.amazon.in/s?k=shoes&${AMAZON_70}`,
  `https://www.flipkart.com/womens-footwear/pr?sid=osp,iko&${DISCOUNT_FACET}&sort=price_asc`,
  `https://www.myntra.com/women-dresses?${MYNTRA_70}`,
  `https://www.flipkart.com/mens-tshirts/pr?sid=clo,ash,ank,edy&${DISCOUNT_FACET}&sort=price_asc`,
  `https://www.amazon.in/s?k=tshirt&${AMAZON_70}`,
  flipkartSearch("kurti"),
  `https://www.myntra.com/men-casual-shoes?${MYNTRA_70}`,
  flipkartSearch("jeans"),
  flipkartSearch("saree"),
  `https://www.amazon.in/s?k=watch&${AMAZON_70}`,
  flipkartSearch("backpack"),
  `https://www.myntra.com/men-jeans?${MYNTRA_70}`,
  flipkartSearch("sunglasses"),
];

export function dealKeys(deal) {
  const keys = [];
  try {
    const u = new URL(deal.url);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const path = u.pathname.replace(/\/$/, "").toLowerCase();
    keys.push("url:" + host + path);
    const asin = path.match(/\/(?:dp|gp\/product)\/([a-z0-9]{10})/);
    if (asin) keys.push("id:amazon:" + asin[1]);
    const flip = path.match(/\/p\/(itm[a-z0-9]+)/);
    if (flip) keys.push("id:flipkart:" + flip[1]);
    const pid = u.searchParams.get("pid");
    if (pid) keys.push("id:pid:" + pid.toLowerCase());
    const myntra = path.match(/\/(\d{6,})\/buy$/);
    if (myntra) keys.push("id:myntra:" + myntra[1]);
  } catch { if (deal.url) keys.push("url:" + deal.url); }
  const name = `${deal.brand || ""} ${deal.title || ""}`.toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(size|uk|us|eu|pack of|combo|set of|black|white|blue|red|green|grey|gray|pink|yellow|brown|maroon|navy|olive|beige|purple|orange|multicolour|multicolor)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  if (name) keys.push("name:" + name);
  return keys;
}

export function caption(deal, link) {
  const name = deal.brand ? `${deal.brand} ${deal.title}` : deal.title;
  const money = (v) => `₹${Number(v).toLocaleString("en-IN")}`;
  return `🔥 ${deal.discount}% Off: ${name}${deal.salePrice ? ` at ${money(deal.salePrice)}` : ""}` +
    `${deal.mrp && deal.mrp !== deal.salePrice ? `\nMRP: ${money(deal.mrp)}` : ""}\n\n👉 ${link || deal.url}`;
}

// Pehla cloud run sirf history banata hai, post nahi karta: cloud ko extension
// se is hafte ja chuki deals ka pata nahi hota, warna wahi repeat ho jati.
export function seedHistory(state, deals, at = Date.now()) {
  const known = new Set((state.history || []).map((h) => h.key));
  let added = 0;
  for (const deal of deals) for (const key of dealKeys(deal)) {
    if (!known.has(key)) { known.add(key); state.history.push({ key, at }); added++; }
  }
  state.seeded = true;
  return added;
}

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")); }
  catch { return { queue: [], history: [], lastScanDate: "", postedDay: "", postedToday: 0, seeded: false, lastPollDate: "", pollIndex: 0 }; }
}
function saveState(s) { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function istNow() { return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })); }

// EarnKaro (EK Affiliaters Developer API): Flipkart/Myntra deal ko Profit
// Link me badlo. convert_only hai, ye kuch post nahi karta, sirf link deta hai.
export async function earnkaroLink(url, key = EARNKARO_API_KEY, fetchFn = fetch) {
  if (!key) return null;
  try {
    const r = await fetchFn("https://ekaro-api.affiliaters.in/api/converter/public", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ deal: url, convert_option: "convert_only" }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    if (!d?.success || !d?.data) return null;
    const converted = String(d.data).match(/https?:\/\/\S+/)?.[0]?.replace(/[)\].,]+$/, "");
    return converted && converted !== url ? converted : null;
  } catch { return null; }
}

// Cuelinks: Amazon/Myntra link ko affiliate short link me badlo.
// Key na ho, campaign approved na ho, ya API fail ho to null, deal rukegi nahi.
// affiliated=false wala link commission nahi deta, isliye use post nahi karte.
export async function cuelinksLink(url, key = CUELINKS_KEY, fetchFn = fetch) {
  if (!key) return null;
  try {
    const r = await fetchFn("https://developers.cuelinks.com/pub_api/v3/links/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Token ${key}` },
      body: JSON.stringify({ url, shorten: true }),
    });
    if (!r.ok) return null;
    const body = await r.json();
    const d = body?.data || body;
    if (d?.affiliated === false) return null;
    return d?.short_url || d?.tracking_url || null;
  } catch { return null; }
}

// Pehle EarnKaro (Flipkart yahi se hoga, Cuelinks par Flipkart paused hai),
// phir Cuelinks (Amazon), dono fail to normal link. Deal kabhi rukegi nahi.
export async function affiliateLink(url, opts = {}) {
  const fetchFn = opts.fetchFn || fetch;
  return (await earnkaroLink(url, opts.earnkaroKey ?? EARNKARO_API_KEY, fetchFn))
    || (await cuelinksLink(url, opts.cuelinksKey ?? CUELINKS_KEY, fetchFn))
    || url;
}
async function postDeal(deal) {
  const text = caption(deal, await affiliateLink(deal.url));
  if (deal.image) {
    const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT_ID, photo: deal.image, caption: text }),
    });
    if ((await r.json()).ok) return true;
  }
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT_ID, text, disable_web_page_preview: false }),
  });
  const d = await r.json();
  if (!d.ok) throw new Error(d.description || "Telegram reject");
  return true;
}

// Page ke andar chalne wala parser: card se brand, naam, price, MRP, photo.
function pageParser(threshold) {
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const isProduct = (href) => {
    try {
      const u = new URL(href, location.href);
      const p = u.pathname.toLowerCase();
      return /\/p\/itm/.test(p) || /\/dp\//.test(p) || /\/buy$/.test(p) || /\/product\//.test(p);
    } catch { return false; }
  };
  const prices = (card) => {
    const text = clean(card.innerText || "");
    const nums = [...text.matchAll(/(?:₹|Rs\.?)\s*([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, ""))).filter((n) => n > 0);
    if (nums.length < 2) return {};
    return { salePrice: Math.min(...nums), mrp: Math.max(...nums) };
  };
  const found = new Map();
  for (const a of document.querySelectorAll("a[href]")) {
    if (!isProduct(a.href)) continue;
    let card = a;
    for (let i = 0; i < 6 && card.parentElement; i++) {
      card = card.parentElement;
      if (card.querySelector?.("img") && /(?:₹|Rs\.?)/.test(card.innerText || "")) break;
    }
    if (!card.querySelector?.("img")) continue;
    const { salePrice, mrp } = prices(card);
    if (!salePrice || !mrp || mrp <= salePrice) continue;
    const discount = Math.round((1 - salePrice / mrp) * 100);
    if (discount < threshold) continue;
    const lines = clean(card.innerText || "").split(/(?<=[a-z])\s(?=[A-Z])/).map(clean).filter(Boolean);
    const img = card.querySelector("img");
    const title = clean(a.getAttribute("title") || img?.alt || lines[1] || lines[0] || "");
    const brand = clean(lines[0] || "").split(" ").slice(0, 2).join(" ");
    if (!title || title.length < 4) continue;
    const url = a.href.split("#")[0];
    if (!found.has(url)) found.set(url, { brand, title, url, discount, salePrice, mrp, image: img?.currentSrc || img?.src || "" });
  }
  return [...found.values()];
}

async function scan(limit = 80) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    locale: "en-IN",
  });
  const byUrl = new Map();
  for (const url of PRESETS) {
    if (byUrl.size >= limit) break;
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForTimeout(3500);
      for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 1600); await page.waitForTimeout(900); }
      const deals = await page.evaluate(pageParser, 70);
      for (const d of deals) if (!byUrl.has(d.url)) byUrl.set(d.url, d);
      console.log(url.slice(0, 60), "->", deals.length, "total", byUrl.size);
    } catch (e) { console.log("skip", url.slice(0, 60), e.message); }
    await sleep(1500);
  }
  await browser.close();
  return [...byUrl.values()].sort((a, b) => b.discount - a.discount);
}

// Har 3 din me ek poll, taaki inactive audience jawab de aur active ho.
export const POLLS = [
  { question: "Aapko kiski deals sabse zyada chahiye? 🔥", options: ["👟 Shoes", "👕 Kapde / Fashion", "⌚ Watch / Sunglasses", "🎒 Bag / Gadgets"] },
  { question: "Deal kitne rupaye tak ki best lagti hai? 💰", options: ["₹299 ke neeche", "₹300 - ₹499", "₹500 - ₹999", "₹1000+ chalega"] },
  { question: "Kis site ki deals zyada bheju? 🛍️", options: ["Flipkart", "Amazon", "Myntra", "Teeno chalegi"] },
  { question: "Deals kis time par dekhte ho? ⏰", options: ["Subah 10-12", "Dopahar 12-4", "Shaam 4-8", "Raat 8 ke baad"] },
];
export function pollDue(lastPollDate, today) {
  if (!lastPollDate) return true;
  const days = (Date.parse(today) - Date.parse(lastPollDate)) / 86400000;
  return days >= 3;
}
async function sendPoll(state, today) {
  const poll = POLLS[(state.pollIndex || 0) % POLLS.length];
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPoll`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT_ID, question: poll.question, options: poll.options, is_anonymous: true }),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(d.description || "poll fail");
  state.lastPollDate = today;
  state.pollIndex = ((state.pollIndex || 0) + 1) % POLLS.length;
  saveState(state);
  console.log("Poll bhej diya:", poll.question);
}

async function main() {
  if (!BOT_TOKEN || !CHAT_ID) throw new Error("BOT_TOKEN aur CHAT_ID secret set karo");
  const state = loadState();
  const now = istNow();
  const today = now.toDateString();
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  state.history = (state.history || []).filter((h) => h.at > cutoff).slice(-6000);
  if (state.postedDay !== today) { state.postedDay = today; state.postedToday = 0; }

  const firstRun = !state.seeded;

  // Burst: nimi khud Run workflow me 10/20 chune to fresh scan karke utni
  // alag photo post ek saath. History lock pehle, har post ke baad save,
  // taaki repeat na ho aur aadhi fail ho to bhi bheji hui repeat na ho.
  const burst = Math.min(20, Math.max(0, Number(process.env.BURST_COUNT || 0) || 0));
  if (burst > 0 && !firstRun) {
    const deals = await scan(200);
    const known = new Set(state.history.map((h) => h.key));
    for (const d of state.queue) for (const k of dealKeys(d)) known.add(k);
    const fresh = [];
    for (const deal of deals) {
      if (fresh.length >= burst) break;
      const keys = dealKeys(deal);
      if (keys.some((k) => known.has(k))) continue;
      for (const k of keys) { known.add(k); state.history.push({ key: k, at: Date.now() }); }
      fresh.push(deal);
    }
    saveState(state); // lock post se pehle save
    let sent = 0;
    for (const deal of fresh) {
      await postDeal(deal);
      state.postedToday++; sent++;
      saveState(state);
      console.log("Burst posted:", deal.brand, deal.title);
      await sleep(1500);
    }
    console.log(`Burst done: ${sent} deals ek saath bheji, ${deals.length - fresh.length} purani/duplicate skip.`);
    return;
  }

  const needScan = process.env.FORCE_SCAN === "1" || firstRun || (now.getHours() >= 10 && state.lastScanDate !== today);
  if (needScan) {
    const deals = await scan(firstRun ? 200 : 80);
    if (firstRun) {
      if (!deals.length) { console.log("Seed scan me 0 deals mili (site block/captcha ho sakta hai) — seeded nahi kiya, agle run me phir try hoga."); saveState(state); return; }
      const added = seedHistory(state, deals);
      state.queue = []; // purane test ki bachi queue seed ke baad stale/duplicate post na kare
      state.lastScanDate = today;
      saveState(state);
      console.log(`Seed done: ${deals.length} deals history me lock (${added} keys), jaanbujh kar 0 post. Kal 10 baje se sirf nayi deals jayengi.`);
      return;
    }
    const known = new Set(state.history.map((h) => h.key));
    for (const d of state.queue) for (const k of dealKeys(d)) known.add(k);
    let added = 0, dup = 0;
    for (const deal of deals) {
      if (state.queue.length + state.postedToday >= 20) break;
      const keys = dealKeys(deal);
      if (keys.some((k) => known.has(k))) { dup++; continue; }
      for (const k of keys) { known.add(k); state.history.push({ key: k, at: Date.now() }); }
      state.queue.push(deal); added++;
    }
    state.lastScanDate = today;
    console.log(`Scan done: ${deals.length} deals, ${added} nayi queue me, ${dup} duplicate skip`);
  }

  // Queue ke andar ke duplicate saaf, phir 2 post.
  const seen = new Set(); state.queue = state.queue.filter((d) => {
    const ks = dealKeys(d);
    if (ks.some((k) => seen.has(k))) return false;
    ks.forEach((k) => seen.add(k)); return true;
  });
  saveState(state); // scan ki history post se pehle save: post fail ho to bhi repeat na ho
  let sent = 0;
  const hour = now.getHours();
  if (hour < 10 || hour >= 20) { saveState(state); console.log(`Post window (10-20 IST) ke bahar hai, queue me ${state.queue.length} baaki.`); return; }
  if (hour >= 11 && pollDue(state.lastPollDate, today)) {
    try { await sendPoll(state, today); } catch (e) { console.log("Poll nahi gaya:", e.message); }
  }
  while (sent < 2 && state.queue.length && state.postedToday < 20) {
    const deal = state.queue[0];
    await postDeal(deal);
    state.queue.shift(); state.postedToday++; sent++;
    saveState(state); // har post ke turant baad save: dusri post fail ho to pehli repeat na ho
    console.log("Posted:", deal.brand, deal.title);
    await sleep(1500);
  }
  saveState(state);
  console.log(`Done. Posted ${sent}, queue me ${state.queue.length} baaki.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
