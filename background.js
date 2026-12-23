let running = false;
let stopRequested = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One-click preset pages. The Flipkart discount facet below was verified
// live on 2026-12-17: the filtered men's footwear page showed 70%+
// products (PUMA City Sneakers Rs1,214 / MRP Rs4,499 / 73% off, etc.).
const DISCOUNT_FACET = "p%5B%5D=facets.discount_range_v1%255B%255D%3D70%2525%2Bor%2Bmore";
const flipkartSearch = (query) => `https://www.flipkart.com/search?q=${encodeURIComponent(query)}&${DISCOUNT_FACET}&sort=price_asc`;
// Myntra discount-range facet and Amazon pct-off facet, both verified
// from live filtered URLs on 2026-12-17.
const MYNTRA_70 = "rf=Discount+Range%3A70.0_100.0_70.0+TO+100.0&sort=price_asc";
const AMAZON_70 = "rh=p_n_pct-off-with-tax%3A27060457031&s=price-asc-rank";
const PRESETS = [
  { name: "Flipkart Men's Footwear 70%+", url: `https://www.flipkart.com/mens-footwear/pr?sid=osp,cil&${DISCOUNT_FACET}&sort=price_asc` },
  { name: "Myntra Men T-Shirts 70%+", url: `https://www.myntra.com/men-tshirts?${MYNTRA_70}` },
  { name: "Amazon Shoes 70%+", url: `https://www.amazon.in/s?k=shoes&${AMAZON_70}` },
  { name: "Flipkart Women's Footwear 70%+", url: `https://www.flipkart.com/womens-footwear/pr?sid=osp,iko&${DISCOUNT_FACET}&sort=price_asc` },
  { name: "Myntra Women Dresses 70%+", url: `https://www.myntra.com/women-dresses?${MYNTRA_70}` },
  { name: "Flipkart Men's T-Shirts 70%+", url: `https://www.flipkart.com/mens-tshirts/pr?sid=clo,ash,ank,edy&${DISCOUNT_FACET}&sort=price_asc` },
  { name: "Amazon T-Shirts 70%+", url: `https://www.amazon.in/s?k=tshirt&${AMAZON_70}` },
  { name: "Flipkart Kurtis 70%+", url: flipkartSearch("kurti") },
  { name: "Myntra Men Casual Shoes 70%+", url: `https://www.myntra.com/men-casual-shoes?${MYNTRA_70}` },
  { name: "Flipkart Jeans 70%+", url: flipkartSearch("jeans") },
  { name: "Flipkart Sarees 70%+", url: flipkartSearch("saree") },
  { name: "Amazon Watches 70%+", url: `https://www.amazon.in/s?k=watch&${AMAZON_70}` },
  { name: "Flipkart Backpacks 70%+", url: flipkartSearch("backpack") },
  { name: "Myntra Men Jeans 70%+", url: `https://www.myntra.com/men-jeans?${MYNTRA_70}` },
  { name: "Flipkart Sunglasses 70%+", url: flipkartSearch("sunglasses") }
];

async function setStatus(scanStatus) {
  await chrome.storage.local.set({ scanStatus: { ...scanStatus, updatedAt: Date.now() } });
}

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "DEAL_HUNTER_PING" });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    await sleep(300);
  }
}

function waitForTabLoad(tabId, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new Error("Page load hone me bahut time lag gaya.")), timeoutMs);
    function listener(updatedTabId, changeInfo) {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        setTimeout(() => finish(resolve), 600);
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === "complete") setTimeout(() => finish(resolve), 800);
    }).catch((error) => finish(reject, error));
  });
}

