(() => {
  if (window.__dealHunterIndiaLoaded) return;
  window.__dealHunterIndiaLoaded = true;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clean = (text) => (text || "").replace(/\s+/g, " ").trim();

  function canonicalUrl(href) {
    try {
      const url = new URL(href, location.href);
      const host = url.hostname.replace(/^www\./, "");
      if (host.includes("flipkart.")) {
        const pid = url.searchParams.get("pid");
        url.search = pid ? `?pid=${encodeURIComponent(pid)}` : "";
      } else if (host.includes("amazon.") || host.includes("myntra.")) {
        url.search = "";
      } else {
        ["utm_source", "utm_medium", "utm_campaign", "ref", "ref_", "tag", "affid", "otracker", "otracker1", "marketplace", "srno", "lid", "sid", "q"].forEach((key) => url.searchParams.delete(key));
      }
      url.hash = "";
      return url.toString();
    } catch {
      return href;
    }
  }

  // Category / filter / search links are NOT products.
  // Flipkart example of a wrong link: /footwear/pr?sid=osp&q=shoes
  // Flipkart product link:            /brand-shoes/p/itm123?pid=...
  function isProductUrl(href) {
    let url;
    try { url = new URL(href, location.href); } catch { return false; }
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.toLowerCase();

    if (/\/(pr|search|category|categories|offers|sale|store|brand-store)(\/|$)/.test(path)) return false;
    if (url.searchParams.has("sid") && !/\/p\/itm/.test(path)) return false;

    if (host.includes("flipkart.")) return /\/p\/(itm[a-z0-9]+|[a-z0-9]+)/.test(path) && (path.includes("/p/itm") || url.searchParams.has("pid"));
    if (host.includes("amazon.")) return /\/(dp|gp\/product)\/[a-z0-9]{8,}/.test(path);
    if (host.includes("myntra.")) return /\/\d+\/buy\/?$/.test(path) || /\/buy\/?$/.test(path);
    if (host.includes("snapdeal.")) return path.includes("/product/");
    if (host.includes("tatacliq.")) return /\/p[-/]/.test(path);
    if (/(ajio|meesho|nykaa|jiomart|croma|reliancedigital|vijaysales)\./.test(host)) return /\/p(\/|$|-)/.test(path);

    // Unknown pattern: reject obvious listing pages, accept the rest only
    // when the card check below also passes.
    if (url.searchParams.has("q") || url.searchParams.has("page")) return false;
    return true;
  }

  function discountFromText(text) {
    const matches = [...text.matchAll(/(?:-|−)?\s*(\d{1,3})\s*%\s*(?:off)?/gi)]
      .map((match) => Number(match[1]))
      .filter((value) => value > 0 && value <= 99);
    return matches.length ? Math.max(...matches) : null;
  }

  function linesFrom(element) {
    return String(element?.innerText || element?.textContent || "")
      .split(/\n+/)
      .map(clean)
      .filter(Boolean);
  }

  const NOISE_LINE = /^(sponsored|free delivery|delivery|add to cart|buy now|wishlist|assured|f-assured|bestseller|only few left|in stock|out of stock)$/i;

  function brandAndTitle(anchor, card) {
    const lines = linesFrom(card).filter((line) =>
      !/(?:₹|Rs\.?\s*\d)/i.test(line) &&
      !/\d{1,3}\s*%\s*off/i.test(line) &&
      !/^\d(\.\d)?$/.test(line) &&
      !/^\(?[\d,]+\)?$/.test(line) &&
      !NOISE_LINE.test(line) &&
      !/^size\b/i.test(line) &&
      line.length >= 2 && line.length <= 180
    );

    // Flipkart / Myntra / Ajio cards: line 1 = company/brand, line 2 = product name.
    if (lines.length >= 2 && lines[0].length <= 40 && lines[1].length >= 4) {
      return { brand: lines[0], title: lines[1] };
    }
    if (lines.length === 1) return { brand: "", title: lines[0] };

    const fallback = clean(anchor.getAttribute("title") || anchor.querySelector?.("img")?.alt || card.querySelector?.("img")?.alt || "");
    return { brand: "", title: fallback || "Product" };
  }

  function pricesFromCard(card) {
    // Prefer leaf elements that contain exactly one price; the struck-through
    // one is the MRP, the first normal one is the sale price.
    const leaves = card.querySelectorAll ? [...card.querySelectorAll("*")] : [];
    const priceEls = [];
    for (const el of leaves) {
      if (el.children && el.children.length) continue;
      const text = clean(el.innerText || el.textContent || "");
      const match = text.match(/^(?:₹|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)$/i);
      if (!match) continue;
      let struck = false;
      try {
        const style = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
        struck = /line-through/.test(style?.textDecorationLine || style?.textDecoration || "");
      } catch { struck = false; }
      if (!struck && /strike|mrp|was|old/i.test(el.className || "")) struck = true;
      priceEls.push({ value: Number(match[1].replace(/,/g, "")), struck });
    }

    if (priceEls.length) {
      const sale = priceEls.find((p) => !p.struck)?.value ?? Math.min(...priceEls.map((p) => p.value));
      const mrp = priceEls.find((p) => p.struck && p.value > sale)?.value
        ?? priceEls.map((p) => p.value).filter((v) => v > sale).sort((a, b) => b - a)[0]
        ?? null;
      return { salePrice: sale, mrp };
    }

    const prices = [...clean(card.innerText || card.textContent || "").matchAll(/(?:₹|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/gi)]
      .map((m) => Number(m[1].replace(/,/g, "")))
      .filter((v) => Number.isFinite(v) && v > 0);
    const unique = [...new Set(prices)];
    if (!unique.length) return { salePrice: null, mrp: null };
    const sale = unique[0];
    const mrp = unique.filter((v) => v > sale).sort((a, b) => b - a)[0] ?? null;
    return { salePrice: sale, mrp };
  }

  function productAnchorsIn(node) {
    if (!node.querySelectorAll) return [];
    return [...node.querySelectorAll("a[href]")].filter((a) => isProductUrl(a.href));
  }

  function findCard(anchor) {
    // Smallest ancestor that looks like ONE product card: has a photo,
    // a price, a discount, and does not contain many different products.
    let node = anchor;
    for (let depth = 0; depth < 9 && node; depth += 1) {
      const text = clean(node.innerText || node.textContent || "");
      const hasDiscount = discountFromText(text) !== null;
      const hasPrice = /(?:₹|Rs\.?)\s*[\d,]/i.test(text);
      const hasImage = Boolean(node.querySelector?.("img"));
      const distinctProducts = new Set(productAnchorsIn(node).map((a) => canonicalUrl(a.href))).size;

      if (text.length >= 15 && text.length <= 2500 && hasDiscount && hasPrice && distinctProducts <= 3 && (hasImage || depth >= 1)) {
        return node;
      }
      if (text.length > 2500 || distinctProducts > 6) break;
      node = node.parentElement;
    }
    return null;
  }

  function collect(threshold, found, stats) {
    const anchors = [...document.querySelectorAll("a[href]")];
    const seenProductUrls = new Set();

    for (const anchor of anchors) {
      const href = anchor.href;
      if (!href || href.startsWith("javascript:") || href.includes("#")) continue;
      const anchorLabel = clean(anchor.innerText || anchor.textContent || "").toLowerCase();
      if (/^\d+$/.test(anchorLabel) || ["next", "previous", "prev", "›", "»", "‹", "«"].includes(anchorLabel)) continue;
      if (!isProductUrl(href)) continue;
      seenProductUrls.add(canonicalUrl(href));

      const card = findCard(anchor);
      if (!card) { if (stats) stats.noCard += 1; continue; }
      const text = clean(card.innerText || card.textContent || "");
      const discount = discountFromText(text);
      if (stats && discount !== null) stats.maxDiscountSeen = Math.max(stats.maxDiscountSeen, discount);
      if (discount === null || discount < threshold) { if (stats) stats.belowThreshold += 1; continue; }

      const url = canonicalUrl(href);
      const { brand, title } = brandAndTitle(anchor, card);
      const { salePrice, mrp } = pricesFromCard(card);

      // Cross-check: if sale + MRP are known, the real discount must also pass.
      // This drops cards where a stray "% off" from a neighbour was picked up.
      let finalDiscount = discount;
      if (salePrice && mrp && mrp > salePrice) {
        finalDiscount = Math.round((1 - salePrice / mrp) * 100);
        if (finalDiscount < threshold) { if (stats) stats.rejectedPriceCheck += 1; continue; }
      }

      const existing = found.get(url);
      if (!existing || finalDiscount > existing.discount) {
        found.set(url, {
          brand,
          title,
          url,
          discount: finalDiscount,
          salePrice,
          mrp,
          site: new URL(url).hostname.replace(/^www\./, ""),
          image: imageFromCard(card),
          foundAt: new Date().toISOString()
        });
      }
    }
    if (stats) stats.productLinks = Math.max(stats.productLinks, seenProductUrls.size);
  }



  function imageFromCard(card) {
    const img = card?.querySelector?.("img");
    if (!img) return "";
    const src = img.currentSrc || img.src || img.getAttribute("data-src") || "";
    if (src && !src.startsWith("data:")) return src;
    const srcset = img.getAttribute("srcset") || "";
    const first = srcset.split(",")[0]?.trim().split(/\s+/)[0] || "";
    return first.startsWith("data:") ? "" : first;
  }

  function isFallbackProductUrl(href) {
    let url;
    try { url = new URL(href, location.href); } catch { return false; }
    const path = url.pathname.toLowerCase();
    if (url.hostname !== location.hostname) return false;
    if (/\/(pr|search|category|categories|offers|sale|store|login|signup|cart|checkout|account|wishlist|help)(\/|$)/.test(path)) return false;
    if (url.searchParams.has("sid") || url.searchParams.has("page")) return false;
    if (path === "/" || path.split("/").filter(Boolean).length < 2) return false;
    return true;
  }

  function collectFallback(threshold, found, stats) {
    // Old generic scanning found products but also category links.
    // This fallback keeps the generic reach, but a deal must now prove
    // itself: photo + brand/name lines + sale price + MRP + discount
    // all inside one small card, and the price maths must pass.
    const anchors = [...document.querySelectorAll("a[href]")];
    const seen = new Set();
    for (const anchor of anchors) {
      const href = anchor.href;
      if (!href || href.startsWith("javascript:") || href.includes("#")) continue;
      const label = clean(anchor.innerText || anchor.textContent || "").toLowerCase();
      if (/^\d+$/.test(label) || ["next", "previous", "prev", "›", "»", "‹", "«"].includes(label)) continue;
      if (!isFallbackProductUrl(href)) continue;

      const card = findCard(anchor);
      if (!card || !card.querySelector?.("img")) continue;
      const text = clean(card.innerText || card.textContent || "");
      if (text.length > 900) continue;
      const discount = discountFromText(text);
      if (stats && discount !== null) stats.maxDiscountSeen = Math.max(stats.maxDiscountSeen, discount);
      if (discount === null || discount < threshold) continue;

      const { brand, title } = brandAndTitle(anchor, card);
      const { salePrice, mrp } = pricesFromCard(card);
      if (!brand || !title || title.length < 4 || !salePrice || !mrp || mrp <= salePrice) continue;
      const finalDiscount = Math.round((1 - salePrice / mrp) * 100);
      if (finalDiscount < threshold) { if (stats) stats.rejectedPriceCheck += 1; continue; }

      const url = canonicalUrl(href);
      seen.add(url);
      if (!found.has(url)) {
        found.set(url, {
          brand, title, url,
          discount: finalDiscount,
          salePrice, mrp,
          site: new URL(url).hostname.replace(/^www\./, ""),
          image: imageFromCard(card),
          foundAt: new Date().toISOString()
        });
      }
    }
    if (stats && seen.size) stats.productLinks = Math.max(stats.productLinks, seen.size);
    return seen.size;
  }

  function debugReport() {
    const anchors = [...document.querySelectorAll("a[href]")];
    const samples = [];
    const seenPaths = new Set();
    let productPattern = 0;
    for (const anchor of anchors) {
      let url;
      try { url = new URL(anchor.href, location.href); } catch { continue; }
      if (isProductUrl(anchor.href)) productPattern += 1;
      const key = url.pathname.replace(/[a-z0-9]{8,}/gi, "*");
      if (!seenPaths.has(key) && samples.length < 15) {
        seenPaths.add(key);
        samples.push(url.pathname + (url.search ? "?" + [...url.searchParams.keys()].join(",") : ""));
      }
    }
    return {
      pageUrl: location.href,
      pageTitle: document.title || "",
      totalLinks: anchors.length,
      productPatternLinks: productPattern,
      samplePaths: samples
    };
  }

  function absoluteUrl(href) {
    try {
      const url = new URL(href, location.href);
      url.hash = "";
      return url.toString();
    } catch {
      return null;
    }
  }

  function pageParam(url) {
    for (const key of ["page", "p", "pg", "pageNumber", "currentPage"]) {
      const value = url.searchParams.get(key);
      if (value !== null && /^\d+$/.test(value)) return { key, value: Number(value) };
    }
    return null;
  }

  function currentPageNumber() {
    const fromUrl = pageParam(new URL(location.href));
    if (fromUrl) return fromUrl.value;

    const current = document.querySelector('[aria-current="page"], .active, .selected, [class*="pagination"] [class*="active"]');
    const number = Number(clean(current?.innerText || current?.textContent || ""));
    return Number.isInteger(number) && number > 0 ? number : 1;
  }

  function findNextUrl() {
    const anchors = [...document.querySelectorAll("a[href]")]
      .map((anchor) => ({ anchor, url: absoluteUrl(anchor.href) }))
      .filter(({ url }) => url && url !== absoluteUrl(location.href));

    // 1) Explicit rel=next.
    const relNext = anchors.find(({ anchor }) => (anchor.getAttribute("rel") || "").toLowerCase().includes("next"));
    if (relNext) return relNext.url;

    // 2) A visible Next / arrow pagination link. Disabled links are skipped.
    const nextWords = new Set(["next", "next page", "›", "»", ">", "→"]);
    const labelledNext = anchors.find(({ anchor }) => {
      const label = clean(anchor.getAttribute("aria-label") || anchor.getAttribute("title") || anchor.innerText || anchor.textContent || "").toLowerCase();
      const disabled = anchor.getAttribute("aria-disabled") === "true" || /disabled/.test(anchor.className || "");
      return !disabled && nextWords.has(label);
    });
    if (labelledNext) return labelledNext.url;

    const current = currentPageNumber();

    // 3) The numbered pagination link for current + 1.
    const numbered = anchors.find(({ anchor }) => clean(anchor.innerText || anchor.textContent || "") === String(current + 1));
    if (numbered) return numbered.url;

    // 4) Any same-site link whose page parameter is exactly current + 1.
    //    This covers Flipkart (?page=2), Amazon (?page=2), Myntra (?p=2), etc.
    const byParam = anchors.find(({ url }) => {
      const parsed = new URL(url);
      const param = pageParam(parsed);
      return parsed.hostname === location.hostname && param && param.value === current + 1;
    });
    if (byParam) return byParam.url;

    // 5) No page parameter yet, but a page=2-style link exists from page 1.
    if (current === 1) {
      const secondPage = anchors.find(({ url }) => {
        const parsed = new URL(url);
        const param = pageParam(parsed);
        return parsed.hostname === location.hostname && param && param.value === 2;
      });
      if (secondPage) return secondPage.url;
    }

    return null;
  }

  function clickLoadMore() {
    const buttons = [...document.querySelectorAll("button, a[href]")];
    const button = buttons.find((element) => {
      const label = clean(element.innerText || element.textContent || "").toLowerCase();
      return ["load more", "show more products", "view more products", "load more products"].includes(label) && !element.disabled;
    });
    if (!button) return false;
    button.click();
    return true;
  }

  async function scan({ threshold = 70, scrollSteps = 8 } = {}) {
    const found = new Map();
    const stats = { productLinks: 0, maxDiscountSeen: 0, belowThreshold: 0, rejectedPriceCheck: 0, noCard: 0 };
    const startY = window.scrollY;

    collect(Number(threshold), found, stats);

    for (let step = 0; step < Number(scrollSteps); step += 1) {
      const before = window.scrollY;
      window.scrollBy({ top: Math.max(500, window.innerHeight * 0.85), behavior: "auto" });
      await sleep(1100);
      collect(Number(threshold), found, stats);
      if (clickLoadMore()) {
        await sleep(1500);
        collect(Number(threshold), found, stats);
      }
      if (window.scrollY === before) break;
    }

    if (stats.productLinks === 0) collectFallback(Number(threshold), found, stats);
    const nextUrl = findNextUrl();
    window.scrollTo({ top: startY, behavior: "auto" });
    return {
      deals: [...found.values()].sort((a, b) => b.discount - a.discount),
      stats,
      debug: debugReport(),
      nextUrl,
      pageUrl: location.href
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "DEAL_HUNTER_PING") {
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type !== "DEAL_HUNTER_SCAN_PAGE" && message?.type !== "DEAL_HUNTER_SCAN") return false;

    scan(message)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));

    return true; // Keep the message channel open for the async response.
  });
})();
