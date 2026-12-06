// Quantum Flare · page behaviour for the "Refraction" design.
// Motion rules: one easing family (expo out), inertial scroll, text rises from behind a mask, nothing blinks or bounces.
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var esc = function (x) { return String(x).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var expo = function (t) { return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); };
  document.documentElement.classList.add("js");

  // ---------- smooth, inertial scroll (Lenis, MIT, vendored) ----------
  var lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true });
    (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
  }
  function scrollToEl(el) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: el.id === "top" ? 0 : -10, duration: 1.6, easing: expo });
    else el.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) { var id = a.getAttribute("href").slice(1), el = id ? document.getElementById(id) : null; if (!el) return; e.preventDefault(); scrollToEl(el); history.replaceState(null, "", id === "top" ? location.pathname : "#" + id); });
  });

  // ---------- headings: each word rises from behind a mask ----------
  function split(node) {
    Array.prototype.slice.call(node.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
          var m = document.createElement("span"); m.className = "wm"; var w = document.createElement("span"); w.className = "w"; w.textContent = part; m.appendChild(w); frag.appendChild(m);
        });
        n.parentNode.replaceChild(frag, n);
      } else if (n.nodeType === 1) split(n);
    });
  }
  $$(".split").forEach(function (el) { split(el); $$(".w", el).forEach(function (w, i) { w.style.transitionDelay = (i * 0.06) + "s"; }); });
  $$(".sec[data-c]").forEach(function (s) { s.style.setProperty("--c", s.dataset.c); });

  // ---------- hero: the beam enters, hits the crystal, the spectrum opens, then the words rise ----------
  var heroEl = $("#top"), heroCv = $("#heroScene"), heroIn = $(".hero-in"), textTop = 0;
  function measure() { var k = $(".kicker"), hb = heroEl.getBoundingClientRect(); textTop = k ? k.getBoundingClientRect().top - hb.top : 0; }
  measure(); window.addEventListener("resize", measure); if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  function heroLayout(w, h) {
    var m = Math.min(w, h), ax = w / m;
    if (w <= 760 || h > w * 1.05) {
      var top = 64, avail = Math.max(120, (textTop || h * 0.55) - top - 8), cy = top + avail / 2;
      var s = Math.max(0.18, Math.min(0.46, avail * 0.58 / m));
      return { c: [0.06, (h / 2 - cy) / m], s: s, pane: [-s * 0.95, -s * 0.15], dir: [1, -0.22], rib: 0.024 };
    }
    return { c: [ax * 0.5 * 0.42, 0.06], s: 0.43, pane: [-0.43, -0.1], dir: [1, -0.27], rib: 0.019 };
  }
  var hero = window.QuantumScene && window.QuantumScene(heroCv, { layout: heroLayout, i: reduce ? 1 : 0, maxDpr: 2 });
  function lightUp() { heroEl.classList.add("lit"); $("h1.split").classList.add("in"); }
  if (hero) {
    hero.ready.then(function (h) {
      if (!h) { lightUp(); return; }
      heroCv.classList.add("on");
      if (reduce) { hero.state.i = 1; hero.draw(); lightUp(); return; }
      hero.play(); setTimeout(function () { hero.tween("i", 1, 2600); }, 250); setTimeout(lightUp, 1400);
    });
    heroEl.addEventListener("click", function (e) { if (e.target.closest("a,button")) return; if (hero.state.ready && hero.state.i > 0.95) hero.flare(); });
    window.addEventListener("pointermove", function (e) { hero.pointer((e.clientX / innerWidth - 0.5) * 2, -(e.clientY / innerHeight - 0.5) * 2); }, { passive: true });
    new IntersectionObserver(function (es) { es.forEach(function (x) { if (reduce) return; x.isIntersecting ? hero.play() : hero.pause(); }); }).observe(heroCv);
  } else lightUp();

  // ---------- scroll-linked motion: hero depth, spectrum rail, nav ----------
  var nav = $("#nav"), nm = $("#railNm"), rail = $(".rail"), lastY = 0;
  function onScroll() {
    var y = lenis ? lenis.scroll : scrollY, vh = innerHeight, H = document.documentElement.scrollHeight - vh, p = H > 0 ? clamp(y / H, 0, 1) : 0;
    nav.classList.toggle("solid", y > 40);
    nav.classList.toggle("hide", y > vh * 0.9 && y > lastY + 2 && !$("#links").classList.contains("open"));
    if (y < lastY - 2) nav.classList.remove("hide");
    lastY = y;
    rail.classList.toggle("show", y > vh * 0.6); rail.style.setProperty("--p", p.toFixed(4)); nm.textContent = Math.round(380 + p * 320) + " nm";
    if (y < vh * 1.3 && !reduce) {
      var k = clamp(y / vh, 0, 1.3);
      heroCv.style.transform = "translate3d(0," + (y * 0.3).toFixed(1) + "px,0) scale(" + (1 + k * 0.1).toFixed(4) + ")";
      if (heroCv.classList.contains("on")) heroCv.style.opacity = String(clamp(1 - k * 0.85, 0, 1));
      heroIn.style.transform = "translate3d(0," + (y * 0.16).toFixed(1) + "px,0)"; heroIn.style.opacity = String(clamp(1 - k * 1.25, 0, 1));
    }
    scrubField();
  }
  if (lenis) lenis.on("scroll", onScroll); else window.addEventListener("scroll", onScroll, { passive: true });

  // ---------- nav menu + active wavelength ----------
  var links = $("#links"), burger = $("#burger");
  burger.addEventListener("click", function () { var o = !links.classList.contains("open"); links.classList.toggle("open", o); burger.setAttribute("aria-expanded", String(o)); });
  $$("#links a").forEach(function (a) { a.addEventListener("click", function () { links.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); }); });
  var navIo = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) $$("#links a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("href") === "#" + x.target.id); }); }); }, { rootMargin: "-45% 0px -50% 0px" });
  ["why", "exposure", "scan", "token"].forEach(function (id) { var s = document.getElementById(id); if (s) navIo.observe(s); });

  // ---------- reveals ----------
  var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }); }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
  $$(".rv").forEach(function (el) {
    if (el.closest(".hero")) return;
    var sib = el.parentNode ? $$(":scope > .rv", el.parentNode) : [el], i = sib.indexOf(el);
    el.style.transitionDelay = (clamp(i, 0, 5) * 0.09) + "s"; io.observe(el);
  });
  var sio = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("seen"); sio.unobserve(x.target); } }); }, { threshold: 0.06 });
  $$(".sec").forEach(function (s) { sio.observe(s); });

  // ---------- counters ----------
  function countUp(el) {
    var end = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0), plain = el.dataset.plain, t0 = performance.now();
    (function step(now) { var k = Math.min(1, (now - t0) / 2000), v = end * expo(k); el.textContent = plain ? Math.round(v) : v.toFixed(dec); if (k < 1) requestAnimationFrame(step); })(t0);
  }
  var cio = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { countUp(x.target); cio.unobserve(x.target); } }); }, { threshold: 0.6 });
  $$("[data-count]").forEach(function (el) { reduce ? (el.textContent = el.dataset.count) : cio.observe(el); });

  // ---------- the field: 2,100 dots (10,000 BTC each); the light sweeps across as you scroll ----------
  var scrubField = function () {};
  (function field() {
    var cv = $("#field"); if (!cv) return;
    var ctx = cv.getContext("2d"), COLS = 60, ROWS = 35, N = COLS * ROWS, LIT = 690;
    var seed = 7; var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var dots = []; for (var i = 0; i < N; i++) dots.push({ lit: false, hue: rnd(), ph: rnd() * 6.28, sp: 0.6 + rnd() * 1.4 });
    var idx = dots.map(function (_, i) { return i; }); for (var j = N - 1; j > 0; j--) { var r = Math.floor(rnd() * (j + 1)), t = idx[j]; idx[j] = idx[r]; idx[r] = t; }
    for (var k = 0; k < LIT; k++) dots[idx[k]].lit = true;
    var spec = ["#8b5cff", "#3d8bff", "#3dd6ff", "#3dff8b", "#ffe83d", "#ff9a3d", "#ff6a5a"];
    var target = reduce ? 1.3 : 0, sweep = target, running = false;
    scrubField = function () { if (reduce) return; var r = cv.getBoundingClientRect(); target = clamp((innerHeight * 0.95 - r.top) / (innerHeight * 0.75), 0, 1) * 1.3; };
    function draw(now) {
      var d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== (w * d | 0) || cv.height !== (h * d | 0)) { cv.width = w * d | 0; cv.height = h * d | 0; }
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h);
      var gx = w / COLS, gy = h / ROWS, rad = Math.min(gx, gy) * 0.2, tt = now / 1000;
      sweep += (target - sweep) * 0.08;
      for (var i = 0; i < N; i++) {
        var c = i % COLS, r = (i / COLS) | 0, x = (c + 0.5) * gx, y = (r + 0.5) * gy, o = dots[i];
        var front = sweep * (COLS + ROWS) - (c + r * 0.6);
        if (o.lit && front > 0) {
          var a = Math.min(1, front / 6), tw = 0.6 + 0.4 * Math.sin(tt * o.sp + o.ph);
          ctx.fillStyle = spec[(o.hue * spec.length) | 0]; ctx.globalAlpha = 0.35 * a * tw; ctx.beginPath(); ctx.arc(x, y, rad * 2.6, 0, 6.283); ctx.fill();
          ctx.fillStyle = "#fff"; ctx.globalAlpha = a * (0.75 + 0.25 * tw); ctx.beginPath(); ctx.arc(x, y, rad * 1.05, 0, 6.283); ctx.fill();
        } else { ctx.globalAlpha = 1; ctx.fillStyle = front > 0 && front < 3 ? "#6a6a6a" : "#232323"; ctx.beginPath(); ctx.arc(x, y, rad * 0.8, 0, 6.283); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      if (sweep > 0.01 && sweep < 1.25) { var bx = (sweep * (COLS + ROWS) / 1.6) * gx; var g = ctx.createLinearGradient(bx - 80, 0, bx + 6, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,.14)"); ctx.fillStyle = g; ctx.fillRect(bx - 80, 0, 86, h); }
      if (running) requestAnimationFrame(draw);
    }
    var tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true; cv.parentNode.appendChild(tip);
    cv.addEventListener("pointermove", function (e) {
      var r = cv.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / r.width * COLS), rr = Math.floor((e.clientY - r.top) / r.height * ROWS);
      if (c < 0 || rr < 0 || c >= COLS || rr >= ROWS) { tip.hidden = true; return; }
      var o = dots[rr * COLS + c]; tip.hidden = false; tip.className = "tip" + (o.lit ? " lit" : "");
      tip.textContent = "10,000 BTC · " + (o.lit ? "key already public" : "key still hidden");
      tip.style.left = (e.clientX - r.left) + "px"; tip.style.top = (e.clientY - r.top) + "px";
    });
    cv.addEventListener("pointerleave", function () { tip.hidden = true; });
    new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting && !running) { running = true; scrubField(); requestAnimationFrame(draw); } else if (!x.isIntersecting) running = false; }); }, { threshold: 0 }).observe(cv);
  })();
  onScroll();

  // ---------- cursor: a point of light and a lagging ring (mouse only) ----------
  if (fine && !reduce) {
    var dot = document.createElement("div"), ring = document.createElement("div"); dot.className = "cur-dot"; ring.className = "cur-ring";
    document.body.appendChild(ring); document.body.appendChild(dot); document.documentElement.classList.add("has-cursor");
    var mx = -100, my = -100, rx = -100, ry = -100, shown = false;
    window.addEventListener("pointermove", function (e) { mx = e.clientX; my = e.clientY; if (!shown) { shown = true; rx = mx; ry = my; document.documentElement.classList.add("cur-on"); } }, { passive: true });
    document.addEventListener("pointerleave", function () { document.documentElement.classList.remove("cur-on"); shown = false; });
    (function follow() { rx += (mx - rx) * 0.16; ry += (my - ry) * 0.16; dot.style.transform = "translate3d(" + mx + "px," + my + "px,0)"; ring.style.transform = "translate3d(" + rx + "px," + ry + "px,0)"; requestAnimationFrame(follow); })();
    var hot = "a,button,summary,[data-try],.pane,#field";
    document.addEventListener("pointerover", function (e) {
      var t = e.target; ring.classList.toggle("big", !!t.closest(hot)); ring.classList.toggle("text", !!t.closest("input")); dot.classList.toggle("text", !!t.closest("input"));
      ring.classList.toggle("tap", !!t.closest("#top") && !t.closest("a,button,.nav"));
    });
    // magnetic buttons
    $$(".btn").forEach(function (b) {
      b.addEventListener("pointermove", function (e) { var r = b.getBoundingClientRect(); b.style.transform = "translate(" + ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + "px," + ((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1) + "px)"; });
      b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    });
    // glass panes tilt toward the cursor, the glare follows it
    $$(".pane").forEach(function (p) {
      p.addEventListener("pointermove", function (e) { var r = p.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; p.style.setProperty("--gx", (x * 100).toFixed(1) + "%"); p.style.setProperty("--gy", (y * 100).toFixed(1) + "%"); p.style.transform = "perspective(900px) rotateX(" + ((0.5 - y) * 7).toFixed(2) + "deg) rotateY(" + ((x - 0.5) * 9).toFixed(2) + "deg) translateY(-4px)"; });
      p.addEventListener("pointerleave", function () { p.style.transform = ""; });
    });
  }

  // ---------- leaving for another page: a curtain of light ----------
  var curtain = document.createElement("div"); curtain.className = "curtain"; curtain.setAttribute("aria-hidden", "true"); document.body.appendChild(curtain);
  $$('a[href^="/"]').forEach(function (a) {
    if (a.target === "_blank" || /\.(txt|json|xml)$/.test(a.getAttribute("href"))) return;
    a.addEventListener("click", function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || reduce) return; e.preventDefault(); curtain.classList.add("go"); setTimeout(function () { location.href = a.href; }, 650); });
  });
  window.addEventListener("pageshow", function () { curtain.classList.remove("go"); });

  // ---------- scanner: the crystal behind glass; light breaks through only when the key is out ----------
  var scanCv = $("#scanScene"), tag = $("#scanTag");
  var sc = window.QuantumScene && window.QuantumScene(scanCv, { beam: 0, i: 1, t: 3, maxDpr: 2, layout: function () { return { c: [0.02, 0.0], s: 0.42, pane: [-0.5, 0.02], dir: [1, -0.3], rib: 0.026 }; } });
  if (sc) {
    sc.state.e = -0.35;
    new IntersectionObserver(function (es) { es.forEach(function (x) { if (reduce) { sc.ready.then(function () { sc.draw(); }); return; } x.isIntersecting ? sc.play() : sc.pause(); }); }).observe(scanCv);
    scanCv.parentNode.addEventListener("pointermove", function (e) { var r = scanCv.getBoundingClientRect(); sc.pointer(((e.clientX - r.left) / r.width - 0.5) * 2, -((e.clientY - r.top) / r.height - 0.5) * 2); });
  }
  var form = $("#scanForm"), input = $("#addr"), out = $("#result");
  $$("[data-try]").forEach(function (b) { b.addEventListener("click", function () { input.value = b.dataset.try; form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit")); }); });
  function show(html, cls) {
    out.hidden = false; out.className = "result " + (cls || ""); out.innerHTML = html;
    out.classList.remove("enter"); void out.offsetWidth; out.classList.add("enter");
    if (lenis) lenis.resize();
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var a = input.value.trim(); if (!a) { input.focus(); return; }
    var slab = $(".slab"); slab.classList.add("busy"); var btn = $("button[type=submit]", form); btn.disabled = true;
    var done = function () { slab.classList.remove("busy"); btn.disabled = false; };
    show('<p class="verdict">Reading five chains…</p>', "pending"); tag.textContent = "Reading the chain";
    if (sc) sc.tween("e", 0, 700);
    fetch("/api/exposure?address=" + encodeURIComponent(a)).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (x) {
      var j = x.j; done();
      if (!x.ok) { show('<p class="verdict">' + esc(j.error || "Could not read that address.") + "</p>"); tag.textContent = "Not an address"; if (sc) sc.tween("e", -0.35, 900); return; }
      var chains = j.chains || [], silent = chains.length && chains.every(function (c) { return c.error; });
      if (silent) { show('<p class="verdict">No chain answered. <em>Try again in a moment.</em></p><p>The public nodes did not reply. Nothing was counted.</p>'); tag.textContent = "No answer"; if (sc) sc.tween("e", -0.35, 900); return; }
      var rows = chains.map(function (c, i) {
        var s = c.error ? "no answer" : c.contract ? "contract, no key" : c.exposed ? (c.spent != null ? (c.spent ? "spent " + n(c.spent) + "× · key out" : "taproot · key out") : "key out · " + n(c.nonce) + " tx") : "key hidden";
        var bal = !c.error && c.balance > 0 ? '<i>' + amt(c.balance) + " " + esc(c.sym || "") + "</i>" : "";
        return '<div class="chain' + (c.exposed ? " on" : "") + (c.error ? " off" : "") + '" style="--i:' + i + '"><b>' + esc(c.name) + "</b><span>" + esc(s) + "</span>" + bal + "</div>";
      }).join("");
      var hot = !!j.exposed && j.kind !== "burn" && j.kind !== "contract";
      var head = j.kind === "burn" ? "A burn address. <em>Nobody holds its key.</em>" : j.kind === "contract" ? "A contract. <em>No private key to crack.</em>" :
        hot ? "Exposed. <em>Its key is in the light.</em>" : "Hidden. <em>Its key is still in the dark.</em>";
      var lit = {}; chains.forEach(function (c) { if (c.exposed && c.balance > 0) lit[c.sym] = (lit[c.sym] || 0) + c.balance; });
      var litTxt = Object.keys(lit).map(function (k) { return amt(lit[k]) + " " + k; }).join(" + ");
      var tip = hot ? (litTxt ? litTxt + " sits behind this exposed key. " : "") + "Funds here would be among the first a quantum computer could reach. A fresh address that has never spent keeps its key hidden." : "Keep it that way: once an address spends, its key becomes public.";
      var who = '<p class="who">' + (j.ens ? "<b>" + esc(j.ens) + "</b> → " : "") + esc(short(j.address)) + "</p>";
      show(who + '<p class="verdict">' + head + "</p><p>" + esc(tip) + '</p><div class="chains">' + rows + "</div>" + shareLink(hot, j.kind), hot ? "exposed" : "hidden");
      tag.textContent = hot ? "Key exposed · light passes" : "Key hidden · glass holds";
      if (sc) sc.tween("e", hot ? 1 : -1, 1400);
      loadStats();
    }).catch(function () { done(); show('<p class="verdict">Network error. Try again.</p>'); tag.textContent = "Waiting for a wallet"; });
  });

  function amt(x) { x = Number(x) || 0; return x === 0 ? "0" : x < 0.0001 ? "<0.0001" : x.toLocaleString("en-US", { maximumFractionDigits: x < 1 ? 4 : x < 1000 ? 3 : 0 }); }
  function short(a) { a = String(a || ""); return a.length > 20 ? a.slice(0, 8) + "…" + a.slice(-6) : a; }
  function shareLink(hot, kind) {
    if (kind === "burn" || kind === "contract") return "";
    var txt = hot ? "My wallet is already in the light. Its public key is on chain, waiting for a quantum machine.\n\nCheck yours before the flare:" : "My wallet is still in the dark. Its key is hidden from a quantum machine, for now.\n\nCheck yours before the flare:";
    var u = "https://x.com/intent/post?text=" + encodeURIComponent(txt) + "&url=" + encodeURIComponent("https://quantumflare.fun") + "&via=quantumflarefun";
    return '<a class="share" href="' + u + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.3L6.4 22H3.3l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20z"/></svg>Share your result</a>';
  }

  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var t = b.getAttribute("data-copy"), a = ($("#addr") || {}).value || ""; a = a.trim();
      if (/^0x[0-9a-fA-F]{40}$/.test(a) || /^(bc1|[13])[0-9a-zA-Z]{20,}$/.test(a) || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.eth$/i.test(a)) t += a;
      try { navigator.clipboard.writeText(t.trim()); b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1400); } catch (e) {}
    });
  });

  // ---------- live: CA, burns, scans ----------
  var n = function (x, d) { return Number(x || 0).toLocaleString("en-US", { maximumFractionDigits: d || 0 }); };
  function loadStats() {
    fetch("/api/stats", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      var sc2 = $("[data-scans]"); if (sc2) { sc2.textContent = n(s.scans); sc2.parentNode.classList.toggle("none", !s.scans); } var sw = $("[data-scans-word]"); if (sw) sw.textContent = s.scans === 1 ? "wallet" : "wallets";
      var sx = $("[data-exposed]"); if (sx) sx.textContent = s.scans >= 5 ? " · " + Math.round((s.exposed || 0) / s.scans * 100) + "% already in the light" : "";
      var t = s.token || {};
      if (t.live && t.ca) {
        $$("[data-ca]").forEach(function (el) { el.textContent = "CA " + t.ca.slice(0, 6) + "…" + t.ca.slice(-4); el.title = "Copy " + t.ca; el.style.cursor = "pointer"; el.onclick = function () { try { navigator.clipboard.writeText(t.ca); el.textContent = "Copied"; setTimeout(loadStats, 1200); } catch (e) {} }; });
        var full = $("[data-ca-full]"); if (full) full.textContent = t.ca;
        var bd = $("[data-burned]"); if (bd) bd.textContent = t.burnedPct != null ? t.burnedPct.toFixed(2) + "%" : "—";
        var bs = $("[data-burns]"); if (bs) bs.textContent = n((t.totals || {}).burns);
        var buy = $("[data-buy]"); if (buy && t.buy) { buy.href = t.buy; buy.textContent = "Buy on Pons ↗"; buy.removeAttribute("aria-disabled"); buy.target = "_blank"; buy.rel = "noopener"; }
      }
    }).catch(function () {});
  }
  loadStats(); setInterval(function () { if (!document.hidden) loadStats(); }, 20000);
})();
