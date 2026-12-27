"use strict";
/* Wattly Assistant (Qwen) on the main website — guest-safe panel.
   POST https://api.wattlyapp.store/api/v1/assistant/ask
   {mode,message,language,surface:"website",session_id?} (no token on the
   website: if the backend requires login it answers 401 and we show a
   clear login-in-community message). GET /assistant/health advisory.
   POST /assistant/feedback {answer_id,rating:1|-1}.
   Privacy: public Wattly info only, never other people's private data.
   write_post = draft to copy, never auto-published. Card actions confirm
   first and open existing community detail flows — no auto-pay.
   Product cards render ONLY from backend cards[] (real DB products):
   type+positive id+title+finite price required, canonical
   /community/product/<id> link, no invented stock/seller/discount. */
(function () {
  var API = "https://api.wattlyapp.store/api/v1";
  var root = document.getElementById("wattly-assistant");
  if (!root) return;
  var lang = function () { return document.documentElement.lang === "en" ? "en" : "ar"; };
  var t = function (ar, en) { return lang() === "ar" ? ar : en; };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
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
      "قول عايز تنشر إيه والمساعد هيكتبلك مسودة تراجعها بنفسك.",
      "Say what you want to post — the assistant drafts it for your review."]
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
  var mode = "suggest", sessionId = "", busy = false, ctrl = null;

  root.innerHTML =
    '<div class="wa-head"><span class="wa-ic" aria-hidden="true">✦</span><div class="wa-grow">' +
    "<h2 data-wa-i18n></h2><p data-wa-sub></p></div></div>" +
    '<p class="wa-note" data-wa-privacy></p>' +
    '<div class="wa-health" role="status"></div>' +
    '<div class="wa-modes" role="tablist"></div>' +
    '<div class="wa-suggest"></div>' +
    '<form class="wa-form"><label class="wa-label" for="wa-input"></label>' +
    '<textarea id="wa-input" rows="4" maxlength="2000" dir="auto"></textarea>' +
    '<p class="wa-sensitive" role="note"></p>' +
    '<div class="wa-row"><button class="wa-send" type="submit"></button>' +
    '<button class="wa-clear" type="button" hidden></button>' +
    '<span class="wa-count" dir="ltr">0 / 2000</span></div></form>' +
    '<div class="wa-thread" aria-live="polite"></div>';

  var els = {
    title: root.querySelector("[data-wa-i18n]"), sub: root.querySelector("[data-wa-sub]"),
    privacy: root.querySelector("[data-wa-privacy]"), health: root.querySelector(".wa-health"),
    modes: root.querySelector(".wa-modes"), suggest: root.querySelector(".wa-suggest"),
    form: root.querySelector(".wa-form"), label: root.querySelector(".wa-label"),
    input: root.querySelector("#wa-input"), sensitive: root.querySelector(".wa-sensitive"),
    send: root.querySelector(".wa-send"), clear: root.querySelector(".wa-clear"),
    count: root.querySelector(".wa-count"), thread: root.querySelector(".wa-thread")
  };

  function renderStatic() {
    els.title.textContent = t("اسأل مساعد واتلي", "Ask the Wattly assistant");
    els.sub.textContent = t(
      "بيقترح منتجات وفنيين من واتلي، يشخّص مشاكل البيت، يلخّص، ويساعدك تكتب منشور. الردود من نموذج محلي وممكن تاخد وقت.",
      "Suggests Wattly products and pros, diagnoses home problems, summarizes, and helps you write posts. Answers come from a local model and can take a while.");
    els.privacy.textContent = t(
      "المساعد بيستخدم معلومات واتلي العامة بس، ومش بيظهر بيانات خاصة لحد.",
      "The assistant uses public Wattly information only and never shows anyone's private data.");
    els.label.textContent = t("سؤالك", "Your question");
    els.sensitive.textContent = t(
      "⚠ متشاركش بيانات حساسة: كلمات سر، أرقام بطاقات/حسابات، أو بيانات شخصية لحد تاني. المحادثة بتفضل في الصفحة دي وتقدر تمسحها في أي وقت.",
      "⚠ Don't share sensitive data: passwords, card/account numbers, or anyone else's personal details. The conversation stays on this page and you can clear it anytime.");
    els.send.textContent = t("✦ اسأل المساعد", "✦ Ask the assistant");
    els.clear.textContent = t("امسح المحادثة", "Clear conversation");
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
    els.suggest.innerHTML = (SUGGESTIONS[mode] || []).map(function (pair) {
      var q = t(pair[0], pair[1]);
      return '<button type="button" class="wa-chip" data-wa-q="' + esc(q) + '">' + esc(q) + "</button>";
    }).join("");
    els.suggest.querySelectorAll("[data-wa-q]").forEach(function (b) {
      b.onclick = function () { els.input.value = b.dataset.waQ; syncCount(); ask(); };
    });
  }
  function syncCount() { els.count.textContent = els.input.value.length + " / 2000"; }
  els.input.addEventListener("input", syncCount);
  document.querySelectorAll("[data-set-language]").forEach(function (b) {
    b.addEventListener("click", function () { setTimeout(renderStatic, 0); });
  });
  els.clear.onclick = function () {
    els.thread.innerHTML = ""; sessionId = ""; els.clear.hidden = true; els.input.focus();
  };

  function safeHref(card) {
    var u = typeof card.url === "string" ? card.url.trim() : "";
    if (/^\/(community|post|auction|tender|service|product|deal|review|profile|group)\/[\w\-/?=&%#]*$/.test(u)) return u;
    try {
      var p = new URL(u);
      if (p.protocol === "https:" && (p.hostname === "wattlyapp.store" || p.hostname.endsWith(".wattlyapp.store")) && !p.username)
        return p.href;
    } catch (e) { /* fall through */ }
    var k = String(card.type || "").toLowerCase();
    if (card.id != null && ["post", "auction", "tender", "service", "product", "deal", "review"].indexOf(k) >= 0)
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
       (and every routable kind) so no fake/external product link renders. */
    if (["post", "auction", "tender", "service", "product", "deal", "review"].indexOf(c.type) >= 0)
      return "/community/" + c.type + "/" + c.id;
    if ((c.type === "technician" || c.type === "provider") && c.username)
      return "/community/profile/" + encodeURIComponent(c.username);
    if (c.type === "technician" || c.type === "provider") return safeHref(c);
    return "";
  }
  function cardHtml(c) {
    var href = cardHref(c), img = safeImg(c.image_url || "");
    var isProduct = c.type === "product";
    var action = ((isProduct || c.type === "service" || c.type === "technician" ||
                   c.type === "provider") && href)
      ? '<button type="button" class="wa-card-btn" data-wa-action data-kind="' + esc(c.type) +
        '" data-href="' + esc(href) + '" data-title="' + esc(c.title) + '">' +
        esc(isProduct ? t("ضيف للسلة / اطلب", "Add to cart / order")
                      : t("احجز / كلّم الفني", "Book / contact pro")) + "</button>" : "";
    var inner = (img ? '<img src="' + esc(img) + '" alt="' + esc(c.title) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">'
                     : '<span class="wa-card-ic" aria-hidden="true">✦</span>') +
      '<span class="wa-card-main"><b dir="auto">' + esc(c.title) + "</b>" +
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
        '</span></div><div class="wa-cards">' + products.map(cardHtml).join("") + "</div></div>";
    } else if (forMode === "suggest") {
      html += '<p class="wa-no-products" role="status">' + esc(t(
        "ملقيناش منتجات مؤكدة من كتالوج واتلي مطابقة لطلبك في الرد ده — جرّب توصف المنتج بكلمات تانية أو دوّر في المجتمع.",
        "No confirmed Wattly catalog products matched this answer — try describing the product differently or search the community.")) + "</p>";
    }
    if (others.length)
      html += '<div class="wa-cards">' + others.map(cardHtml).join("") + "</div>";
    return html;
  }
  function resultHtml(d, forMode) {
    var disclaimer = String((d && d.disclaimer) || "").trim() ||
      (forMode === "diagnose" ? t(
        "التشخيص ده إرشادي ومش بديل عن فني متخصص — لو في خطر (كهرباء/غاز/تسريب كبير) اقفل المصدر وكلم فني فورًا.",
        "This diagnosis is guidance, not a substitute for a qualified pro — if there's danger (electricity/gas/major leak), shut the source and call a pro now.") : "");
    var handoff = d && d.handoff
      ? '<div class="wa-handoff"><b>' + esc(t("محتاج مساعدة بشرية؟", "Need a human?")) + "</b><p>" +
        esc(t("تقدر تكلّم دعم واتلي بنفسك من المجتمع — رسالة الدعم بـ ١ كوين لكل رسالة. مش هنبعت حاجة لوحدنا، إنت اللي هتكتب وتبعت.",
              "You can talk to Wattly support yourself from the community — support messages cost 1 coin each. We won't send anything for you; you write and send it.")) +
        '</p><a class="wa-btn" href="/community/messages">' +
        esc(t("كلّم الدعم (١ كوين/رسالة)", "Contact support (1 coin/message)")) + "</a></div>" : "";
    var rate = d && d.answer_id != null
      ? '<div class="wa-rate"><span>' + esc(t("الرد ده مفيد؟", "Was this helpful?")) + "</span>" +
        '<button type="button" class="wa-rate-btn" data-wa-rating="1" aria-label="' + esc(t("مفيد", "Helpful")) + '">👍</button>' +
        '<button type="button" class="wa-rate-btn" data-wa-rating="-1" aria-label="' + esc(t("مش مفيد", "Not helpful")) + '">👎</button>' +
        '<span class="wa-rate-note" role="status"></span></div>' : "";
    return '<div class="wa-answer" dir="auto">' + linkify(String((d && d.answer) || "").trim()) + "</div>" +
      cardsHtml(d && d.cards, forMode) +
      (disclaimer ? '<p class="wa-note" dir="auto">' + esc(disclaimer) + "</p>" : "") +
      '<div class="wa-meta">' + (d && d.cached ? '<span class="wa-tag">' + esc(t("رد محفوظ", "Cached answer")) + "</span>" : "") +
      (d && d.model ? '<span dir="ltr">' + esc(d.model) + "</span>" : "") + "</div>" +
      handoff + rate +
      '<div class="wa-row"><button type="button" class="wa-btn ghost" data-wa-copy>' +
      esc(forMode === "write_post" ? t("انسخ المسودة", "Copy draft") : t("انسخ الرد", "Copy answer")) + "</button>" +
      (forMode === "write_post"
        ? '<span class="wa-hint">' + esc(t("مش هيتنشر حاجة لوحدها — انسخ المسودة وراجعها وانشرها بنفسك من المجتمع.",
            "Nothing is published automatically — copy the draft, review it, and post it yourself from the community.")) + "</span>" : "") +
      "</div>";
  }
  function errorHtml(status, detail) {
    var msg = status === 401
      ? t("مساعد واتلي للمستخدمين المسجلين — سجّل دخولك بجوجل من المجتمع وكمل من هناك، أو حمّل التطبيق.",
          "The Wattly assistant is for signed-in users — log in with Google in the community and continue there, or get the app.")
      : status === 429 ? t("وصلت لحد الأسئلة المسموح دلوقتي — استنى شوية وحاول تاني.",
          "You've hit the question limit for now — wait a bit and try again.")
      : (status === 503 || status === 502)
        ? t("المساعد مضغوط أو مش جاهز دلوقتي (النموذج بيجهّز/في ضغط عليه) — استنى شوية وحاول تاني، سؤالك محفوظ في الصندوق.",
            "The assistant is overloaded or not ready right now (model warming up / under load) — wait a bit and retry; your question stays in the box.")
      : status === 422 ? t("السؤال محتاج يتظبط: اكتب رسالة أوضح وأقصر وحاول تاني.",
          "That question needs adjusting: write a clearer, shorter message and retry.")
      : (detail || t("حصلت مشكلة — حاول تاني.", "Something went wrong — please retry."));
    return '<div class="wa-error" role="alert"><b>' + esc(t("معرفناش نكمل", "We couldn't finish")) +
      '</b><p dir="auto">' + esc(msg) + "</p>" +
      (status === 401 ? '<a class="wa-btn" href="/community/assistant">' +
        esc(t("افتح المساعد في المجتمع", "Open the assistant in the community")) + "</a>" : "") + "</div>";
  }
  function wireResult(box, d) {
    var copy = box.querySelector("[data-wa-copy]");
    if (copy) copy.onclick = function () {
      var text = String((d && d.answer) || "");
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () {
        copy.textContent = t("اتنسخ ✓", "Copied ✓");
      }).catch(function () { /* manual copy */ });
    };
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

  function ask() {
    if (busy) return;
    var message = els.input.value.trim();
    if (!message) { els.input.focus(); return; }
    busy = true; els.send.disabled = true;
    var turn = document.createElement("div"); turn.className = "wa-turn";
    turn.innerHTML = '<div class="wa-user" dir="auto"></div><div class="wa-reply"></div>';
    turn.querySelector(".wa-user").textContent = message;
    els.thread.appendChild(turn);
    els.clear.hidden = false;
    var box = turn.querySelector(".wa-reply");
    ctrl = ("AbortController" in window) ? new AbortController() : null;
    var started = Date.now();
    box.innerHTML = '<div class="wa-loading" role="status"><span class="wa-spin" aria-hidden="true"></span>' +
      '<span data-wa-stage>' + esc(t("المساعد بيفكر… النموذج ممكن ياخد وقت، خصوصًا أول مرة.",
        "The assistant is thinking… the model can take a while, especially the first time.")) + "</span>" +
      '<span class="wa-elapsed" dir="ltr">0s</span>' +
      (ctrl ? '<button type="button" class="wa-btn ghost" data-wa-cancel>' + esc(t("إلغاء", "Cancel")) + "</button>" : "") +
      "</div>";
    var stage = box.querySelector("[data-wa-stage]"), elapsed = box.querySelector(".wa-elapsed");
    var tick = setInterval(function () {
      var s = Math.round((Date.now() - started) / 1000);
      if (elapsed) elapsed.textContent = s + "s";
      if (stage && s >= 20) stage.textContent = t(
        "لسه شغال — بيدوّر في منتجات وخدمات واتلي وبيكتب الرد…",
        "Still working — searching Wattly products/services and writing the answer…");
      if (stage && s >= 60) stage.textContent = t(
        "طوّل شوية، ده طبيعي مع النموذج المحلي — تقدر تلغي وتحاول تاني.",
        "It's taking a while, that's normal for the local model — you can cancel and retry.");
    }, 1000);
    var cancelBtn = box.querySelector("[data-wa-cancel]");
    if (cancelBtn) cancelBtn.onclick = function () { if (ctrl) ctrl.abort(); };
    var body = { mode: mode, message: message, language: lang(), surface: "website" };
    if (sessionId) body.session_id = sessionId;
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
      if (d && d.session_id) sessionId = d.session_id;
      box.innerHTML = resultHtml(d, mode);
      wireResult(box, d);
      els.input.value = ""; syncCount();
    }).catch(function (e) {
      clearInterval(tick);
      if (e && e.name === "AbortError") {
        box.innerHTML = '<p class="wa-hint" role="status">' +
          esc(t("اتلغى الطلب — اسأل تاني وقت ما تحب.", "Request cancelled — ask again whenever you're ready.")) + "</p>";
      } else if (e && e.status) {
        box.innerHTML = errorHtml(e.status, e.detail);
      } else {
        box.innerHTML = errorHtml(0, t("مش قادرين نوصل للسيرفر — اتأكد من النت وحاول تاني.",
          "Cannot reach the server — check your connection and retry."));
      }
    }).then(function () {
      busy = false; els.send.disabled = false; els.input.focus();
    });
  }
  els.form.addEventListener("submit", function (e) { e.preventDefault(); ask(); });

  /* health is advisory only — never blocks asking */
  fetch(API + "/assistant/health", { headers: { "Accept": "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (h) {
      if (!h) throw new Error("no health");
      if (h.degraded || h.overloaded || h.status === "degraded" || h.status === "overloaded")
        els.health.innerHTML = '<p class="wa-error" role="status">' + esc(t(
          "المساعد شغال بوضع مخفّض دلوقتي بسبب الضغط — الردود ممكن تكون أبطأ أو أبسط من المعتاد. لو طولت، حاول بعد شوية.",
          "The assistant is running in a reduced mode under load — answers may be slower or simpler than usual. If it takes too long, try again shortly.")) + "</p>";
      else if (h.enabled === false)
        els.health.innerHTML = '<p class="wa-error" role="status">' + esc(t(
          "المساعد متوقف حاليًا من الإدارة — جرّب بعدين.",
          "The assistant is currently switched off by admin — try later.")) + "</p>";
      else if (h.model_ready === false)
        els.health.innerHTML = '<p class="wa-hint" role="status">' + esc(t(
          "النموذج لسه بيجهّز — أول رد ممكن يطوّل.",
          "The model is still warming up — the first answer may take longer.")) + "</p>";
    })
    .catch(function () {
      els.health.innerHTML = '<p class="wa-hint" role="status">' + esc(t(
        "مش قادرين نتأكد من حالة المساعد دلوقتي — تقدر تجرب تسأل عادي.",
        "We can't confirm the assistant's status right now — you can still try asking.")) + "</p>";
    });

  renderStatic(); syncCount();
})();