async function scanPagesInTab({ tabId, threshold, scrollSteps, maxPages, label, byUrl, totals }) {
  const visited = new Set();
  let pagesScanned = 0;

  for (let page = 1; page <= maxPages; page += 1) {
    if (stopRequested) break;
    const tab = await chrome.tabs.get(tabId);
    const pageUrl = tab.url || "";
    if (visited.has(pageUrl)) break;
    visited.add(pageUrl);

    await setStatus({
      state: "running",
      message: `${label} — Page ${page}/${maxPages} scan ho raha hai… Ab tak ${byUrl.size} deals mili.`
    });

    await ensureContentScript(tabId);
    const response = await chrome.tabs.sendMessage(tabId, {
      type: "DEAL_HUNTER_SCAN_PAGE",
      threshold,
      scrollSteps
    });
    if (!response?.ok) throw new Error(response?.error || `${label} page ${page} scan fail ho gaya.`);

    let added = 0;
    for (const deal of response.deals) {
      if (!byUrl.has(deal.url)) added += 1;
      byUrl.set(deal.url, deal);
    }
    totals.foundThisRun += response.deals.length;
    totals.productLinks += response.stats?.productLinks || 0;
    totals.maxDiscountSeen = Math.max(totals.maxDiscountSeen, response.stats?.maxDiscountSeen || 0);
    pagesScanned = page;
    totals.pagesScanned += 1;

    const deals = [...byUrl.values()].sort((a, b) => b.discount - a.discount);
    await chrome.storage.local.set({ deals, lastDebug: response.debug || null, lastStats: response.stats || null });
    await setStatus({
      state: "running",
      message: `${label} Page ${page} done: ${response.deals.length} deals mili (${added} nayi). Total deals: ${deals.length}.`
    });

    if (page >= maxPages || stopRequested) break;
    if (!response.nextUrl || visited.has(response.nextUrl)) break;
    await sleep(1500);
    if (stopRequested) break;
    await chrome.tabs.update(tabId, { url: response.nextUrl });
    await waitForTabLoad(tabId);
    await sleep(1500);
  }
  return pagesScanned;
}

async function finishRun(totals, byUrl) {
  const deals = [...byUrl.values()].sort((a, b) => b.discount - a.discount);
  await chrome.storage.local.set({ deals });
  await setStatus({
    state: stopRequested ? "stopped" : "done",
    message: stopRequested
      ? `Scan roka gaya. ${totals.pagesScanned} page scan hue, total ${deals.length} deals list me hain.`
      : `Done ✅ ${totals.pagesScanned} page scan hue, ${totals.productLinks} product links mile, sabse zyada discount ${totals.maxDiscountSeen}% tha. Total deals: ${deals.length}.`
  });
}

async function runAuto({ threshold = 70, scrollSteps = 4, maxPagesPerPreset = 2, targetDeals = 30 } = {}) {
  if (running) return;
  running = true;
  stopRequested = false;
  const totals = { foundThisRun: 0, productLinks: 0, maxDiscountSeen: 0, pagesScanned: 0 };
  let bgTabId = null;

  try {
    await chrome.storage.local.set({ deals: [] });
    const byUrl = new Map();
    await setStatus({ state: "running", message: "Deals background me dhundh raha hai… koi page samne nahi khulega, tu apna kaam kar." });

    // Background tab: page samne nahi khulta, scan peeche hota hai
    // aur khatm hote hi tab khud band ho jata hai.
    const tab = await chrome.tabs.create({ url: PRESETS[0].url, active: false });
    bgTabId = tab.id;
    await waitForTabLoad(tab.id);
    await sleep(1500);

    for (let index = 0; index < PRESETS.length; index += 1) {
      if (stopRequested || byUrl.size >= targetDeals) break;
      const preset = PRESETS[index];
      if (index > 0) {
        await setStatus({ state: "running", message: `${preset.name} khul raha hai… Ab tak ${byUrl.size} deals mili.` });
        await chrome.tabs.update(tab.id, { url: preset.url });
        await waitForTabLoad(tab.id);
        await sleep(1500);
      }
      try {
        await scanPagesInTab({
          tabId: tab.id,
          threshold,
          scrollSteps,
          maxPages: maxPagesPerPreset,
          label: preset.name,
          byUrl,
          totals
        });
      } catch (error) {
        await setStatus({ state: "running", message: `${preset.name} me dikkat aayi (${error.message}), agla page try kar raha hai…` });
        await sleep(1000);
      }
    }

    await finishRun(totals, byUrl);
    return byUrl.size;
  } catch (error) {
    await setStatus({ state: "error", message: `❌ ${error.message || error}` });
    return 0;
  } finally {
    if (bgTabId !== null) {
      try { await chrome.tabs.remove(bgTabId); } catch (_e) { /* already closed */ }
    }
    running = false;
  }
}

