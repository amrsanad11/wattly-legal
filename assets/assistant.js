"use strict";
/* Meso / ميسو on the main website — Grok-style restyle
   2026-12-27 (suitable parts only): centered column, history/new chat,
   user bubble / assistant plain text, tool status line by mode,
   progressive reveal on arrival with Stop (backend POST is
   non-streaming — no fake server streaming; Stop aborts the request,
   during reveal it completes the text), source chips + sources drawer
   from backend sources only, copy/rate/regenerate, backend follow-ups
   only (short-reply rule: greeting = just the answer, no sources/
   cards/support card; internal backend fields never shown),
   quick/detailed toggle (detail/private/regenerate sent as real
   backend fields, contract 080b29d; sources/followups from the
   response),
   private toggle, empty-state suggestions. No voice/image-gen/
   connectors. Guest-safe: no token on the website and no user identity,
   so history is kept in memory for this page session only (never
   localStorage — a shared device must not leak another visitor's
   chats); private toggle additionally drops the current chat from
   history. If the backend requires login it answers 401 and we show a
   clear login-in-community message. Privacy: public Wattly info only.
   write_post = draft to copy, never auto-published. Card actions
   confirm first, existing community detail flows, no auto-pay.
   Handoff discloses support chat at 1 coin/message, never auto-sends.
   Product cards render ONLY from backend cards[] (real DB products). */
