/* ==========================================================================
   壮美岭南 · 视觉特效层 fx.js（独立装饰脚本）
   - 只做视觉增强：preloader 跳过、Hero 视差 + 浮尘粒子、顶部进度条、
     header 下滑收起、卡片 spotlight / 轻 tilt、图片渐显、地图光点 / 路线装饰、
     音乐均衡器、统计数字 count-up。不修改 app.js 任何业务逻辑。
   - scroll / pointer 监听全部 passive + rAF 节流；粒子与视差在离屏 / 隐藏 /
     prefers-reduced-motion 下暂停或禁用。所有入口 try/catch 隔离，自身不抛错。
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var SVGNS = 'http://www.w3.org/2000/svg';

  var REDUCE = false, FINE = false;
  try { REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  try { FINE = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (e) {}

  var raf = window.requestAnimationFrame
    ? window.requestAnimationFrame.bind(window)
    : function (fn) { return setTimeout(function () { fn(Date.now()); }, 16); };

  function $(sel, r) { return (r || doc).querySelector(sel); }
  function $$(sel, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function safe(fn) { try { return fn(); } catch (e) { return null; } }
  function on(target, type, fn, opts) {
    if (!target || !target.addEventListener) return;
    try { target.addEventListener(type, fn, opts || false); }
    catch (e) { try { target.addEventListener(type, fn, false); } catch (e2) {} }
  }
  function afterApp(fn) {
    var fired = false;
    function run() { if (fired) return; fired = true; setTimeout(fn, 80); }
    if (doc.readyState === 'complete') { run(); return; }
    on(doc, 'DOMContentLoaded', run);
    on(window, 'load', run);
    setTimeout(run, 1200);
  }

  root.classList.add('js-fx');

  /* ============================== 1. Preloader ============================== */
  function initPreloader() {
    var pre = $('#fxPreloader');
    if (!pre) return;
    if (REDUCE) { if (pre.parentNode) pre.parentNode.removeChild(pre); return; }
    var done = false;
    function stop() {
      window.removeEventListener('pointerdown', skip, true);
      window.removeEventListener('keydown', skip, true);
      window.removeEventListener('wheel', skip, true);
      window.removeEventListener('touchstart', skip, true);
    }
    function skip() {
      if (done) return;
      done = true;
      stop();
      root.classList.add('fx-skip');
      pre.classList.add('is-skip');
      setTimeout(function () { if (pre.parentNode) pre.parentNode.removeChild(pre); }, 240);
    }
    function finish() {
      if (done) return;
      done = true;
      stop();
      if (pre.parentNode) pre.parentNode.removeChild(pre);
    }
    on(window, 'pointerdown', skip, { passive: true, capture: true });
    on(window, 'keydown', skip, { passive: true, capture: true });
    on(window, 'wheel', skip, { passive: true, capture: true });
    on(window, 'touchstart', skip, { passive: true, capture: true });
    on(pre, 'animationend', function (e) {
      if (e.target === pre && e.animationName === 'fxPreOut') finish();
    });
    setTimeout(finish, 820);
  }

  /* ============================== 2. Hero 统计 count-up ============================== */
  function initStats() {
    var D = window.LN_DATA;
    if (!D) return;
    function count(v) { return typeof v === 'number' && isFinite(v) && v >= 0; }
    var jobs = [];
    function add(sel, target) {
      var el = $(sel);
      if (!el || !count(target)) return;
      jobs.push({ el: el, target: Math.round(target) });
    }
    // 省区数 = provinces 中有景点的省区数（无则退化为总省区数）
    var ids = {}, withSpots = 0;
    (D.spots || []).forEach(function (s) {
      if (s && s.provinceId && !ids[s.provinceId]) { ids[s.provinceId] = 1; withSpots++; }
    });
    if (!withSpots) withSpots = (D.provinces || []).length;
    add('#statProvinces', withSpots);
    add('#statSpots', (D.spots || []).length);
    add('#statRoutes', (D.routes || []).length);
    add('#statTreasures', (D.culture || []).length + (D.foods || []).length + (D.products || []).length);
    if (!jobs.length) return;

    if (REDUCE) {
      jobs.forEach(function (j) { j.el.textContent = String(j.target); });
      return;
    }
    // 在 hero 数据条升起前先归零，避免先闪终值；随后从 0 缓动到实际数量
    jobs.forEach(function (j) { j.el.textContent = '0'; });
    var DUR = 1050, start = 0;
    function step(ts) {
      var t = typeof ts === 'number' ? ts : now();
      if (!start) start = t;
      var p = clamp((t - start) / DUR, 0, 1);
      var e = 1 - Math.pow(1 - p, 3);
      jobs.forEach(function (j) { j.el.textContent = String(Math.round(j.target * e)); });
      if (p < 1) raf(step);
      else jobs.forEach(function (j) { j.el.textContent = String(j.target); });
    }
    setTimeout(function () { raf(step); }, 1250);
  }

  /* ============================== 3. Hero 视差 + 浮尘粒子 ============================== */
  var heroApi = null;
  function initHeroFx() {
    var hero = $('#home');
    if (!hero || REDUCE) return null;
    var media = $('.hero-media', hero);
    var content = $('.hero-content', hero);
    var canvas = $('#fxParticles', hero);

    var tX = 0, tY = 0, cX = 0, cY = 0, sY = window.pageYOffset || 0;
    var dirty = true, rafId = 0, visible = true, pOn = false;
    var parts = [], ctx = null, cw = 0, ch = 0, dpr = 1, tPrev = 0, sprite = null;

    function apply() {
      var mx = cX, my = cY;
      if (media) {
        media.style.transform = 'translate3d(' + mx.toFixed(2) + 'px,' + (my + clamp(sY * 0.16, 0, 150)).toFixed(2) + 'px,0) scale(1.06)';
      }
      if (content) {
        content.style.transform = 'translate3d(' + (-mx * 0.26).toFixed(2) + 'px,' + (-my * 0.26 + clamp(sY * 0.05, 0, 40)).toFixed(2) + 'px,0)';
      }
    }

    /* ---- particles ---- */
    function makeSprite() {
      var c = doc.createElement('canvas');
      c.width = c.height = 32;
      var g2 = c.getContext ? c.getContext('2d') : null;
      if (!g2) return null;
      var grd = g2.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, 'rgba(255,244,214,1)');
      grd.addColorStop(0.28, 'rgba(240,212,154,.82)');
      grd.addColorStop(0.62, 'rgba(228,192,122,.22)');
      grd.addColorStop(1, 'rgba(228,192,122,0)');
      g2.fillStyle = grd;
      g2.fillRect(0, 0, 32, 32);
      return c;
    }
    function spawn(init) {
      return {
        x: Math.random() * cw,
        y: init ? Math.random() * ch : ch + 12,
        r: 0.75 + Math.random() * 1.5,
        vy: 6 + Math.random() * 16,
        ph: Math.random() * Math.PI * 2,
        tw: 0.6 + Math.random() * 1.1,
        a: 0.16 + Math.random() * 0.32
      };
    }
    function resizeCanvas() {
      if (!ctx) return;
      cw = hero.clientWidth || window.innerWidth;
      ch = hero.clientHeight || window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(cw * dpr));
      canvas.height = Math.max(1, Math.round(ch * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function setupCanvas() {
      if (!canvas || !canvas.getContext) return false;
      ctx = safe(function () { return canvas.getContext('2d', { alpha: true }); });
      if (!ctx) return false;
      resizeCanvas();
      var n = clamp(Math.round((cw * ch) / 30000), 14, 45);
      parts = [];
      for (var i = 0; i < n; i++) parts.push(spawn(true));
      return true;
    }
    function drawParticles(ts) {
      if (!ctx) return;
      var dt = tPrev ? Math.min(50, ts - tPrev) : 16;
      tPrev = ts;
      var s = dt / 1000;
      ctx.clearRect(0, 0, cw, ch);
      if (!sprite) sprite = makeSprite();
      if (!sprite) return;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.y -= p.vy * s;
        p.x += Math.sin(ts * 0.0006 * p.tw + p.ph) * 9 * s;
        if (p.y < -16) { p.y = ch + 12; p.x = Math.random() * cw; }
        if (p.x < -16) p.x = cw + 12;
        else if (p.x > cw + 16) p.x = -12;
        var a = p.a * (0.62 + 0.38 * Math.sin(ts * 0.0012 * p.tw + p.ph));
        var size = p.r * 7;
        ctx.globalAlpha = clamp(a, 0.04, 0.7);
        ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }

    function tick(ts) {
      rafId = 0;
      var t = typeof ts === 'number' ? ts : now();
      var active = false;
      var dx = tX - cX, dy = tY - cY;
      if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
        cX += dx * 0.085; cY += dy * 0.085; active = true;
      } else if (cX !== tX || cY !== tY) {
        cX = tX; cY = tY; active = true;
      }
      if (active || dirty) { apply(); dirty = false; }
      if (pOn && visible && !doc.hidden) {
        drawParticles(t);
        active = true;
      }
      if (active) rafId = raf(tick);
    }
    function kick() {
      if (!rafId) rafId = raf(tick);
    }

    /* ---- events ---- */
    on(hero, 'pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      var w = window.innerWidth || 1, h = window.innerHeight || 1;
      tX = clamp((e.clientX / w - 0.5) * 20, -11, 11);
      tY = clamp((e.clientY / h - 0.5) * 12, -7, 7);
      kick();
    }, { passive: true });
    on(hero, 'pointerleave', function () { tX = 0; tY = 0; kick(); }, { passive: true });
    on(hero, 'pointercancel', function () { tX = 0; tY = 0; kick(); }, { passive: true });
    on(window, 'resize', function () {
      if (pOn) resizeCanvas();
      dirty = true;
      kick();
    }, { passive: true });
    on(doc, 'visibilitychange', function () { if (!doc.hidden && visible) kick(); });

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        visible = !!(entries[0] && entries[0].isIntersecting);
        if (visible) kick();
      }, { threshold: 0 });
      io.observe(hero);
    }

    pOn = !!safe(setupCanvas);
    apply();
    kick();

    return {
      onScroll: function (y) {
        if (y === sY) return;
        sY = y;
        dirty = true;
        if (visible && !doc.hidden) kick();
      }
    };
  }

  /* ============================== 4. 进度条 + header 收起 ============================== */
  function initScrollFx() {
    var bar = $('#fxProgressBar'), header = $('#siteHeader');
    var ticking = false, lastHdrY = window.pageYOffset || 0, hidden = false;
    function setHidden(v) {
      if (!header || v === hidden) return;
      hidden = v;
      header.classList.toggle('is-hidden', v);
    }
    function update() {
      ticking = false;
      var y = window.pageYOffset || root.scrollTop || 0;
      if (bar) {
        var max = Math.max(1, root.scrollHeight - window.innerHeight);
        bar.style.transform = 'scaleX(' + clamp(y / max, 0, 1).toFixed(4) + ')';
      }
      if (header && !REDUCE) {
        var locked = doc.body.classList.contains('no-scroll');
        var dy = y - lastHdrY;
        if (locked || y < 140) { setHidden(false); lastHdrY = y; }
        else if (dy > 5 && y > 280) { setHidden(true); lastHdrY = y; }
        else if (dy < -5) { setHidden(false); lastHdrY = y; }
      }
      if (heroApi && heroApi.onScroll) heroApi.onScroll(y);
    }
    function kick() {
      if (!ticking) { ticking = true; raf(update); }
    }
    on(window, 'scroll', kick, { passive: true });
    on(window, 'resize', kick, { passive: true });
    if (header) on(header, 'focusin', function () { setHidden(false); });
    update();
  }

  /* ============================== 5. 卡片 spotlight + 轻 3D tilt ============================== */
  var CARD_SEL = '.scenic-card, .food-card, .culture-card, .product-card';
  function initCardFx() {
    if (!FINE || REDUCE) return;
    var active = null, rafId = 0, px = 0, py = 0;
    function apply() {
      rafId = 0;
      if (!active) return;
      var r = active.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var x = clamp((px - r.left) / r.width, 0, 1);
      var y = clamp((py - r.top) / r.height, 0, 1);
      active.style.setProperty('--fx-x', (x * 100).toFixed(1) + '%');
      active.style.setProperty('--fx-y', (y * 100).toFixed(1) + '%');
      active.style.setProperty('--fx-ry', ((x - 0.5) * 4.6).toFixed(2) + 'deg');
      active.style.setProperty('--fx-rx', ((0.5 - y) * 3.6).toFixed(2) + 'deg');
    }
    function clear() {
      if (active) {
        active.classList.remove('fx-tilting');
        active.style.removeProperty('--fx-rx');
        active.style.removeProperty('--fx-ry');
      }
      active = null;
    }
    on(doc, 'pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      var t = e.target;
      var card = (t && t.closest) ? t.closest(CARD_SEL) : null;
      if (card !== active) {
        clear();
        active = card;
        if (card) card.classList.add('fx-tilting');
      }
      if (!active) return;
      px = e.clientX; py = e.clientY;
      if (!rafId) rafId = raf(apply);
    }, { passive: true });
    on(root, 'pointerleave', clear, { passive: true });
    on(window, 'blur', clear);
    on(window, 'scroll', function () { if (active) clear(); }, { passive: true });
  }

  /* ============================== 6. 图片 shimmer / 渐显 ============================== */
  var MEDIA_SEL = '.card-media, .product-media, .detail-media, .prov-cover, .culture-band-media';
  function initImageFx() {
    if (REDUCE) return;
    function mark(img) {
      if (!img || img.tagName !== 'IMG' || img.getAttribute('data-fx-img')) return;
      if (img.hasAttribute('data-hero')) return;
      var box = img.parentElement;
      if (!box || !box.matches || !box.matches(MEDIA_SEL)) return;
      img.setAttribute('data-fx-img', '1');
      if (box.classList.contains('no-img') || img.classList.contains('img-failed')) return;

      var settled = false;
      function done() {
        if (settled) return;
        settled = true;
        img.classList.add('is-loaded');
        box.classList.remove('fx-wait');
      }
      function fail() {
        if (settled) return;
        settled = true;
        img.classList.remove('fx-img');
        box.classList.remove('fx-wait');
      }
      if (img.complete && img.naturalWidth > 0) { done(); return; }
      img.classList.add('fx-img');
      box.classList.add('fx-wait');
      on(img, 'load', done, { once: true });
      on(img, 'error', fail, { once: true });
      setTimeout(function () {
        if (settled) return;
        if (img.naturalWidth > 0) done();
        else if (box.classList.contains('no-img') || img.classList.contains('img-failed')) fail();
        // 尚未进入视口的 lazy 图片不处理：保留 shimmer，等 load / error 事件
      }, 12000);
    }
    function scan(node) {
      if (!node || node.nodeType !== 1) return;
      if (node.tagName === 'IMG') { mark(node); return; }
      $$('img', node).forEach(mark);
    }
    $$('img').forEach(mark);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var added = muts[i].addedNodes;
          for (var j = 0; j < added.length; j++) scan(added[j]);
        }
      });
      if (doc.body) mo.observe(doc.body, { childList: true, subtree: true });
    }
  }

  /* ============================== 7. 地图光点涟漪 + 路线流光 ============================== */
  function initMapFx() {
    function addRings() {
      var spots = $('#mapSpots');
      if (!spots) return;
      $$('.map-spot', spots).forEach(function (g, i) {
        if (g.querySelector('.fx-ring')) return;
        var dot = g.querySelector('.spot-dot');
        if (!dot) return;
        var ring = doc.createElementNS(SVGNS, 'circle');
        ring.setAttribute('class', 'fx-ring');
        ring.setAttribute('cx', dot.getAttribute('cx') || '0');
        ring.setAttribute('cy', dot.getAttribute('cy') || '0');
        ring.setAttribute('r', dot.getAttribute('r') || '4.5');
        ring.setAttribute('aria-hidden', 'true');
        ring.style.setProperty('--fx-rd', ((i % 9) * 0.42).toFixed(2) + 's');
        g.appendChild(ring);
      });
    }
    function addRouteFx() {
      if (REDUCE) return;
      $$('#mapRoutes .route-layer').forEach(function (layer) {
        if (layer.getAttribute('data-fx-route')) return;
        var line = layer.querySelector('path.route-line');
        if (!line) return;
        var d = line.getAttribute('d');
        if (!d) return;
        layer.setAttribute('data-fx-route', '1');
        var flow = doc.createElementNS(SVGNS, 'path');
        flow.setAttribute('d', d);
        flow.setAttribute('class', 'fx-route-flow');
        flow.setAttribute('aria-hidden', 'true');
        layer.appendChild(flow);
        var spark = doc.createElementNS(SVGNS, 'circle');
        spark.setAttribute('r', '3');
        spark.setAttribute('class', 'fx-route-spark');
        spark.setAttribute('aria-hidden', 'true');
        try { spark.style.offsetPath = 'path("' + d + '")'; } catch (e) {}
        layer.appendChild(spark);
      });
    }
    var scheduled = false;
    function scan() { addRings(); addRouteFx(); }
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      raf(function () { scheduled = false; safe(scan); });
    }
    scan();
    if (window.MutationObserver) {
      var mo = new MutationObserver(schedule);
      var a = $('#mapSpots'), b = $('#mapRoutes');
      if (a) mo.observe(a, { childList: true });
      if (b) mo.observe(b, { childList: true });
    }
  }

  /* ============================== 8. 音乐均衡器 ============================== */
  function initMusicFx() {
    var btn = $('#musicBtn'), foot = $('#footMusicBtn'), audio = $('#bgm');
    [btn, foot].forEach(function (b) {
      if (!b || b.querySelector('.fx-eq')) return;
      var eq = doc.createElement('span');
      eq.className = 'fx-eq';
      eq.setAttribute('aria-hidden', 'true');
      eq.appendChild(doc.createElement('i'));
      eq.appendChild(doc.createElement('i'));
      eq.appendChild(doc.createElement('i'));
      b.appendChild(eq);
    });
    function sync() {
      var onNow = (btn && btn.getAttribute('aria-pressed') === 'true') ||
        (foot && foot.getAttribute('aria-pressed') === 'true') ||
        (audio && !audio.paused && !audio.ended);
      if (btn) btn.classList.toggle('fx-music-on', !!onNow);
      if (foot) foot.classList.toggle('fx-music-on', !!onNow);
    }
    if (window.MutationObserver) {
      var mo = new MutationObserver(sync);
      if (btn) mo.observe(btn, { attributes: true, attributeFilter: ['aria-pressed', 'class'] });
      if (foot) mo.observe(foot, { attributes: true, attributeFilter: ['aria-pressed', 'class'] });
    }
    if (audio) {
      on(audio, 'play', sync);
      on(audio, 'playing', sync);
      on(audio, 'pause', sync);
      on(audio, 'ended', sync);
    }
    sync();
  }


  /* ============================== 广西十四市全覆盖条 ============================== */
  function initGxCitiesBar() {
    var D = window.LN_DATA;
    if (!D || !D.spots || !D.spots.length) return;
    var host = $('#scenic');
    if (!host || $('#gxCitiesBar')) return;
    var order = ['南宁','柳州','桂林','梧州','北海','防城港','钦州','贵港','玉林','百色','贺州','河池','来宾','崇左'];
    var gx = D.spots.filter(function (s) { return s && s.province === '广西'; });
    if (!gx.length) return;
    var wrap = doc.createElement('div');
    wrap.id = 'gxCitiesBar';
    wrap.className = 'gx-cities';
    var head = doc.createElement('div');
    head.className = 'gx-cities-head';
    var k = doc.createElement('span');
    k.className = 'gx-cities-kicker';
    k.textContent = '广西 14 市 · 市市有景';
    var sub = doc.createElement('span');
    sub.className = 'gx-cities-sub';
    sub.textContent = '14 个地级市全覆盖 · 点一座城市，展开它的代表风景';
    head.appendChild(k); head.appendChild(sub);
    var list = doc.createElement('div');
    list.className = 'gx-cities-list';
    list.setAttribute('role', 'list');
    var found = 0;
    order.forEach(function (city) {
      var arr = gx.filter(function (x) { return x.city === city; });
      if (!arr.length) return;
      found++;
      var spot = arr.slice().sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); })[0];
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'gx-city';
      b.setAttribute('role', 'listitem');
      b.setAttribute('data-city', city);
      b.setAttribute('data-spot', spot.id);
      b.setAttribute('aria-label', '广西' + city + '：' + spot.name + '，打开详情');
      var c1 = doc.createElement('b'); c1.textContent = city;
      var c2 = doc.createElement('span'); c2.textContent = (spot.name || '').split('·')[0] || spot.tag || '';
      b.appendChild(c1); b.appendChild(c2);
      on(b, 'click', function () {
        $$('.gx-city', wrap).forEach(function (x) { x.classList.remove('is-active'); });
        b.classList.add('is-active');
        var card = doc.querySelector('.scenic-card[data-id="' + spot.id + '"]');
        if (!card) return;
        try { card.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'center' }); } catch (e) {}
        setTimeout(function () { try { card.click(); } catch (e) {} }, REDUCE ? 40 : 460);
      });
      list.appendChild(b);
    });
    if (found < 14) { /* 仍展示已有城市，便于发现缺漏 */ }
    wrap.appendChild(head); wrap.appendChild(list);
    var bar = $('.scenic-bar', host);
    var cont = $('.container', host);
    if (cont && bar) cont.insertBefore(wrap, bar);
    else if (cont) cont.appendChild(wrap);
  }

  /* ============================== 启动 ============================== */
  function boot() {
    safe(initPreloader);
    heroApi = safe(initHeroFx) || null;
    safe(initScrollFx);
    safe(initCardFx);
    safe(initImageFx);
    safe(initMapFx);
    safe(initMusicFx);
    afterApp(function () {
      safe(initStats);
      safe(initGxCitiesBar);
      safe(function () {
        // app.js 完成首屏渲染后补扫一次（地图装饰另有 MutationObserver 兜底）
        var spots = $('#mapSpots');
        if (spots && !spots.querySelector('.fx-ring')) {
          // 触发一次轻量重扫：派发自定义事件供观察器无关的幂等逻辑复用
          var rings = $$('.map-spot', spots);
          rings.forEach(function (g, i) {
            if (g.querySelector('.fx-ring')) return;
            var dot = g.querySelector('.spot-dot');
            if (!dot) return;
            var ring = doc.createElementNS(SVGNS, 'circle');
            ring.setAttribute('class', 'fx-ring');
            ring.setAttribute('cx', dot.getAttribute('cx') || '0');
            ring.setAttribute('cy', dot.getAttribute('cy') || '0');
            ring.setAttribute('r', dot.getAttribute('r') || '4.5');
            ring.setAttribute('aria-hidden', 'true');
            ring.style.setProperty('--fx-rd', ((i % 9) * 0.42).toFixed(2) + 's');
            g.appendChild(ring);
          });
        }
      });
    });
  }

  if (doc.readyState === 'loading') on(doc, 'DOMContentLoaded', boot);
  else boot();
})();