async function runManual({ tabId, threshold, scrollSteps, maxPages }) {
  if (running) return;
  running = true;
  stopRequested = false;
  const totals = { foundThisRun: 0, productLinks: 0, maxDiscountSeen: 0, pagesScanned: 0 };
  try {
    const saved = await chrome.storage.local.get(["deals"]);
    const byUrl = new Map((Array.isArray(saved.deals) ? saved.deals : []).map((deal) => [deal.url, deal]));
    await scanPagesInTab({ tabId, threshold, scrollSteps, maxPages, label: "Current page", byUrl, totals });
    await finishRun(totals, byUrl);
  } catch (error) {
    await setStatus({ state: "error", message: `❌ ${error.message || error}` });
  } finally {
    running = false;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "DEAL_HUNTER_START_AUTO") {
    runAuto(message);
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "DEAL_HUNTER_START_SCAN") {
    runManual(message);
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "DEAL_HUNTER_CHECK_DAILY") {
    scheduleDaily();
    checkDailyCatchUp();
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "DEAL_HUNTER_TEST_NOTIFICATION") {
    chrome.notifications.create({
      type: "basic",
      iconUrl: chrome.runtime.getURL("icon.png"),
      title: "🔥 Deal Hunter test",
      message: "Notification kaam kar raha hai ✅ Roz 10:00 baje deals ka notification aise hi aayega."
    }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "DEAL_HUNTER_SET_DAILY") {
    scheduleDaily();
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "DEAL_HUNTER_STOP_SCAN") {
    stopRequested = true;
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "DEAL_HUNTER_QUEUE_TELEGRAM") {
    // Manual "Send to Telegram" bhi wahi hourly queue use karega —
    // ek saath 20 post flood nahi honge, sirf 2 abhi, baaki har ghante 2.
    queueDealsForPosting(Array.isArray(message.deals) ? message.deals : [])
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
    return true;
  }
  return false;
});


// ---- Roz auto deals (daily alarm) ----
const DAILY_ALARM = "deal-hunter-daily";

function nextDailyTime(timeText) {
  const [hours, minutes] = String(timeText || "10:00").split(":").map(Number);
  const next = new Date();
  next.setHours(Number.isFinite(hours) ? hours : 10, Number.isFinite(minutes) ? minutes : 0, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  return next.getTime();
}

async function scheduleDaily() {
  const saved = await chrome.storage.local.get(["dailyEnabled", "dailyTime"]);
  const enabled = saved.dailyEnabled !== false;
  await chrome.alarms.clear(DAILY_ALARM);
  if (!enabled) return;
  await chrome.alarms.create(DAILY_ALARM, {
    when: nextDailyTime(saved.dailyTime || "10:00"),
    periodInMinutes: 24 * 60
  });
}

function dealCaption(deal, link) {
  const name = deal.brand ? `${deal.brand} ${deal.title}` : deal.title;
  const money = (v) => `₹${Number(v).toLocaleString("en-IN")}`;
  const price = deal.salePrice ? ` at ${money(deal.salePrice)}` : "";
  const mrp = deal.mrp && deal.mrp !== deal.salePrice ? `\nMRP: ${money(deal.mrp)}` : "";
  return `🔥 ${deal.discount}% Off: ${name}${price}${mrp}\n\n👉 ${link || deal.url}`;
}

async function affiliateLink(url) {
  const { cuelinksKey } = await chrome.storage.local.get(["cuelinksKey"]);
  if (!cuelinksKey) return url;
  try {
    const response = await fetch("https://api.cuelinks.com/links/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${cuelinksKey}` },
      body: JSON.stringify({ url })
    });
    const data = await response.json();
    return data?.short_url || data?.shortUrl || data?.link || url;
  } catch { return url; }
}

async function postOneDeal(botToken, chatId, deal) {
  const link = await affiliateLink(deal.url);
  const caption = dealCaption(deal, link);
  if (deal.image) {
    const r = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, photo: deal.image, caption })
    });
    const data = await r.json();
    if (data.ok) return true;
  }
  const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: caption, disable_web_page_preview: false })
  });
  const data = await r.json();
  if (!data.ok) throw new Error(data.description || "Telegram ne message reject kiya.");
  return true;
}