(function () {
  var API = "https://api.wattlyapp.store/api/v1";
  var MAX = 1000;
  var root = document.getElementById("wattly-assistant");
  if (!root) return;
  var lang = function () { return document.documentElement.lang === "en" ? "en" : "ar"; };
  var t = function (ar, en) { return lang() === "ar" ? ar : en; };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var MODES = [
    ["suggest", "اقترح منتج/فني", "Suggest a product/pro",
      "مثال: عايز لمبة ليد موفرة لصالة كبيرة، أو فني سباكة في مدينة نصر…",
      "e.g. I need an energy-saving LED for a large living room, or a plumber in Nasr City…"],
    ["diagnose", "شخّص مشكلة", "Diagnose a problem",
      "اوصف المشكلة: إيه اللي بيحصل، من إمتى، وجربت إيه؟",
      "Describe it: what happens, since when, what you tried."],
    ["summarize", "لخّص", "Summarize",
      "الصق النص اللي عايز تلخّصه هنا…", "Paste the text to summarize here…"],
    ["write_post", "ساعدني أكتب منشور", "Help me write a post",
      "قول عايز تنشر إيه وميسو هيكتبلك مسودة تراجعها بنفسك.",
      "Say what you want to post — Meso drafts it for your review."]
  ];
  var SUGGESTIONS = {
    suggest: [["عايز لمبة ليد موفرة لصالة كبيرة", "I need an energy-saving LED for a large living room"],
              ["محتاج فني سباكة قريب مني", "I need a plumber near me"],
              ["إيه أحسن دهان لغرفة نوم؟", "What's the best paint for a bedroom?"]],
    diagnose: [["السخان بيقطع المية السخنة بعد دقيقتين", "The heater cuts hot water after two minutes"],
               ["في تسريب تحت حوض المطبخ", "There's a leak under the kitchen sink"],
               ["القاطع بيفصل كل ما أشغّل التكييف", "The breaker trips whenever the AC runs"]],
    summarize: [["لخّصلي شروط ضمان إعادة الشغل", "Summarize the rework guarantee terms"],
                ["لخّصلي الفرق بين المزاد والمناقصة", "Summarize auctions vs tenders"]],
    write_post: [["عايز أعرض خدمة تركيب نجف في المعادي", "I want to offer chandelier installation in Maadi"],
                 ["عايز أطلب فني دهانات لشقة ١٢٠ متر", "I want to request a painter for a 120m flat"]]
  };
  var mode = "suggest", sessionId = "", busy = false;
  var detail = "quick", privateMode = false;
  var chats = [], currentId = null; /* in-memory only, see header */
  var TOOL_STATUS = {
    suggest: ["بيدوّر في منتجات وفنيين واتلي…", "Searching Wattly products and pros…"],
    diagnose: ["بيحلّل المشكلة وبيدوّر على فنيين وخدمات…", "Analyzing the problem and searching pros/services…"],
    summarize: ["بيقرأ المحتوى وبيلخّصه…", "Reading the content and summarizing…"],
    write_post: ["بيكتب مسودة المنشور…", "Drafting your post…"]
  };
  var KIND_LABEL = { product: ["منتج", "Product"], service: ["خدمة", "Service"],
    technician: ["فني", "Pro"], provider: ["مقدّم خدمة", "Provider"], post: ["منشور", "Post"],
    auction: ["مزاد", "Auction"], tender: ["مناقصة", "Tender"], deal: ["عرض", "Deal"], review: ["تقييم", "Review"] };

  root.innerHTML =
    '<div class="wa-toolbar">' +
    '<button type="button" class="wa-tool" data-wa-history></button>' +
    '<button type="button" class="wa-tool" data-wa-new></button>' +
    '<span class="wa-sp"></span>' +
    '<span class="wa-seg" role="group"><button type="button" data-wa-detail="quick" aria-pressed="true"></button>' +
    '<button type="button" data-wa-detail="detailed" aria-pressed="false"></button></span>' +
    '<button type="button" class="wa-tool wa-private" data-wa-private aria-pressed="false"></button></div>' +
    '<p class="wa-private-note" data-wa-private-note hidden></p>' +
    '<div class="wa-backdrop" data-wa-backdrop hidden></div>' +
    '<aside class="wa-drawer" data-wa-drawer hidden><div class="wa-drawer-head"><b data-wa-drawer-title></b>' +
    '<button type="button" class="wa-x" data-wa-drawer-close aria-label="Close">✕</button></div>' +
    '<p class="wa-hint" data-wa-drawer-hint></p><div data-wa-history-list></div>' +
    '<button type="button" class="wa-btn ghost" data-wa-history-clear></button></aside>' +
    '<div class="wa-health" role="status"></div>' +
    '<div class="wa-empty"><span class="wa-ic"><img src="assets/meso-icon-transparent.png" alt="Meso"></span>' +
    '<h2 data-wa-i18n></h2><p data-wa-sub></p><div class="wa-empty-cards"></div></div>' +
    '<div class="wa-thread" aria-live="polite"></div>' +
    '<div class="wa-composer-wrap"><div class="wa-modes" role="tablist"></div>' +
    '<form class="wa-composer"><label class="wa-sr" for="wa-input"></label>' +
    '<textarea id="wa-input" rows="1" maxlength="' + MAX + '" dir="auto"></textarea>' +
    '<div class="wa-composer-row"><span class="wa-privacy"></span>' +
    '<span class="wa-count" dir="ltr">0 / ' + MAX + '</span>' +
    '<button class="wa-send" type="submit" aria-label="Ask Meso">✦</button></div></form></div>';

  var els = {
    title: root.querySelector("[data-wa-i18n]"), sub: root.querySelector("[data-wa-sub]"),
    health: root.querySelector(".wa-health"), modes: root.querySelector(".wa-modes"),
    empty: root.querySelector(".wa-empty"), emptyCards: root.querySelector(".wa-empty-cards"),
    form: root.querySelector(".wa-composer"), label: root.querySelector(".wa-sr"),
    input: root.querySelector("#wa-input"), privacy: root.querySelector(".wa-privacy"),
    send: root.querySelector(".wa-send"), count: root.querySelector(".wa-count"),
    thread: root.querySelector(".wa-thread"),
    historyBtn: root.querySelector("[data-wa-history]"), newBtn: root.querySelector("[data-wa-new]"),
    privateBtn: root.querySelector("[data-wa-private]"),
    privateNote: root.querySelector("[data-wa-private-note]"),
    drawer: root.querySelector("[data-wa-drawer]"), backdrop: root.querySelector("[data-wa-backdrop]"),
    historyList: root.querySelector("[data-wa-history-list]")
  };

  function syncEmpty() { els.empty.hidden = els.thread.children.length > 0; }
  function syncCount() {
    els.count.textContent = els.input.value.length + " / " + MAX;
    els.input.style.height = "auto";
    els.input.style.height = Math.min(els.input.scrollHeight, 160) + "px";
  }
  els.input.addEventListener("input", syncCount);
  els.input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitAsk(); }
  });

  function renderStatic() {
    els.title.textContent = t("أهلًا بيك مع ميسو", "Welcome to Meso");
    els.sub.textContent = t(
      "بيقترح منتجات وفنيين من واتلي، يشخّص مشاكل البيت، يلخّص، ويساعدك تكتب منشور.",
      "Suggests Wattly products and pros, diagnoses home problems, summarizes, and helps you write posts.");
    els.label.textContent = t("سؤالك", "Your question");
    els.privacy.textContent = t("🔒 معلومات واتلي العامة بس — متكتبش بيانات حساسة.",
      "🔒 Public Wattly info only — no sensitive data.");
    els.historyBtn.textContent = t("المحادثات", "History");
    els.newBtn.textContent = t("محادثة جديدة", "New chat");
    els.privateBtn.textContent = t("🔒 خاص", "🔒 Private");
    els.privateNote.textContent = t("وضع خاص: المحادثة دي مش هتتحفظ في تاريخ الجلسة.",
      "Private mode: this chat won't be kept in session history.");
    root.querySelector('[data-wa-detail="quick"]').textContent = t("سريع", "Quick");
    root.querySelector('[data-wa-detail="detailed"]').textContent = t("مفصّل", "Detailed");
    root.querySelector("[data-wa-drawer-title]").textContent = t("محادثاتك", "Your chats");
    root.querySelector("[data-wa-drawer-hint]").textContent = t(
      "على الموقع المحادثات بتفضل في جلسة الصفحة دي بس ومش بتتحفظ على الجهاز — سجّل دخولك في المجتمع عشان تاريخك يتحفظ لحسابك.",
      "On the website, chats live only in this page session and aren't saved on the device — log in to the community to keep history on your account.");
    root.querySelector("[data-wa-history-clear]").textContent = t("امسح كل المحادثات", "Delete all chats");
    els.modes.innerHTML = MODES.map(function (m) {
      return '<button type="button" role="tab" aria-selected="' + (m[0] === mode) +
        '" class="wa-mode' + (m[0] === mode ? " active" : "") + '" data-wa-mode="' + m[0] + '">' +
        esc(t(m[1], m[2])) + "</button>";
    }).join("");
    els.modes.querySelectorAll("[data-wa-mode]").forEach(function (b) {
      b.onclick = function () { mode = b.dataset.waMode; renderStatic(); els.input.focus(); };
    });
    var cur = MODES.filter(function (m) { return m[0] === mode; })[0] || MODES[0];
    els.input.placeholder = t(cur[3], cur[4]);
    els.emptyCards.innerHTML = (SUGGESTIONS[mode] || []).map(function (pair) {
      var q = t(pair[0], pair[1]);
      return '<button type="button" class="wa-empty-card" data-wa-q="' + esc(q) + '" dir="auto">' + esc(q) + "</button>";
    }).join("");
    els.emptyCards.querySelectorAll("[data-wa-q]").forEach(function (b) {
      b.onclick = function () { els.input.value = b.dataset.waQ; syncCount(); submitAsk(); };
    });
  }
  document.querySelectorAll("[data-set-language]").forEach(function (b) {
    b.addEventListener("click", function () { setTimeout(renderStatic, 0); });
  });
  root.querySelectorAll("[data-wa-detail]").forEach(function (b) {
    b.onclick = function () {
      detail = b.dataset.waDetail;
      root.querySelectorAll("[data-wa-detail]").forEach(function (x) {
        x.setAttribute("aria-pressed", String(x.dataset.waDetail === detail));
      });
    };
  });
  els.privateBtn.onclick = function () {
    privateMode = !privateMode;
    els.privateBtn.setAttribute("aria-pressed", String(privateMode));
    els.privateBtn.classList.toggle("on", privateMode);
    els.privateNote.hidden = !privateMode;
    if (privateMode && currentId) {
      chats = chats.filter(function (c) { return c.id !== currentId; });
    }
  };
  function renderHistory() {
    els.historyList.innerHTML = chats.length ? chats.map(function (c) {
      return '<div class="wa-history-row' + (c.id === currentId ? " active" : "") + '">' +
        '<button type="button" class="wa-history-open" data-wa-open="' + esc(c.id) + '">' +
        '<b dir="auto">' + esc(c.title) + "</b><span>" + c.turns.length + " " + t("سؤال", "q") + "</span></button>" +
        '<button type="button" class="wa-x" data-wa-del="' + esc(c.id) + '" aria-label="' +
        esc(t("امسح المحادثة", "Delete chat")) + '">✕</button></div>';
    }).join("") : '<p class="wa-hint">' + esc(t("لسه مفيش محادثات في الجلسة دي.", "No chats in this session yet.")) + "</p>";
    els.historyList.querySelectorAll("[data-wa-open]").forEach(function (b) {
      b.onclick = function () { openChat(b.dataset.waOpen); closeDrawer(); };
    });
    els.historyList.querySelectorAll("[data-wa-del]").forEach(function (b) {
      b.onclick = function () {
        chats = chats.filter(function (c) { return c.id !== b.dataset.waDel; });
        if (currentId === b.dataset.waDel) newChat();
        renderHistory();
      };
    });
  }
  function openDrawer() { renderHistory(); els.drawer.hidden = false; els.backdrop.hidden = false; }
  function closeDrawer() { els.drawer.hidden = true; els.backdrop.hidden = true; }
  els.historyBtn.onclick = openDrawer;
  root.querySelector("[data-wa-drawer-close]").onclick = closeDrawer;
  els.backdrop.onclick = closeDrawer;
  root.querySelector("[data-wa-history-clear]").onclick = function () {
    chats = []; newChat(); renderHistory();
  };
  function newChat() {
    currentId = null; sessionId = ""; els.thread.innerHTML = ""; syncEmpty(); els.input.focus();
  }
  els.newBtn.onclick = newChat;

  function safeHref(card) {
    var u = typeof card.url === "string" ? card.url.trim() : "";
    /* Legacy/dead share paths -> canonical live routes. A product
       opens the STORE page, never the community post detail. */
    var rewrite = function (path) {
      var m = String(path || "").match(/^\/(?:community\/)?product\/(\d+)\/?$/);
      if (m) return "/community/store/product/" + m[1];
      m = String(path || "").match(/^\/(?:community\/)?service\/(\d+)\/?$/);
      if (m) return "/community/service/" + m[1];
      return "";
    };
    if (/^\/(community|post|auction|tender|service|product|deal|review|profile|group)\/[\w\-/?=&%#]*$/.test(u))
      return rewrite(u.split(/[?#]/)[0]) || u;
    try {
      var p = new URL(u);
      if (p.protocol === "https:" && (p.hostname === "wattlyapp.store" || p.hostname.endsWith(".wattlyapp.store")) && !p.username)
        return rewrite(p.pathname) || p.href;
    } catch (e) { /* fall through */ }
    var k = String(card.type || "").toLowerCase();
    if (card.id != null && k === "product")
      return "/community/store/product/" + encodeURIComponent(card.id);
    if (card.id != null && ["post", "auction", "tender", "service", "deal", "review"].indexOf(k) >= 0)
      return "/community/" + k + "/" + encodeURIComponent(card.id);
    return "";
  }
  function safeImg(u) {
    if (typeof u !== "string" || !u.trim()) return "";
    var raw = u.trim();
    if (raw.charAt(0) === "/" && raw.charAt(1) !== "/") return "https://api.wattlyapp.store" + raw;
    try {
      var p = new URL(raw);
      var hosts = ["wattlyapp.store", "googleusercontent.com", "firebasestorage.googleapis.com", "storage.googleapis.com"];
      if (p.protocol === "https:" && hosts.some(function (h) { return p.hostname === h || p.hostname.endsWith("." + h); }))
        return p.href;
    } catch (e) { /* drop */ }
    return "";
  }
  function fmtPrice(v) {
    if (v == null || v === "") return "";
    var n = +v; if (isNaN(n)) return esc(v);
    return new Intl.NumberFormat(lang() === "ar" ? "ar-EG" : "en-US",
      { maximumFractionDigits: n % 1 ? 2 : 0 }).format(n) + " " + t("ج.م", "EGP");
  }
  function linkify(text) {
    return String(text || "").split(/(https?:\/\/[^\s<>"']+)/g).map(function (part) {
      if (/^https?:\/\//.test(part)) {
        var href = safeHref({ url: part });
        return href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer ugc" dir="ltr">' + esc(part) + "</a>"
                    : '<span dir="ltr">' + esc(part) + "</span>";
      }
      return esc(part);
    }).join("");
  }
  function validCard(c) {
    if (!c || typeof c !== "object") return null;
    var k = String(c.type || "").toLowerCase().trim();
    if (["product", "service", "technician", "provider", "post", "auction",
         "tender", "deal", "review"].indexOf(k) < 0) return null;
    var id = Number(c.id), title = String(c.title || "").trim();
    if (!Number.isInteger(id) || id <= 0 || !title) return null;
    var price = null;
    if (c.price != null && c.price !== "") {
      price = Number(c.price);
      if (!Number.isFinite(price) || price < 0) return null;
    }
    if (k === "product" && price == null) return null;
    var out = {}; for (var key in c) out[key] = c[key];
    out.type = k; out.id = id; out.title = title; out.price = price;
    out.subtitle = String(c.subtitle || "").trim().slice(0, 240);
    return out;
  }
  function cardHref(c) {
    /* Canonical link from type+id only; card.url ignored for products
       (and every routable kind) so no fake/external product link
       renders. Product = STORE page (/community/store/product/<id>),
       never the /community/product/<id> post detail. */
    if (c.type === "product") return "/community/store/product/" + c.id;
    if (["post", "auction", "tender", "service", "deal", "review"].indexOf(c.type) >= 0)
      return "/community/" + c.type + "/" + c.id;
    if ((c.type === "technician" || c.type === "provider") && c.username)
      return "/community/profile/" + encodeURIComponent(c.username);
    if (c.type === "technician" || c.type === "provider") return safeHref(c);
    return "";
  }
  var LEVEL_LABEL = { economic: ["اقتصادي", "Economic"],
    standard: ["قياسي", "Standard"], premium: ["مميز", "Premium"] };
  var STAGE_LABEL = { foundation: ["تأسيس", "Foundation"],
    installation: ["تركيب", "Installation"], finishing: ["تشطيب", "Finishing"],
    lighting: ["إضاءة", "Lighting"], protection: ["حماية", "Protection"],
    smart_home: ["بيت ذكي", "Smart home"] };
  function productCardHtml(c) {
    /* Store product card, same look as community store.js: image,
       level + discount badges, brand+stage, 2-line name,
       description, teal category, old/current price, cart circle.
       Whole card opens /community/store/product/<id>. The website
       is guest (no token), so wishlist/cart actions themselves
       live on that product page — no fake buttons here. Only
       backend-sent fields render; missing ones stay hidden. */
    var href = cardHref(c), img = safeImg(c.image_url || "");
    var ar = lang() === "ar";
    var name = (ar ? (c.name_arabic || c.name) : (c.name || c.name_arabic)) || c.title;
    var desc = (ar ? (c.description_arabic || c.description)
                   : (c.description || c.description_arabic)) || c.subtitle || "";
    var brand = (ar ? (c.brand_arabic || c.brand) : (c.brand || c.brand_arabic)) || "";
    var cat = c.category ? ((ar ? (c.category.name_arabic || c.category.name)
                                 : (c.category.name || c.category.name_arabic)) || "") : "";
    var lvl = LEVEL_LABEL[c.product_level], stage = STAGE_LABEL[c.installation_stage];
    var old = Number(c.compare_at_price);
    var disc = old > c.price ? Math.round((1 - c.price / old) * 100) : 0;
    var out = c.in_stock === false ||
      (c.stock_quantity != null && Number(c.stock_quantity) <= 0);
    return '<a class="wa-store-card" href="' + esc(href) +
      '" data-product-id="' + c.id + '">' +
      '<span class="wa-store-media">' +
      (img ? '<img src="' + esc(img) + '" alt="' + esc(name) +
             '" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">'
           : '<span class="wa-store-noimg" aria-hidden="true">✦</span>') +
      (lvl ? '<span class="wa-store-level lvl-' + esc(c.product_level) + '">' +
             esc(t(lvl[0], lvl[1])) + "</span>" : "") +
      (disc ? '<span class="wa-store-disc">-' + disc + "%</span>" : "") +
      (out ? '<span class="wa-store-out">' +
             esc(t("خلص من المخزون", "Out of stock")) + "</span>" : "") +
      "</span>" +
      '<span class="wa-store-body">' +
      '<span class="wa-store-brandrow">' +
      (brand ? '<span class="wa-store-brand" dir="auto">' + esc(brand) + "</span>" : "") +
      (stage ? '<span class="wa-store-stage">' + esc(t(stage[0], stage[1])) + "</span>" : "") +
      "</span>" +
      '<b class="wa-store-name" dir="auto">' + esc(name) + "</b>" +
      (desc ? '<span class="wa-store-desc" dir="auto">' + esc(desc) + "</span>" : "") +
      (cat ? '<span class="wa-store-cat" dir="auto">' + esc(cat) + "</span>" : "") +
      '<span class="wa-store-foot"><span class="wa-store-prices">' +
      (disc ? '<span class="wa-old-price">' + fmtPrice(old) + "</span>" : "") +
      '<span class="wa-price">' + fmtPrice(c.price) + "</span></span>" +
      '<span class="wa-cart-circle' + (out ? " out" : "") + '" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 3h2l2.4 12.4a1.5 1.5 0 0 0 1.5 1.1h7.9a1.5 1.5 0 0 0 1.5-1.2L20 7H6"/></svg>' +
      "</span></span></span></a>";
  }
  function cardHtml(c) {
    if (c.type === "product") return productCardHtml(c);
    var href = cardHref(c), img = safeImg(c.image_url || "");
    var isProduct = false;
    var action = ((c.type === "service" || c.type === "technician" ||
                   c.type === "provider") && href)
      ? '<button type="button" class="wa-card-btn" data-wa-action data-kind="' + esc(c.type) +
        '" data-href="' + esc(href) + '" data-title="' + esc(c.title) + '">' +
        esc(t("احجز / كلّم الفني", "Book / contact pro")) + "</button>" : "";
    var inner = (img ? '<img src="' + esc(img) + '" alt="' + esc(c.title) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">'
                     : '<span class="wa-card-ic" aria-hidden="true">✦</span>') +
      '<span class="wa-card-main"><b dir="auto">' +
      (c.n ? "[" + c.n + "] " : "") + esc(c.title) + "</b>" +
      (c.subtitle ? '<span class="wa-card-sub" dir="auto">' + esc(c.subtitle) + "</span>" : "") +
      '<span class="wa-card-meta"><span class="wa-tag">' +
      esc(isProduct ? t("منتج من واتلي", "Wattly product") : c.type) + "</span>" +
      (c.price != null ? '<span class="wa-price">' + fmtPrice(c.price) + "</span>" : "") +
      "</span></span>";
    var main = href ? '<a class="wa-card-link" href="' + esc(href) + '">' + inner + "</a>"
                    : '<div class="wa-card-link">' + inner + "</div>";
    return '<div class="wa-card' + (isProduct ? " wa-product-card" : "") + '"' +
      (isProduct ? ' data-product-id="' + c.id + '"' : "") + ">" + main +
      (action ? '<div class="wa-card-action">' + action + "</div>" : "") + "</div>";
  }
  function cardsHtml(cards, forMode) {
    var seen = {}, list = [];
    (Array.isArray(cards) ? cards : []).forEach(function (raw) {
      if (list.length >= 12) return;
      var c = validCard(raw); if (!c) return;
      var key = c.type + ":" + c.id; if (seen[key]) return;
      seen[key] = 1; list.push(c);
    });
    var products = list.filter(function (c) { return c.type === "product"; });
    var others = list.filter(function (c) { return c.type !== "product"; });
    var html = "";
    if (products.length) {
      html += '<div class="wa-products"><div class="wa-products-head"><b>' +
        esc(t("منتجات من كتالوج واتلي", "Products from the Wattly catalog")) + "</b><span>" +
        esc(t("الاسم والصورة والسعر من واتلي — راجع صفحة المنتج قبل الطلب.",
              "Name, image and price come from Wattly — check the product page before ordering.")) +
        '</span></div><div class="wa-store-grid">' + products.map(cardHtml).join("") + "</div></div>";
    }
    if (others.length)
      html += '<div class="wa-cards">' + others.map(cardHtml).join("") + "</div>";
    return html;
  }
  function followups(d, forMode) {
    var out = [];
    (Array.isArray(d && d.followups) ? d.followups
      : (Array.isArray(d && d.suggestions) ? d.suggestions : [])).forEach(function (s) {
      var q = String(s || "").trim().slice(0, MAX);
      if (q && out.indexOf(q) < 0 && out.length < 2) out.push(q);
    });
    /* Backend follow-ups only — none returned (e.g. greeting) = none shown. */
    return out.slice(0, 2);
  }
  function sourceList(d) {
    /* Backend sources[] only ([n] chips, card order); hrefs still
       canonicalised from type+id. Empty/absent = no sources UI. */
    var list = [];
    (Array.isArray(d && d.sources) ? d.sources : []).forEach(function (raw) {
      if (list.length >= 12) return;
      var c = validCard({ type: raw && raw.type, id: raw && raw.id,
        title: raw && raw.title, price: raw && raw.price,
        url: raw && raw.url, username: raw && raw.username });
      if (c) { c.n = Number(raw.n) || list.length + 1; list.push(c); }
    });
    return list;
  }
  function sourcesHtml(d) {
    var list = sourceList(d);
    if (!list.length) return "";
    var chips = list.slice(0, 6).map(function (c) {
      var href = cardHref(c);
      var kl = KIND_LABEL[c.type] || [c.type, c.type];
      var label = "[" + c.n + "] " + t(kl[0], kl[1]) + " · " + (c.title.length > 42 ? c.title.slice(0, 42) + "…" : c.title);
      return href ? '<a class="wa-src-chip" href="' + esc(href) + '" dir="auto">' + esc(label) + "</a>"
                  : '<span class="wa-src-chip" dir="auto">' + esc(label) + "</span>";
    }).join("");
    return '<div class="wa-sources"><span class="wa-sources-label">' +
      esc(t("المصادر من واتلي", "Sources from Wattly")) + "</span>" + chips +
      '<button type="button" class="wa-src-all" data-wa-sources>' +
      esc(t("كل المصادر", "All sources")) + " (" + list.length + ")</button></div>";
  }
  function sourcesDrawer(d) {
    var list = sourceList(d);
    var old = root.querySelector(".wa-src-modal"); if (old) old.remove();
    var rows = list.map(function (c) {
      var href = cardHref(c), img = safeImg(c.image_url || "");
      var kl = KIND_LABEL[c.type] || [c.type, c.type];
      var inner = (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">'
                       : '<span class="wa-card-ic" aria-hidden="true">✦</span>') +
        '<span class="wa-card-main"><b dir="auto">' + esc(c.title) + "</b>" +
        (c.subtitle ? '<span class="wa-card-sub" dir="auto">' + esc(c.subtitle) + "</span>" : "") +
        '<span class="wa-card-meta"><span class="wa-tag">' + esc(t(kl[0], kl[1])) + "</span>" +
        (c.price != null ? '<span class="wa-price">' + fmtPrice(c.price) + "</span>" : "") + "</span></span>";
      return href ? '<a class="wa-src-row" href="' + esc(href) + '">' + inner + "</a>"
                  : '<div class="wa-src-row">' + inner + "</div>";
    }).join("");
    var wrap = document.createElement("div");
    wrap.className = "wa-src-modal";
    wrap.innerHTML = '<div class="wa-backdrop"></div><div class="wa-src-panel" role="dialog" aria-modal="true">' +
      '<div class="wa-drawer-head"><b>' + esc(t("مصادر الرد", "Answer sources")) + "</b>" +
      '<button type="button" class="wa-x" data-wa-src-close aria-label="Close">✕</button></div>' +
      '<p class="wa-hint">' + esc(t("دي العناصر الحقيقية من واتلي اللي الرد اعتمد عليها — اضغط أي مصدر عشان تفتحه.",
        "These are the real Wattly items this answer is based on — tap any source to open it.")) + "</p>" +
      '<div class="wa-src-list">' + (rows || '<p class="wa-hint">' +
        esc(t("مفيش مصادر في الرد ده.", "No sources in this answer.")) + "</p>") + "</div></div>";
    root.appendChild(wrap);
    wrap.querySelector("[data-wa-src-close]").onclick = function () { wrap.remove(); };
    wrap.querySelector(".wa-backdrop").onclick = function () { wrap.remove(); };
  }
  function resultHtml(d, forMode, showFollowups) {
    var disclaimer = String((d && d.disclaimer) || "").trim() ||
      (forMode === "diagnose" ? t(
        "التشخيص ده إرشادي ومش بديل عن فني متخصص — لو في خطر (كهرباء/غاز/تسريب كبير) اقفل المصدر وكلم فني فورًا.",
        "This diagnosis is guidance, not a substitute for a qualified pro — if there's danger (electricity/gas/major leak), shut the source and call a pro now.") : "");
    var handoff = d && (d.handoff === true ||
        (d.handoff && typeof d.handoff === "object" && d.handoff.available === true))
      ? '<div class="wa-handoff"><b>' + esc(t("محتاج مساعدة بشرية؟", "Need a human?")) + "</b><p>" +
        esc(t("تقدر تكلّم دعم واتلي بنفسك من المجتمع — رسالة الدعم بـ ١ كوين لكل رسالة. مش هنبعت حاجة لوحدنا، إنت اللي هتكتب وتبعت.",
              "You can talk to Wattly support yourself from the community — support messages cost 1 coin each. We won't send anything for you; you write and send it.")) +
        '</p><a class="wa-btn" href="/community/messages">' +
        esc(t("كلّم الدعم (١ كوين/رسالة)", "Contact support (1 coin/message)")) + "</a></div>" : "";
    var rate = d && d.answer_id != null
      ? '<span class="wa-rate"><button type="button" class="wa-rate-btn" data-wa-rating="1" aria-label="' + esc(t("مفيد", "Helpful")) + '">👍</button>' +
        '<button type="button" class="wa-rate-btn" data-wa-rating="-1" aria-label="' + esc(t("مش مفيد", "Not helpful")) + '">👎</button>' +
        '<span class="wa-rate-note" role="status"></span></span>' : "";
    /* Follow-ups on the LATEST assistant reply only — never under
       every reply in the thread (2026-12-28). */
    var fups = showFollowups === false ? [] : followups(d, forMode);
    return sourcesHtml(d) +
      '<div class="wa-answer" dir="auto">' + linkify(String((d && d.answer) || "").trim()) + "</div>" +
      cardsHtml(d && d.cards, forMode) +
      (disclaimer ? '<p class="wa-note" dir="auto">' + esc(disclaimer) + "</p>" : "") +
      handoff +
      '<div class="wa-actrow"><button type="button" class="wa-act" data-wa-copy>' +
      esc(forMode === "write_post" ? t("انسخ المسودة", "Copy draft") : t("نسخ", "Copy")) + "</button>" +
      '<button type="button" class="wa-act" data-wa-regen>' + esc(t("رد تاني", "Regenerate")) + "</button>" +
      rate + "</div>" +
      (forMode === "write_post"
        ? '<p class="wa-hint">' + esc(t("مش هيتنشر حاجة لوحدها — انسخ المسودة وراجعها وانشرها بنفسك من المجتمع.",
            "Nothing is published automatically — copy the draft, review it, and post it yourself from the community.")) + "</p>" : "") +
      (fups.length
        ? '<div class="wa-followups"><span class="wa-sources-label">' + esc(t("كمّل بسؤال", "Follow up")) + "</span>" +
          fups.map(function (q) {
            return '<button type="button" class="wa-followup" data-wa-followup="' + esc(q) + '" dir="auto">' + esc(q) + "</button>";
          }).join("") + "</div>"
        : "");
  }
  function errorHtml(status, detail) {
    var msg = status === 401
      ? t("ميسو للمستخدمين المسجلين — سجّل دخولك بجوجل من المجتمع وكمل من هناك، أو حمّل التطبيق.",
          "Meso is for signed-in users — log in with Google in the community and continue there, or get the app.")
      : status === 429 ? t("وصلت لحد الأسئلة المسموح دلوقتي — استنى شوية وحاول تاني.",
          "You've hit the question limit for now — wait a bit and try again.")
      : (status === 503 || status === 502)
        ? t("ميسو مضغوط أو مش جاهز دلوقتي — استنى شوية وحاول تاني، سؤالك محفوظ في الصندوق.",
            "Meso is busy or not ready right now — wait a bit and retry; your question stays in the box.")
      : status === 422 ? t("السؤال محتاج يتظبط: اكتب رسالة أوضح وأقصر وحاول تاني.",
          "That question needs adjusting: write a clearer, shorter message and retry.")
      : (detail || t("حصلت مشكلة — حاول تاني.", "Something went wrong — please retry."));
    return '<div class="wa-error" role="alert"><b>' + esc(t("معرفناش نكمل", "We couldn't finish")) +
      '</b><p dir="auto">' + esc(msg) + "</p>" +
      (status === 401 ? '<a class="wa-btn" href="/community/assistant">' +
        esc(t("افتح ميسو في المجتمع", "Open Meso in the community")) + "</a>" : "") + "</div>";
  }
  function wireResult(box, d, turnData, turnEl) {
    var copy = box.querySelector("[data-wa-copy]");
    if (copy) copy.onclick = function () {
      var text = String((d && d.answer) || "");
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () {
        copy.textContent = t("اتنسخ ✓", "Copied ✓");
      }).catch(function () { /* manual copy */ });
    };
    var src = box.querySelector("[data-wa-sources]");
    if (src) src.onclick = function () { sourcesDrawer(d); };
    var regen = box.querySelector("[data-wa-regen]");
    if (regen) regen.onclick = function () { if (!busy) runAsk(turnEl, turnData, true); };
    box.querySelectorAll("[data-wa-followup]").forEach(function (b) {
      b.onclick = function () {
        if (busy) return;
        els.input.value = b.dataset.waFollowup.slice(0, MAX); syncCount(); submitAsk();
      };
    });
    box.querySelectorAll("[data-wa-rating]").forEach(function (b) {
      b.onclick = function () {
        var note = box.querySelector(".wa-rate-note");
        box.querySelectorAll("[data-wa-rating]").forEach(function (x) { x.disabled = true; });
        fetch(API + "/assistant/feedback", {
          method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ answer_id: d.answer_id, rating: +b.dataset.waRating })
        }).then(function (r) {
          if (!r.ok) throw { status: r.status };
          b.classList.add("picked");
          if (note) note.textContent = t("شكرًا، تقييمك وصل.", "Thanks — rating received.");
        }).catch(function (e) {
          box.querySelectorAll("[data-wa-rating]").forEach(function (x) { x.disabled = false; });
          if (note) note.textContent = e && e.status === 401
            ? t("سجّل دخولك من المجتمع عشان تقيّم.", "Log in via the community to rate.")
            : t("معرفناش نبعت التقييم — حاول تاني.", "Couldn't send the rating — try again.");
        });
      };
    });
    box.querySelectorAll("[data-wa-action]").forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.kind, title = b.dataset.title || "";
        /* Confirm first; existing community detail flow; no auto-pay. */
        var ok = window.confirm((title ? title + "\n\n" : "") + (k === "product"
          ? t("هنفتح صفحة المنتج في مجتمع واتلي عشان تراجع السعر والتفاصيل وتكمل بنفسك. مفيش دفع تلقائي، والدفع على الويب مقفول دلوقتي — الطلب بيكمل من تطبيق واتلي. تكمل؟",
              "We'll open the product page in Wattly Community so you can review price and details and continue yourself. No automatic payment — web checkout is closed; ordering completes in the Wattly app. Continue?")
          : t("هنفتح صفحة الخدمة في مجتمع واتلي عشان تراجع التفاصيل وتكلّم مقدّم الخدمة. مفيش حجز أو دفع تلقائي — الحجز والدفع بيتموا من تطبيق واتلي. تكمل؟",
              "We'll open the service page in Wattly Community to review details and message the provider. No automatic booking or payment — booking and payment happen in the Wattly app. Continue?")));
        if (ok) location.href = b.dataset.href;
      };
    });
  }
  /* Follow-ups belong to the latest reply only: sending another
     message removes every previous "Follow up" block at once,
     history renders them on the last turn only, and regenerating
     an older reply never brings its follow-ups back while a
     newer reply exists. */
  function stripFollowups(exceptTurn) {
    els.thread.querySelectorAll(".wa-followups").forEach(function (el) {
      if (!exceptTurn || !exceptTurn.contains(el)) el.remove();
    });
  }
  function renderTurn(turnData, isLatest) {
    var turn = document.createElement("div"); turn.className = "wa-turn";
    turn.innerHTML = '<div class="wa-user" dir="auto"></div><div class="wa-reply"></div>';
    turn.querySelector(".wa-user").textContent = turnData.q;
    var box = turn.querySelector(".wa-reply");
    if (turnData.d) {
      box.innerHTML = resultHtml(turnData.d, turnData.mode, isLatest);
      wireResult(box, turnData.d, turnData, turn);
    }
    els.thread.appendChild(turn); syncEmpty();
    return turn;
  }
  function openChat(id) {
    var c = chats.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    currentId = c.id; sessionId = c.session_id || ""; els.thread.innerHTML = "";
    c.turns.forEach(function (td, i) { renderTurn(td, i === c.turns.length - 1); });
    syncEmpty();
  }
  function runAsk(turnEl, turnData, isRegen) {
    if (busy) return;
    busy = true; els.send.disabled = true;
    var box = turnEl.querySelector(".wa-reply");
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var started = Date.now();
    var st = TOOL_STATUS[turnData.mode] || TOOL_STATUS.suggest;
    box.innerHTML = '<div class="wa-status" role="status"><span class="wa-dot" aria-hidden="true"></span>' +
      '<span data-wa-stage>' + esc(t(st[0], st[1])) + "</span>" +
      '<span class="wa-elapsed" dir="ltr">0s</span>' +
      (ctrl ? '<button type="button" class="wa-stop" data-wa-cancel>' + esc(t("إيقاف", "Stop")) + "</button>" : "") +
      "</div>";
    var stage = box.querySelector("[data-wa-stage]"), elapsed = box.querySelector(".wa-elapsed");
    var tick = setInterval(function () {
      var s = Math.round((Date.now() - started) / 1000);
      if (elapsed) elapsed.textContent = s + "s";
      if (stage && s >= 20) stage.textContent = t(
        "لسه شغال — النموذج المحلي بيكتب الرد…", "Still working — the local model is writing…");
      if (stage && s >= 60) stage.textContent = t(
        "طوّل شوية، ده طبيعي مع النموذج المحلي — تقدر توقف وتحاول تاني.",
        "It's taking a while, that's normal for the local model — you can stop and retry.");
    }, 1000);
    var cancelBtn = box.querySelector("[data-wa-cancel]");
    if (cancelBtn) cancelBtn.onclick = function () { if (ctrl) ctrl.abort(); };
    var body = { mode: turnData.mode, message: turnData.q.slice(0, 1000),
      language: lang(), surface: "website", detail: detail };
    if (privateMode) body.private = true;
    if (isRegen) body.regenerate = true;
    if (sessionId && !privateMode) body.session_id = sessionId;
    fetch(API + "/assistant/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.text().then(function (text) {
        var d = null; try { d = text ? JSON.parse(text) : null; } catch (e) { /* ignore */ }
        if (!r.ok) throw { status: r.status, detail: d && typeof d.detail === "string" ? d.detail : "" };
        return d;
      });
    }).then(function (d) {
      clearInterval(tick);
      if (d && d.session_id && !privateMode) sessionId = d.session_id;
      /* Progressive reveal of the arrived answer (not server streaming). */
      var answer = String((d && d.answer) || "").trim();
      box.innerHTML = '<div class="wa-answer" dir="auto"></div>' +
        '<div class="wa-status"><span class="wa-dot" aria-hidden="true"></span><span>' +
        esc(t("بيظهر الرد…", "Showing the answer…")) + "</span>" +
        '<button type="button" class="wa-stop" data-wa-reveal-stop>' + esc(t("إيقاف", "Stop")) + "</button></div>";
      var ansEl = box.querySelector(".wa-answer");
      return new Promise(function (resolve) {
        var i = 0, done = false;
        var step = Math.max(2, Math.ceil(answer.length / 60));
        var finish = function () { if (done) return; done = true; clearInterval(iv); resolve(d); };
        var iv = setInterval(function () {
          i += step;
          if (ansEl) ansEl.textContent = answer.slice(0, i);
          if (i >= answer.length) finish();
        }, 24);
        var sb = box.querySelector("[data-wa-reveal-stop]");
        if (sb) sb.onclick = finish;
        if (!answer) finish();
      });
    }).then(function (d) {
      box.innerHTML = resultHtml(d, turnData.mode, turnEl === els.thread.lastElementChild);
      wireResult(box, d, turnData, turnEl);
      turnData.d = { answer: d.answer, cards: d.cards, sources: d.sources,
        followups: d.followups, answer_id: d.answer_id,
        disclaimer: d.disclaimer, handoff: d.handoff, suggestions: d.suggestions };
      if (!privateMode) {
        var chat = chats.filter(function (c) { return c.id === currentId; })[0];
        if (!chat) {
          chat = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            title: turnData.q.slice(0, 80), session_id: "", turns: [] };
          currentId = chat.id; chats.unshift(chat);
        }
        chat.session_id = sessionId;
        if (!isRegen && chat.turns.indexOf(turnData) < 0) chat.turns.push(turnData);
        chat.turns = chat.turns.slice(-40);
        chats = [chat].concat(chats.filter(function (c) { return c.id !== chat.id; })).slice(0, 30);
      }
    }).catch(function (e) {
      clearInterval(tick);
      if (e && e.name === "AbortError") {
        box.innerHTML = '<p class="wa-hint" role="status">' +
          esc(t("وقّفت الطلب — اسأل تاني وقت ما تحب.", "Stopped — ask again whenever you're ready.")) + "</p>";
      } else if (e && e.status) {
        box.innerHTML = errorHtml(e.status, e.detail);
      } else {
        box.innerHTML = errorHtml(0, t("مش قادرين نوصل للسيرفر — اتأكد من النت وحاول تاني.",
          "Cannot reach the server — check your connection and retry."));
      }
    }).then(function () {
      stripFollowups(els.thread.lastElementChild);
      busy = false; els.send.disabled = false; els.input.focus();
    });
  }
  function submitAsk() {
    if (busy) return;
    var message = els.input.value.trim();
    if (!message) { els.input.focus(); return; }
    stripFollowups(null); /* previous replies lose their follow-ups now */
    var turnData = { mode: mode, q: message, d: null };
    var turn = renderTurn(turnData, true);
    els.input.value = ""; syncCount();
    turn.scrollIntoView({ behavior: "smooth", block: "nearest" });
    runAsk(turn, turnData, false);
  }
  els.form.addEventListener("submit", function (e) { e.preventDefault(); submitAsk(); });

  /* health is advisory only — never blocks asking */
  fetch(API + "/assistant/health", { headers: { "Accept": "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (h) {
      if (!h) throw new Error("no health");
      if (h.degraded || h.overloaded || h.status === "degraded" || h.status === "overloaded")
        els.health.innerHTML = '<p class="wa-error" role="status">' + esc(t(
          "ميسو شغال بوضع مخفّض دلوقتي بسبب الضغط — الردود ممكن تكون أبطأ أو أبسط من المعتاد. لو طولت، حاول بعد شوية.",
          "Meso is running in a reduced mode under load — answers may be slower or simpler than usual. If it takes too long, try again shortly.")) + "</p>";
      else if (h.enabled === false)
        els.health.innerHTML = '<p class="wa-error" role="status">' + esc(t(
          "ميسو متوقف حاليًا من الإدارة — جرّب بعدين.",
          "Meso is currently switched off by admin — try later.")) + "</p>";
      else if (h.model_ready === false)
        els.health.innerHTML = '<p class="wa-hint" role="status">' + esc(t(
          "النموذج لسه بيجهّز — أول رد ممكن يطوّل.",
          "The model is still warming up — the first answer may take longer.")) + "</p>";
    })
    .catch(function () {
      els.health.innerHTML = '<p class="wa-hint" role="status">' + esc(t(
        "مش قادرين نتأكد من حالة ميسو دلوقتي — تقدر تجرب تسأل عادي.",
        "We can't confirm Meso's status right now — you can still try asking.")) + "</p>";
    });

  renderStatic(); syncCount(); syncEmpty();
})();
