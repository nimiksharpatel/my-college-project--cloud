const $ = (id) => document.getElementById(id);
let deals = [];

function setStatus(text) {
  $("status").textContent = text;
}

function money(value) {
  return value ? `₹${Number(value).toLocaleString("en-IN")}` : "";
}

function dealText(deal) {
  const name = deal.brand ? `${deal.brand} — ${deal.title}` : deal.title;
  const price = deal.salePrice
    ? `\n💰 Price: ${money(deal.salePrice)}${deal.mrp && deal.mrp !== deal.salePrice ? ` | MRP: ${money(deal.mrp)}` : ""}`
    : "";
  return `🔥 Discount: ${deal.discount}% OFF\n👟 ${name}${price}\n🛒 ${deal.site}\n👉 ${deal.url}`;
}

function allText(limit = deals.length) {
  return deals.slice(0, limit).map(dealText).join("\n\n");
}

function render() {
  $("count").textContent = `(${deals.length})`;
  const box = $("results");
  box.replaceChildren();

  if (!deals.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Abhi koi deal nahi mili.";
    box.append(empty);
    return;
  }

  for (const deal of deals) {
    const item = document.createElement("div");
    item.className = "deal";

    const link = document.createElement("a");
    link.href = deal.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = deal.brand ? `${deal.brand} — ${deal.title}` : deal.title;

    const meta = document.createElement("div");
    meta.className = "meta";
    const discount = document.createElement("span");
    discount.className = "discount";
    discount.textContent = `Discount: ${deal.discount}% OFF`;
    meta.append(discount, document.createTextNode(` • ${deal.site}${deal.salePrice ? ` • Price: ${money(deal.salePrice)}` : ""}${deal.mrp ? ` | MRP: ${money(deal.mrp)}` : ""}`));

    item.append(link, meta);
    box.append(item);
  }
}

async function saveState() {
  await chrome.storage.local.set({
    deals,
    threshold: Number($("threshold").value),
    scrollSteps: Number($("scrollSteps").value),
    maxPages: Number($("maxPages").value)
  });
}

async function loadState() {
  const saved = await chrome.storage.local.get(["deals", "threshold", "scrollSteps", "maxPages", "botToken", "chatId", "cuelinksKey", "scanStatus"]);
  deals = Array.isArray(saved.deals) ? saved.deals : [];
  if (saved.threshold) $("threshold").value = saved.threshold;
  if (saved.scrollSteps !== undefined) $("scrollSteps").value = saved.scrollSteps;
  if (saved.maxPages) $("maxPages").value = saved.maxPages;
  if (saved.scanStatus?.message) applyScanStatus(saved.scanStatus);
  if (saved.botToken) $("botToken").value = saved.botToken;
  if (saved.chatId) $("chatId").value = saved.chatId;
  if (saved.cuelinksKey) $("cuelinksKey").value = saved.cuelinksKey;
  render();
}

function applyScanStatus(scanStatus) {
  if (!scanStatus) return;
  if (scanStatus.message) setStatus(scanStatus.message);
  const running = scanStatus.state === "running";
  $("scan").disabled = running;
  $("auto").disabled = running;
  $("stop").disabled = !running;
}

async function scanAllPages() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("Active tab nahi mila.");

    await saveState();
    $("scan").disabled = true;
    $("auto").disabled = true;
    $("stop").disabled = false;
    setStatus("Scan shuru ho raha hai…");

    await chrome.runtime.sendMessage({
      type: "DEAL_HUNTER_START_SCAN",
      tabId: tab.id,
      threshold: Number($("threshold").value),
      scrollSteps: Number($("scrollSteps").value),
      maxPages: Math.max(1, Math.min(50, Number($("maxPages").value) || 10))
    });
  } catch (error) {
    $("scan").disabled = false;
    $("auto").disabled = false;
    $("stop").disabled = true;
    setStatus(`❌ ${error.message}`);
  }
}

function dealCaption(deal) {
  const name = deal.brand ? `${deal.brand} ${deal.title}` : deal.title;
  const price = deal.salePrice ? ` at ${money(deal.salePrice)}` : "";
  const mrp = deal.mrp && deal.mrp !== deal.salePrice ? `\nMRP: ${money(deal.mrp)}` : "";
  return `🔥 ${deal.discount}% Off: ${name}${price}${mrp}\n\n👉 ${deal.url}`;
}

async function sendTelegram() {
  const botToken = $("botToken").value.trim();
  const chatId = $("chatId").value.trim();
  if (!deals.length) return setStatus("Pehle scan karke deals lao.");
  if (!botToken || !chatId) return setStatus("Telegram bot token aur channel/chat ID pehle bharo.");
  await chrome.storage.local.set({ botToken, chatId, cuelinksKey: $("cuelinksKey").value.trim() });
  // v1.9: manual send bhi hourly queue me jata hai — 2 post abhi,
  // baaki har ghante 2. Ek saath 20 post flood nahi honge.
  setStatus("Deals Telegram queue me dal rahi hain…");
  try {
    const result = await chrome.runtime.sendMessage({ type: "DEAL_HUNTER_QUEUE_TELEGRAM", deals });
    if (!result?.ok) throw new Error(result?.error || "Queue fail ho gayi.");
    const skipped = result.skipped ? ` ${result.skipped} purani/duplicate deals chhod di.` : "";
    setStatus(result.sent
      ? `Telegram par ${result.sent} photo deals post ho gayi ✅ ${result.queued} queue me hain, har ghante 2 post hongi.${skipped}`
      : `Deals queue me hain (${result.queued}) — har ghante 2 post hongi, abhi extra flood nahi bheja.${skipped}`);
  } catch (error) {
    setStatus(`❌ Telegram: ${error.message}`);
  }
}