function dealKeys(deal) {
  const keys = [];
  try {
    const u = new URL(deal.url);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const path = u.pathname.replace(/\/$/, "").toLowerCase();
    keys.push("url:" + host + path);
    // Product ID alag se: slug/tracking badal jaye tab bhi wahi item pakda jaye.
    const asin = path.match(/\/(?:dp|gp\/product)\/([a-z0-9]{10})/);
    if (asin) keys.push("id:amazon:" + asin[1]);
    const flip = path.match(/\/p\/(itm[a-z0-9]+)/);
    if (flip) keys.push("id:flipkart:" + flip[1]);
    const pid = u.searchParams.get("pid");
    if (pid) keys.push("id:pid:" + pid.toLowerCase());
    const myntra = path.match(/\/(\d{6,})\/buy$/);
    if (myntra) keys.push("id:myntra:" + myntra[1]);
  } catch { if (deal.url) keys.push("url:" + deal.url); }
  // Naam wali pehchan me price NAHI hai: price badalne par bhi wahi item
  // duplicate hi rahega. Size/colour jaise shabd bhi hata diye.
  const name = `${deal.brand || ""} ${deal.title || ""}`.toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(size|uk|us|eu|pack of|combo|set of|black|white|blue|red|green|grey|gray|pink|yellow|brown|maroon|navy|olive|beige|purple|orange|multicolour|multicolor)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  if (name) keys.push("name:" + name);
  return keys;
}
// nimi ka rule: ek link/item hafte me sirf ek baar.
const HISTORY_DAYS = 7;
function freshHistory(history) {
  const cutoff = Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000;
  return (Array.isArray(history) ? history : []).filter((h) => h && h.key && h.at > cutoff).slice(-6000);
}
function historyKeySet(saved) {
  const set = new Set(freshHistory(saved.postedHistory).map((h) => h.key));
  for (const url of (Array.isArray(saved.postedUrls) ? saved.postedUrls : [])) {
    for (const key of dealKeys({ url })) set.add(key);
  }
  return set;
}

const POST_ALARM = "deal-hunter-post-queue";
const POSTS_PER_HOUR = 2;
const MAX_DAILY_POSTS = 20;

async function sendQueuedPosts() {
  const saved = await chrome.storage.local.get(["botToken", "chatId", "postQueue", "postedUrls", "postedHistory", "postedDay", "postedToday"]);
  let queue = Array.isArray(saved.postQueue) ? saved.postQueue : [];
  if (!saved.botToken || !saved.chatId || !queue.length) return 0;
  // Queue ke andar ke duplicate aur history me pehle se gayi deals
  // post hone se pehle hi hata do.
  {
    const known = historyKeySet(saved);
    const seenInQueue = new Set();
    const cleaned = [];
    for (const deal of queue) {
      const keys = dealKeys(deal);
      if (keys.some((k) => seenInQueue.has(k))) continue;
      for (const k of keys) seenInQueue.add(k);
      cleaned.push(deal);
    }
    queue = cleaned;
    await chrome.storage.local.set({ postQueue: queue });
    if (!queue.length) return 0;
  }
  const postedUrls = Array.isArray(saved.postedUrls) ? saved.postedUrls : [];
  const postedHistory = freshHistory(saved.postedHistory);
  const batch = queue.slice(0, POSTS_PER_HOUR);
  let sent = 0;
  for (const deal of batch) {
    try {
      await postOneDeal(saved.botToken, saved.chatId, deal);
      sent += 1;
      // Post ho chuki deal dobara channel par nahi jayegi.
      if (deal.url && !postedUrls.includes(deal.url)) postedUrls.push(deal.url);
      for (const key of dealKeys(deal)) postedHistory.push({ key, at: Date.now() });
    }
    catch (error) { await setStatus({ state: "error", message: `Telegram post fail: ${error.message}` }); break; }
    await sleep(1200);
  }
  const rest = queue.slice(sent);
  const today = new Date().toDateString();
  const postedToday = (saved.postedDay === today ? Number(saved.postedToday) || 0 : 0) + sent;
  await chrome.storage.local.set({ postQueue: rest, postedUrls: postedUrls.slice(-2000), postedHistory: freshHistory(postedHistory), postedDay: today, postedToday });
  if (rest.length) await chrome.alarms.create(POST_ALARM, { delayInMinutes: 60 });
  return sent;
}

async function queueDealsForPosting(deals) {
  const saved = await chrome.storage.local.get(["botToken", "chatId", "postQueue", "postedUrls", "postedHistory", "postedDay", "postedToday"]);
  const { botToken, chatId } = saved;
  if (!botToken || !chatId || !deals.length) return { sent: 0, queued: 0, skipped: 0, configured: Boolean(botToken && chatId) };
  const existing = Array.isArray(saved.postQueue) ? saved.postQueue : [];
  const alreadyKnown = new Set(freshHistory(saved.postedHistory).map((h) => h.key));
  for (const url of (Array.isArray(saved.postedUrls) ? saved.postedUrls : [])) {
    for (const key of dealKeys({ url })) alreadyKnown.add(key);
  }
  for (const deal of existing) for (const key of dealKeys(deal)) alreadyKnown.add(key);
  const fresh = [];
  let duplicates = 0;
  for (const deal of deals) {
    const keys = dealKeys(deal);
    if (!deal.url || keys.some((key) => alreadyKnown.has(key))) { duplicates += 1; continue; }
    for (const key of keys) alreadyKnown.add(key);
    fresh.push(deal);
  }
  const postedToday = saved.postedDay === new Date().toDateString() ? Number(saved.postedToday) || 0 : 0;
  const room = Math.max(0, MAX_DAILY_POSTS - existing.length - postedToday);
  const toQueue = fresh.slice(0, room);
  // Queue me daalte hi history me lock kar do, taaki kal ka scan
  // inhe dobara na laaye chahe post baad me ho.
  const history = freshHistory(saved.postedHistory);
  for (const deal of toQueue) for (const key of dealKeys(deal)) history.push({ key, at: Date.now() });
  await chrome.storage.local.set({ postQueue: [...existing, ...toQueue], postedHistory: freshHistory(history) });
  // Queue pehle se chal rahi ho aur hourly alarm laga ho to abhi extra
  // post mat bhejo — warna button dobara dabane par flood ho jayega.
  const pendingAlarm = existing.length ? await chrome.alarms.get(POST_ALARM) : null;
  const sent = pendingAlarm ? 0 : await sendQueuedPosts();
  const { postQueue } = await chrome.storage.local.get(["postQueue"]);
  return {
    sent,
    queued: Array.isArray(postQueue) ? postQueue.length : 0,
    skipped: deals.length - toQueue.length, duplicates,
    configured: true
  };
}

async function runDailyDeals() {
  const count = await runAuto({ threshold: 70, scrollSteps: 4, maxPagesPerPreset: 2, targetDeals: 80 });
  await chrome.storage.local.set({ lastDailyDate: new Date().toDateString(), lastDailyAt: Date.now(), lastDailyCount: count });
  try { await chrome.action.setBadgeText({ text: count > 0 ? String(count) : "" }); } catch (_e) {}
  let telegramNote = "";
  try {
    const saved = await chrome.storage.local.get(["deals"]);
    const result = await queueDealsForPosting(Array.isArray(saved.deals) ? saved.deals : []);
    if (result.duplicates > 0) telegramNote += ` ${result.duplicates} purani/duplicate deals skip ho gayi.`;
    if (result.sent > 0) telegramNote += ` Telegram par ${result.sent} photo deals post ho gayi, ${result.queued} queue me hain (har ghante ${POSTS_PER_HOUR} post hongi) ✅`;
  } catch (error) {
    telegramNote = ` Telegram par bhejna fail: ${error.message}`;
  }
  try {
    await chrome.notifications.create({
      type: "basic",
      iconUrl: chrome.runtime.getURL("icon.png"),
      title: "🔥 Deal Hunter — roz ki deals taiyaar",
      message: count > 0
        ? `${count} deals (70%+ discount) mil gayi.${telegramNote || " Extension kholo aur Copy / WhatsApp / Telegram se bhejo."}`
        : "Aaj scan me 70%+ deals nahi mili. Extension kholkar status dekho."
    });
  } catch (_error) { /* notification optional */ }
}