$("debug").addEventListener("click", async () => {
  const saved = await chrome.storage.local.get(["lastDebug", "lastStats", "scanStatus"]);
  const report = JSON.stringify({ debug: saved.lastDebug, stats: saved.lastStats, status: saved.scanStatus?.message }, null, 2);
  await navigator.clipboard.writeText(report);
  setStatus("Debug report copy ho gaya — chat me paste kar do.");
});
$("auto").addEventListener("click", async () => {
  await saveState();
  $("auto").disabled = true;
  $("scan").disabled = true;
  $("stop").disabled = false;
  setStatus("Deals dhundhna shuru ho raha hai…");
  await chrome.runtime.sendMessage({
    type: "DEAL_HUNTER_START_AUTO",
    threshold: Number($("threshold").value) || 70,
    scrollSteps: Number($("scrollSteps").value) || 4,
    maxPagesPerPreset: Math.max(1, Math.min(10, Number($("maxPages").value) || 1)),
    targetDeals: 50
  });
});
$("scan").addEventListener("click", scanAllPages);
$("stop").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "DEAL_HUNTER_STOP_SCAN" });
  setStatus("Scan ruk raha hai… current page khatam karke rukega.");
});
$("clear").addEventListener("click", async () => {
  deals = [];
  await saveState();
  render();
  setStatus("List clear ho gayi.");
});
$("copy").addEventListener("click", async () => {
  if (!deals.length) return setStatus("Copy karne ke liye pehle deals lao.");
  await navigator.clipboard.writeText(allText());
  setStatus("Saari deals copy ho gayi ✅");
});
$("whatsapp").addEventListener("click", () => {
  if (!deals.length) return setStatus("WhatsApp ke liye pehle deals lao.");
  // WhatsApp share links need the user to choose the chat/channel.
  // Fully automatic personal-number sending is not an official WhatsApp feature.
  const text = encodeURIComponent(allText(10));
  chrome.tabs.create({ url: `https://wa.me/?text=${text}` });
});
$("saveTelegram").addEventListener("click", async () => {
  await chrome.storage.local.set({
    botToken: $("botToken").value.trim(),
    chatId: $("chatId").value.trim(),
    cuelinksKey: $("cuelinksKey").value.trim()
  });
  setStatus("Telegram setting save ho gayi ✅");
});
$("sendTelegram").addEventListener("click", sendTelegram);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.deals) {
    deals = Array.isArray(changes.deals.newValue) ? changes.deals.newValue : [];
    render();
  }
  if (changes.scanStatus) applyScanStatus(changes.scanStatus.newValue);
});

loadState();


(async () => {
  const saved = await chrome.storage.local.get(["dailyEnabled", "dailyTime"]);
  $("dailyEnabled").checked = saved.dailyEnabled !== false;
  if (saved.dailyTime) $("dailyTime").value = saved.dailyTime;
})();

$("saveDaily").addEventListener("click", async () => {
  const dailyEnabled = $("dailyEnabled").checked;
  const dailyTime = $("dailyTime").value || "10:00";
  await chrome.storage.local.set({ dailyEnabled, dailyTime });
  await chrome.runtime.sendMessage({ type: "DEAL_HUNTER_SET_DAILY" });
  $("status").textContent = dailyEnabled
    ? `✅ Roz auto ON — har din ${dailyTime} baje deals apne aap aayengi. Chrome khula rakhna.`
    : "Roz auto OFF kar diya. Deals ke liye button dabana hoga.";
});


$("excel").addEventListener("click", () => {
  if (!deals.length) return setStatus("Excel ke liye pehle deals lao.");
  const name = downloadDealsExcel(deals);
  setStatus(`📊 Excel download ho gaya: ${name} (${deals.length} deals) ✅`);
});


// Popup khulte hi: alarm dobara set + aaj ka run miss hua ho to abhi background me chalao.
chrome.runtime.sendMessage({ type: "DEAL_HUNTER_CHECK_DAILY" }).catch(() => {});
(async () => {
  const saved = await chrome.storage.local.get(["lastDailyAt", "lastDailyCount", "dailyTime"]);
  if (saved.lastDailyAt) {
    const when = new Date(saved.lastDailyAt).toLocaleString("en-IN");
    $("dailyStatus").textContent = `Aakhri auto run: ${when} — ${saved.lastDailyCount ?? 0} deals mili. Agla run kal ${saved.dailyTime || "10:00"} baje.`;
  } else {
    $("dailyStatus").textContent = `Abhi tak auto run nahi hua. Roz ${saved.dailyTime || "10:00"} baje chalega; aaj ka time nikal gaya ho to popup khulte hi deals aani shuru ho jayengi.`;
  }
})();
$("testNotification").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "DEAL_HUNTER_TEST_NOTIFICATION" });
  setStatus("Test notification bheja — screen par aaya kya? Nahi aaya to Windows Settings > Notifications me Chrome ON karo.");
});