async function checkDailyCatchUp() {
  // Alarm miss ho gaya ho (Chrome band / notification block) to
  // popup khulte hi aaj ki deals background me aa jayengi.
  if (running) return;
  const saved = await chrome.storage.local.get(["dailyEnabled", "dailyTime", "lastDailyDate"]);
  if (saved.dailyEnabled === false) return;
  const [hours, minutes] = String(saved.dailyTime || "10:00").split(":").map(Number);
  const due = new Date();
  due.setHours(Number.isFinite(hours) ? hours : 10, Number.isFinite(minutes) ? minutes : 0, 0, 0);
  if (Date.now() >= due.getTime() && saved.lastDailyDate !== new Date().toDateString()) {
    runDailyDeals();
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === DAILY_ALARM) runDailyDeals();
  if (alarm.name === POST_ALARM) sendQueuedPosts();
});

// v2.1: v1.7 tak Telegram par gayi deals ki koi history save nahi hoti thi,
// isliye v2.0 ka pehla scan unhi deals ko dobara bhej sakta tha. Update ke
// turant baad, agla scan purani list mitaye usse pehle, last scan ki deals
// ko ek baar history me daal do — phir wo 30 din tak dobara nahi jayengi.
async function seedHistoryFromLastScanOnce() {
  const saved = await chrome.storage.local.get(["historySeededV21", "deals", "postedHistory", "botToken", "chatId", "lastDailyAt"]);
  if (saved.historySeededV21) return;
  const deals = Array.isArray(saved.deals) ? saved.deals : [];
  const history = freshHistory(saved.postedHistory);
  if (saved.botToken && saved.chatId && deals.length) {
    const known = new Set(history.map((h) => h.key));
    const at = Number(saved.lastDailyAt) || Date.now();
    for (const deal of deals) {
      for (const key of dealKeys(deal)) {
        if (!known.has(key)) { history.push({ key, at }); known.add(key); }
      }
    }
  }
  await chrome.storage.local.set({ postedHistory: freshHistory(history), historySeededV21: true });
}
seedHistoryFromLastScanOnce().catch(() => {});

// v2.2: aaj ke scan ki deals (queue wali chhod kar) history me daal do,
// taaki kal se wo repeat na hon.
async function seedHistoryV22Once() {
  const saved = await chrome.storage.local.get(["historySeededV22", "deals", "postQueue", "postedHistory", "botToken", "chatId"]);
  if (saved.historySeededV22) return;
  const history = freshHistory(saved.postedHistory);
  if (saved.botToken && saved.chatId) {
    const queuedKeys = new Set();
    for (const deal of (Array.isArray(saved.postQueue) ? saved.postQueue : [])) {
      for (const k of dealKeys(deal)) queuedKeys.add(k);
    }
    const known = new Set(history.map((h) => h.key));
    for (const deal of (Array.isArray(saved.deals) ? saved.deals : [])) {
      const keys = dealKeys(deal);
      if (keys.some((k) => queuedKeys.has(k))) continue;
      for (const key of keys) if (!known.has(key)) { history.push({ key, at: Date.now() }); known.add(key); }
    }
    // Queue ke andar ke duplicate bhi saaf kar do.
    const seen = new Set(); const cleanedQueue = [];
    for (const deal of (Array.isArray(saved.postQueue) ? saved.postQueue : [])) {
      const keys = dealKeys(deal);
      if (keys.some((k) => seen.has(k))) continue;
      for (const k of keys) seen.add(k);
      cleanedQueue.push(deal);
    }
    await chrome.storage.local.set({ postQueue: cleanedQueue });
  }
  await chrome.storage.local.set({ postedHistory: freshHistory(history), historySeededV22: true });
}
seedHistoryV22Once().catch(() => {});


chrome.runtime.onInstalled.addListener(async () => {
  // nimi ka set time: roz subah 10:00 baje auto deals.
  await chrome.storage.local.set({ dailyEnabled: true, dailyTime: "10:00" });
  scheduleDaily();
  await seedHistoryFromLastScanOnce();
  await seedHistoryV22Once();
});

chrome.runtime.onStartup.addListener(async () => {
  // Chrome band hone ki wajah se aaj ka time miss ho gaya ho to abhi laa do.
  const saved = await chrome.storage.local.get(["dailyEnabled", "dailyTime", "lastDailyDate"]);
  scheduleDaily();
  if (saved.dailyEnabled === false) return;
  checkDailyCatchUp();
});
