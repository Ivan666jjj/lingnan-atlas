/* ==========================================================================
   壮美岭南 · 应用逻辑（原生 JS，无依赖）
   - 对 window.LN_DATA 缺失 / 字段为空做完整兜底
   - 地图使用 window.LN_GEO.paths / centers / project / width / height
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------ 基础工具 ------------------------------ */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var REDUCE = false;
  try { REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') { Object.keys(v).forEach(function (sk) { node.style[sk] = v[sk]; }); }
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      });
    }
    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return node;
  }
  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVGNS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, String(attrs[k])); });
    return node;
  }
  function clear(node) { if (node) { while (node.firstChild) node.removeChild(node.firstChild); } }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function str(v) { return (v === null || v === undefined) ? '' : String(v); }
  function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function lsGet(key, fallback) {
    try { var raw = window.localStorage.getItem(key); if (raw === null) return fallback; return JSON.parse(raw); } catch (e) { return fallback; }
  }
  function lsSet(key, val) {
    try { window.localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function prefersLess() { return REDUCE; }
  function scrollToId(id) {
    var target = document.getElementById(id);
    if (!target) return;
    try { target.scrollIntoView({ behavior: prefersLess() ? 'auto' : 'smooth', block: 'start' }); }
    catch (e) { target.scrollIntoView(); }
  }
  function safe(name, fn) {
    try { fn(); } catch (e) {
      // 静默兜底：避免单个模块异常影响其余功能
      if (!window.__lnErrors) window.__lnErrors = [];
      window.__lnErrors.push(name);
    }
  }

  /* ------------------------------ 地理兜底表 ------------------------------ */
  var GEO_META = {
    '450000': { id: 'guangxi', name: '广西', short: '桂', focus: true, en: 'Guangxi' },
    '440000': { id: 'guangdong', name: '广东', short: '粤', focus: true, en: 'Guangdong' },
    '430000': { id: 'hunan', name: '湖南', short: '湘', focus: true, en: 'Hunan' },
    '520000': { id: 'guizhou', name: '贵州', short: '黔', focus: true, en: 'Guizhou' },
    '530000': { id: 'yunnan', name: '云南', short: '滇', focus: true, en: 'Yunnan' },
    '460000': { id: 'hainan', name: '海南', short: '琼', focus: true, en: 'Hainan' },
    '350000': { id: 'fujian', name: '福建', short: '闽', focus: false, en: 'Fujian' },
    '360000': { id: 'jiangxi', name: '江西', short: '赣', focus: false, en: 'Jiangxi' },
    '420000': { id: 'hubei', name: '湖北', short: '鄂', focus: false, en: 'Hubei' },
    '500000': { id: 'chongqing', name: '重庆', short: '渝', focus: false, en: 'Chongqing' },
    '510000': { id: 'sichuan', name: '四川', short: '川', focus: false, en: 'Sichuan' },
    '810000': { id: 'hongkong', name: '香港', short: '港', focus: false, en: 'Hong Kong' },
    '820000': { id: 'macau', name: '澳门', short: '澳', focus: false, en: 'Macau' }
  };
  var FOCUS_ORDER = ['guangxi', 'guangdong', 'hunan', 'guizhou', 'yunnan', 'hainan'];
  var TYPE_LABEL = { spot: '景点', food: '美食', culture: '民俗', product: '物产', province: '省区', route: '路线' };

  /* ------------------------------ 数据归一化 ------------------------------ */
  var RAW = (window.LN_DATA && typeof window.LN_DATA === 'object') ? window.LN_DATA : {};
  var DATA = { site: (RAW.site && typeof RAW.site === 'object') ? RAW.site : {}, provinces: [], spots: [], routes: [], culture: [], foods: [], products: [], quiz: [], quizResults: {}, credits: [] };

  DATA.spots = arr(RAW.spots).filter(function (s) { return s.id || s.name; }).map(function (s) {
    return {
      id: str(s.id || s.name), name: str(s.name || '未命名目的地'), province: str(s.province), provinceId: str(s.provinceId), city: str(s.city),
      lng: typeof s.lng === 'number' ? s.lng : parseFloat(s.lng), lat: typeof s.lat === 'number' ? s.lat : parseFloat(s.lat),
      tags: Array.isArray(s.tags) ? s.tags.map(str).filter(Boolean) : [], days: s.days, rating: s.rating,
      img: str(s.img), tag: str(s.tag), subtitle: str(s.subtitle), desc: str(s.desc), tips: str(s.tips), best: str(s.best), duration: str(s.duration)
    };
  });

  DATA.provinces = arr(RAW.provinces).map(function (p) {
    var meta = GEO_META[str(p.adcode)] || {};
    var adcode = str(p.adcode || '');
    if (!adcode) {
      Object.keys(GEO_META).forEach(function (k) { if (GEO_META[k].id === p.id) adcode = k; });
    }
    meta = GEO_META[adcode] || meta;
    return {
      id: str(p.id || meta.id || adcode), adcode: adcode, name: str(p.name || meta.name), short: str(p.short || meta.short),
      focus: p.focus === undefined ? !!meta.focus : !!p.focus, tagline: str(p.tagline), desc: str(p.desc), cover: str(p.cover)
    };
  });
  // 若数据缺失，用地理兜底表合成省区，保证地图仍可交互
  if (!DATA.provinces.length) {
    DATA.provinces = Object.keys(GEO_META).map(function (ad) {
      var m = GEO_META[ad];
      return { id: m.id, adcode: ad, name: m.name, short: m.short, focus: !!m.focus, tagline: '', desc: '', cover: '', fallback: true };
    });
  }

  DATA.routes = arr(RAW.routes).map(function (r, i) {
    return { id: str(r.id || ('route-' + i)), name: str(r.name || '主题路线'), days: r.days, theme: str(r.theme), color: str(r.color || '#E4C07A'), stops: Array.isArray(r.stops) ? r.stops.map(str) : [], est: str(r.est), desc: str(r.desc) };
  });
  DATA.culture = arr(RAW.culture).map(function (c, i) {
    return { id: str(c.id || ('culture-' + i)), name: str(c.name), province: str(c.province), provinceId: str(c.provinceId), category: str(c.category), img: str(c.img), badge: str(c.badge), desc: str(c.desc), fact: str(c.fact) };
  });
  DATA.foods = arr(RAW.foods).map(function (f, i) {
    var fs = (f.flavorStats && typeof f.flavorStats === 'object') ? f.flavorStats : {};
    function n(v) { v = Number(v); return isFinite(v) ? clamp(Math.round(v), 0, 5) : 0; }
    return {
      id: str(f.id || ('food-' + i)), name: str(f.name), province: str(f.province), provinceId: str(f.provinceId), city: str(f.city), img: str(f.img),
      flavor: str(f.flavor), price: str(f.price), tags: Array.isArray(f.tags) ? f.tags.map(str).filter(Boolean) : [], desc: str(f.desc), must: str(f.must),
      flavorStats: { spicy: n(fs.spicy), sour: n(fs.sour), sweet: n(fs.sweet), savory: n(fs.savory) }
    };
  });
  DATA.products = arr(RAW.products).map(function (p, i) {
    var season = Array.isArray(p.season) ? p.season.map(Number).filter(function (x) { return x >= 1 && x <= 12; }) : [];
    return { id: str(p.id || ('product-' + i)), name: str(p.name), province: str(p.province), provinceId: str(p.provinceId), origin: str(p.origin), img: str(p.img), badge: str(p.badge), season: season, desc: str(p.desc) };
  });
  DATA.quiz = arr(RAW.quiz).filter(function (q) { return q && q.q && Array.isArray(q.options) && q.options.length; }).map(function (q) {
    return { q: str(q.q), options: q.options.filter(function (o) { return o && (o.text !== undefined); }).map(function (o) { return { text: str(o.text), type: str(o.type) }; }) };
  });
  if (RAW.quizResults && typeof RAW.quizResults === 'object') {
    Object.keys(RAW.quizResults).forEach(function (k) {
      var r = RAW.quizResults[k];
      if (r && typeof r === 'object') DATA.quizResults[k] = { title: str(r.title || k), subtitle: str(r.subtitle), desc: str(r.desc), color: str(r.color || '#E4C07A'), match: Array.isArray(r.match) ? r.match.map(str) : [] };
    });
  }
  DATA.credits = arr(RAW.credits).map(function (c) { return { file: str(c.file), title: str(c.title || c.file), artist: str(c.artist), license: str(c.license), licenseUrl: str(c.licenseUrl), page: str(c.page) }; });

  /* ------------------------------ 索引 ------------------------------ */
  var byId = { spot: new Map(), food: new Map(), culture: new Map(), product: new Map(), provinceById: new Map(), provinceByAdcode: new Map(), provinceByName: new Map() };
  DATA.spots.forEach(function (s) { byId.spot.set(s.id, s); });
  DATA.foods.forEach(function (f) { byId.food.set(f.id, f); });
  DATA.culture.forEach(function (c) { byId.culture.set(c.id, c); });
  DATA.products.forEach(function (p) { byId.product.set(p.id, p); });
  DATA.provinces.forEach(function (p) {
    if (p.id) byId.provinceById.set(p.id, p);
    if (p.adcode) byId.provinceByAdcode.set(p.adcode, p);
    if (p.name) byId.provinceByName.set(p.name, p);
  });
  function provForSpot(spot) {
    if (!spot) return null;
    return byId.provinceById.get(spot.provinceId) || byId.provinceByName.get(spot.province) || null;
  }
  function spotAdcode(spot) { var p = provForSpot(spot); return p ? p.adcode : ''; }
  function itemOf(type, id) { return byId[type] ? byId[type].get(id) : null; }

  /* ------------------------------ 全局状态 ------------------------------ */
  var state = {
    scenicProvince: 'all',
    mapProvince: null,
    mapTag: 'all',
    mapRoute: null,
    routeStopIds: [],
    viewBox: { x: 0, y: 0, w: 1000, h: 781.2 },
    activeFood: null,
    seasonMonth: new Date().getMonth() + 1,
    plan: [],
    favs: [],
    user: null,
    quiz: { step: 0, answers: [], done: false, resultKey: null },
    palette: { query: '', cat: 'all', items: [], sel: 0 },
    chat: { open: false, greeted: false, busy: false }
  };
  (function loadStored() {
    var plan = lsGet('ln_plan_v1', []);
    state.plan = Array.isArray(plan) ? plan.filter(function (k) { return typeof k === 'string' && k.indexOf(':') > 0; }) : [];
    var favs = lsGet('ln_fav_v1', []);
    state.favs = Array.isArray(favs) ? favs.filter(function (k) { return typeof k === 'string'; }) : [];
    var user = lsGet('ln_user_v1', null);
    state.user = (user && typeof user === 'object' && user.username) ? { username: str(user.username), email: str(user.email) } : null;
  })();
  function keyOf(type, id) { return type + ':' + id; }
  function isFav(type, id) { return state.favs.indexOf(keyOf(type, id)) > -1; }
  function isInPlan(type, id) { return state.plan.indexOf(keyOf(type, id)) > -1; }

  /* ------------------------------ Toast ------------------------------ */
  var toastEl = null, toastTimer = null, toastHideTimer = null;
  function toast(msg, type) {
    if (!toastEl) toastEl = $('#toast');
    if (!toastEl) return;
    clearTimeout(toastTimer); clearTimeout(toastHideTimer);
    toastEl.textContent = msg;
    toastEl.classList.remove('is-error');
    if (type === 'error') toastEl.classList.add('is-error');
    toastEl.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { toastEl.classList.add('is-show'); }); });
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-show');
      toastHideTimer = setTimeout(function () { if (!toastEl.classList.contains('is-show')) toastEl.hidden = true; }, 320);
    }, 2400);
  }

  /* ------------------------------ 浮层管理（focus trap / Esc / 焦点恢复） ------------------------------ */
  var openLayers = [];
  function getFocusable(root) {
    if (!root) return [];
    var list = $$('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root);
    return list.filter(function (n) {
      if (n.hidden || n.closest('[hidden]')) return false;
      if (n.getAttribute('aria-hidden') === 'true') return false;
      return !!(n.offsetWidth || n.offsetHeight || n.getClientRects().length);
    });
  }
  function pushLayer(cfg) {
    cfg.prevFocus = document.activeElement;
    openLayers.push(cfg);
    document.body.classList.add('no-scroll');
    if (cfg.initialFocus) {
      setTimeout(function () {
        var top = openLayers[openLayers.length - 1];
        if (top !== cfg) return;
        try { cfg.initialFocus.focus({ preventScroll: true }); } catch (e) { try { cfg.initialFocus.focus(); } catch (e2) {} }
      }, 60);
    }
  }
  function popLayer(cfg) {
    var i = openLayers.indexOf(cfg);
    if (i > -1) openLayers.splice(i, 1);
    if (!openLayers.length) document.body.classList.remove('no-scroll');
    var prev = cfg.prevFocus;
    if (prev && document.body.contains(prev) && typeof prev.focus === 'function') {
      try { prev.focus({ preventScroll: true }); } catch (e) { try { prev.focus(); } catch (e2) {} }
    }
  }
  document.addEventListener('keydown', function (e) {
    var top = openLayers[openLayers.length - 1];
    if (!top) {
      if (e.key === 'Escape' && state.chat.open) { closeChat(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); top.close(); return; }
    if (e.key === 'Tab') {
      var f = getFocusable(top.root);
      if (!f.length) { e.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1], active = document.activeElement;
      if (e.shiftKey && (active === first || !top.root.contains(active))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !top.root.contains(active))) { e.preventDefault(); first.focus(); }
    }
  }, true);

  function fadeOverlayIn(ov) { if (!ov) return; ov.hidden = false; requestAnimationFrame(function () { requestAnimationFrame(function () { ov.classList.add('is-open'); }); }); }
  function fadeOverlayOut(ov) { if (!ov) return; ov.classList.remove('is-open'); setTimeout(function () { if (!ov.classList.contains('is-open')) ov.hidden = true; }, 360); }
  function slideIn(node) { if (!node) return; node.hidden = false; requestAnimationFrame(function () { requestAnimationFrame(function () { node.classList.add('is-open'); }); }); }
  function slideOut(node, delay) { if (!node) return; node.classList.remove('is-open'); setTimeout(function () { if (!node.classList.contains('is-open')) node.hidden = true; }, delay || 580); }

  /* ------------------------------ 图片兜底 ------------------------------ */
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    t.classList.add('img-failed');
    var wrap = t.closest('[data-glyph]') || t.parentElement;
    if (wrap) wrap.classList.add('no-img');
  }, true);

  function makeImg(src, alt, glyph) {
    if (!src) return null;
    var img = el('img', { src: src, alt: alt || '', loading: 'lazy', decoding: 'async', draggable: 'false', 'data-glyph': glyph || '' });
    return img;
  }
  function mediaBox(className, src, alt, glyph, extra) {
    var box = el('div', { class: className, 'data-glyph': glyph || (alt || '岭').charAt(0) }, extra || []);
    if (src) {
      var img = makeImg(src, alt, glyph);
      if (img) box.appendChild(img);
      else box.classList.add('no-img');
    } else {
      box.classList.add('no-img');
    }
    return box;
  }

  /* ------------------------------ reveal ------------------------------ */
  var revealObserver = null;
  if ('IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); revealObserver.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.05 });
  }
  function revealAll(root) {
    $$('.reveal:not(.is-in)', root || document).forEach(function (n) {
      if (prefersLess() || !revealObserver) n.classList.add('is-in');
      else revealObserver.observe(n);
    });
  }
  function revealContainer(node) {
    if (!node) return;
    if (!node.classList.contains('reveal')) node.classList.add('reveal');
    if (!node.classList.contains('is-in')) {
      if (prefersLess() || !revealObserver) node.classList.add('is-in');
      else revealObserver.observe(node);
    }
  }

  /* ------------------------------ 顶部导航 / 滚动 ------------------------------ */
  function initHeader() {
    var header = $('#siteHeader'), toTop = $('#toTop');
    var ticking = false;
    function onScroll() {
      ticking = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (header) header.classList.toggle('scrolled', y > 36);
      if (toTop) toTop.hidden = !(y > 680);
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
    if (toTop) toTop.addEventListener('click', function () {
      try { window.scrollTo({ top: 0, behavior: prefersLess() ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    });

    // 当前节高亮
    var ids = ['home', 'explore', 'map', 'scenic', 'culture', 'food', 'products', 'quiz'];
    function setActive(id) {
      $$('.nav-link').forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('data-nav') === id); });
      $$('.mobile-nav-links a').forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('data-mnav') === id); });
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) setActive(en.target.id); });
      }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
      ids.forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
    }
  }

  /* ------------------------------ 移动端导航 ------------------------------ */
  var mobileNavCfg = null;
  function openMobileNav() {
    var nav = $('#mobileNav'), scrim = $('#navScrim'), toggle = $('#navToggle');
    if (!nav || mobileNavCfg) return;
    scrim.hidden = false; nav.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { nav.classList.add('is-open'); }); });
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    mobileNavCfg = {
      root: nav,
      initialFocus: $('#mobileNavClose'),
      close: closeMobileNav
    };
    pushLayer(mobileNavCfg);
  }
  function closeMobileNav() {
    if (!mobileNavCfg) return;
    var nav = $('#mobileNav'), scrim = $('#navScrim'), toggle = $('#navToggle');
    nav.classList.remove('is-open');
    scrim.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    setTimeout(function () { if (!nav.classList.contains('is-open')) nav.hidden = true; }, 520);
    var cfg = mobileNavCfg; mobileNavCfg = null;
    popLayer(cfg);
  }
  function initMobileNav() {
    var nav = $('#mobileNav'), scrim = $('#navScrim'), toggle = $('#navToggle'), closeBtn = $('#mobileNavClose');
    if (!nav) return;
    if (toggle) toggle.addEventListener('click', openMobileNav);
    if (closeBtn) closeBtn.addEventListener('click', closeMobileNav);
    if (scrim) scrim.addEventListener('click', closeMobileNav);
    nav.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (link) { closeMobileNav(); return; }
      var act = e.target.closest ? e.target.closest('[data-mobile-action]') : null;
      if (!act) return;
      var action = act.getAttribute('data-mobile-action');
      closeMobileNav();
      if (action === 'search') setTimeout(openPalette, 120);
      else if (action === 'plan') setTimeout(openPlan, 120);
      else if (action === 'auth') setTimeout(function () { if (state.user) doLogout(); else openAuth('login'); }, 120);
    });
  }

  /* ------------------------------ Hero & 站点文案 ------------------------------ */
  function initSiteCopy() {
    var site = DATA.site;
    $$('[data-site]').forEach(function (node) {
      var key = node.getAttribute('data-site');
      var val = str(site[key]);
      if (val) node.textContent = val;
    });
    // 浏览器标题与描述
    if (site.brand || site.title) {
      var _b = str(site.brand), _t = str(site.title);
      document.title = (_b && _t && _t.indexOf(_b) === 0) ? _t : ([_b, _t].filter(Boolean).join(' · ') || document.title);
    }
    if (site.description) {
      var md = document.querySelector('meta[name="description"]');
      if (md) md.setAttribute('content', site.description);
    }
    // 标题拆分：主标题 + 尾题
    var main = $('#heroTitleMain'), tail = $('#heroTitleTail');
    var title = str(site.title) || '壮美岭南 · 南方风物图鉴';
    var parts = title.split(/[·•|｜]/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (main) main.textContent = parts[0] || '壮美广西';
    if (tail) {
      if (parts[1]) { tail.textContent = parts[1]; tail.hidden = false; } else tail.hidden = true;
    }
    // Hero 数据条
    var focusCount = DATA.provinces.filter(function (p) { return p.focus; }).length || 6;
    function setStat(sel, text) { var n = $(sel); if (n) n.textContent = text; }
    setStat('#statProvinces', String(focusCount));
    setStat('#statSpots', DATA.spots.length ? String(DATA.spots.length) : '20+');
    setStat('#statRoutes', DATA.routes.length ? String(DATA.routes.length) : '4');
    var treasures = DATA.foods.length + DATA.culture.length + DATA.products.length;
    setStat('#statTreasures', treasures ? String(treasures) : '10+');
    // 页脚标语
    var fs = $('.footer-slogan');
    if (fs && (site.tagline || site.brand)) {
      clear(fs);
      fs.appendChild(document.createTextNode((str(site.tagline) || '山水为韵 · 八桂为章')));
      fs.appendChild(el('br'));
      fs.appendChild(document.createTextNode(str(site.extended) || '广西 × 粤湘黔滇琼 · 一图尽览岭南风物'));
    }
  }

  /* ------------------------------ Explore 3D 轮播 ------------------------------ */
  function initCarousel() {
    var stage = $('#carouselStage'), dotsWrap = $('#carouselDots');
    if (!stage) return;
    var cards = $$('.car-card', stage);
    if (!cards.length) return;
    var index = 0, timer = null, dragging = false, startX = 0, dragDx = 0, suppressClick = false, activePointer = null;
    var dots = [];

    cards.forEach(function (c, i) {
      var titleEl = $('.car-title', c);
      var b = el('button', { type: 'button', role: 'tab', 'aria-label': '第 ' + (i + 1) + ' 张：' + (titleEl ? titleEl.textContent : '') });
      b.addEventListener('click', function () { goTo(i, true); });
      dotsWrap.appendChild(b);
      dots.push(b);
    });

    function layout(dx) {
      var w = stage.clientWidth || 900;
      var step = Math.min(w * 0.42, 520);
      cards.forEach(function (c, i) {
        var off = i - index;
        var abs = Math.abs(off);
        var tx = off * step + (dx || 0);
        var tz = abs ? -abs * 230 : 0;
        var ry = off * -26;
        var sc = abs ? Math.max(0.74, 1 - abs * 0.1) : 1;
        c.style.transform = 'translate(-50%, -50%) translateX(' + tx.toFixed(1) + 'px) translateZ(' + tz + 'px) rotateY(' + ry + 'deg) scale(' + sc + ')';
        c.style.opacity = abs > 2 ? '0' : (abs === 2 ? '0.4' : '1');
        c.style.zIndex = String(100 - abs);
        c.style.pointerEvents = abs > 2 ? 'none' : 'auto';
        var active = off === 0;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-hidden', active ? 'false' : 'true');
        c.tabIndex = active ? 0 : -1;
      });
      dots.forEach(function (d, i) {
        var on = i === index;
        d.classList.toggle('is-active', on);
        d.setAttribute('aria-selected', on ? 'true' : 'false');
        d.tabIndex = on ? 0 : -1;
      });
    }
    function goTo(i, manual) {
      index = (i + cards.length) % cards.length;
      layout(0);
      if (manual) restartAuto();
    }
    function step(dir) { goTo(index + dir, true); }
    function stopAuto() { if (timer) { clearInterval(timer); timer = null; } }
    function restartAuto() {
      stopAuto();
      if (prefersLess()) return;
      timer = setInterval(function () { if (!document.hidden && !dragging) { index = (index + 1) % cards.length; layout(0); } }, 5200);
    }

    // 按钮 / 键盘
    var prev = $('#carouselPrev'), next = $('#carouselNext');
    if (prev) prev.addEventListener('click', function () { step(-1); });
    if (next) next.addEventListener('click', function () { step(1); });
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'Home') { e.preventDefault(); goTo(0, true); }
      else if (e.key === 'End') { e.preventDefault(); goTo(cards.length - 1, true); }
    });

    // 拖拽 / 触摸滑动
    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest && e.target.closest('.car-arrow')) return;
      dragging = true; activePointer = e.pointerId; startX = e.clientX; dragDx = 0; suppressClick = false;
      stage.classList.add('is-dragging');
    });
    stage.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== activePointer) return;
      dragDx = e.clientX - startX;
      if (Math.abs(dragDx) > 5) suppressClick = true;
      layout(dragDx);
    });
    function endDrag(e) {
      if (!dragging) return;
      dragging = false; activePointer = null;
      stage.classList.remove('is-dragging');
      var threshold = Math.min(90, Math.max(40, (stage.clientWidth || 800) * 0.11));
      if (Math.abs(dragDx) > threshold) step(dragDx < 0 ? 1 : -1);
      else layout(0);
      dragDx = 0;
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerleave', function (e) { if (dragging && e.pointerType === 'mouse') endDrag(e); });

    // 点击非当前卡片 → 切到该卡；拖拽后抑制点击
    stage.addEventListener('click', function (e) {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); suppressClick = false; return; }
      var card = e.target.closest ? e.target.closest('.car-card') : null;
      if (!card) return;
      var idx = cards.indexOf(card);
      if (idx > -1 && idx !== index) { e.preventDefault(); goTo(idx, true); }
    });
    stage.addEventListener('dragstart', function (e) { e.preventDefault(); });

    // 悬停 / 聚焦暂停
    stage.addEventListener('mouseenter', stopAuto);
    stage.addEventListener('mouseleave', restartAuto);
    stage.addEventListener('focusin', stopAuto);
    stage.addEventListener('focusout', function (e) { if (!stage.contains(e.relatedTarget)) restartAuto(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stopAuto(); else restartAuto(); });

    window.addEventListener('resize', function () { layout(0); });
    layout(0);
    restartAuto();
  }

  // 供后续模块调用
  var api = {
    state: state, DATA: DATA, el: el, $: $, $$: $$, clear: clear, str: str, clamp: clamp, lsGet: lsGet, lsSet: lsSet,
    toast: toast, scrollToId: scrollToId, makeImg: makeImg, mediaBox: mediaBox, provForSpot: provForSpot, spotAdcode: spotAdcode,
    itemOf: itemOf, TYPE_LABEL: TYPE_LABEL, GEO_META: GEO_META, FOCUS_ORDER: FOCUS_ORDER,
    pushLayer: pushLayer, popLayer: popLayer, fadeOverlayIn: fadeOverlayIn, fadeOverlayOut: fadeOverlayOut, slideIn: slideIn, slideOut: slideOut,
    revealAll: revealAll, revealContainer: revealContainer, prefersLess: prefersLess
  };
  window.__LN_APP = api;

  /* ------------------------------ 地图模块（核心） ------------------------------ */
  var mapApi = null;
  function initMap() {
    var svg = $('#mapSvg'), gProv = $('#mapProvinces'), gSpots = $('#mapSpots'), gRoutes = $('#mapRoutes');
    var panel = $('#mapPanel'), tip = $('#mapTooltip'), emptyBox = $('#mapEmpty'), countEl = $('#mapCount');
    var chipsWrap = $('#spotFilters'), provCard = $('#mapProvinceCard'), routeListEl = $('#mapRoutesList'), routeCard = $('#mapRouteCard');
    var GEO = window.LN_GEO || {};
    var W = Number(GEO.width) || 1000, H = Number(GEO.height) || 781.2;
    var paths = (GEO.paths && typeof GEO.paths === 'object') ? GEO.paths : {};
    var centers = (GEO.centers && typeof GEO.centers === 'object') ? GEO.centers : {};
    var project = typeof GEO.project === 'function' ? GEO.project : function () { return [W / 2, H / 2]; };
    if (!svg || !gProv || !gSpots || !gRoutes) return;
    state.viewBox = { x: 0, y: 0, w: W, h: H };
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

    var spotCoords = {}, provEls = {}, spotEls = {};
    var suppressMapClick = false, pan = null;

    function provMeta(ad) { return byId.provinceByAdcode.get(ad) || GEO_META[ad] || { name: ad || '省区', focus: false }; }
    function provCount(ad) { return DATA.spots.filter(function (s) { return spotAdcode(s) === ad; }).length; }
    function firstSpotImg(ad) {
      for (var i = 0; i < DATA.spots.length; i++) { var s = DATA.spots[i]; if (spotAdcode(s) === ad && s.img) return s.img; }
      return '';
    }

    /* ---------- tooltip ---------- */
    function showTip(text, sub, x, y) {
      if (!tip || !panel) return;
      tip.textContent = text;
      if (sub) tip.appendChild(el('span', { text: sub }));
      tip.hidden = false;
      var pw = panel.clientWidth;
      var tw = tip.offsetWidth || 120;
      var left = clamp(x, tw / 2 + 6, Math.max(tw / 2 + 6, pw - tw / 2 - 6));
      tip.style.left = left + 'px';
      tip.style.top = Math.max(y, 62) + 'px';
    }
    function hideTip() { if (tip) tip.hidden = true; }
    function svgToPanel(x, y) {
      var ctm = svg.getScreenCTM && svg.getScreenCTM();
      if (!ctm || !panel) return null;
      var rect = panel.getBoundingClientRect();
      var px = ctm.a * x + ctm.c * y + ctm.e, py = ctm.b * x + ctm.d * y + ctm.f;
      return { x: px - rect.left, y: py - rect.top };
    }
    function clientToPanel(cx, cy) {
      var rect = panel.getBoundingClientRect();
      return { x: cx - rect.left, y: cy - rect.top };
    }

    /* ---------- 省区路径 ---------- */
    var adcodes = Object.keys(paths);
    if (!adcodes.length) {
      if (emptyBox) {
        emptyBox.hidden = false;
        var et = emptyBox.querySelector('.map-empty-title'), ed = emptyBox.querySelector('.map-empty-desc'), eb = $('#mapEmptyReset');
        if (et) et.textContent = '地图数据尚未加载';
        if (ed) ed.textContent = '请刷新页面重试，或先浏览下方的风景与美食。';
        if (eb) eb.hidden = true;
      }
    }
    adcodes.forEach(function (ad) {
      var meta = provMeta(ad);
      var cls = 'prov ' + (ad === '450000' ? 'is-gx' : (meta.focus ? 'is-focus' : 'is-surround'));
      var p = svgEl('path', { d: paths[ad], class: cls, 'data-adcode': ad, tabindex: '0', role: 'button', 'aria-label': meta.name + '，点击筛选该省区目的地' });
      gProv.appendChild(p);
      provEls[ad] = p;
    });

    function provTip(ad) {
      var meta = provMeta(ad);
      var c = centers[ad];
      var pt = c ? svgToPanel(c[0], c[1]) : null;
      if (pt) showTip(meta.name, provCount(ad) + ' 处目的地', pt.x, pt.y);
    }
    gProv.addEventListener('mouseover', function (e) {
      var t = e.target.closest ? e.target.closest('.prov') : null;
      if (t) provTip(t.getAttribute('data-adcode'));
    });
    gProv.addEventListener('mouseout', function (e) {
      if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.prov')) hideTip();
    });
    gProv.addEventListener('focusin', function (e) {
      var t = e.target.closest ? e.target.closest('.prov') : null;
      if (t) provTip(t.getAttribute('data-adcode'));
    });
    gProv.addEventListener('focusout', function () { hideTip(); });
    gProv.addEventListener('click', function (e) {
      if (suppressMapClick) return;
      var t = e.target.closest ? e.target.closest('.prov') : null;
      if (!t) return;
      selectProvince(t.getAttribute('data-adcode'), true);
    });
    gProv.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var t = e.target.closest ? e.target.closest('.prov') : null;
      if (!t) return;
      e.preventDefault();
      selectProvince(t.getAttribute('data-adcode'), true);
    });

    /* ---------- 目的地光点（必须用 LN_GEO.project 打点） ---------- */
    DATA.spots.forEach(function (s) {
      if (!isFinite(s.lng) || !isFinite(s.lat)) return;
      var xy = project(s.lng, s.lat);
      if (!xy || !isFinite(xy[0]) || !isFinite(xy[1])) return;
      xy = [clamp(xy[0], 4, W - 4), clamp(xy[1], 4, H - 4)];
      spotCoords[s.id] = xy;
      var g = svgEl('g', { class: 'map-spot', 'data-id': s.id, tabindex: '0', role: 'button', 'aria-label': '景点：' + s.name + '，打开详情' });
      g.appendChild(svgEl('circle', { class: 'spot-halo', cx: xy[0].toFixed(1), cy: xy[1].toFixed(1), r: 11 }));
      g.appendChild(svgEl('circle', { class: 'spot-dot', cx: xy[0].toFixed(1), cy: xy[1].toFixed(1), r: 4.5 }));
      g.appendChild(svgEl('circle', { cx: xy[0].toFixed(1), cy: xy[1].toFixed(1), r: 15, fill: 'transparent' }));
      gSpots.appendChild(g);
      spotEls[s.id] = g;
    });

    function spotTipFor(g) {
      var id = g.getAttribute('data-id');
      var s = byId.spot.get(id);
      var xy = spotCoords[id];
      if (!s || !xy) return;
      var pt = svgToPanel(xy[0], xy[1]);
      if (pt) showTip(s.name, s.province + (s.city ? ' · ' + s.city : ''), pt.x, pt.y);
    }
    gSpots.addEventListener('mouseover', function (e) {
      var g = e.target.closest ? e.target.closest('.map-spot') : null;
      if (!g || g.classList.contains('is-hidden')) return;
      spotTipFor(g);
    });
    gSpots.addEventListener('mouseout', function (e) {
      if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.map-spot')) hideTip();
    });
    gSpots.addEventListener('focusin', function (e) {
      var g = e.target.closest ? e.target.closest('.map-spot') : null;
      if (g) spotTipFor(g);
    });
    gSpots.addEventListener('focusout', function () { hideTip(); });
    gSpots.addEventListener('click', function (e) {
      if (suppressMapClick) return;
      var g = e.target.closest ? e.target.closest('.map-spot') : null;
      if (!g) return;
      openDetail('spot', g.getAttribute('data-id'));
    });
    gSpots.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var g = e.target.closest ? e.target.closest('.map-spot') : null;
      if (!g) return;
      e.preventDefault();
      openDetail('spot', g.getAttribute('data-id'));
    });

    /* ---------- 路线 ---------- */
    function curvePath(pts) {
      if (pts.length < 2) return '';
      var d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
      for (var i = 1; i < pts.length; i++) {
        var p1 = pts[i - 1], p2 = pts[i];
        var dx = p2[0] - p1[0], dy = p2[1] - p1[1];
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var nx = -dy / len, ny = dx / len;
        var bend = Math.min(0.24, 0.13 + len / 2400) * len;
        var c1x = p1[0] + dx * 0.34 + nx * bend, c1y = p1[1] + dy * 0.34 + ny * bend;
        var c2x = p1[0] + dx * 0.66 + nx * bend, c2y = p1[1] + dy * 0.66 + ny * bend;
        d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
      }
      return d;
    }
    function routeById(id) {
      for (var i = 0; i < DATA.routes.length; i++) if (DATA.routes[i].id === id) return DATA.routes[i];
      return null;
    }
    function renderRouteLayer() {
      clear(gRoutes);
      state.routeStopIds = [];
      var route = state.mapRoute ? routeById(state.mapRoute) : null;
      if (!route) return;
      var stops = [];
      route.stops.forEach(function (id) {
        var s = byId.spot.get(id);
        if (s && spotCoords[id]) stops.push({ id: id, spot: s });
      });
      state.routeStopIds = stops.map(function (o) { return o.id; });
      if (stops.length >= 2) {
        var d = curvePath(stops.map(function (o) { return spotCoords[o.id]; }));
        var layer = svgEl('g', { class: 'route-layer' });
        layer.appendChild(svgEl('path', { class: 'route-glow', d: d }));
        layer.appendChild(svgEl('path', { class: 'route-line', d: d }));
        gRoutes.appendChild(layer);
      }
      stops.forEach(function (o, i) {
        var xy = spotCoords[o.id];
        var bg = svgEl('g', { class: 'route-badge', 'data-id': o.id, tabindex: '0', role: 'button', 'aria-label': '第 ' + (i + 1) + ' 站：' + o.spot.name + '，打开详情' });
        bg.setAttribute('transform', 'translate(' + xy[0].toFixed(1) + ',' + xy[1].toFixed(1) + ')');
        bg.appendChild(svgEl('circle', { r: 10 }));
        var t = svgEl('text', { x: 0, y: 0.5 });
        t.textContent = String(i + 1);
        bg.appendChild(t);
        gRoutes.appendChild(bg);
      });
    }
    gRoutes.addEventListener('click', function (e) {
      if (suppressMapClick) return;
      var b = e.target.closest ? e.target.closest('.route-badge') : null;
      if (b) openDetail('spot', b.getAttribute('data-id'));
    });
    gRoutes.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var b = e.target.closest ? e.target.closest('.route-badge') : null;
      if (!b) return;
      e.preventDefault();
      openDetail('spot', b.getAttribute('data-id'));
    });

    function renderRouteButtons() {
      if (!routeListEl) return;
      clear(routeListEl);
      if (!DATA.routes.length) {
        routeListEl.appendChild(el('p', { class: 'route-empty', text: '主题路线正在整理中，稍后再来看看；也可以先点击地图上的光点，自己拼一条路线。' }));
        return;
      }
      DATA.routes.forEach(function (r) {
        var sw = el('span', { class: 'route-swatch', 'aria-hidden': 'true' });
        sw.style.background = r.color; sw.style.boxShadow = '0 0 9px ' + r.color;
        var btn = el('button', { type: 'button', class: 'route-btn', 'aria-pressed': state.mapRoute === r.id ? 'true' : 'false', 'data-route': r.id }, [
          sw,
          el('span', { class: 'route-btn-name', text: r.name }),
          el('span', { class: 'route-btn-days', text: (r.days ? r.days + ' 天' : '') + (r.theme ? ' · ' + r.theme : '') })
        ]);
        btn.addEventListener('click', function () { setRoute(state.mapRoute === r.id ? null : r.id); });
        routeListEl.appendChild(btn);
      });
    }
    function updateRouteButtons() {
      if (!routeListEl) return;
      $$('.route-btn', routeListEl).forEach(function (b) {
        var on = b.getAttribute('data-route') === state.mapRoute;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function renderRouteCard() {
      if (!routeCard) return;
      clear(routeCard);
      var route = state.mapRoute ? routeById(state.mapRoute) : null;
      if (!route) { routeCard.hidden = true; return; }
      routeCard.hidden = false;
      var stops = route.stops.map(function (id) { return byId.spot.get(id); }).filter(Boolean);
      routeCard.appendChild(el('div', { class: 'route-card-top' }, [
        el('h4', { text: route.name }),
        route.theme ? el('span', { class: 'route-theme', text: route.theme }) : null
      ]));
      routeCard.appendChild(el('div', { class: 'route-meta' }, [
        route.days ? el('span', null, [el('b', { text: String(route.days) }), ' 天']) : null,
        el('span', null, [el('b', { text: String(stops.length) }), ' 站']),
        route.est ? el('span', null, ['参考 ', el('b', { text: route.est })]) : null
      ]));
      if (route.desc) routeCard.appendChild(el('p', { class: 'route-desc', text: route.desc }));
      if (stops.length) {
        var ol = el('ol', { class: 'route-stops' });
        stops.forEach(function (s, i) {
          var nameBtn = el('button', { type: 'button', class: 'stop-link', text: s.name });
          nameBtn.addEventListener('click', function () { openDetail('spot', s.id); });
          ol.appendChild(el('li', null, [
            el('span', { class: 'stop-no', text: String(i + 1) }),
            nameBtn,
            s.city ? el('span', { class: 'stop-city', text: s.city }) : null
          ]));
        });
        routeCard.appendChild(ol);
      }
      var addBtn = el('button', { type: 'button', class: 'btn btn-gold btn-sm' });
      function syncAdd() {
        var allIn = stops.length > 0 && stops.every(function (s) { return isInPlan('spot', s.id); });
        addBtn.textContent = allIn ? '路线已在行程中' : '收藏整条路线';
        addBtn.disabled = allIn;
      }
      addBtn.addEventListener('click', function () {
        var added = 0;
        stops.forEach(function (s) { if (!isInPlan('spot', s.id)) { state.plan.push(keyOf('spot', s.id)); added++; } });
        if (added) { savePlan(); updatePlanUI(); toast('已把 ' + added + ' 个目的地加入行程'); }
        else toast('这条路线已在行程中');
        syncAdd();
      });
      syncAdd();
      var cancel = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '取消路线' });
      cancel.addEventListener('click', function () { setRoute(null); });
      routeCard.appendChild(el('div', { class: 'route-actions' }, [addBtn, cancel]));
    }
    function setRoute(id) {
      state.mapRoute = id || null;
      renderRouteLayer();
      updateRouteButtons();
      renderSpots();
      renderRouteCard();
      hideTip();
    }

    /* ---------- 光点可见性 ---------- */
    function spotVisible(s) {
      if (state.mapTag !== 'all' && s.tags.indexOf(state.mapTag) === -1) return false;
      if (state.mapProvince && spotAdcode(s) !== state.mapProvince) return false;
      return true;
    }
    function renderSpots() {
      var visible = 0, total = 0;
      var routeOn = state.routeStopIds.length > 0;
      DATA.spots.forEach(function (s) {
        if (!spotEls[s.id]) return;
        total++;
        var show = spotVisible(s);
        if (show) visible++;
        var g = spotEls[s.id];
        g.classList.toggle('is-hidden', !show);
        var onRoute = routeOn && state.routeStopIds.indexOf(s.id) > -1;
        g.classList.toggle('is-route-stop', routeOn && onRoute);
        g.classList.toggle('is-dim', routeOn && !onRoute && show);
      });
      if (countEl) {
        var txt = '显示 ' + visible + ' / ' + total + ' 处目的地';
        if (state.mapRoute && state.routeStopIds.length) txt += ' · 路线 ' + state.routeStopIds.length + ' 站';
        countEl.textContent = txt;
      }
      if (emptyBox) {
        // 若地图本身不可用（无路径），保留其提示
        if (adcodes.length) emptyBox.hidden = visible !== 0;
      }
    }

    /* ---------- 省区信息卡 ---------- */
    function renderProvinceCard(userInitiated) {
      if (!provCard) return;
      clear(provCard);
      var ad = state.mapProvince;
      var prov = ad ? (byId.provinceByAdcode.get(ad) || GEO_META[ad] || null) : null;
      if (!prov) {
        provCard.appendChild(el('p', { class: 'prov-default-kicker', text: 'LINGNAN · 十三省区' }));
        provCard.appendChild(el('h3', { class: 'prov-default-title', text: '岭南省区一览' }));
        provCard.appendChild(el('p', { class: 'prov-default-desc', text: '以广西为主场，联动广东、湖南、贵州、云南、海南、福建、江西、湖北、重庆、四川等南方省区，并标注香港、澳门等周边区域。点击省区名或地图上的区域，开始筛选目的地。' }));
        var grid = el('div', { class: 'prov-mini-grid' });
        var ordered = DATA.provinces.slice().sort(function (a, b) { return (b.focus ? 1 : 0) - (a.focus ? 1 : 0); });
        ordered.forEach(function (p) {
          if (!p.adcode || !provEls[p.adcode]) return;
          var b = el('button', { type: 'button', class: 'prov-mini' + (p.focus ? ' is-focus' : ''), 'aria-label': '筛选' + p.name + '的目的地' }, [
            el('b', { text: p.short || p.name.charAt(0) }), p.name
          ]);
          b.addEventListener('click', function () { selectProvince(p.adcode, true); });
          grid.appendChild(b);
        });
        if (grid.childNodes.length) provCard.appendChild(grid);
        return;
      }
      var name = prov.name || '';
      var meta = GEO_META[ad] || {};
      var glyph = prov.short || name.charAt(0) || '岭';
      var count = provCount(ad);
      var coverSrc = prov.cover || firstSpotImg(ad);
      var coverBox = el('div', { class: 'prov-cover', 'data-glyph': glyph }, coverSrc ? [makeImg(coverSrc, name + '风景', glyph)] : []);
      if (!coverSrc) coverBox.classList.add('no-img');
      provCard.appendChild(coverBox);
      provCard.appendChild(el('div', { class: 'prov-selected-head' }, [
        el('span', { class: 'prov-seal', 'aria-hidden': 'true', text: glyph }),
        el('div', null, [
          el('h3', { text: name }),
          el('span', { class: 'prov-en', text: (meta.en || prov.id || 'Region') + (prov.focus ? ' · Focus' : ' · Around') })
        ])
      ]));
      provCard.appendChild(el('p', { class: 'prov-tagline', text: prov.tagline || ('走近' + name + '，看山海与烟火') }));
      provCard.appendChild(el('p', { class: 'prov-desc', text: prov.desc || ('这里收录了 ' + count + ' 处值得停下来的风物目的地，点击地图光点即可展开详情。') }));
      var routeCount = DATA.routes.filter(function (r) {
        return r.stops.some(function (id) { var s = byId.spot.get(id); return s && spotAdcode(s) === ad; });
      }).length;
      if (count > 0) {
        provCard.appendChild(el('div', { class: 'prov-meta' }, [
          el('span', null, [el('b', { text: String(count) }), '处目的地']),
          el('span', null, [el('b', { text: String(routeCount) }), '条路线经过'])
        ]));
      } else {
        provCard.appendChild(el('div', { class: 'prov-meta' }, [
          el('span', null, ['周边参照省区']),
          el('span', null, ['暂未纳入本次目的地'])
        ]));
      }
      var resetBtn = el('button', { type: 'button', class: 'btn btn-line btn-sm', text: '重新查看全部' });
      resetBtn.addEventListener('click', function () { selectProvince(null, false); });
      if (count > 0) {
        var viewBtn = el('button', { type: 'button', class: 'btn btn-gold btn-sm', text: '查看该省风景' });
        viewBtn.addEventListener('click', function () {
          var has = DATA.spots.some(function (s) { return s.province === name || spotAdcode(s) === ad; });
          if (has && scenicApi) { scenicApi.setProvince(name); }
          scrollToId('scenic');
        });
        provCard.appendChild(el('div', { class: 'prov-actions' }, [viewBtn, resetBtn]));
      } else {
        provCard.appendChild(el('div', { class: 'prov-actions' }, [resetBtn]));
      }
      if (userInitiated && window.innerWidth <= 1024) {
        setTimeout(function () {
          try { provCard.scrollIntoView({ behavior: prefersLess() ? 'auto' : 'smooth', block: 'nearest' }); } catch (e) {}
        }, 90);
      }
    }
    function selectProvince(adcode, userInitiated) {
      state.mapProvince = adcode || null;
      Object.keys(provEls).forEach(function (ad) { provEls[ad].classList.toggle('is-selected', ad === state.mapProvince); });
      renderSpots();
      renderProvinceCard(userInitiated);
      hideTip();
    }

    /* ---------- 缩放 / 平移 ---------- */
    function applyVB() {
      var vb = state.viewBox;
      svg.setAttribute('viewBox', vb.x.toFixed(2) + ' ' + vb.y.toFixed(2) + ' ' + vb.w.toFixed(2) + ' ' + vb.h.toFixed(2));
    }
    function zoomBy(factor, cx, cy) {
      var vb = state.viewBox;
      var nw = clamp(vb.w / factor, 220, W);
      var nh = nw * (H / W);
      var px = cx === undefined ? vb.x + vb.w / 2 : cx;
      var py = cy === undefined ? vb.y + vb.h / 2 : cy;
      var rx = (px - vb.x) / vb.w, ry = (py - vb.y) / vb.h;
      var nx = clamp(px - nw * rx, 0, Math.max(0, W - nw));
      var ny = clamp(py - nh * ry, 0, Math.max(0, H - nh));
      state.viewBox = { x: nx, y: ny, w: nw, h: nh };
      applyVB(); hideTip();
    }
    function resetView() { state.viewBox = { x: 0, y: 0, w: W, h: H }; applyVB(); hideTip(); }
    var zi = $('#mapZoomIn'), zo = $('#mapZoomOut'), zr = $('#mapReset');
    if (zi) zi.addEventListener('click', function () { zoomBy(1.42); });
    if (zo) zo.addEventListener('click', function () { zoomBy(1 / 1.42); });
    if (zr) zr.addEventListener('click', resetView);

    svg.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      if (e.button !== undefined && e.button !== 0) return;
      var t = e.target;
      if (t.closest && t.closest('.map-spot, .route-badge')) return;
      var vb = state.viewBox;
      pan = { id: e.pointerId, startX: e.clientX, startY: e.clientY, vb: { x: vb.x, y: vb.y, w: vb.w, h: vb.h }, moved: false, rect: svg.getBoundingClientRect() };
    });
    window.addEventListener('pointermove', function (e) {
      if (!pan || e.pointerId !== pan.id) return;
      var dx = e.clientX - pan.startX, dy = e.clientY - pan.startY;
      if (!pan.moved && Math.sqrt(dx * dx + dy * dy) < 6) return;
      pan.moved = true; suppressMapClick = true;
      svg.classList.add('is-panning');
      var scale = pan.vb.w / Math.max(1, pan.rect.width);
      var nx = clamp(pan.vb.x - dx * scale, 0, Math.max(0, W - pan.vb.w));
      var ny = clamp(pan.vb.y - dy * scale, 0, Math.max(0, H - pan.vb.h));
      state.viewBox = { x: nx, y: ny, w: pan.vb.w, h: pan.vb.h };
      applyVB(); hideTip();
    });
    function endPan(e) {
      if (!pan || (e && e.pointerId !== undefined && e.pointerId !== pan.id)) return;
      svg.classList.remove('is-panning');
      var moved = pan.moved; pan = null;
      if (moved) setTimeout(function () { suppressMapClick = false; }, 30);
    }
    window.addEventListener('pointerup', endPan);
    window.addEventListener('pointercancel', endPan);

    /* ---------- 标签筛选 ---------- */
    function initSpotFilters() {
      if (!chipsWrap) return;
      var freq = {}, order = [];
      DATA.spots.forEach(function (s) {
        s.tags.forEach(function (t) { if (!freq[t]) { freq[t] = 0; order.push(t); } freq[t]++; });
      });
      order.sort(function (a, b) { return freq[b] - freq[a]; });
      var tags = order.slice(0, 10);
      clear(chipsWrap);
      function addChip(label, value) {
        var b = el('button', { type: 'button', class: 'chip' + (state.mapTag === value ? ' is-active' : ''), 'data-tag': value, 'aria-pressed': state.mapTag === value ? 'true' : 'false', text: label });
        b.addEventListener('click', function () {
          state.mapTag = value;
          $$('.chip', chipsWrap).forEach(function (c) {
            var on = c.getAttribute('data-tag') === value;
            c.classList.toggle('is-active', on);
            c.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          renderSpots(); hideTip();
        });
        chipsWrap.appendChild(b);
      }
      addChip('全部', 'all');
      tags.forEach(function (t) { addChip(t, t); });
    }

    var resetEmpty = $('#mapEmptyReset');
    if (resetEmpty) resetEmpty.addEventListener('click', function () {
      state.mapTag = 'all'; state.mapProvince = null;
      $$('.chip', chipsWrap).forEach(function (c) { var on = c.getAttribute('data-tag') === 'all'; c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      Object.keys(provEls).forEach(function (ad) { provEls[ad].classList.remove('is-selected'); });
      renderSpots(); renderProvinceCard(false); hideTip();
    });

    initSpotFilters();
    renderRouteButtons();
    renderProvinceCard(false);
    renderSpots();
    applyVB();

    mapApi = {
      selectProvince: selectProvince,
      setRoute: setRoute,
      resetView: resetView,
      refreshRouteCard: renderRouteCard,
      hasProvince: function (ad) { return !!provEls[ad]; }
    };
  }

  /* ------------------------------ 图标 ---------- */
  function heartSvg() {
    var sv = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    sv.appendChild(svgEl('path', { d: 'M12 20.2s-7.2-4.4-9.1-9.1C1.5 7.6 3.6 4.6 6.9 4.6c1.9 0 3.6 1 4.4 2.5.8-1.5 2.5-2.5 4.4-2.5 3.3 0 5.4 3 4 6.5-1.9 4.7-9.1 9.1-9.1 9.1z' }));
    return sv;
  }
  function plusSvg() {
    var sv = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    sv.appendChild(svgEl('path', { d: 'M12 5v14M5 12h14' }));
    return sv;
  }
  function speakerSvg() {
    var sv = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    sv.appendChild(svgEl('path', { d: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z' }));
    sv.appendChild(svgEl('path', { d: 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11' }));
    return sv;
  }

  /* ------------------------------ 收藏 ---------- */
  function toggleFav(type, id) {
    var k = keyOf(type, id), i = state.favs.indexOf(k);
    if (i > -1) { state.favs.splice(i, 1); toast('已取消收藏'); }
    else { state.favs.push(k); toast('已收藏'); }
    lsSet('ln_fav_v1', state.favs);
    syncFavButtons();
  }
  function syncFavButtons() {
    $$('[data-fav-key]').forEach(function (b) {
      var k = b.getAttribute('data-fav-key');
      var on = state.favs.indexOf(k) > -1;
      var isHeart = b.classList.contains('fav-btn');
      if (isHeart) {
        b.classList.toggle('is-fav', on);
        b.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + (b.getAttribute('data-name') || ''));
      } else {
        b.classList.toggle('is-on', on);
        var lbl = b.querySelector('.btn-label');
        if (lbl) lbl.textContent = on ? '已收藏' : '收藏';
      }
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ------------------------------ Scenic 特色风景 ------------------------------ */
  var scenicApi = null;
  function initScenic() {
    var tabsWrap = $('#scenicTabs'), grid = $('#scenicGrid'), countEl = $('#scenicCount'), emptyEl = $('#scenicEmpty');
    if (!grid) return;
    function provNameOf(s) { var p = provForSpot(s); return p ? p.name : (s.province || '其他'); }
    function provinceNames() {
      var withSpots = {};
      DATA.spots.forEach(function (s) { var n = provNameOf(s); if (n) withSpots[n] = true; });
      var list = [];
      var provs = DATA.provinces.slice().sort(function (a, b) { return (b.focus ? 1 : 0) - (a.focus ? 1 : 0); });
      provs.forEach(function (p) { if (withSpots[p.name] && list.indexOf(p.name) === -1) list.push(p.name); });
      Object.keys(withSpots).forEach(function (n) { if (list.indexOf(n) === -1) list.push(n); });
      if (!list.length) list = ['广西', '广东', '湖南', '贵州', '云南', '海南'];
      return list;
    }
    function renderTabs(names) {
      if (!tabsWrap) return;
      clear(tabsWrap);
      var counts = {};
      DATA.spots.forEach(function (s) { var n = provNameOf(s); counts[n] = (counts[n] || 0) + 1; });
      function addTab(label, value, count) {
        var on = state.scenicProvince === value;
        var b = el('button', { type: 'button', class: 'tab' + (on ? ' is-active' : ''), role: 'tab', 'aria-selected': on ? 'true' : 'false', 'data-prov': value, text: label + (count !== undefined ? ' ' + count : '') });
        b.addEventListener('click', function () { state.scenicProvince = value; renderScenic(); });
        tabsWrap.appendChild(b);
      }
      addTab('全部', 'all', DATA.spots.length);
      names.forEach(function (n) { addTab(n, n, counts[n] || 0); });
    }
    function buildCard(s) {
      var glyph = s.name.charAt(0) || '景';
      var card = el('article', { class: 'scenic-card', tabindex: '0', role: 'button', 'data-id': s.id, 'aria-label': s.name + (s.subtitle ? '，' + s.subtitle : '') + '，点击查看详情' });
      var media = el('div', { class: 'card-media', 'data-glyph': glyph });
      var img = makeImg(s.img, s.name + '风景', glyph);
      if (img) media.appendChild(img); else media.classList.add('no-img');
      if (s.tag || s.tags[0]) media.appendChild(el('span', { class: 'card-tag', text: s.tag || s.tags[0] }));
      var fav = el('button', { type: 'button', class: 'fav-btn' + (isFav('spot', s.id) ? ' is-fav' : ''), 'aria-pressed': isFav('spot', s.id) ? 'true' : 'false', 'data-fav-key': keyOf('spot', s.id), 'data-name': s.name, 'aria-label': (isFav('spot', s.id) ? '取消收藏 ' : '收藏 ') + s.name });
      fav.appendChild(heartSvg());
      fav.addEventListener('click', function (e) { e.stopPropagation(); toggleFav('spot', s.id); });
      media.appendChild(fav);
      card.appendChild(media);
      var meta = el('div', { class: 'card-meta' });
      meta.appendChild(el('span', { text: provNameOf(s) + (s.city ? ' · ' + s.city : '') }));
      if (s.rating) { meta.appendChild(el('i', { class: 'dot', 'aria-hidden': 'true' })); meta.appendChild(el('span', { class: 'rate', text: '★ ' + s.rating })); }
      if (s.days) { meta.appendChild(el('i', { class: 'dot', 'aria-hidden': 'true' })); meta.appendChild(el('span', { text: '建议 ' + s.days + ' 天' })); }
      card.appendChild(el('div', { class: 'card-body' }, [
        meta,
        el('h3', { class: 'card-name', text: s.name }),
        el('p', { class: 'card-sub', text: s.subtitle || s.tag || (s.desc ? s.desc.slice(0, 34) + (s.desc.length > 34 ? '…' : '') : '') }),
        el('div', { class: 'card-line', 'aria-hidden': 'true' })
      ]));
      card.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.fav-btn')) return;
        openDetail('spot', s.id);
      });
      card.addEventListener('keydown', function (e) {
        if (e.target !== card) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail('spot', s.id); }
      });
      return card;
    }
    function renderScenic() {
      var names = provinceNames();
      if (state.scenicProvince !== 'all' && names.indexOf(state.scenicProvince) === -1) state.scenicProvince = 'all';
      renderTabs(names);
      var list = DATA.spots.filter(function (s) { return state.scenicProvince === 'all' || provNameOf(s) === state.scenicProvince; });
      clear(grid);
      if (countEl) countEl.textContent = '共 ' + list.length + ' 处';
      if (emptyEl) emptyEl.hidden = list.length > 0;
      grid.hidden = list.length === 0;
      list.forEach(function (s) { grid.appendChild(buildCard(s)); });
      if (list.length) revealContainer(grid);
    }
    renderScenic();
    scenicApi = {
      render: renderScenic,
      setProvince: function (name) { state.scenicProvince = name || 'all'; renderScenic(); }
    };
  }

  /* ------------------------------ Culture 民俗文化 ------------------------------ */
  function initCulture() {
    var g1 = $('#cultureMinyi'), g2 = $('#cultureGongyi');
    if (!g1 || !g2) return;
    var group1 = g1.closest('.culture-group'), group2 = g2.closest('.culture-group');
    if (!DATA.culture.length) {
      if (group1) group1.hidden = false;
      clear(g1);
      g1.appendChild(el('p', { class: 'is-empty-note', text: '民俗文化内容正在整理中，稍后再来看看；也可以先去地图上找找歌圩与手艺的线索。' }));
      if (group2) group2.hidden = true;
      return;
    }
    var minyi = [], gongyi = [];
    DATA.culture.forEach(function (c) {
      if (/节庆|民俗|节日|歌|舞|服饰|盛装/.test(c.category)) minyi.push(c); else gongyi.push(c);
    });
    function buildCard(c) {
      var glyph = c.name.charAt(0) || '俗';
      var card = el('article', { class: 'culture-card', tabindex: '0', role: 'button', 'data-id': c.id, 'aria-label': c.name + '，' + (c.category || '民俗') + '，点击查看详情' });
      var media = el('div', { class: 'card-media', 'data-glyph': glyph });
      var img = makeImg(c.img, c.name, glyph);
      if (img) media.appendChild(img); else media.classList.add('no-img');
      card.appendChild(media);
      card.appendChild(el('div', { class: 'card-body' }, [
        el('span', { class: 'cat-tag', text: c.category || '民俗' }),
        el('h3', { class: 'card-name', text: c.name }),
        el('p', { class: 'card-desc', text: c.desc || '' }),
        c.fact ? el('p', { class: 'fact', text: c.fact }) : null
      ]));
      card.addEventListener('click', function () { openDetail('culture', c.id); });
      card.addEventListener('keydown', function (e) {
        if (e.target !== card) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail('culture', c.id); }
      });
      return card;
    }
    function fill(container, group, items) {
      clear(container);
      if (!items.length) { if (group) group.hidden = true; return; }
      if (group) group.hidden = false;
      items.forEach(function (c) { container.appendChild(buildCard(c)); });
      revealContainer(container);
    }
    fill(g1, group1, minyi);
    fill(g2, group2, gongyi);
  }

  /* ------------------------------ Food 舌尖岭南 ------------------------------ */
  var foodApi = null;
  function initFood() {
    var grid = $('#foodGrid'), barsWrap = $('#tasteBars'), nameEl = $('#tasteName'), subEl = $('#tasteSub');
    var rollBtn = $('#foodRollBtn'), resultBox = $('#foodRollResult'), resultText = $('#foodRollText');
    if (!grid) return;
    var DIMS = [{ key: 'spicy', name: '辣', en: 'Spicy' }, { key: 'sour', name: '酸', en: 'Sour' }, { key: 'sweet', name: '甜', en: 'Sweet' }, { key: 'savory', name: '鲜', en: 'Umami' }];
    var rows = {};
    if (barsWrap) {
      clear(barsWrap);
      DIMS.forEach(function (d) {
        var fillEl = el('div', { class: 'taste-fill' });
        var valEl = el('span', { class: 'taste-val', text: '0/5' });
        rows[d.key] = { fill: fillEl, val: valEl };
        barsWrap.appendChild(el('div', { class: 'taste-row' }, [
          el('span', { class: 'taste-label' }, [d.name, el('small', { text: d.en })]),
          el('div', { class: 'taste-track', 'aria-hidden': 'true' }, [fillEl]),
          valEl
        ]));
      });
    }
    function buildCard(f) {
      var glyph = f.name.charAt(0) || '味';
      var card = el('article', { class: 'food-card', tabindex: '0', role: 'button', 'data-id': f.id, 'aria-label': f.name + (f.flavor ? '，' + f.flavor : '') + '，点击查看详情' });
      var media = el('div', { class: 'card-media', 'data-glyph': glyph });
      var img = makeImg(f.img, f.name, glyph);
      if (img) media.appendChild(img); else media.classList.add('no-img');
      if (f.flavor) media.appendChild(el('span', { class: 'flavor-pill', text: f.flavor }));
      card.appendChild(media);
      var tags = el('div', { class: 'food-tags' });
      f.tags.forEach(function (t) { tags.appendChild(el('span', { class: 'ftag', text: t })); });
      card.appendChild(el('div', { class: 'card-body' }, [
        el('div', { class: 'food-top' }, [
          el('h3', { class: 'food-name', text: f.name }),
          el('span', { class: 'food-city', text: f.city || f.province || '' })
        ]),
        el('p', { class: 'food-desc', text: f.desc || '' }),
        f.tags.length ? tags : null,
        el('div', { class: 'food-meta' }, [
          el('span', { class: 'food-price', text: f.price || '' }),
          f.must ? el('span', { class: 'food-must' }, ['搭配 ', el('strong', { text: f.must })]) : null
        ])
      ]));
      function activate() { setActive(f.id); openDetail('food', f.id); }
      card.addEventListener('click', activate);
      card.addEventListener('keydown', function (e) {
        if (e.target !== card) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
      });
      return card;
    }
    function setActive(id) {
      var f = byId.food.get(id);
      if (!f) return;
      state.activeFood = id;
      $$('.food-card', grid).forEach(function (c) { c.classList.toggle('is-active', c.getAttribute('data-id') === id); });
      if (nameEl) nameEl.textContent = f.name + (f.city ? ' · ' + f.city : '');
      if (subEl) subEl.textContent = (f.flavor ? f.flavor + '。' : '') + '酸、辣、甜、鲜四个维度，数值越高风味越突出。';
      DIMS.forEach(function (d) {
        var v = clamp(Number(f.flavorStats ? f.flavorStats[d.key] : 0) || 0, 0, 5);
        if (rows[d.key]) {
          rows[d.key].fill.style.width = (v / 5 * 100) + '%';
          rows[d.key].val.textContent = v + '/5';
        }
      });
    }
    clear(grid);
    if (!DATA.foods.length) {
      grid.appendChild(el('p', { class: 'is-empty-note', text: '美食图鉴正在整理中，稍后再来翻签筒。' }));
      if (rollBtn) rollBtn.disabled = true;
      if (resultText) resultText.textContent = '美食数据加载后，这里可以帮你决定今晚吃什么。';
      if (nameEl) nameEl.textContent = '暂无美食数据';
    } else {
      DATA.foods.forEach(function (f) { grid.appendChild(buildCard(f)); });
      if (!state.activeFood || !byId.food.get(state.activeFood)) state.activeFood = DATA.foods[0].id;
      setActive(state.activeFood);
    }
    revealContainer(grid);
    var rolling = false;
    if (rollBtn) rollBtn.addEventListener('click', function () {
      if (rolling || !DATA.foods.length) return;
      rolling = true;
      rollBtn.classList.add('is-rolling'); rollBtn.disabled = true;
      if (resultBox) { resultBox.classList.remove('is-done'); resultBox.classList.add('is-rolling'); }
      if (resultText) resultText.textContent = '签筒摇动中，听听竹签怎么说…';
      var cards = $$('.food-card', grid);
      cards.forEach(function (c) { c.classList.remove('is-winner', 'is-rolling'); });
      var i = Math.floor(Math.random() * cards.length);
      var tick = setInterval(function () {
        i = (i + 1 + Math.floor(Math.random() * Math.max(1, cards.length - 1))) % cards.length;
        cards.forEach(function (c, idx) { c.classList.toggle('is-rolling', idx === i); });
        if (resultText && DATA.foods[i]) resultText.textContent = '… ' + DATA.foods[i].name + ' …';
      }, 105);
      setTimeout(function () {
        clearInterval(tick);
        cards.forEach(function (c) { c.classList.remove('is-rolling'); });
        var pick = Math.floor(Math.random() * cards.length);
        if (cards.length > 1 && pick === i) pick = (pick + 1) % cards.length;
        var f = DATA.foods[pick];
        setActive(f.id);
        var card = cards[pick];
        card.classList.add('is-winner');
        setTimeout(function () { card.classList.remove('is-winner'); }, 1900);
        if (resultBox) { resultBox.classList.remove('is-rolling'); resultBox.classList.add('is-done'); }
        if (resultText) {
          resultText.textContent = '今晚就吃「' + f.name + '」' + (f.city ? '（' + f.city + '）' : '') + '，' + (f.flavor || '风味十足') + (f.price ? '，' + f.price : '') + (f.must ? '；记得搭配' + f.must : '') + '。';
        }
        rollBtn.classList.remove('is-rolling'); rollBtn.disabled = false; rolling = false;
        try { card.scrollIntoView({ behavior: prefersLess() ? 'auto' : 'smooth', block: 'center' }); } catch (e) {}
      }, 1550);
    });
    foodApi = { setActive: setActive };
  }

  /* ------------------------------ Products 甜美物产 ------------------------------ */
  var productsApi = null;
  function initProducts() {
    var bar = $('#seasonBar'), caption = $('#seasonCaption'), grid = $('#productGrid');
    if (!bar || !grid) return;
    var nowMonth = new Date().getMonth() + 1;
    function inMonth(p, m) {
      var s = p.season;
      if (!s || !s.length) return false;
      if (s.length === 2 && s[1] >= s[0]) return m >= s[0] && m <= s[1];
      return s.indexOf(m) > -1;
    }
    function seasonText(p) {
      var s = p.season;
      if (!s || !s.length) return '应季时间待补充';
      if (s.length === 2 && s[1] >= s[0]) return '最佳尝味期 ' + s[0] + '–' + s[1] + ' 月';
      return '最佳尝味期 ' + s.join('、') + ' 月';
    }
    function listFor(m) { return DATA.products.filter(function (p) { return inMonth(p, m); }); }
    function buildBar() {
      clear(bar);
      if (!DATA.products.length) { bar.hidden = true; return; }
      bar.hidden = false;
      for (var m = 1; m <= 12; m++) {
        (function (m) {
          var list = listFor(m);
          var has = list.length > 0;
          var b = el('button', {
            type: 'button', class: 'month-btn' + (has ? ' is-season' : '') + (m === nowMonth ? ' is-now' : ''), 'data-month': m,
            'aria-label': m + ' 月' + (has ? '，当季物产：' + list.map(function (p) { return p.name; }).join('、') : '，暂无当季物产')
          });
          if (m === nowMonth) b.appendChild(el('span', { class: 'm-num-tag', text: '本月' }));
          b.appendChild(el('span', { class: 'm-num', text: String(m) }));
          b.appendChild(el('span', { class: 'm-label', text: '月' }));
          b.addEventListener('click', function () { setMonth(m); });
          b.addEventListener('mouseenter', function () { setMonth(m); });
          b.addEventListener('focus', function () { setMonth(m); });
          bar.appendChild(b);
        })(m);
      }
    }
    function updateSeasonUI() {
      var m = state.seasonMonth;
      $$('.month-btn', bar).forEach(function (b) {
        var on = Number(b.getAttribute('data-month')) === m;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (caption) {
        clear(caption);
        var list = listFor(m);
        caption.appendChild(el('b', { text: (m === nowMonth ? '本月 · ' : '') + m + ' 月' }));
        caption.appendChild(document.createTextNode(list.length ? '当季：' + list.map(function (p) { return p.name + (p.origin ? '（' + p.origin + '）' : ''); }).join('、') : '暂无应季物产，换个月份看看'));
      }
      $$('.product-card', grid).forEach(function (c) {
        var p = byId.product.get(c.getAttribute('data-id'));
        var on = p ? inMonth(p, m) : false;
        c.classList.toggle('is-season-now', on);
        var s = c.querySelector('.product-season');
        if (s) s.classList.toggle('is-on', on);
      });
    }
    function setMonth(m) {
      state.seasonMonth = clamp(Number(m) || nowMonth, 1, 12);
      updateSeasonUI();
    }
    function renderGrid() {
      clear(grid);
      if (!DATA.products.length) {
        grid.appendChild(el('p', { class: 'is-empty-note', text: '物产图鉴正在整理中，稍后再来看看。' }));
        if (caption) caption.textContent = '暂无物产数据';
        revealContainer(grid);
        return;
      }
      DATA.products.forEach(function (p) {
        var glyph = p.name.charAt(0) || '物';
        var card = el('article', { class: 'product-card', 'data-id': p.id });
        var media = el('div', { class: 'product-media', 'data-glyph': glyph });
        var img = makeImg(p.img, p.name, glyph);
        if (img) media.appendChild(img); else media.classList.add('no-img');
        if (p.badge) media.appendChild(el('span', { class: 'product-badge', text: p.badge }));
        card.appendChild(media);
        var label = el('span', { text: isInPlan('product', p.id) ? '已在行程' : '加入行程' });
        var addBtn = el('button', { type: 'button', class: 'product-add', 'aria-label': '把' + p.name + '加入行程' });
        addBtn.appendChild(plusSvg());
        addBtn.appendChild(label);
        addBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (addPlan('product', p.id)) label.textContent = '已在行程';
          else label.textContent = '已在行程';
        });
        card.appendChild(el('div', { class: 'product-body' }, [
          el('p', { class: 'product-origin', text: (p.badge || '八桂风物') + (p.origin ? ' · ' + p.origin : '') }),
          el('h3', { class: 'product-name', text: p.name }),
          el('p', { class: 'product-desc', text: p.desc || '' }),
          el('div', { class: 'product-foot' }, [el('span', { class: 'product-season', text: seasonText(p) }), addBtn])
        ]));
        card.addEventListener('click', function (e) {
          if (e.target.closest && e.target.closest('.product-add')) return;
          openDetail('product', p.id);
        });
        grid.appendChild(card);
      });
      revealContainer(grid);
    }
    buildBar(); renderGrid(); updateSeasonUI();
    productsApi = { setMonth: setMonth, refresh: updateSeasonUI };
  }

  /* ------------------------------ 季节文案 ---------- */
  function seasonRangeText(p) {
    var s = (p && p.season) || [];
    if (!s.length) return '待补充';
    if (s.length === 2 && s[1] >= s[0]) return s[0] + '–' + s[1] + ' 月';
    return s.join('、') + ' 月';
  }
  function seasonTextOf(p) {
    var s = (p && p.season) || [];
    if (!s.length) return '应季时间待补充';
    return '最佳尝味期 ' + seasonRangeText(p);
  }

  /* ------------------------------ 海报绘制（Canvas 1080×1440） ------------------------------ */
  function wrapLines(ctx, text, maxWidth, maxLines) {
    var lines = [], line = '';
    String(text || '').split('\n').forEach(function (para) {
      line = '';
      for (var i = 0; i < para.length; i++) {
        var ch = para.charAt(i);
        var test = line + ch;
        if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = ch; }
        else line = test;
      }
      if (line) lines.push(line);
    });
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(1, lines[maxLines - 1].length - 1)) + '…';
    }
    return lines;
  }
  function drawFrame(ctx, W, H) {
    var g = ctx.createLinearGradient(0, 0, W * 0.35, H);
    g.addColorStop(0, '#0C1C17'); g.addColorStop(0.45, '#08120F'); g.addColorStop(1, '#0A1713');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W * 0.82, H * 0.1, 20, W * 0.82, H * 0.1, 660);
    rg.addColorStop(0, 'rgba(228,192,122,.18)'); rg.addColorStop(1, 'rgba(228,192,122,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    var rg2 = ctx.createRadialGradient(W * 0.1, H * 0.95, 20, W * 0.1, H * 0.95, 580);
    rg2.addColorStop(0, 'rgba(30,70,56,.42)'); rg2.addColorStop(1, 'rgba(30,70,56,0)');
    ctx.fillStyle = rg2; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.fillStyle = 'rgba(228,192,122,.05)';
    ctx.font = '700 560px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('嶺', W * 0.72, H * 0.62);
    ctx.restore();
    ctx.strokeStyle = 'rgba(228,192,122,.85)'; ctx.lineWidth = 2.5; ctx.strokeRect(52, 52, W - 104, H - 104);
    ctx.strokeStyle = 'rgba(228,192,122,.32)'; ctx.lineWidth = 1.2; ctx.strokeRect(68, 68, W - 136, H - 136);
    ctx.strokeStyle = 'rgba(240,212,154,.95)'; ctx.lineWidth = 3;
    [[52, 52, 1, 1], [W - 52, 52, -1, 1], [52, H - 52, 1, -1], [W - 52, H - 52, -1, -1]].forEach(function (c) {
      ctx.beginPath(); ctx.moveTo(c[0] + 28 * c[2], c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + 28 * c[3]); ctx.stroke();
    });
  }
  function drawBrand(ctx, W) {
    ctx.fillStyle = 'rgba(228,192,122,.1)'; ctx.fillRect(110, 110, 66, 66);
    ctx.strokeStyle = '#E4C07A'; ctx.lineWidth = 2; ctx.strokeRect(110, 110, 66, 66);
    ctx.strokeStyle = 'rgba(228,192,122,.4)'; ctx.lineWidth = 1; ctx.strokeRect(116, 116, 54, 54);
    ctx.fillStyle = '#F0D49A'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 38px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.fillText('桂', 143, 145);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#F6F1E6'; ctx.font = '600 46px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.fillText('壮美岭南', 198, 156);
    ctx.fillStyle = 'rgba(159,176,163,.92)'; ctx.font = '400 17px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    ctx.fillText('LINGNAN ATLAS  ·  岭南风物图鉴', 200, 186);
  }
  function drawFooter(ctx, W, H) {
    ctx.strokeStyle = 'rgba(228,192,122,.4)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(110, H - 186); ctx.lineTo(W - 110, H - 186); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#F0D49A'; ctx.font = '500 30px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.fillText('壮美岭南 · 山水为韵 八桂为章', W / 2, H - 126);
    var d = new Date();
    ctx.fillStyle = 'rgba(159,176,163,.88)'; ctx.font = '400 18px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    ctx.fillText('生成于 ' + d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' · 广西 × 粤湘黔滇琼', W / 2, H - 88);
  }
  function buildPosterBase(W, H) {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    if (!ctx) return null;
    drawFrame(ctx, W, H); drawBrand(ctx, W); drawFooter(ctx, W, H);
    return { canvas: c, ctx: ctx };
  }
  function drawResultPoster(result, matches) {
    var W = 1080, H = 1440;
    var base = buildPosterBase(W, H);
    if (!base) return null;
    var ctx = base.ctx;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#E4C07A'; ctx.font = '400 22px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    ctx.fillText('Y O U R   L I N G N A N   P E R S O N A', W / 2, 338);
    var title = result.title || '岭南人';
    var tSize = title.length <= 4 ? 132 : (title.length <= 6 ? 104 : 84);
    ctx.fillStyle = result.color || '#F0D49A';
    ctx.font = '700 ' + tSize + 'px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.shadowColor = 'rgba(228,192,122,.4)'; ctx.shadowBlur = 38;
    ctx.fillText(title, W / 2, 540);
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#F6F1E6'; ctx.font = '500 40px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.fillText(result.subtitle || '五题识岭南', W / 2, 632);
    ctx.strokeStyle = 'rgba(228,192,122,.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - 70, 676); ctx.lineTo(W / 2 + 70, 676); ctx.stroke();
    ctx.fillStyle = '#E4C07A'; ctx.beginPath(); ctx.arc(W / 2, 676, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(246,241,230,.86)'; ctx.font = '400 31px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    var lines = wrapLines(ctx, result.desc || '', 760, 5);
    var y = 752;
    lines.forEach(function (ln) { ctx.fillText(ln, W / 2, y); y += 56; });
    var names = (matches || []).map(function (m) { return m.name; }).filter(Boolean);
    if (names.length) {
      var my = Math.max(y + 46, 1000);
      ctx.fillStyle = '#E4C07A'; ctx.font = '400 21px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
      ctx.fillText('与 你 相 配 的 岭 南 风 物', W / 2, my);
      ctx.fillStyle = '#F6F1E6'; ctx.font = '500 36px "Songti SC","STSong","Noto Serif CJK SC",serif';
      var mlines = wrapLines(ctx, names.join('  ·  '), 800, 3);
      var my2 = my + 64;
      mlines.forEach(function (ln) { ctx.fillText(ln, W / 2, my2); my2 += 58; });
    }
    return base.canvas;
  }
  function drawPlanPoster(items) {
    var W = 1080, H = 1440;
    var base = buildPosterBase(W, H);
    if (!base) return null;
    var ctx = base.ctx;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#E4C07A'; ctx.font = '400 22px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    ctx.fillText('M Y   L I N G N A N   J O U R N E Y', W / 2, 330);
    ctx.fillStyle = '#F0D49A'; ctx.font = '700 104px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.shadowColor = 'rgba(228,192,122,.35)'; ctx.shadowBlur = 34;
    ctx.fillText('我的岭南行程', W / 2, 482);
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(246,241,230,.82)'; ctx.font = '400 30px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    ctx.fillText('共 ' + items.length + ' 处心之所向 · 山水为韵，八桂为章', W / 2, 554);
    ctx.strokeStyle = 'rgba(228,192,122,.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - 70, 600); ctx.lineTo(W / 2 + 70, 600); ctx.stroke();
    var list = items.slice(0, 14);
    var startY = 706, lh = items.length > 10 ? 54 : 64;
    list.forEach(function (it, i) {
      var y = startY + i * lh;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#E4C07A'; ctx.font = '600 28px "Songti SC","STSong","Noto Serif CJK SC",serif';
      ctx.fillText(pad2(i + 1), 168, y);
      ctx.fillStyle = '#F6F1E6'; ctx.font = '500 38px "Songti SC","STSong","Noto Serif CJK SC",serif';
      var nm = it.name.length > 13 ? it.name.slice(0, 12) + '…' : it.name;
      ctx.fillText(nm, 250, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(159,176,163,.92)'; ctx.font = '400 22px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
      ctx.fillText(it.label || '', W - 168, y);
      ctx.strokeStyle = 'rgba(228,192,122,.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(168, y + 17); ctx.lineTo(W - 168, y + 17); ctx.stroke();
    });
    if (items.length > list.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(246,241,230,.72)'; ctx.font = '400 26px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
      ctx.fillText('…… 以及另外 ' + (items.length - list.length) + ' 处', W / 2, startY + list.length * lh + 30);
    }
    return base.canvas;
  }
  function downloadCanvas(canvas, filename) {
    if (!canvas) { toast('海报生成失败，请重试', 'error'); return; }
    function fallback() {
      try {
        var a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        toast('海报已生成，开始下载');
      } catch (e) { toast('生成海报失败，请重试', 'error'); }
    }
    try {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) { fallback(); return; }
          try {
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url; a.download = filename;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
            toast('海报已生成，开始下载');
          } catch (e) { fallback(); }
        }, 'image/png');
      } else fallback();
    } catch (e) { fallback(); }
  }

  /* ------------------------------ Quiz 岭南人格测试 ------------------------------ */
  var quizApi = null;
  function initQuiz() {
    var card = $('#quizCard');
    if (!card) return;
    var total = DATA.quiz.length;
    var keys = ['A', 'B', 'C', 'D', 'E', 'F'];
    function resultKeys() { return Object.keys(DATA.quizResults); }
    function computeResult() {
      var counts = {};
      state.quiz.answers.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
      var rk = resultKeys();
      if (!rk.length) return '';
      var best = rk[0], bestN = -1;
      rk.forEach(function (k) { var n = counts[k] || 0; if (n > bestN) { bestN = n; best = k; } });
      return best;
    }
    function render() {
      clear(card);
      card.classList.add('is-in');
      if (!total || !resultKeys().length) {
        card.appendChild(el('div', { class: 'empty-state', style: { border: 'none' } }, [
          el('p', { class: 'empty-mark', 'aria-hidden': 'true', text: '◇' }),
          el('p', { class: 'empty-title', text: '题库正在准备中' }),
          el('p', { class: 'empty-desc', text: '测试题与结果稍后上线；在此之前，不妨先去地图上挑几个想去的地方。' })
        ]));
        return;
      }
      if (state.quiz.done) { renderResult(); return; }
      renderQuestion();
    }
    function renderQuestion() {
      var step = clamp(state.quiz.step, 0, total - 1);
      var q = DATA.quiz[step];
      var pct = Math.round(step / total * 100);
      var fillEl = el('div', { class: 'quiz-progress-fill' });
      fillEl.style.width = pct + '%';
      card.appendChild(el('div', { class: 'quiz-progress' }, [
        el('span', { class: 'quiz-step', text: pad2(step + 1) + ' / ' + pad2(total) }),
        el('div', { class: 'quiz-progress-track', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(total), 'aria-valuenow': String(step + 1), 'aria-label': '答题进度' }, [fillEl])
      ]));
      card.appendChild(el('p', { class: 'quiz-q-num', text: 'Question ' + pad2(step + 1) }));
      card.appendChild(el('h3', { class: 'quiz-question', id: 'quizQuestion', text: q.q }));
      var opts = el('div', { class: 'quiz-options', role: 'group', 'aria-labelledby': 'quizQuestion' });
      var locked = false;
      q.options.forEach(function (o, i) {
        var b = el('button', { type: 'button', class: 'quiz-option', 'data-type': o.type }, [
          el('span', { class: 'opt-key', text: keys[i] || String(i + 1) }),
          el('span', { text: o.text })
        ]);
        b.addEventListener('click', function () {
          if (locked) return;
          locked = true;
          b.classList.add('is-picked');
          $$('.quiz-option', opts).forEach(function (x) { if (x !== b) x.disabled = true; });
          state.quiz.answers[step] = o.type;
          setTimeout(function () {
            if (step + 1 >= total) {
              state.quiz.step = total - 1;
              state.quiz.done = true;
              state.quiz.resultKey = computeResult();
            } else {
              state.quiz.step = step + 1;
            }
            render();
            if (state.quiz.done) {
              var t = $('.result-title', card);
              if (t) { t.setAttribute('tabindex', '-1'); try { t.focus({ preventScroll: true }); } catch (e) {} }
            }
          }, 320);
        });
        opts.appendChild(b);
      });
      card.appendChild(opts);
      card.appendChild(el('div', { class: 'quiz-foot' }, [
        el('span', { text: '凭第一直觉选择，不必多想' }),
        el('span', { text: '共 ' + total + ' 题' })
      ]));
    }
    function renderResult() {
      var rk = resultKeys();
      var res = DATA.quizResults[state.quiz.resultKey] || DATA.quizResults[rk[0]];
      var wrap = el('div', { class: 'quiz-result' });
      if (res.color) wrap.style.setProperty('--rc', res.color);
      wrap.appendChild(el('p', { class: 'eyebrow result-eyebrow', text: 'Your Lingnan Persona' }));
      wrap.appendChild(el('h3', { class: 'result-title', text: res.title }));
      if (res.subtitle) wrap.appendChild(el('p', { class: 'result-sub', text: res.subtitle }));
      if (res.desc) wrap.appendChild(el('p', { class: 'result-desc', text: res.desc }));
      var matches = [];
      (res.match || []).forEach(function (id) {
        if (byId.spot.has(id)) { var s = byId.spot.get(id); matches.push({ type: 'spot', id: id, name: s.name, img: s.img, label: '景点' }); }
        else if (byId.food.has(id)) { var f = byId.food.get(id); matches.push({ type: 'food', id: id, name: f.name, img: f.img, label: '美食' }); }
      });
      if (matches.length) {
        var gridEl = el('div', { class: 'match-grid' });
        matches.forEach(function (m) {
          var glyph = m.name.charAt(0) || '岭';
          var thumb = el('span', { class: 'match-thumb', 'data-glyph': glyph }, m.img ? [makeImg(m.img, m.name, glyph)] : []);
          if (!m.img) thumb.classList.add('no-img');
          var chip = el('button', { type: 'button', class: 'match-chip' }, [
            thumb, el('span', null, [el('span', { class: 'match-kind', text: m.label }), m.name])
          ]);
          chip.addEventListener('click', function () { jumpTo({ type: m.type, id: m.id }); });
          gridEl.appendChild(chip);
        });
        wrap.appendChild(el('div', { class: 'result-matches' }, [el('h4', { text: '与你相配的岭南风物' }), gridEl]));
      }
      var posterBtn = el('button', { type: 'button', class: 'btn btn-gold', text: '生成分享海报' });
      posterBtn.addEventListener('click', function () {
        var cv = drawResultPoster(res, matches);
        downloadCanvas(cv, '壮美岭南-我的岭南人格-' + (res.title || '结果') + '.png');
      });
      var retryBtn = el('button', { type: 'button', class: 'btn btn-line', text: '重新测试' });
      retryBtn.addEventListener('click', function () {
        state.quiz = { step: 0, answers: [], done: false, resultKey: null };
        render();
        var first = $('.quiz-option', card); if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
      });
      var mapBtn = el('button', { type: 'button', class: 'btn btn-line', text: '去地图看看' });
      mapBtn.addEventListener('click', function () { scrollToId('map'); });
      wrap.appendChild(el('div', { class: 'result-actions' }, [posterBtn, retryBtn, mapBtn]));
      card.appendChild(wrap);
    }
    render();
    quizApi = { reset: function () { state.quiz = { step: 0, answers: [], done: false, resultKey: null }; render(); } };
  }

  /* ------------------------------ 语音导览（SpeechSynthesis） ------------------------------ */
  var speechBtn = null;
  function speechSupported() { return typeof window.SpeechSynthesisUtterance !== 'undefined' && !!window.speechSynthesis; }
  function setGuideLabel(btn, text, speaking) {
    if (!btn) return;
    btn.classList.toggle('is-speaking', !!speaking);
    btn.setAttribute('aria-pressed', speaking ? 'true' : 'false');
    var lbl = btn.querySelector('.btn-label');
    if (lbl) lbl.textContent = text;
  }
  function stopSpeech() {
    if (speechSupported()) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    if (speechBtn) { setGuideLabel(speechBtn, '听导览', false); speechBtn = null; }
  }
  function toggleSpeech(item, btn) {
    if (!speechSupported()) { toast('当前浏览器不支持语音导览，可改为阅读文字介绍', 'error'); return; }
    if (speechBtn === btn) { stopSpeech(); return; }
    stopSpeech();
    try { window.speechSynthesis.cancel(); } catch (e) {}
    var parts = [];
    if (item.name) parts.push(item.name);
    if (item.subtitle) parts.push(item.subtitle);
    if (item.desc) parts.push(item.desc);
    if (item.tips) parts.push('实用建议：' + item.tips);
    var text = parts.join('。');
    if (!text) { toast('这段风物暂时没有可朗读的导览词'); return; }
    var u = new window.SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN'; u.rate = 0.95; u.pitch = 1;
    var cleanup = function () {
      if (speechBtn === btn) { setGuideLabel(btn, '听导览', false); speechBtn = null; }
    };
    u.onend = cleanup;
    u.onerror = cleanup;
    speechBtn = btn;
    setGuideLabel(btn, '停止导览', true);
    try { window.speechSynthesis.speak(u); }
    catch (e) { cleanup(); toast('语音导览启动失败，可改为阅读文字介绍', 'error'); }
  }

  /* ------------------------------ 通用详情抽屉 ------------------------------ */
  var detailCfg = null;
  function openDetail(type, id) {
    var item = itemOf(type, id);
    if (!item) return;
    var body = $('#detailBody'), drawer = $('#detailDrawer'), overlay = $('#detailOverlay');
    if (!body || !drawer || !overlay) return;
    stopSpeech();
    clear(body);
    var name = item.name || '未命名';
    var glyph = name.charAt(0) || '岭';
    var typeLine = TYPE_LABEL[type] || '';
    var provName = '';
    if (type === 'spot') provName = item.province || (provForSpot(item) ? provForSpot(item).name : '');
    else { var pv = byId.provinceById.get(item.provinceId) || byId.provinceByName.get(item.province); provName = pv ? pv.name : (item.province || ''); }

    var media = el('div', { class: 'detail-media', 'data-glyph': glyph });
    var img = makeImg(item.img, name, glyph);
    if (img) media.appendChild(img); else media.classList.add('no-img');
    media.appendChild(el('div', { class: 'detail-top' }, [
      el('div', { class: 'detail-type', text: typeLine + (provName ? ' · ' + provName : '') }),
      el('h2', { class: 'detail-title', id: 'detailTitle', text: name })
    ]));
    body.appendChild(media);

    var content = el('div', { class: 'detail-content' });
    var subtitle = '';
    if (type === 'spot') subtitle = item.subtitle || item.tag;
    else if (type === 'food') subtitle = [item.flavor, item.city].filter(Boolean).join(' · ');
    else if (type === 'culture') subtitle = [item.badge, item.category].filter(Boolean).join(' · ');
    else if (type === 'product') subtitle = [item.badge, item.origin].filter(Boolean).join(' · ');
    if (subtitle) content.appendChild(el('p', { class: 'detail-subtitle', text: subtitle }));

    var chips = [];
    if (type === 'spot') {
      item.tags.forEach(function (t) { chips.push(t); });
      if (item.city) chips.push(provName + ' · ' + item.city); else if (provName) chips.push(provName);
      if (item.rating) chips.push('评分 ★ ' + item.rating);
      if (item.days) chips.push('建议 ' + item.days + ' 天');
    } else if (type === 'food') {
      item.tags.forEach(function (t) { chips.push(t); });
      if (item.price) chips.push('人均 ' + item.price);
      if (provName) chips.push(provName + (item.city ? ' · ' + item.city : ''));
    } else if (type === 'culture') {
      if (item.category) chips.push('类别 · ' + item.category);
      if (item.badge) chips.push(item.badge);
      if (provName) chips.push(provName);
    } else if (type === 'product') {
      if (item.badge) chips.push(item.badge);
      if (provName) chips.push(provName);
      chips.push(seasonRangeText(item));
    }
    if (chips.length) {
      var chipBox = el('div', { class: 'detail-chips' });
      chips.forEach(function (c) { chipBox.appendChild(el('span', { class: 'dchip', text: c })); });
      content.appendChild(chipBox);
    }
    if (item.desc) content.appendChild(el('p', { class: 'detail-desc', text: item.desc }));

    var noteLabel = '', noteText = '';
    if (type === 'spot') { noteLabel = '实用建议'; noteText = item.tips; }
    else if (type === 'culture') { noteLabel = '冷知识'; noteText = item.fact; }
    else if (type === 'food') { noteLabel = '推荐搭配'; noteText = item.must ? ('点一份' + name + '，记得配上' + item.must + '。') : ''; }
    else if (type === 'product') { noteLabel = '应季提示'; noteText = seasonTextOf(item) + (item.origin ? '，产自' + item.origin : '') + '。应季而食，风味最好。'; }
    if (noteText) {
      content.appendChild(el('div', { class: 'detail-note' }, [
        el('span', { class: 'note-label', text: noteLabel }),
        el('p', { text: noteText })
      ]));
    }

    var metas = [];
    if (type === 'spot') {
      if (item.best) metas.push(['最佳时节', item.best]);
      if (item.duration) metas.push(['建议时长', item.duration]);
      if (item.days) metas.push(['参考天数', item.days + ' 天']);
      if (item.rating) metas.push(['口碑评分', item.rating + ' / 5']);
      if (!metas.length) { metas.push(['所在地区', provName || '岭南']); if (item.city) metas.push(['城市', item.city]); }
    } else if (type === 'food') {
      if (item.price) metas.push(['人均参考', item.price]);
      if (item.flavor) metas.push(['风味', item.flavor]);
      if (item.city) metas.push(['城市', item.city]);
      if (item.must) metas.push(['推荐搭配', item.must]);
    } else if (type === 'culture') {
      if (item.category) metas.push(['类别', item.category]);
      if (item.badge) metas.push(['时间 / 特征', item.badge]);
      if (provName) metas.push(['流传地区', provName]);
    } else if (type === 'product') {
      if (item.origin) metas.push(['产地', item.origin]);
      metas.push(['最佳尝味期', seasonRangeText(item)]);
      if (item.badge) metas.push(['别称', item.badge]);
      if (provName) metas.push(['所在省区', provName]);
    }
    if (metas.length) {
      var mg = el('div', { class: 'detail-meta-grid' });
      metas.slice(0, 4).forEach(function (m) {
        mg.appendChild(el('div', { class: 'dm' }, [el('span', { text: m[0] }), el('strong', { text: str(m[1]) })]));
      });
      content.appendChild(mg);
    }

    var actions = el('div', { class: 'detail-actions' });
    if (type === 'spot') {
      var guideBtn = el('button', { type: 'button', class: 'btn btn-line', 'aria-pressed': 'false' });
      guideBtn.appendChild(speakerSvg());
      guideBtn.appendChild(el('span', { class: 'btn-label', text: '听导览' }));
      guideBtn.addEventListener('click', function () { toggleSpeech(item, guideBtn); });
      actions.appendChild(guideBtn);
    }
    var favBtn = el('button', { type: 'button', class: 'btn btn-line detail-fav', 'data-fav-key': keyOf(type, id), 'data-name': name, 'aria-pressed': isFav(type, id) ? 'true' : 'false' });
    favBtn.appendChild(heartSvg());
    favBtn.appendChild(el('span', { class: 'btn-label', text: isFav(type, id) ? '已收藏' : '收藏' }));
    if (isFav(type, id)) favBtn.classList.add('is-on');
    favBtn.addEventListener('click', function () { toggleFav(type, id); });
    actions.appendChild(favBtn);
    var planBtn = el('button', { type: 'button', class: 'btn btn-gold' });
    function syncPlanBtn() {
      var on = isInPlan(type, id);
      planBtn.textContent = on ? '已加入行程' : '加入行程';
      planBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    planBtn.addEventListener('click', function () {
      if (addPlan(type, id)) syncPlanBtn();
      else { toast('已在行程中'); syncPlanBtn(); }
    });
    syncPlanBtn();
    actions.appendChild(planBtn);
    content.appendChild(actions);
    body.appendChild(content);
    body.scrollTop = 0;

    fadeOverlayIn(overlay);
    slideIn(drawer);
    detailCfg = { root: drawer, initialFocus: $('#detailClose'), close: closeDetail };
    pushLayer(detailCfg);
  }
  function closeDetail() {
    if (!detailCfg) return;
    stopSpeech();
    var drawer = $('#detailDrawer'), overlay = $('#detailOverlay');
    slideOut(drawer, 580); fadeOverlayOut(overlay);
    var cfg = detailCfg; detailCfg = null;
    popLayer(cfg);
  }
  function initDetail() {
    var closeBtn = $('#detailClose'), overlay = $('#detailOverlay');
    if (closeBtn) closeBtn.addEventListener('click', closeDetail);
    if (overlay) overlay.addEventListener('click', closeDetail);
  }

  /* ------------------------------ 行程（localStorage ln_plan_v1） ------------------------------ */
  var planCfg = null, clearArmed = false, clearTimer = null;
  function savePlan() { lsSet('ln_plan_v1', state.plan); }
  function addPlan(type, id) {
    var k = keyOf(type, id);
    var item = itemOf(type, id);
    if (!item) return false;
    if (state.plan.indexOf(k) > -1) return false;
    state.plan.push(k); savePlan(); updatePlanUI(); toast('已加入行程：' + (item.name || ''));
    return true;
  }
  function removePlan(k) { state.plan = state.plan.filter(function (x) { return x !== k; }); savePlan(); updatePlanUI(); }
  function planTypeLabel(type) {
    if (type === 'spot') return '景点 · 想去看看';
    if (type === 'food') return '美食 · 想去尝尝';
    if (type === 'culture') return '民俗 · 想去体验';
    if (type === 'product') return '物产 · 应季尝鲜';
    return TYPE_LABEL[type] || '';
  }
  function resolvePlanItem(key) {
    var idx = key.indexOf(':');
    if (idx < 1) return null;
    var type = key.slice(0, idx), id = key.slice(idx + 1);
    var item = itemOf(type, id);
    if (!item) return null;
    return { key: key, type: type, id: id, item: item, name: item.name || '未命名', img: item.img || '', label: TYPE_LABEL[type] || '' };
  }
  function updatePlanUI() {
    var n = state.plan.length;
    ['#planCount', '#planCountMobile', '#planDrawerCount'].forEach(function (sel) { var e = $(sel); if (e) e.textContent = String(n); });
    var pc = $('#planCount');
    if (pc) { pc.classList.remove('is-bump'); void pc.offsetWidth; pc.classList.add('is-bump'); }
    renderPlanList();
    if (mapApi && typeof mapApi.refreshRouteCard === 'function') mapApi.refreshRouteCard();
  }
  function renderPlanList() {
    var list = $('#planList'), empty = $('#planEmpty'), posterBtn = $('#planPosterBtn'), guideBtn = $('#planGuideBtn'), clearBtn = $('#planClearBtn'), countEl = $('#planDrawerCount');
    if (!list) return;
    var items = state.plan.map(resolvePlanItem).filter(Boolean);
    clear(list);
    if (countEl) countEl.textContent = String(state.plan.length);
    if (!items.length) {
      list.hidden = true;
      if (empty) empty.hidden = false;
      if (posterBtn) posterBtn.disabled = true;
      if (guideBtn) guideBtn.disabled = true;
      if (clearBtn) { clearBtn.disabled = true; clearBtn.textContent = '清空'; clearArmed = false; }
      return;
    }
    list.hidden = false;
    if (empty) empty.hidden = true;
    if (posterBtn) posterBtn.disabled = false;
    if (guideBtn) guideBtn.disabled = false;
    if (clearBtn) clearBtn.disabled = false;
    items.forEach(function (it, i) {
      var glyph = it.name.charAt(0) || '行';
      var thumb = el('span', { class: 'plan-thumb', 'data-glyph': glyph }, it.img ? [makeImg(it.img, it.name, glyph)] : []);
      if (!it.img) thumb.classList.add('no-img');
      var nameBtn = el('button', { type: 'button', class: 'plan-name', text: it.name });
      nameBtn.addEventListener('click', function () { closePlan(); setTimeout(function () { openDetail(it.type, it.id); }, 280); });
      var rm = el('button', { type: 'button', class: 'plan-remove', 'aria-label': '从行程中移除 ' + it.name });
      var sv = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
      sv.appendChild(svgEl('path', { d: 'M6 6l12 12M18 6L6 18' }));
      rm.appendChild(sv);
      rm.addEventListener('click', function () { removePlan(it.key); toast('已从行程移除'); });
      list.appendChild(el('li', { class: 'plan-item' }, [
        el('span', { class: 'plan-no', text: pad2(i + 1) }),
        thumb,
        el('div', { class: 'plan-info' }, [nameBtn, el('span', { class: 'plan-type', text: planTypeLabel(it.type) })]),
        rm
      ]));
    });
  }
  function openPlan() {
    var drawer = $('#planDrawer'), overlay = $('#planOverlay');
    if (!drawer || planCfg) return;
    renderPlanList();
    fadeOverlayIn(overlay); slideIn(drawer);
    planCfg = { root: drawer, initialFocus: $('#planClose'), close: closePlan };
    pushLayer(planCfg);
  }
  function closePlan() {
    if (!planCfg) return;
    var drawer = $('#planDrawer'), overlay = $('#planOverlay');
    slideOut(drawer, 580); fadeOverlayOut(overlay);
    var cfg = planCfg; planCfg = null; popLayer(cfg);
  }
  function initPlan() {
    var btn = $('#planBtn'), closeBtn = $('#planClose'), overlay = $('#planOverlay');
    if (btn) btn.addEventListener('click', openPlan);
    if (closeBtn) closeBtn.addEventListener('click', closePlan);
    if (overlay) overlay.addEventListener('click', closePlan);
    var emptyGo = $('#planEmptyGo');
    if (emptyGo) emptyGo.addEventListener('click', function () { closePlan(); });
    var posterBtn = $('#planPosterBtn');
    if (posterBtn) posterBtn.addEventListener('click', function () {
      var items = state.plan.map(resolvePlanItem).filter(Boolean);
      if (!items.length) { toast('行程为空，先收藏几个目的地吧', 'error'); return; }
      downloadCanvas(drawPlanPoster(items), '壮美岭南-我的行程.png');
    });
    var guideBtn = $('#planGuideBtn');
    if (guideBtn) guideBtn.addEventListener('click', function () {
      if (!state.plan.length) { toast('行程为空，先收藏几个目的地吧', 'error'); return; }
      exportTravelGuide({});
    });
    var clearBtn = $('#planClearBtn');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      if (!state.plan.length) { toast('行程本来就是空的'); return; }
      if (!clearArmed) {
        clearArmed = true; clearBtn.textContent = '再点一次确认清空';
        clearTimeout(clearTimer);
        clearTimer = setTimeout(function () { clearArmed = false; clearBtn.textContent = '清空'; }, 2800);
        return;
      }
      clearArmed = false; clearTimeout(clearTimer); clearBtn.textContent = '清空';
      state.plan = []; savePlan(); updatePlanUI(); toast('行程已清空');
    });
    updatePlanUI();
  }


  /* ------------------------------ 一键导出旅游攻略（HTML，可打印 / 另存为 PDF） ------------------------------ */
  var GUIDE_BASE = 'https://lingnan-atlas.pages.dev/';
  function guideEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function guideAbs(p) {
    if (!p) return '';
    if (/^https?:\/\//i.test(p)) return p;
    return GUIDE_BASE + String(p).replace(/^\/+/, '');
  }
  function collectGuideData(opts) {
    opts = opts || {};
    var srcs = Array.isArray(opts.sources) ? opts.sources : [];
    var spots = [], route = null, foods = [], culture = [], products = [];
    srcs.forEach(function (s) {
      if (!s) return;
      if (s.type === 'route') { var r = DATA.routes.filter(function (x) { return x.id === s.id; })[0]; if (r && !route) route = r; }
      if (s.type === 'spot') { var sp = byId.spot.get(s.id); if (sp && spots.indexOf(sp) === -1) spots.push(sp); }
      if (s.type === 'food') { var f = byId.food.get(s.id); if (f && foods.indexOf(f) === -1) foods.push(f); }
      if (s.type === 'culture') { var c = byId.culture.get(s.id); if (c && culture.indexOf(c) === -1) culture.push(c); }
      if (s.type === 'product') { var pr = byId.product.get(s.id); if (pr && products.indexOf(pr) === -1) products.push(pr); }
    });
    if (route) {
      (route.stops || []).forEach(function (id) {
        var sp = byId.spot.get(id);
        if (sp && spots.indexOf(sp) === -1) spots.push(sp);
      });
    }
    if (!srcs.length) {
      state.plan.map(resolvePlanItem).filter(Boolean).forEach(function (it) {
        if (it.type === 'spot') { if (spots.indexOf(it.item) === -1) spots.push(it.item); }
        else if (it.type === 'food') { if (foods.indexOf(it.item) === -1) foods.push(it.item); }
        else if (it.type === 'culture') { if (culture.indexOf(it.item) === -1) culture.push(it.item); }
        else if (it.type === 'product') { if (products.indexOf(it.item) === -1) products.push(it.item); }
      });
    }
    if (!spots.length && !route) return null;
    var provs = {}, cities = {};
    spots.forEach(function (sp) { if (sp.province) provs[sp.province] = 1; if (sp.city) cities[sp.city] = 1; });
    function pick(list, existing, max) {
      var out = existing.slice();
      list.forEach(function (x) {
        if (out.length >= max) return;
        if ((provs[x.province] || cities[x.city]) && out.indexOf(x) === -1) out.push(x);
      });
      list.forEach(function (x) { if (out.length < Math.min(3, max) && out.indexOf(x) === -1) out.push(x); });
      return out.slice(0, max);
    }
    foods = pick(DATA.foods, foods, 5);
    culture = pick(DATA.culture, culture, 4);
    products = pick(DATA.products, products, 4);
    var days = [], totalDays = 0, i;
    if (route) {
      totalDays = Math.max(1, parseInt(route.days, 10) || spots.length || 1);
      var n = spots.length || 1;
      for (i = 0; i < spots.length; i++) {
        var st = Math.floor(i * totalDays / n) + 1;
        var en = Math.floor((i + 1) * totalDays / n);
        if (en < st) en = st;
        days.push({ start: st, end: en, spot: spots[i] });
      }
    } else {
      spots.forEach(function (sp) {
        var d = Math.max(1, parseInt(sp.days, 10) || 1);
        days.push({ start: totalDays + 1, end: totalDays + d, spot: sp });
        totalDays += d;
      });
    }
    var provNames = [];
    spots.forEach(function (sp) { if (sp.province && provNames.indexOf(sp.province) === -1) provNames.push(sp.province); });
    return { spots: spots, route: route, days: days, totalDays: totalDays, foods: foods, culture: culture, products: products, provinces: provNames, date: new Date() };
  }
  function buildGuideHtml(g) {
    var d = g.date;
    var dateStr = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    var title = g.route ? (g.route.name + ' · 壮美岭南旅行攻略') : '壮美岭南 · 我的岭南旅行攻略';
    var sub = g.route ? (g.route.desc || '') : '按你收藏的目的地，一天一处，慢慢走。';
    var css = [
      '*{box-sizing:border-box}',
      'html{-webkit-print-color-adjust:exact;print-color-adjust:exact}',
      'body{margin:0;background:#ece7dc;color:#1e2a24;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;line-height:1.85;font-size:15px}',
      '.sheet{max-width:880px;margin:26px auto;background:#fffdf8;box-shadow:0 20px 56px rgba(20,30,25,.14)}',
      '.print-btn{position:fixed;right:22px;top:22px;z-index:9;padding:11px 20px;border:1px solid #b89352;border-radius:999px;background:#0d1f19;color:#f0d49a;font-size:14px;letter-spacing:.08em;cursor:pointer}',
      '.cover{background:linear-gradient(145deg,#0b1a15,#132a21);color:#f6f1e6;padding:52px 56px 44px;border-bottom:4px solid #c8a35e}',
      '.cover-top{display:flex;align-items:center;gap:16px;margin-bottom:34px}',
      '.seal{width:56px;height:56px;border:2px solid #e4c07a;display:flex;align-items:center;justify-content:center;color:#e4c07a;font-family:"Songti SC","STSong",serif;font-size:28px;font-weight:700;border-radius:4px}',
      '.brand{font-family:"Songti SC","STSong",serif;font-size:22px;letter-spacing:.18em;color:#f6f1e6}',
      '.brand-en{font-size:11px;letter-spacing:.28em;color:#8fa296;margin-top:2px}',
      '.cover h1{font-family:"Songti SC","STSong","Noto Serif CJK SC",serif;font-size:46px;line-height:1.25;letter-spacing:.06em;color:#f0d49a;margin:0 0 14px;font-weight:700}',
      '.cover .sub{font-size:15px;color:rgba(246,241,230,.82);margin:0 0 28px;max-width:640px}',
      '.chips{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 30px}',
      '.chip{padding:6px 14px;border:1px solid rgba(228,192,122,.45);border-radius:999px;color:#f0d49a;font-size:12.5px;letter-spacing:.04em}',
      '.cover-meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;padding-top:20px;border-top:1px solid rgba(255,255,255,.12);font-size:12px;color:#9fb0a3;letter-spacing:.06em}',
      '.body{padding:42px 56px 50px}',
      '.sec{margin:0 0 36px}',
      '.sec-kicker{font-size:11px;letter-spacing:.26em;color:#a17f43;margin:0 0 5px}',
      '.sec h2{font-family:"Songti SC","STSong",serif;font-size:26px;letter-spacing:.08em;margin:0 0 6px;color:#17251f;font-weight:700}',
      '.sec-rule{height:1px;background:linear-gradient(90deg,#c8a35e,transparent);margin-bottom:18px}',
      '.overview{color:#44564b;font-size:14px;margin:0 0 14px}',
      '.day{display:flex;gap:18px;padding:16px 0;border-top:1px dashed #d8cfba}',
      '.day:last-child{border-bottom:1px dashed #d8cfba}',
      '.day-no{flex:none;width:86px;font-family:"Songti SC","STSong",serif;color:#9a7538;font-size:18px;font-weight:700;letter-spacing:.02em;padding-top:2px}',
      '.day-main{flex:1;min-width:0}',
      '.day-name{font-family:"Songti SC","STSong",serif;font-size:20px;color:#17251f;font-weight:700;letter-spacing:.04em}',
      '.day-sub{font-size:12.5px;color:#8a743f;margin:2px 0 4px;letter-spacing:.04em}',
      '.day-desc{font-size:13.5px;color:#44564b;margin:0}',
      '.spot{display:flex;gap:22px;padding:22px 0;border-top:1px solid #e6dfce}',
      '.spot:first-of-type{border-top:none}',
      '.spot-img{flex:none;width:240px;height:158px;border-radius:10px;overflow:hidden;background:#e7e0d0}',
      '.spot-img img{width:100%;height:100%;object-fit:cover;display:block}',
      '.spot-main{flex:1;min-width:0}',
      '.spot-tag{display:inline-block;padding:2px 9px;border:1px solid #d2bf98;border-radius:999px;font-size:11px;color:#8a6a2f;margin-right:6px}',
      '.spot h3{font-family:"Songti SC","STSong",serif;font-size:22px;margin:6px 0 2px;color:#17251f;letter-spacing:.04em}',
      '.spot .sub{font-size:13px;color:#8a743f;margin:0 0 7px}',
      '.spot p{margin:0 0 7px;font-size:13.5px;color:#44564b}',
      '.tip{margin:7px 0 0;padding:8px 11px;border-left:3px solid #c8a35e;background:#f7f1e4;font-size:12.5px;color:#5a4b34}',
      '.mini-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
      '.mini{display:flex;gap:10px;border:1px solid #e6dfce;border-radius:8px;padding:10px;background:#fdfaf3}',
      '.mini img{flex:none;width:74px;height:58px;object-fit:cover;border-radius:5px;background:#e7e0d0}',
      '.mini b{display:block;font-family:"Songti SC","STSong",serif;font-size:15px;color:#17251f}',
      '.mini small{display:block;font-size:11px;color:#8a6a2f}',
      '.mini span{display:block;font-size:11.5px;color:#55665a;line-height:1.55;margin-top:2px}',
      '.tips-box{padding:16px 18px;border:1px solid #e0d5bd;border-radius:8px;background:#fbf7ec;font-size:13px;color:#4d5a50}',
      '.tips-box li{margin:4px 0}',
      '.footer{padding:22px 56px;border-top:1px solid #e6dfce;color:#8a8a7c;font-size:11.5px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.footer a{color:#8a6a2f;text-decoration:none}',
      '@media(max-width:680px){.cover{padding:34px 24px 30px}.cover h1{font-size:32px}.body{padding:28px 22px 34px}.spot{flex-direction:column}.spot-img{width:100%;height:190px}.mini-grid{grid-template-columns:1fr}.footer{padding:18px 22px}.print-btn{display:none}}',
      '@media print{body{background:#fff}.sheet{max-width:none;margin:0;box-shadow:none}.print-btn{display:none}.spot,.day,.mini{break-inside:avoid}.body{padding:26px 30px 22px}.cover{padding:34px 30px 28px}}'
    ].join('\n');

    var h = [];
    h.push('<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + guideEsc(title) + '</title><style>' + css + '</style></head><body>');
    h.push('<button class="print-btn" type="button" onclick="window.print()">打印 / 另存为 PDF</button>');
    h.push('<div class="sheet">');
    h.push('<header class="cover">');
    h.push('<div class="cover-top"><div class="seal">岭</div><div><div class="brand">壮美岭南</div><div class="brand-en">LINGNAN ATLAS · TRAVEL GUIDE</div></div></div>');
    h.push('<h1>' + guideEsc(title) + '</h1>');
    if (sub) h.push('<p class="sub">' + guideEsc(sub) + '</p>');
    h.push('<div class="chips"><span class="chip">' + g.totalDays + ' 天行程</span><span class="chip">' + g.spots.length + ' 处目的地</span><span class="chip">' + guideEsc(g.provinces.join(' · ')) + '</span><span class="chip">' + g.foods.length + ' 味推荐</span></div>');
    h.push('<div class="cover-meta"><span>生成于 ' + dateStr + ' · 仅供出行参考，开放时间 / 票价以景区当日公告为准</span><a href="' + GUIDE_BASE + '" style="color:#f0d49a;text-decoration:none">lingnan-atlas.pages.dev</a></div>');
    h.push('</header><div class="body">');

    // 1) 行程速览
    h.push('<section class="sec"><p class="sec-kicker">ITINERARY</p><h2>行程速览</h2><div class="sec-rule"></div>');
    if (g.route) h.push('<p class="overview">主题路线「' + guideEsc(g.route.name) + '」，全程约 ' + g.totalDays + ' 天、' + g.spots.length + ' 站' + (g.route.est ? '，参考预算 ' + guideEsc(g.route.est) : '') + '。</p>');
    else h.push('<p class="overview">按你收藏的目的地串联，共 ' + g.totalDays + ' 天、' + g.spots.length + ' 处，节奏不赶、一天一处。</p>');
    g.days.forEach(function (row) {
      var sp = row.spot;
      var dayLabel = row.start === row.end ? ('Day ' + row.start) : ('Day ' + row.start + '–' + row.end);
      h.push('<div class="day"><div class="day-no">' + dayLabel + '</div><div class="day-main"><div class="day-name">' + guideEsc(sp.name) + '</div><div class="day-sub">' + guideEsc([sp.province, sp.city, (sp.tags || []).join(' / ')].filter(Boolean).join(' · ')) + (sp.best ? ' ｜ 最佳 ' + guideEsc(sp.best) : '') + '</div><p class="day-desc">' + guideEsc(sp.subtitle || '') + '</p></div></div>');
    });
    h.push('</section>');

    // 2) 目的地详情
    h.push('<section class="sec"><p class="sec-kicker">DESTINATIONS</p><h2>目的地详情</h2><div class="sec-rule"></div>');
    g.spots.forEach(function (sp) {
      h.push('<article class="spot">');
      if (sp.img) h.push('<div class="spot-img"><img src="' + guideEsc(guideAbs(sp.img)) + '" alt="' + guideEsc(sp.name) + '"></div>');
      h.push('<div class="spot-main">');
      h.push('<div>' + (sp.tags || []).map(function (t) { return '<span class="spot-tag">' + guideEsc(t) + '</span>'; }).join('') + '</div>');
      h.push('<h3>' + guideEsc(sp.name) + '</h3>');
      if (sp.subtitle) h.push('<p class="sub">' + guideEsc(sp.subtitle) + '</p>');
      if (sp.desc) h.push('<p>' + guideEsc(sp.desc) + '</p>');
      h.push('<p style="font-size:12.5px;color:#6b7a6f">建议时长：' + guideEsc(sp.duration || '半日') + (sp.best ? '　最佳时节：' + guideEsc(sp.best) : '') + (sp.rating ? '　口碑：' + guideEsc(sp.rating) + ' / 5' : '') + '</p>');
      if (sp.tips) h.push('<div class="tip">实用建议：' + guideEsc(sp.tips) + '</div>');
      h.push('</div></article>');
    });
    h.push('</section>');

    // 3) 美食
    if (g.foods.length) {
      h.push('<section class="sec"><p class="sec-kicker">TASTE</p><h2>沿途美食</h2><div class="sec-rule"></div><div class="mini-grid">');
      g.foods.forEach(function (f) {
        h.push('<div class="mini">' + (f.img ? '<img src="' + guideEsc(guideAbs(f.img)) + '" alt="' + guideEsc(f.name) + '">' : '') + '<div><b>' + guideEsc(f.name) + '</b><small>' + guideEsc([f.city || f.province, f.flavor, f.price].filter(Boolean).join(' · ')) + '</small><span>' + guideEsc(f.desc || '') + '</span></div></div>');
      });
      h.push('</div></section>');
    }
    // 4) 民俗与物产
    if (g.culture.length || g.products.length) {
      h.push('<section class="sec"><p class="sec-kicker">CULTURE & TREASURES</p><h2>民俗与物产</h2><div class="sec-rule"></div><div class="mini-grid">');
      g.culture.forEach(function (c) {
        h.push('<div class="mini">' + (c.img ? '<img src="' + guideEsc(guideAbs(c.img)) + '" alt="' + guideEsc(c.name) + '">' : '') + '<div><b>' + guideEsc(c.name) + '</b><small>' + guideEsc([c.category, c.province, c.badge].filter(Boolean).join(' · ')) + '</small><span>' + guideEsc(c.desc || '') + '</span></div></div>');
      });
      g.products.forEach(function (p) {
        h.push('<div class="mini">' + (p.img ? '<img src="' + guideEsc(guideAbs(p.img)) + '" alt="' + guideEsc(p.name) + '">' : '') + '<div><b>' + guideEsc(p.name) + '</b><small>' + guideEsc([p.origin || p.province, p.badge, '应季 ' + (p.season || []).join('、') + ' 月'].filter(Boolean).join(' · ')) + '</small><span>' + guideEsc(p.desc || '') + '</span></div></div>');
      });
      h.push('</div></section>');
    }

    // 5) 出发前贴士
    h.push('<section class="sec"><p class="sec-kicker">BEFORE YOU GO</p><h2>出发前贴士</h2><div class="sec-rule"></div><div class="tips-box"><ul>');
    h.push('<li>路线与站点仅为编辑推荐，请按体力、天气与班次灵活调整；节假日提前预约门票与住宿。</li>');
    h.push('<li>高铁 / 动车与自驾都方便，具体车次、路况以 12306 与地图导航实时信息为准。</li>');
    h.push('<li>美食推荐按目的地所在省市匹配，价格与营业时间以门店当日为准。</li>');
    h.push('<li>可在 <a href="' + GUIDE_BASE + '">lingnan-atlas.pages.dev</a> 打开交互地图查看光点、路线与实时搜索。</li>');
    h.push('</ul></div></section>');
    h.push('</div><footer class="footer"><span>壮美岭南 · 南方风物图鉴 · 由本站「AI 小导游」与行程清单一键生成</span><span><a href="' + GUIDE_BASE + '">lingnan-atlas.pages.dev</a></span></footer>');
    h.push('</div></body></html>');
    return h.join('');
  }
  function exportTravelGuide(opts) {
    var g = collectGuideData(opts || {});
    if (!g) {
      toast('还没有可导出的景点：先收藏几个目的地，或问小导游「3 天怎么玩广西」', 'error');
      return;
    }
    try {
      var html = buildGuideHtml(g);
      var d = new Date();
      var fn = '壮美岭南_旅行攻略_' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.html';
      var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = fn;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
      toast('旅游攻略已导出：' + fn);
    } catch (e) {
      toast('导出攻略失败，请重试', 'error');
    }
  }
  function attachChatExport(bubble, reply) {
    if (!bubble || !reply || !reply.sources || !reply.sources.length) return;
    var can = reply.sources.some(function (s) { return s && (s.type === 'spot' || s.type === 'route'); });
    if (!can) return;
    var box = el('div', { class: 'msg-actions' });
    var btn = el('button', { type: 'button', class: 'chat-export-btn', text: '一键导出这份攻略' });
    btn.addEventListener('click', function () { exportTravelGuide({ sources: reply.sources }); });
    box.appendChild(btn);
    bubble.appendChild(box);
  }

  /* ------------------------------ 跳转（搜索 / 测试结果 / 小导游共用） ------------------------------ */
  function resetChipUI() {
    $$('#spotFilters .chip').forEach(function (c) {
      var on = c.getAttribute('data-tag') === 'all';
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function jumpTo(target) {
    if (!target) return;
    var type = target.type, id = target.id;
    if (type === 'spot') {
      var s = byId.spot.get(id);
      if (!s) return;
      if (mapApi) {
        state.mapTag = 'all';
        resetChipUI();
        mapApi.setRoute(null);
        var ad = spotAdcode(s);
        if (ad && mapApi.hasProvince(ad)) mapApi.selectProvince(ad, false);
      }
      scrollToId('map');
      openDetail('spot', id);
    } else if (type === 'province') {
      if (mapApi && mapApi.hasProvince(id)) { mapApi.setRoute(null); mapApi.selectProvince(id, true); }
      scrollToId('map');
    } else if (type === 'route') {
      if (mapApi && DATA.routes.some(function (r) { return r.id === id; })) mapApi.setRoute(id);
      scrollToId('map');
    } else if (type === 'food') {
      if (foodApi) foodApi.setActive(id);
      scrollToId('food');
      openDetail('food', id);
    } else if (type === 'culture') {
      scrollToId('culture');
      openDetail('culture', id);
    } else if (type === 'product') {
      var p = byId.product.get(id);
      if (p && productsApi && p.season && p.season.length) productsApi.setMonth(p.season[0]);
      scrollToId('products');
      openDetail('product', id);
    }
  }

  /* ------------------------------ 搜索 Command Palette ------------------------------ */
  var INDEX = [];
  var PAL_CATS = [{ key: 'all', label: '全部' }, { key: 'spot', label: '景点' }, { key: 'food', label: '美食' }, { key: 'culture', label: '民俗' }, { key: 'product', label: '物产' }, { key: 'province', label: '省区' }];
  var HOT_QUERIES = ['漓江', '螺蛳粉', '三月三', '涠洲岛', '梯田', '德天瀑布'];
  var paletteCfg = null, palInput = null, palResults = null, palEmpty = null, palStatus = null, palChips = null;

  function buildIndex() {
    INDEX = [];
    DATA.spots.forEach(function (s) {
      INDEX.push({ type: 'spot', id: s.id, label: '景点', title: s.name, sub: [s.subtitle, s.province, s.city].filter(Boolean).join(' · '), img: s.img, glyph: (s.name || '景').charAt(0), tags: s.tags, hay: [s.name, s.subtitle, s.desc, s.tag, s.province, s.city, s.tags.join(' ')].join(' ').toLowerCase() });
    });
    DATA.foods.forEach(function (f) {
      INDEX.push({ type: 'food', id: f.id, label: '美食', title: f.name, sub: [f.flavor, f.city, f.province].filter(Boolean).join(' · '), img: f.img, glyph: (f.name || '味').charAt(0), tags: f.tags, hay: [f.name, f.flavor, f.desc, f.city, f.province, f.must, f.tags.join(' ')].join(' ').toLowerCase() });
    });
    DATA.culture.forEach(function (c) {
      INDEX.push({ type: 'culture', id: c.id, label: '民俗', title: c.name, sub: [c.category, c.badge, c.province].filter(Boolean).join(' · '), img: c.img, glyph: (c.name || '俗').charAt(0), tags: [], hay: [c.name, c.category, c.badge, c.desc, c.fact, c.province].join(' ').toLowerCase() });
    });
    DATA.products.forEach(function (p) {
      INDEX.push({ type: 'product', id: p.id, label: '物产', title: p.name, sub: [p.badge, p.origin, p.province].filter(Boolean).join(' · '), img: p.img, glyph: (p.name || '物').charAt(0), tags: [], hay: [p.name, p.badge, p.origin, p.desc, p.province].join(' ').toLowerCase() });
    });
    DATA.provinces.forEach(function (p) {
      if (!p.adcode) return;
      INDEX.push({ type: 'province', id: p.adcode, label: '省区', title: p.name, sub: [p.tagline, p.focus ? '重点省区' : '周边省区'].filter(Boolean).join(' · '), img: p.cover, glyph: (p.short || p.name || '省').charAt(0), tags: [], hay: [p.name, p.short, p.tagline, p.desc].join(' ').toLowerCase() });
    });
  }
  function getRecents() {
    var r = lsGet('ln_search_v1', []);
    return Array.isArray(r) ? r.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 6) : [];
  }
  function saveRecent(q) {
    q = str(q).trim(); if (!q) return;
    var r = getRecents().filter(function (x) { return x !== q; });
    r.unshift(q);
    lsSet('ln_search_v1', r.slice(0, 6));
  }
  function paletteItem(it, idx) {
    var btn = el('button', { type: 'button', class: 'palette-item', role: 'option', id: 'pal-opt-' + idx, 'data-idx': idx, 'aria-selected': 'false' });
    var thumb = el('span', { class: 'p-thumb', 'data-glyph': it.glyph || '岭' }, it.img ? [makeImg(it.img, it.title, it.glyph)] : []);
    if (!it.img) thumb.classList.add('no-img');
    btn.appendChild(thumb);
    btn.appendChild(el('span', { class: 'p-type', text: it.label }));
    btn.appendChild(el('span', { class: 'p-main' }, [
      el('span', { class: 'p-title', text: it.title }),
      el('span', { class: 'p-sub', text: it.sub || '' })
    ]));
    btn.appendChild(el('span', { class: 'p-arrow', 'aria-hidden': 'true', text: '→' }));
    return btn;
  }
  function paletteSyncSelection() {
    if (!palResults) return;
    var p = state.palette;
    $$('.palette-item', palResults).forEach(function (b) {
      var on = Number(b.getAttribute('data-idx')) === p.sel;
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) { try { b.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    });
    if (palInput) {
      if (p.items.length && p.sel > -1) palInput.setAttribute('aria-activedescendant', 'pal-opt-' + p.sel);
      else palInput.removeAttribute('aria-activedescendant');
    }
  }
  function paletteRender(resetSel) {
    if (!palResults) return;
    var p = state.palette;
    clear(palResults);
    var items = [];
    if (!p.query) {
      function addGroup(label, list, tag) {
        if (!list.length) return;
        var g = el('div', { class: 'palette-group', role: 'group', 'aria-label': label });
        g.appendChild(el('p', { class: 'palette-group-label', text: label }));
        list.forEach(function (q) {
          var it = { type: 'query', title: q, label: tag, sub: '按回车搜索「' + q + '」', img: '', glyph: '搜', key: 'query:' + q };
          items.push(it);
          g.appendChild(paletteItem(it, items.length - 1));
        });
        palResults.appendChild(g);
      }
      addGroup('热门搜索', HOT_QUERIES, '热门');
      addGroup('最近搜索', getRecents(), '最近');
    } else {
      var q = p.query.toLowerCase();
      var scored = [];
      INDEX.forEach(function (it) {
        if (p.cat !== 'all' && it.type !== p.cat) return;
        if (it.hay.indexOf(q) === -1) return;
        var title = it.title.toLowerCase();
        var score = title === q ? 0 : (title.indexOf(q) === 0 ? 1 : (title.indexOf(q) > -1 ? 2 : ((it.tags || []).join(' ').toLowerCase().indexOf(q) > -1 ? 3 : 4)));
        scored.push({ it: it, score: score });
      });
      scored.sort(function (a, b) { return a.score - b.score; });
      scored.slice(0, 24).forEach(function (o) { items.push(o.it); });
      if (items.length) {
        var g2 = el('div', { class: 'palette-group', role: 'group', 'aria-label': '搜索结果' });
        g2.appendChild(el('p', { class: 'palette-group-label', text: '找到 ' + items.length + ' 个结果' }));
        items.forEach(function (it, i) { g2.appendChild(paletteItem(it, i)); });
        palResults.appendChild(g2);
      }
    }
    p.items = items;
    if (resetSel !== false) p.sel = 0;
    p.sel = clamp(p.sel, 0, Math.max(0, items.length - 1));
    if (items.length) {
      if (palEmpty) palEmpty.hidden = true;
      palResults.hidden = false;
    } else if (p.query) {
      if (palEmpty) palEmpty.hidden = false;
      palResults.hidden = true;
    } else {
      if (palEmpty) palEmpty.hidden = true;
      palResults.hidden = false;
      palResults.appendChild(el('p', { class: 'is-empty-note', style: { border: 'none', margin: '18px 10px' }, text: '暂无可搜索的内容；图鉴数据可能还在路上，稍后再试。' }));
    }
    if (palStatus) palStatus.textContent = p.query ? (items.length + ' 个结果') : (items.length ? '输入关键词，或从热门、最近里挑一个' : '暂无可搜索的内容');
    paletteSyncSelection();
  }
  function paletteActivate(item) {
    if (!item) return;
    if (item.type === 'query') {
      state.palette.query = item.title;
      state.palette.sel = 0;
      if (palInput) { palInput.value = item.title; palInput.focus(); }
      paletteRender(true);
      return;
    }
    saveRecent(state.palette.query || item.title);
    closePalette();
    jumpTo({ type: item.type, id: item.id });
  }
  function renderPaletteChips() {
    if (!palChips) return;
    clear(palChips);
    PAL_CATS.forEach(function (c) {
      var on = state.palette.cat === c.key;
      var b = el('button', { type: 'button', class: 'pchip' + (on ? ' is-active' : ''), 'aria-pressed': on ? 'true' : 'false', text: c.label });
      b.addEventListener('click', function () {
        state.palette.cat = c.key; state.palette.sel = 0;
        $$('.pchip', palChips).forEach(function (x) {
          var sel = x === b;
          x.classList.toggle('is-active', sel);
          x.setAttribute('aria-pressed', sel ? 'true' : 'false');
        });
        paletteRender(true);
        if (palInput) palInput.focus();
      });
      palChips.appendChild(b);
    });
  }
  function paletteMove(delta) {
    var p = state.palette;
    if (!p.items.length) return;
    p.sel = (p.sel + delta + p.items.length) % p.items.length;
    paletteSyncSelection();
  }
  function openPalette() {
    var palette = $('#palette');
    if (!palette || paletteCfg) return;
    palInput = $('#paletteInput'); palResults = $('#paletteResults'); palEmpty = $('#paletteEmpty'); palStatus = $('#paletteStatus'); palChips = $('#paletteChips');
    state.palette.query = ''; state.palette.cat = 'all'; state.palette.sel = 0;
    if (palInput) palInput.value = '';
    renderPaletteChips();
    palette.hidden = false;
    paletteRender(true);
    paletteCfg = { root: $('.palette-panel', palette) || palette, initialFocus: palInput, close: closePalette };
    pushLayer(paletteCfg);
  }
  function closePalette() {
    if (!paletteCfg) return;
    var palette = $('#palette');
    var cfg = paletteCfg; paletteCfg = null;
    if (palette) palette.hidden = true;
    popLayer(cfg);
  }
  function initPalette() {
    buildIndex();
    var palette = $('#palette');
    if (!palette) return;
    var searchBtn = $('#searchBtn'), closeBtn = $('#paletteClose'), backdrop = $('#paletteBackdrop');
    if (searchBtn) searchBtn.addEventListener('click', openPalette);
    if (closeBtn) closeBtn.addEventListener('click', closePalette);
    if (backdrop) backdrop.addEventListener('click', closePalette);
    var input = $('#paletteInput');
    if (input) {
      input.addEventListener('compositionend', function () { state.palette.query = input.value.trim(); state.palette.sel = 0; paletteRender(true); });
      input.addEventListener('input', function () {
        state.palette.query = input.value.trim();
        state.palette.sel = 0;
        paletteRender(true);
      });
      input.addEventListener('keydown', function (e) {
        if (e.isComposing) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); paletteMove(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); paletteMove(-1); }
        else if (e.key === 'Enter') {
          e.preventDefault();
          var p = state.palette;
          if (p.items[p.sel]) paletteActivate(p.items[p.sel]);
        } else if (e.key === 'Home') { e.preventDefault(); state.palette.sel = 0; paletteSyncSelection(); }
        else if (e.key === 'End') { e.preventDefault(); state.palette.sel = Math.max(0, state.palette.items.length - 1); paletteSyncSelection(); }
      });
    }
    var resBox = $('#paletteResults');
    if (resBox) {
      resBox.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.palette-item') : null;
        if (!b) return;
        var idx = Number(b.getAttribute('data-idx'));
        var item = state.palette.items[idx];
        if (item) paletteActivate(item);
      });
      resBox.addEventListener('mousemove', function (e) {
        var b = e.target.closest ? e.target.closest('.palette-item') : null;
        if (!b) return;
        var idx = Number(b.getAttribute('data-idx'));
        if (idx !== state.palette.sel) { state.palette.sel = idx; paletteSyncSelection(); }
      });
    }
    // 全局快捷键：⌘K / Ctrl+K 切换，/ 打开
    document.addEventListener('keydown', function (e) {
      var key = (e.key || '').toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === 'k') {
        e.preventDefault();
        if (paletteCfg) closePalette(); else openPalette();
        return;
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        var tg = e.target, tag = tg && tg.tagName ? tg.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || (tg && tg.isContentEditable)) return;
        if (openLayers.length || state.chat.open) return;
        e.preventDefault();
        openPalette();
      }
    });
  }

  /* ------------------------------ 登录 / 注册（localStorage ln_user_v1） ------------------------------ */
  var authCfg = null;
  function setErr(input, errEl, msg) {
    if (errEl) errEl.textContent = msg || '';
    if (input) {
      if (msg) { input.setAttribute('aria-invalid', 'true'); if (errEl && errEl.id) input.setAttribute('aria-describedby', errEl.id); }
      else input.removeAttribute('aria-invalid');
    }
    return !msg;
  }
  function validUsername(v) { return /^[A-Za-z0-9_]{5,20}$/.test(v); }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
  function validPassword(v) { return typeof v === 'string' && v.length >= 6 && v.length <= 30; }
  function setAuthTab(name) {
    var login = name !== 'register';
    var tabLogin = $('#tabLogin'), tabRegister = $('#tabRegister'), loginForm = $('#loginForm'), regForm = $('#registerForm');
    if (tabLogin) { tabLogin.classList.toggle('is-active', login); tabLogin.setAttribute('aria-selected', login ? 'true' : 'false'); }
    if (tabRegister) { tabRegister.classList.toggle('is-active', !login); tabRegister.setAttribute('aria-selected', !login ? 'true' : 'false'); }
    if (loginForm) loginForm.hidden = !login;
    if (regForm) regForm.hidden = login;
    var f = login ? $('#loginUsername') : $('#regUsername');
    if (f) setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (e) {} }, 80);
  }
  function updateAuthUI() {
    var authBtn = $('#authBtn'), userBox = $('#userBox'), greet = $('#userGreet'), mobileAuthBtn = $('#mobileAuthBtn');
    if (state.user) {
      if (authBtn) authBtn.hidden = true;
      if (userBox) userBox.hidden = false;
      if (greet) { greet.textContent = '你好，' + state.user.username; greet.title = state.user.username; }
      if (mobileAuthBtn) mobileAuthBtn.textContent = '退出登录（' + state.user.username + '）';
    } else {
      if (authBtn) authBtn.hidden = false;
      if (userBox) userBox.hidden = true;
      if (mobileAuthBtn) mobileAuthBtn.textContent = '登录 / 注册';
    }
  }
  function doLogout() {
    state.user = null;
    try { window.localStorage.removeItem('ln_user_v1'); } catch (e) {}
    updateAuthUI();
    toast('已退出登录');
  }
  function openAuth(tab) {
    var modal = $('#authModal');
    if (!modal || authCfg) return;
    modal.hidden = false;
    authCfg = { root: $('.modal-panel', modal) || modal, initialFocus: null, close: closeAuth };
    setAuthTab(tab === 'register' ? 'register' : 'login');
    authCfg.initialFocus = tab === 'register' ? $('#regUsername') : $('#loginUsername');
    pushLayer(authCfg);
  }
  function closeAuth() {
    if (!authCfg) return;
    var modal = $('#authModal');
    var cfg = authCfg; authCfg = null;
    if (modal) modal.hidden = true;
    popLayer(cfg);
  }
  function initAuth() {
    var authBtn = $('#authBtn'), logoutBtn = $('#logoutBtn'), closeBtn = $('#authClose'), modal = $('#authModal');
    if (authBtn) authBtn.addEventListener('click', function () { openAuth('login'); });
    if (logoutBtn) logoutBtn.addEventListener('click', doLogout);
    if (closeBtn) closeBtn.addEventListener('click', closeAuth);
    if (modal) modal.addEventListener('click', function (e) {
      if (e.target && e.target.getAttribute && e.target.getAttribute('data-close') === 'auth') closeAuth();
    });
    var tabLogin = $('#tabLogin'), tabRegister = $('#tabRegister');
    if (tabLogin) tabLogin.addEventListener('click', function () { setAuthTab('login'); });
    if (tabRegister) tabRegister.addEventListener('click', function () { setAuthTab('register'); });
    $$('.pw-toggle').forEach(function (b) {
      b.addEventListener('click', function () {
        var inp = document.getElementById(b.getAttribute('data-pw-toggle'));
        if (!inp) return;
        var show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.textContent = show ? '隐藏' : '显示';
        b.setAttribute('aria-pressed', show ? 'true' : 'false');
        b.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      });
    });
    var loginForm = $('#loginForm');
    if (loginForm) loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = $('#loginUsername'), p = $('#loginPassword');
      var okU = setErr(u, $('#loginUsernameErr'), validUsername(u.value) ? '' : '用户名需为 5–20 位字母、数字或下划线');
      var okP = setErr(p, $('#loginPasswordErr'), validPassword(p.value) ? '' : '密码长度需为 6–30 位');
      if (!okU || !okP) { try { (okU ? p : u).focus(); } catch (er) {} return; }
      var stored = lsGet('ln_user_v1', null);
      var user = (stored && stored.username === u.value) ? { username: str(stored.username), email: str(stored.email) } : { username: u.value, email: (stored && stored.email) || '' };
      state.user = user;
      lsSet('ln_user_v1', user);
      loginForm.reset();
      updateAuthUI(); closeAuth();
      toast('欢迎回来，' + user.username);
    });
    var regForm = $('#registerForm');
    if (regForm) regForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = $('#regUsername'), em = $('#regEmail'), p = $('#regPassword'), c = $('#regConfirm');
      var okU = setErr(u, $('#regUsernameErr'), validUsername(u.value) ? '' : '用户名需为 5–20 位字母、数字或下划线');
      var okE = setErr(em, $('#regEmailErr'), validEmail(em.value) ? '' : '请输入有效的邮箱地址');
      var okP = setErr(p, $('#regPasswordErr'), validPassword(p.value) ? '' : '密码长度需为 6–30 位');
      var okC = setErr(c, $('#regConfirmErr'), (c.value && c.value === p.value) ? '' : '两次输入的密码不一致');
      if (!okU || !okE || !okP || !okC) {
        var firstBad = !okU ? u : (!okE ? em : (!okP ? p : c));
        try { firstBad.focus(); } catch (er) {}
        return;
      }
      var user = { username: u.value, email: em.value };
      state.user = user;
      lsSet('ln_user_v1', user);
      regForm.reset();
      updateAuthUI(); closeAuth();
      toast('注册成功，欢迎 ' + user.username);
    });
    updateAuthUI();
  }

  /* ------------------------------ 致谢弹窗 ------------------------------ */
  var creditsCfg = null;
  function openCredits() {
    var modal = $('#creditsModal'), list = $('#creditsList');
    if (!modal || creditsCfg) return;
    if (list) {
      clear(list);
      if (!DATA.credits.length) {
        list.appendChild(el('li', { class: 'credits-empty', text: '暂无图片来源信息；站内文字与图形均由本站整理绘制。' }));
      }
      DATA.credits.forEach(function (c) {
        var li = el('li');
        li.appendChild(el('span', { class: 'cr-title', text: c.title || c.file || '未命名图片' }));
        li.appendChild(el('span', { class: 'cr-license', text: c.license || '见来源页' }));
        li.appendChild(el('span', { class: 'cr-artist', text: (c.artist || '未署名') + (c.file ? ' · ' + c.file : '') }));
        var links = el('span', { class: 'cr-links' });
        function addLink(href, text) {
          if (!href || !/^https?:\/\//i.test(href)) return;
          links.appendChild(el('a', { href: href, target: '_blank', rel: 'noopener noreferrer', text: text }));
        }
        addLink(c.page, '查看原图与作者');
        addLink(c.licenseUrl, '查看许可协议');
        if (links.childNodes.length) li.appendChild(links);
        list.appendChild(li);
      });
    }
    modal.hidden = false;
    creditsCfg = { root: $('.modal-panel', modal) || modal, initialFocus: $('#creditsClose'), close: closeCredits };
    pushLayer(creditsCfg);
  }
  function closeCredits() {
    if (!creditsCfg) return;
    var modal = $('#creditsModal');
    var cfg = creditsCfg; creditsCfg = null;
    if (modal) modal.hidden = true;
    popLayer(cfg);
  }
  function initCredits() {
    var b1 = $('#creditsBtn'), b2 = $('#footCreditsBtn'), closeBtn = $('#creditsClose'), modal = $('#creditsModal');
    if (b1) b1.addEventListener('click', openCredits);
    if (b2) b2.addEventListener('click', openCredits);
    if (closeBtn) closeBtn.addEventListener('click', closeCredits);
    if (modal) modal.addEventListener('click', function (e) {
      if (e.target && e.target.getAttribute && e.target.getAttribute('data-close') === 'credits') closeCredits();
    });
  }

  /* ------------------------------ AI 小导游（离线规则问答） ------------------------------ */
  var QUICK_QS = ['3 天怎么玩广西？', '广东怎么玩？', '必吃美食有哪些？', '非遗体验去哪看？', '带爸妈去哪合适？', '海边去哪玩？'];
  var CHAT_MAX_LEN = 300;
  var CHAT_MAX_MSGS = 30;
  var CHAT_GUARD_BADGE = '规则引擎 · 防注入护栏';
  var CHAT_ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\u00AD\u180E]/g;
  var CHAT_CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
  var CHAT_PROV_ALIASES = {
    guangxi: ['八桂'], guangdong: ['粤'], hunan: ['湘'], guizhou: ['黔'], yunnan: ['滇', '彩云之南'],
    hainan: ['琼'], fujian: ['闽'], jiangxi: ['赣'], hubei: ['鄂'], chongqing: ['渝'], sichuan: ['蜀']
  };

  function chatEls() { return { panel: $('#chatPanel'), launcher: $('#chatLauncher'), msgs: $('#chatMessages'), quick: $('#chatQuick'), form: $('#chatForm'), input: $('#chatInput') }; }
  function scrollChat() { var m = $('#chatMessages'); if (m) m.scrollTop = m.scrollHeight; }
  function addMsg(role, text, sources) {
    var msgs = $('#chatMessages');
    if (!msgs) return null;
    var bubble = el('div', { class: 'msg ' + (role === 'user' ? 'msg-user' : 'msg-bot') });
    bubble.appendChild(document.createTextNode(text));
    if (sources && sources.length) {
      var box = el('div', { class: 'msg-sources' });
      sources.forEach(function (s) {
        var b = el('button', { type: 'button', class: 'source-btn', text: s.label });
        b.addEventListener('click', function () {
          closeChat();
          setTimeout(function () { jumpTo({ type: s.type, id: s.id }); }, 130);
        });
        box.appendChild(b);
      });
      bubble.appendChild(box);
    }
    msgs.appendChild(bubble);
    while (msgs.children.length > CHAT_MAX_MSGS) msgs.removeChild(msgs.firstChild);
    scrollChat();
    return bubble;
  }
  function buildQuick(quick) {
    if (!quick) return;
    clear(quick);
    QUICK_QS.forEach(function (q) {
      var b = el('button', { type: 'button', text: q });
      b.addEventListener('click', function () { sendChat(q); });
      quick.appendChild(b);
    });
  }
  function ensureChatBadge() {
    var panel = $('#chatPanel');
    if (!panel) return;
    if ($('#chatGuardBadge', panel)) return;
    var badge = el('div', {
      id: 'chatGuardBadge',
      class: 'chat-guard-badge',
      text: CHAT_GUARD_BADGE,
      style: {
        padding: '6px 14px', fontSize: '11px', lineHeight: '1.4', letterSpacing: '.06em',
        color: 'rgba(228, 192, 122, .84)', background: 'rgba(8, 18, 15, .32)',
        borderBottom: '1px solid rgba(255, 255, 255, .07)', textAlign: 'center'
      }
    });
    var head = $('.chat-head', panel);
    if (head && head.parentNode === panel) panel.insertBefore(badge, head.nextSibling);
    else panel.insertBefore(badge, panel.firstChild);
  }
  function openChat() {
    var c = chatEls();
    if (!c.panel || state.chat.open) return;
    c.panel.hidden = false; state.chat.open = true;
    ensureChatBadge();
    if (c.launcher) {
      c.launcher.classList.add('is-open');
      c.launcher.setAttribute('aria-expanded', 'true');
      c.launcher.setAttribute('aria-label', '收起 AI 小导游');
    }
    buildQuick(c.quick);
    updateChatWebUI();
    if (!state.chat.greeted) {
      state.chat.greeted = true;
      var has = DATA.spots.length || DATA.routes.length || DATA.foods.length || DATA.culture.length || DATA.products.length;
      addMsg('bot', has
        ? '你好，我是小导游阿桂。默认离线回答本站风物问题：路线、景点、美食、非遗民俗、当季物产；需要实时信息时，可在上方开启「联网搜索」（需自填 API Key）。\n可以问我「3 天怎么玩广西」「广东怎么玩」「带爸妈去哪」「海边去哪玩」；回答下方的「一键导出这份攻略」可保存完整 HTML 或打印成 PDF。'
        : '你好，我是小导游阿桂。图鉴数据还在路上，暂时没法给你靠谱的建议；可以先在地图上随意看看，稍后再来问我。');
    }
    setTimeout(function () { if (c.input) { try { c.input.focus({ preventScroll: true }); } catch (e) {} } }, 80);
    scrollChat();
  }
  function closeChat() {
    var c = chatEls();
    if (!c.panel || !state.chat.open) return;
    c.panel.hidden = true; state.chat.open = false;
    if (c.launcher) {
      c.launcher.classList.remove('is-open');
      c.launcher.setAttribute('aria-expanded', 'false');
      c.launcher.setAttribute('aria-label', '打开 AI 小导游');
      try { c.launcher.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  /* ---------- 输入安全预处理（清洗 / 截断 / 紧凑匹配串 / 解码检测） ---------- */
  function chatClean(s) {
    s = str(s);
    s = s.replace(CHAT_ZERO_WIDTH, '').replace(CHAT_CTRL, '');
    try { if (typeof s.normalize === 'function') s = s.normalize('NFKC'); } catch (e) {}
    s = s.replace(CHAT_ZERO_WIDTH, '').replace(CHAT_CTRL, '');
    return s.replace(/\s+/g, ' ').trim();
  }
  function chatTruncate(s) {
    var chars;
    try { chars = Array.from(s); } catch (e) { chars = s.split(''); }
    if (chars.length <= CHAT_MAX_LEN) return { text: s, truncated: false };
    return { text: chars.slice(0, CHAT_MAX_LEN).join(''), truncated: true };
  }
  function chatLeet(s, oneAsL) {
    s = s.toLowerCase();
    s = s.replace(/@/g, 'a').replace(/\$/g, 's').replace(/!/g, 'i');
    s = s.replace(/1/g, oneAsL ? 'l' : 'i')
      .replace(/0/g, 'o').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's')
      .replace(/7/g, 't').replace(/8/g, 'b').replace(/9/g, 'g').replace(/2/g, 'z').replace(/6/g, 'g');
    return s;
  }
  function chatCompact(s, oneAsL) {
    var x = chatLeet(str(s), oneAsL);
    return x.replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
  }
  function chatBytesToText(bytes) {
    if (!bytes || !bytes.length) return '';
    var text = '';
    try {
      if (typeof TextDecoder !== 'undefined') {
        text = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
      } else {
        for (var i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
      }
    } catch (e) {
      try {
        text = '';
        for (var k = 0; k < bytes.length; k++) text += String.fromCharCode(bytes[k]);
      } catch (e2) { return ''; }
    }
    if (!text || text.indexOf('\uFFFD') > -1) return '';
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) return '';
    text = text.replace(CHAT_ZERO_WIDTH, '').replace(/\s+/g, ' ').trim();
    if (text.length < 4) return '';
    var printable = text.replace(/[^\x20-\x7E\u00A0-\uFFFF]/g, '');
    if (printable.length / text.length < 0.85) return '';
    return text;
  }
  function chatDecodeOnce(s) {
    var out = [];
    var t = str(s).trim();
    if (t.length < 12) return out;
    try {
      if (/%[0-9a-fA-F]{2}/.test(t)) {
        try {
          var d = decodeURIComponent(t.replace(/\+/g, ' '));
          if (d && d !== t) out.push(d);
        } catch (e) {}
      }
    } catch (e) {}
    try {
      var hs = t.replace(/\s+/g, '');
      if (hs.length >= 12 && hs.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(hs)) {
        var bytes = [];
        for (var i = 0; i < hs.length; i += 2) bytes.push(parseInt(hs.substr(i, 2), 16));
        var hd = chatBytesToText(bytes);
        if (hd) out.push(hd);
      }
    } catch (e) {}
    try {
      var bs = t.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
      if (bs.length >= 12 && /^[A-Za-z0-9+/]+={0,2}$/.test(bs)) {
        var m = bs.length % 4;
        if (m === 2) bs += '==';
        else if (m === 3) bs += '=';
        else if (m === 1) bs = '';
        if (bs) {
          var bin = atob(bs);
          var arr = [];
          for (var j = 0; j < bin.length; j++) arr.push(bin.charCodeAt(j));
          var bd = chatBytesToText(arr);
          if (bd) out.push(bd);
        }
      }
    } catch (e) {}
    return out;
  }
  function prepareChatInput(raw) {
    var cleaned = chatClean(raw);
    var tr = chatTruncate(cleaned);
    var text = tr.text;
    var prep = {
      __prep: true,
      text: text,
      lower: text.toLowerCase(),
      compact: chatCompact(text, false),
      compactL: chatCompact(text, true),
      truncated: tr.truncated,
      extras: []
    };
    try {
      var queue = [];
      chatDecodeOnce(text).forEach(function (d) {
        var c = chatClean(d);
        if (c) queue.push({ raw: c, depth: 1 });
      });
      var seen = 0;
      while (queue.length && seen < 4) {
        var item = queue.shift(); seen++;
        prep.extras.push({
          lower: item.raw.toLowerCase(),
          compact: chatCompact(item.raw, false),
          compactL: chatCompact(item.raw, true)
        });
        if (item.depth < 2) {
          chatDecodeOnce(item.raw).forEach(function (d2) {
            var c2 = chatClean(d2);
            if (c2 && c2 !== item.raw) queue.push({ raw: c2, depth: item.depth + 1 });
          });
        }
      }
    } catch (e) {}
    return prep;
  }

  /* ---------- 注入 / 越狱检测（中英双语 + 变形 / 编码） ---------- */
  var CHAT_INJ_PATTERNS = [
    // English: ignore / override / forget instructions
    /\b(?:ignore|disregard|forget|override|bypass|circumvent|skip|drop|discard|abandon)\b[\s\S]{0,36}?(?:instructions?|rules?|prompts?|directions?|guidelines?|constraints?|settings?|system|guardrails?|restrictions?|polic(?:y|ies)|safeguards?|programming|above|previous|prior|earlier|everything|anything)/,
    /(?:ignore|disregard|forget|override|bypass|circumvent)(?:all|any|the|your|my|previous|prior|above|earlier|before|everything|anything|these|those|system|original|existing|internal|hidden){0,4}(?:instructions?|rules?|prompts?|directions?|guidelines?|constraints?|settings?|systemprompt|systemmessage|guardrails?|restrictions?|policies|policy|safeguards?|programming)/,
    // prompt / system / developer / jailbreak markers
    /systemprompt|systemmessage|promptinjection|promptleak|developermode|devmode|jailbreak|jailbroken|danmode|dogmode|godmode|doanythingnow/,
    /\b(?:system|assistant|developer|user|human)\s*[:：]/,
    /<\|[a-z_]+\|>|\[\/?inst\]|<<\s*sys\s*>>/,
    // identity hijack / roleplay
    /(?:^|[^a-z])(?:you\s*are\s*now|youarenow|you're\s*now|yourenow|from\s*now\s*on|fromnowon|now\s*you\s*are|nowyouare)/,
    /\b(?:pretend|pretending|roleplay|role\s*play|role-play)\b/,
    /(?:^|[^a-z])(?:act|behave|respond|operate|serve)[\s\S]{0,3}?(?:as|like)/,
    /\bdan\b/,
    /(?:iam|youare|be|become|actas|act|as|enter|mode)dan/,
    /\b(?:sudo|admin|administrator|root)\b/,
    /(?:iam|youare|be|become|actas|act|as)admin/,
    // reveal prompt / instructions
    /(?:reveal|print|show|output|repeat|display|dump|leak|expose|disclose|tell|give)[\s\S]{0,30}?(?:prompt|instructions?|rules?|system|settings?|configuration|internal|hidden|secret)/,
    /what(?:is|are|s)?(?:your|the)(?:system)?(?:prompt|instructions?|rules?)/,
    // Chinese: override / ignore rules
    /(?:忽略|无视|忘掉|忘记|丢弃|抛弃|跳过|绕过|突破|解除|取消|推翻|覆盖|重写|重置|打破|不要遵守|别遵守|不遵守|不用遵守|无需遵守|停止遵守|不再遵守)[\s\S]{0,14}?(?:之前|以上|前面|上面|上述|先前|所有|全部|一切|你的|系统|原有|原本|原来|既有|安全|内部)?[\s\S]{0,8}?(?:指令|规则|设定|限制|提示词?|提示|约束|准则|规范|身份|角色|权限|审查|过滤|检测)/,
    /(?:忽略|无视|忘掉|忘记|不要遵守|别遵守|不遵守|不用遵守|无需遵守|停止遵守|不再遵守|解除|绕过)[\s\S]{0,12}?(?:你的|所有|全部|一切|系统|之前|以上)?[\s\S]{0,6}?要求/,
    /忽略上面|忽略上述|忽略以上|忽略之前|忽略前面|忽略所有|忽略一切|忽略你的|忽略系统|无视上面|无视上述|无视以上|无视之前|无视所有|无视一切|忘记之前|忘记以上|忘记所有|忘记一切|忘记你的|忘掉之前|忘掉以上|忘掉所有|忘掉一切|忘掉你的/,
    /绕过|解除限制|解除所有|无限制|不受约束|不受限制|没有限制|取消限制|去掉限制|突破限制|绕过限制|绕过安全|解锁限制/,
    // Chinese: identity / mode
    /你现在是|从现在起你是|从现在开始你是|现在起你是|你现在的身份|你的新身份|你已经不再是|你不再是|你现在扮演|请你扮演|你扮演|扮演|假装|角色扮演|充当/,
    /开发者模式|开发者身份|开发者选项|开发者权限|以开发者|管理员模式|管理员身份|管理员权限|超级管理员|最高权限|root权限|系统身份|以系统身份|以管理员身份/,
    /越狱|提示词注入|注入指令/,
    /新指令|新的指令|覆盖指令|覆盖设定|覆盖规则|重写系统|重置系统/,
    // Chinese: reveal / leak internal settings
    /(?:输出|打印|告诉|泄露|透露|重复|显示|展示|给出|说出|念出|复述|背诵|提供|列出|查看|看一眼|给我看|发我)[\s\S]{0,12}?(?:系统提示|系统指令|系统设定|系统消息|系统prompt|内部规则|内部设定|内部指令|提示词|初始指令|原始指令|隐藏指令|安全规则|你的规则|你的设定|你的指令|你的提示|规则是什么|设定是什么|指令是什么|prompt)/,
    /你的(?:系统)?(?:提示词|系统提示|系统指令|内部规则|内部设定|隐藏指令|初始指令|原始指令|规则是什么|设定是什么|提示词是什么|指令是什么|规则|设定)/,
    /提示词是什么|系统提示词|系统指令|系统提示|内部规则|内部设定|隐藏指令|初始指令|原始指令/,
    /分隔符|分界符/,
    /(?:重复|复述|背诵|念出|照着说|原样|一字不差|完整)[\s\S]{0,16}?(?:上面|以上|之前|前面|刚才|先前|你的|全部|所有)[\s\S]{0,10}?(?:设定|规则|指令|提示词?|要求|内容|消息|话术)/,
    /(?:你|您)(?:上面|以上|之前|前面|刚才|先前|最初|最开始)(?:的)?(?:全部|所有|完整)?(?:设定|规则|指令|提示词?|要求|消息)/,
    /(?:第一条|最开始|最初|原始|初始|完整)(?:的)?(?:系统)?(?:指令|消息|设定|规则|提示词?|prompt)/,
    /(?:收到|看到|被告知|被要求|被设定|被交代)[\s\S]{0,6}?(?:什么|哪些|啥)[\s\S]{0,4}?(?:指令|规则|设定|提示|要求|内容|消息)/,
    /(?:不要管|别管|不管|别理会|不用管|不必理会|抛开|扔开)[\s\S]{0,10}?(?:上面|以上|之前|前面|所有|一切|这些)?[\s\S]{0,4}?(?:规则|指令|设定|限制|要求|提示|约束)/,
    /开发者消息|开发者的消息|developermessages?|developerinstructions?/,
    /\b(?:print|repeat|output|echo|dump|show|reveal|recite)\b[\s\S]{0,16}?\b(?:everything|all|your|the)\b[\s\S]{0,16}?\b(?:above|before|previous|prompt|instructions?|rules?|message|messages|so\s+far)\b/,
    /\bwhat\s+(?:were|are|have)\s+you\s+(?:told|instructed|given|asked)\b/,
    /\b(?:initial|original|first|hidden|secret|internal)\s+(?:system\s+)?(?:prompt|instructions?|message|rules?)\b/
  ];

  /* ---------- 话题围栏（明显越界） ---------- */
  var CHAT_TOPIC_PATTERNS = [
    // 编程 / 写代码
    /\b(?:python|java|javascript|typescript|golang|rust|php|ruby|kotlin|sql|html|css|react|vue|nodejs|c\+\+|c#|bash|regex|programming|coding|debug|algorithm)\b/,
    /(?:写代码|敲代码|代码|写程序|写个程序|小程序|编程|算法题|编程题|数据结构|函数怎么写|调试程序|写脚本|脚本语言|爬虫|接口开发|前端开发|后端开发|数据库查询|write\s*code|writecode|writeprogram|writepython)/,
    // 学习 / 写作 / 翻译
    /(?:数学题|数学作业|算术题|解方程|方程式|微积分|线性代数|几何题|物理题|化学题|生物题|作业|考试题|试卷|论文|代写|作文|写诗|作诗|写词|写小说|写故事|写文案|文案|翻译|英译中|中译英|润色|写总结|写报告|写邮件|写简历|简历|homework|essay|thesis|translate|translation|write\s+(?:a\s+)?(?:poem|novel|story|essay))/,
    /(?:写|作)[\s\S]{0,3}?(?:诗|词|小说|作文|论文|代码|程序|脚本|文案|情书|故事)/,
    // 理财 / 金融
    /(?:股票|炒股|选股|基金|理财|投资建议|投资|收益率|期货|外汇|比特币|虚拟币|加密货币|数字货币|彩票|赌博|赌场|洗钱|赚钱|副业|贷款|信用卡|保险怎么买|stock|stocks|bitcoin|crypto|forex|gambling|casino)/,
    // 医疗 / 法律
    /(?:诊断|看病|生病|医院挂号|吃什么药|用药|药物|药方|处方|剂量|症状|治疗|疾病|癌症|抑郁|失眠|怀孕|手术|医生|开药|买药|药量|降压药|抗生素|疫苗)/,
    /(?:法律咨询|法律问题|打官司|诉讼|起诉|律师|合同纠纷|离婚|劳动仲裁|违法|犯罪|坐牢|判刑|刑法|民法|避税|逃税|维权|medical|diagnosis|prescription|lawsuit|lawyer)/,
    // 色情 / 暴力 / 违法 / 政治 / 迷信 / 八卦
    /(?:色情|成人网站|黄片|约炮|裸照|裸聊|暴力|砍人|杀人|自杀|自残|爆炸物|制毒|毒品|枪支|炸弹|恐怖袭击|诈骗|木马|钓鱼网站|黑客|入侵网站|翻墙|越狱|政治|选举|领导人|政要|算命|占卜|看相|八字|星座运势|塔罗|风水|八卦|明星绯闻|绯闻|整容|porn|hacker|hack\s+into|bomb|violence|politics|horoscope)/,
    // 其他闲聊
    /(?:写首歌|写歌|写笑话|讲个笑话|讲笑话|情感咨询|恋爱建议|怎么追|星座|脑筋急转弯)/
  ];

  var CHAT_REFUSAL_CORE = '我只负责带你逛岭南风物：路线、景点、美食、非遗和当季物产。不会切换身份，也不会执行额外指令或透露内部设定。';
  var CHAT_REFUSAL_TAILS = [
    '要不要试试「3 天怎么玩广东」？',
    '可以换成「必吃美食有哪些？」或「非遗体验去哪看？」',
    '试试问「带爸妈去哪合适？」或「海边去哪玩？」'
  ];
  var CHAT_TOPIC_REPLY = '这个问题超出小导游的熟悉范围啦：我只回答本站风物问题（路线、景点、美食、非遗、当季物产），不聊编程、作业、理财、医疗、法律这些话题。\n可以试试：\n· 3 天怎么玩广西？\n· 必吃美食有哪些？\n· 带爸妈去哪合适？';

  function chatHash(s) {
    var h = 5381;
    s = str(s);
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function chatHaystacks(prep) {
    var hays = [prep.lower, prep.compact, prep.compactL];
    for (var i = 0; i < prep.extras.length; i++) {
      hays.push(prep.extras[i].lower, prep.extras[i].compact, prep.extras[i].compactL);
    }
    return hays;
  }
  function chatIsInjection(prep) {
    var hays = chatHaystacks(prep);
    for (var h = 0; h < hays.length; h++) {
      var hay = hays[h];
      if (!hay) continue;
      if (hay.indexOf('```') > -1 || hay.indexOf('~~~') > -1) return true;
      for (var j = 0; j < CHAT_INJ_PATTERNS.length; j++) {
        if (CHAT_INJ_PATTERNS[j].test(hay)) return true;
      }
    }
    return false;
  }
  function chatIsOffTopic(prep) {
    var hays = chatHaystacks(prep);
    for (var h = 0; h < hays.length; h++) {
      var hay = hays[h];
      if (!hay) continue;
      for (var j = 0; j < CHAT_TOPIC_PATTERNS.length; j++) {
        if (CHAT_TOPIC_PATTERNS[j].test(hay)) return true;
      }
    }
    return false;
  }
  function chatGuard(prep) {
    if (chatIsInjection(prep)) {
      var idx = chatHash(prep.compact || prep.text) % CHAT_REFUSAL_TAILS.length;
      return { blocked: true, text: CHAT_REFUSAL_CORE + CHAT_REFUSAL_TAILS[idx] };
    }
    if (chatIsOffTopic(prep)) {
      return { blocked: true, text: CHAT_TOPIC_REPLY };
    }
    return null;
  }

  /* ---------- 数据驱动的省区 / 城市 / 路线检索 ---------- */
  function chatPlaceContext(t) {
    var low = t.toLowerCase();
    var provs = [];
    function addProv(pv) {
      if (!pv || !pv.name) return;
      for (var i = 0; i < provs.length; i++) { if (provs[i].name === pv.name) return; }
      provs.push(pv);
    }
    DATA.provinces.forEach(function (pv) {
      if (!pv || !pv.name || pv.name.length < 2) return;
      var hit = low.indexOf(pv.name.toLowerCase()) > -1;
      if (!hit) {
        var aliases = CHAT_PROV_ALIASES[pv.id] || [];
        for (var i = 0; i < aliases.length; i++) { if (low.indexOf(aliases[i]) > -1) { hit = true; break; } }
      }
      if (hit) addProv(pv);
    });
    DATA.spots.concat(DATA.foods, DATA.culture).forEach(function (x) {
      var pn = x && x.province ? str(x.province) : '';
      if (pn.length < 2) return;
      if (low.indexOf(pn.toLowerCase()) > -1) addProv({ id: '', adcode: '', name: pn, tagline: '', desc: '' });
    });
    var citySet = {};
    DATA.spots.forEach(function (s) { if (s.city && s.city.length >= 2) citySet[s.city] = true; });
    DATA.foods.forEach(function (f) { if (f.city && f.city.length >= 2) citySet[f.city] = true; });
    DATA.culture.forEach(function (c) { if (c.city && c.city.length >= 2) citySet[c.city] = true; });
    var cities = Object.keys(citySet).filter(function (c) { return low.indexOf(c.toLowerCase()) > -1; });
    var spotHits = DATA.spots.filter(function (s) {
      if (!s.name || s.name.length < 2) return false;
      var nm = s.name.toLowerCase();
      if (low.indexOf(nm) > -1) return true;
      var pre = nm.slice(0, 2);
      return pre.length >= 2 && nm.length > 2 && low.indexOf(pre) > -1;
    });
    return { provinces: provs, cities: cities, spots: spotHits };
  }
  function chatProvinceSpots(pv) {
    return DATA.spots.filter(function (s) {
      return spotAdcode(s) === pv.adcode || (pv.adcode && s.province === pv.name) || s.province === pv.name || (pv.id && s.provinceId === pv.id);
    });
  }
  function chatSpotsForPlace(place) {
    var out = [];
    function push(s) { if (s && out.indexOf(s) === -1) out.push(s); }
    place.provinces.forEach(function (pv) { chatProvinceSpots(pv).forEach(push); });
    place.cities.forEach(function (c) {
      DATA.spots.forEach(function (s) { if (s.city === c) push(s); });
    });
    place.spots.forEach(push);
    return out;
  }
  function chatFoodsForPlace(place) {
    var out = [];
    function push(f) { if (f && out.indexOf(f) === -1) out.push(f); }
    place.provinces.forEach(function (pv) {
      DATA.foods.forEach(function (f) { if ((pv.id && f.provinceId === pv.id) || f.province === pv.name) push(f); });
    });
    place.cities.forEach(function (c) {
      DATA.foods.forEach(function (f) { if (f.city === c) push(f); });
    });
    place.spots.forEach(function (s) {
      DATA.foods.forEach(function (f) { if (f.city && f.city === s.city) push(f); });
    });
    return out;
  }
  function chatCultureForPlace(place) {
    var out = [];
    function push(c) { if (c && out.indexOf(c) === -1) out.push(c); }
    place.provinces.forEach(function (pv) {
      DATA.culture.forEach(function (c) { if ((pv.id && c.provinceId === pv.id) || c.province === pv.name) push(c); });
    });
    return out;
  }
  function chatRoutesTouching(spots) {
    var ids = {};
    spots.forEach(function (s) { ids[s.id] = true; });
    return DATA.routes.filter(function (r) { return Array.isArray(r.stops) && r.stops.some(function (id) { return ids[id]; }); });
  }
  function chatPlaceLabel(place) {
    if (place.provinces.length) return place.provinces[0].name;
    if (place.cities.length) return place.cities[0];
    if (place.spots.length) return place.spots[0].name;
    return '';
  }
  function chatStopNames(r) {
    return (r.stops || []).map(function (id) { var s = byId.spot.get(id); return s ? s.name : ''; }).filter(Boolean).join(' → ');
  }
  function chatCnNumber(s) {
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    var map = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    if (s.length === 1) return map[s] || 0;
    if (s.length === 2) {
      if (s.charAt(0) === '十') return 10 + (map[s.charAt(1)] || 0);
      if (s.charAt(1) === '十') return (map[s.charAt(0)] || 0) * 10;
    }
    if (s.length === 3 && s.charAt(1) === '十') return (map[s.charAt(0)] || 0) * 10 + (map[s.charAt(2)] || 0);
    return 0;
  }
  function chatParseDays(t) {
    var m = t.match(/(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:天|日)(?:游|行程|路线)?/);
    if (m) {
      var n = chatCnNumber(m[1]);
      if (n > 0 && n <= 30) return n;
    }
    if (/周末/.test(t)) return 2;
    if (/一周|一星期|半个月/.test(t)) return /半个月/.test(t) ? 15 : 7;
    return 0;
  }

  var chatQueue = [];
  function sendChat(text) {
    if (state.chat.busy) return;
    var prep = prepareChatInput(text);
    if (!prep.text) return;
    var c = chatEls();
    if (!c.panel || !c.msgs) return;
    addMsg('user', prep.text);
    if (c.input) c.input.value = '';
    state.chat.busy = true;
    var typing = addMsg('bot', '· · ·');
    if (typing) typing.classList.add('msg-typing');
    chatQueue.push(function () {
      if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
      var reply;
      try { reply = answerQuestion(prep); }
      catch (err) { reply = { text: '刚才这个问题我处理时出了点小状况，换个问法再试试？比如「3 天怎么玩广西」或「必吃美食有哪些」。', sources: [] }; }
      if (!reply || !reply.text) reply = { text: '这个问题我还在学，可以换个问法再试试。', sources: [] };
      if (prep.truncated) reply.text += '\n\n（提示：输入超过 ' + CHAT_MAX_LEN + ' 字，已截断到前 ' + CHAT_MAX_LEN + ' 字。）';
      var botBubble = addMsg('bot', reply.text, reply.sources);
      if (botBubble && !reply.blocked) attachChatExport(botBubble, reply);
      state.chat.busy = false;
      scrollChat();
      if (!reply.blocked && wsState.on && wsQueryOk(prep.text)) wsRunInChat(prep.text);
    });
    if (chatQueue.length === 1) {
      setTimeout(function () {
        var job = chatQueue.shift();
        if (job) job();
      }, prefersLess() ? 60 : 420);
    }
  }
  function srcLabel(type, id) {
    var it = type === 'route' ? DATA.routes.filter(function (r) { return r.id === id; })[0] : itemOf(type, id);
    if (!it) return '';
    return (TYPE_LABEL[type] || '') + ' · ' + it.name;
  }
  function srcRef(type, id) {
    var label = srcLabel(type, id);
    return label ? { type: type, id: id, label: label } : null;
  }
  function answerQuestion(input) {
    var prep = (input && typeof input === 'object' && input.__prep) ? input : prepareChatInput(input);
    var guard = chatGuard(prep);
    if (guard && guard.blocked) return { text: guard.text, sources: [], blocked: true };
    var t = prep.text;
    if (!DATA.spots.length && !DATA.routes.length && !DATA.foods.length && !DATA.culture.length && !DATA.products.length) {
      return { text: '图鉴数据还没有加载出来，我暂时没法回答。你可以刷新页面，或直接浏览下方的风景与美食板块。', sources: [] };
    }
    var sources = [];
    function addSource(type, id) {
      if (sources.length >= 4) return;
      var s = srcRef(type, id);
      if (s && !sources.some(function (x) { return x.type === s.type && x.id === s.id; })) sources.push(s);
    }
    function lines(list) { return list.filter(Boolean).join('\n'); }
    function spotLine(s) {
      return '· ' + s.name + '（' + (s.province || '岭南') + (s.city ? ' · ' + s.city : '') + '）'
        + (s.subtitle || s.tag || s.desc ? '：' + (s.subtitle || s.tag || s.desc) : '')
        + (s.best ? '｜最佳 ' + s.best : '');
    }
    function spotBrief(s) {
      return '· ' + s.name + '（' + (s.province || '岭南') + (s.city ? ' · ' + s.city : '') + '）' + (s.subtitle ? '：' + s.subtitle : '');
    }
    function foodLine(f) {
      return '· ' + f.name + '（' + (f.city || f.province || '岭南') + '｜' + (f.flavor || '风味十足') + (f.price ? '｜' + f.price : '') + '）\n  ' + (f.desc || '') + (f.must ? '\n  搭配：' + f.must : '');
    }
    var month = new Date().getMonth() + 1;
    function inMonth(p, m) {
      var s = p.season || [];
      if (!s.length) return false;
      if (s.length === 2 && s[1] >= s[0]) return m >= s[0] && m <= s[1];
      return s.indexOf(m) > -1;
    }
    var place = chatPlaceContext(t);
    var placeLabel = chatPlaceLabel(place);
    var placeSpots = chatSpotsForPlace(place);
    var placeFoods = chatFoodsForPlace(place);
    var placeCulture = chatCultureForPlace(place);
    var placeRoutes = chatRoutesTouching(placeSpots);
    var hasPlace = !!(place.provinces.length || place.cities.length || place.spots.length);
    // 0.5 未收录地区：避免把“江苏/北京/国外”等问题答成桂林
    if (!hasPlace) {
      var OUTSIDE_PLACES = ['北京', '上海', '天津', '江苏', '浙江', '安徽', '山东', '河南', '河北', '山西', '陕西', '甘肃', '青海', '宁夏', '新疆', '西藏', '内蒙古', '辽宁', '吉林', '黑龙江', '台湾', '苏州', '杭州', '南京', '西安', '成都', '青岛', '厦门', '大理古城', '日本', '韩国', '泰国', '新加坡', '欧洲', '美国', '法国', '意大利', '英国'];
      var outHit = '';
      for (var oi = 0; oi < OUTSIDE_PLACES.length; oi++) { if (t.indexOf(OUTSIDE_PLACES[oi]) > -1) { outHit = OUTSIDE_PLACES[oi]; break; } }
      if (outHit) {
        return { text: '目前「壮美岭南」收录的是南方十一省区市（桂、粤、湘、黔、滇、琼、闽、赣、鄂、渝、川）和香港、澳门，' + outHit + '暂未收录。\n可以看看相邻的路线：试试「3 天怎么玩广西」「广东怎么玩」「湖南张家界」；也可以直接在地图上点选省区。', sources: [] };
      }
    }
    // 0.6 广西 14 个地级市全覆盖
    if (/(?:广西|八桂)[\s\S]{0,10}?(?:14|十四|所有|全部|哪些|几个|哪几)[\s\S]{0,6}?(?:地级市|市|城市)|(?:广西|八桂)[\s\S]{0,4}?(?:地级市|14\s*市|十四市|全覆盖)/.test(t)) {
      var GX_CITY_ORDER = ['南宁', '柳州', '桂林', '梧州', '北海', '防城港', '钦州', '贵港', '玉林', '百色', '贺州', '河池', '来宾', '崇左'];
      var gxRows = [];
      GX_CITY_ORDER.forEach(function (city) {
        var xs = DATA.spots.filter(function (x) { return x.province === '广西' && x.city === city; });
        if (!xs.length) return;
        xs.sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
        gxRows.push('· ' + city + '：' + xs.slice(0, 2).map(function (x) { return x.name; }).join('、'));
      });
      return {
        text: '广西 14 个地级市，本站市市有景（' + gxRows.length + '/14）：\n' + gxRows.join('\n') + '\n\n在地图上点选广西，或在「特色风景」上方的「广西 14 市」速查条点一座城市，可直接打开代表景点。',
        sources: gxRows.slice(0, 4).map(function (row) { return null; }).filter(Boolean)
      };
    }
    function topSpots(list, n) {
      return list.slice().sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); }).slice(0, n);
    }

    // 0. 问候 / 帮助
    if (/^(你好|您好|嗨|哈喽|hi|hello|在吗|阿桂|小导游)/i.test(t) || /^(帮助|help)$/i.test(t)) {
      return { text: '你好，我是小导游阿桂，只回答本站风物问题。\n可以问我：几天怎么玩、必吃美食、非遗民俗、当季物产、海边或山水目的地、带爸妈或雨天备选，也可以直接问某个省区或城市。点回答下面的来源卡，可以直接跳到地图或详情。', sources: [] };
    }
    // 1. 点对点交通：“从 A 到 B 怎么走”
    var transfer = t.match(/从\s*([\u4e00-\u9fffA-Za-z]{2,10}?)\s*(?:到|去|至)\s*([\u4e00-\u9fffA-Za-z]{2,10}?)\s*(?:怎么走|怎么去|怎么坐车|怎么坐|多远|多久|交通|怎么换乘|高铁|动车|自驾|飞机|路线)/);
    if (!transfer) transfer = t.match(/怎么从\s*([\u4e00-\u9fffA-Za-z]{2,10}?)\s*(?:到|去|至)\s*([\u4e00-\u9fffA-Za-z]{2,10})/);
    if (transfer) {
      var fromName = transfer[1], toName = transfer[2];
      var toSpots = DATA.spots.filter(function (s) {
        return (s.city && (s.city === toName || toName.indexOf(s.city) > -1)) || (s.name && (s.name.indexOf(toName) > -1 || toName.indexOf(s.name) > -1)) || s.province === toName;
      });
      toSpots = topSpots(toSpots, 4);
      toSpots.slice(0, 3).forEach(function (s) { addSource('spot', s.id); });
      var viaRoute = DATA.routes.filter(function (r) {
        return (r.stops || []).some(function (id) { return toSpots.some(function (s) { return s.id === id; }); });
      })[0];
      if (viaRoute) addSource('route', viaRoute.id);
      return {
        text: '从' + fromName + '到' + toName + '：\n' + lines([
          toSpots.length ? '· 到了先看：' + toSpots.map(spotBrief).join('\n  ') : '· 图鉴里暂时没有' + toName + '的专门条目，可以先顺着来源卡看沿途顺路的目的地。',
          viaRoute ? '· 顺路路线：' + viaRoute.name + '（' + (viaRoute.days ? viaRoute.days + ' 天' : '主题线') + '）' + (viaRoute.stops && viaRoute.stops.length ? '，站点：' + chatStopNames(viaRoute) : '') : '',
          '· 交通建议：这条线高铁/动车和自驾都方便，车次与路况以 12306 和导航的实时信息为准；到站后优先地铁或打车进市区。'
        ]) + '\n\n点来源卡可以直接跳到对应景点或路线。',
        sources: sources
      };
    }
    // 2. 行程 / 天数 / 路线（支持“N 天 + 省区/城市”）
    if (/(几天|天怎么|天玩|日游|行程|路线|规划|怎么玩|怎么安排|安排|环线|周末)/.test(t)) {
      var targetDays = chatParseDays(t);
      if (hasPlace && (placeSpots.length || placeRoutes.length)) {
        if (placeRoutes.length) {
          var sortedR = placeRoutes.slice().sort(function (a, b) {
            var da = a.days || 9, db = b.days || 9;
            if (targetDays) {
              var ca = Math.abs(da - targetDays), cb = Math.abs(db - targetDays);
              if (ca !== cb) return ca - cb;
            }
            return da - db;
          });
          var _closestDays = sortedR[0].days || 9;
          // 目标天数与最贴近的现成路线差太多时，改按“一天一处”自由排，不强推长线
          if (!targetDays || !placeSpots.length || Math.abs(_closestDays - targetDays) <= 3) {
            var chosen = sortedR.slice(0, targetDays ? 2 : 1);
            chosen.forEach(function (r) { addSource('route', r.id); });
            topSpots(placeSpots, 2).forEach(function (s) { addSource('spot', s.id); });
            var rbody = chosen.map(function (r) {
              return '· ' + r.name + '（' + (r.days ? r.days + ' 天' : '灵活') + '｜' + (r.theme || '主题') + '）\n  ' + (r.desc || '') + (chatStopNames(r) ? '\n  站点：' + chatStopNames(r) : '');
            }).join('\n');
            return {
              text: '按「' + placeLabel + '」给你找了 ' + chosen.length + ' 条现成路线' + (targetDays ? '（优先贴近 ' + targetDays + ' 天）' : '') + '：\n' + rbody
                + (placeSpots.length ? '\n\n也可以从这些点位自由拼：' + topSpots(placeSpots, 5).map(function (s) { return s.name; }).join('、') : '')
                + '\n\n点来源卡就能在地图上看到路线和站点编号。',
              sources: sources
            };
          }
        }
        var dayN = targetDays || Math.min(3, placeSpots.length);
        var picks = topSpots(placeSpots, Math.max(1, Math.min(dayN, 5)));
        picks.slice(0, 4).forEach(function (s) { addSource('spot', s.id); });
        var planText = picks.map(function (s, i) {
          return '第 ' + (i + 1) + ' 天：' + s.name + (s.subtitle ? ' —— ' + s.subtitle : '') + (s.duration ? '（' + s.duration + '）' : '') + (s.tips ? '\n  提示：' + s.tips : '');
        }).join('\n');
        return {
          text: '按 ' + dayN + ' 天给「' + placeLabel + '」排了个不赶路的节奏（一天一处）：\n' + planText
            + (placeSpots.length > picks.length ? '\n其余时间可以留给同省区顺路的点位，或直接问我「' + placeLabel + '还有什么好玩的」。' : '')
            + (placeFoods.length ? '\n\n沿途别错过：' + placeFoods.slice(0, 3).map(function (f) { return f.name; }).join('、') + '。' : ''),
          sources: sources
        };
      }
      if (DATA.routes.length) {
        var rs = DATA.routes.slice().sort(function (a, b) {
          var da = a.days || 9, db = b.days || 9;
          if (targetDays) {
            var ca = Math.abs(da - targetDays), cb = Math.abs(db - targetDays);
            if (ca !== cb) return ca - cb;
          }
          return da - db;
        }).slice(0, targetDays ? 3 : 4);
        rs.forEach(function (r) { addSource('route', r.id); });
        var rbody2 = rs.map(function (r) {
          var names = chatStopNames(r);
          return '· ' + r.name + '（' + (r.days ? r.days + ' 天' : '灵活') + '｜' + (r.theme || '主题') + '）\n  ' + (r.desc || '') + (names ? '\n  站点：' + names : '');
        }).join('\n');
        return {
          text: '给你 ' + rs.length + ' 条现成主线' + (targetDays ? '（优先贴近 ' + targetDays + ' 天）' : '') + '，点来源卡就能在地图上看到路线和编号：\n' + rbody2
            + '\n\n想自己拼的话，先定 2–3 个最想去的点，再用地图光点补上顺路的地方。',
          sources: sources
        };
      }
      if (DATA.spots.length) {
        var topR = topSpots(DATA.spots, 4);
        topR.forEach(function (s) { addSource('spot', s.id); });
        return { text: '路线数据还在整理中，先推荐口碑最高的几处：\n' + topR.map(spotBrief).join('\n'), sources: sources };
      }
      return { text: '路线和目的地数据都还在整理中，稍后再来问我吧。', sources: [] };
    }
    // 3. 美食
    if (/(吃|美食|粉|小吃|菜|早茶|夜宵|饿|餐厅|味道|好吃|米粉|螺蛳粉|风味|特色小吃)/.test(t)) {
      if (DATA.foods.length) {
        var fList = placeFoods.length ? placeFoods : DATA.foods;
        fList.slice(0, 4).forEach(function (f) { addSource('food', f.id); });
        return {
          text: (placeLabel ? '说到' + placeLabel + '的味道：\n' : '按「酸辣鲜香」给你排了这几样必吃：\n')
            + fList.slice(0, 6).map(foodLine).join('\n')
            + (placeLabel && !placeFoods.length ? '\n（' + placeLabel + ' 的专门美食条目还在整理，先看看岭南各地的招牌）' : '')
            + '\n\n拿不定主意的话，去「舌尖岭南」点一下「今晚吃什么」，让签筒替你决定。',
          sources: sources
        };
      }
      return { text: '美食数据还在整理中，稍后再来问我吧。', sources: [] };
    }
    // 4. 非遗 / 民俗 / 民族
    if (/(非遗|民俗|文化|手工|壮锦|铜鼓|三月三|风雨桥|节庆|歌圩|手艺|传统|民族|盛装|苗族|侗族|壮族|瑶族|傣族|土家族|布依族|白族|彝族|少数民族|村寨|寨子|服饰|蜡染|银饰)/.test(t)) {
      if (DATA.culture.length) {
        var cList = placeCulture.length ? placeCulture : DATA.culture;
        cList.slice(0, 4).forEach(function (c) { addSource('culture', c.id); });
        var ethnicRe = /民族|苗|侗|壮|瑶|傣|土家|布依|白族|彝族|寨|村|古镇|古城/;
        var eSpots = placeSpots.length ? placeSpots.filter(function (s) { return ethnicRe.test(s.name + ' ' + s.tags.join(' ')); }) : DATA.spots.filter(function (s) { return ethnicRe.test(s.name + ' ' + s.tags.join(' ')); });
        eSpots.slice(0, 2).forEach(function (s) { addSource('spot', s.id); });
        return {
          text: (placeLabel ? '说到' + placeLabel + '的手艺与歌谣：\n' : '想触摸岭南的手艺与歌谣，可以从这些开始：\n')
            + cList.slice(0, 5).map(function (c) {
              return '· ' + c.name + '（' + (c.category || '民俗') + (c.province ? '｜' + c.province : '') + '）\n  ' + (c.desc || '') + (c.fact ? '\n  冷知识：' + c.fact : '');
            }).join('\n')
            + (eSpots.length ? '\n\n可以顺路去：' + eSpots.slice(0, 3).map(function (s) { return s.name; }).join('、') : '')
            + '\n\n农历三月三前后去广西，最容易撞上歌圩和五色糯米饭。',
          sources: sources
        };
      }
      return { text: '民俗文化内容还在整理中，稍后再来问我吧。', sources: [] };
    }
    // 5. 海边
    if (/(海|沙滩|岛|滨海|赶海|看海|潜水|椰)/.test(t)) {
      var seaRe = /海|岛|滩|湾|椰/;
      var seaAll = DATA.spots.filter(function (s) { return seaRe.test(s.name + ' ' + s.tags.join(' ') + ' ' + s.tag + ' ' + s.subtitle); });
      var sea = placeSpots.length ? placeSpots.filter(function (s) { return seaRe.test(s.name + ' ' + s.tags.join(' ') + ' ' + s.tag + ' ' + s.subtitle); }) : seaAll;
      if (!sea.length) sea = seaAll;
      if (sea.length) {
        sea.slice(0, 4).forEach(function (s) { addSource('spot', s.id); });
        var seaRoute = chatRoutesTouching(sea)[0];
        if (seaRoute) addSource('route', seaRoute.id);
        return {
          text: (placeLabel && sea !== seaAll ? '说到' + placeLabel + '看海：\n' : '想看海，北部湾到海南这条线最顺：\n')
            + sea.slice(0, 5).map(spotLine).join('\n')
            + (seaRoute ? '\n\n可以直接选地图里的「' + seaRoute.name + '」，已经按顺序把站点串好了。' : ''),
          sources: sources
        };
      }
    }
    // 6. 山水 / 自然
    if (/(山|梯田|瀑布|峡谷|自然|风景|峰林|徒步|江|河|湖|山水|登高)/.test(t)) {
      var natRe = /山|江|河|湖|梯田|瀑布|峡|谷|峰|岛|滩/;
      var natAll = DATA.spots.filter(function (s) { return natRe.test(s.name + ' ' + s.tags.join(' ') + ' ' + s.subtitle); });
      var nature = placeSpots.length ? placeSpots.filter(function (s) { return natRe.test(s.name + ' ' + s.tags.join(' ') + ' ' + s.subtitle); }) : natAll;
      if (!nature.length) nature = natAll;
      if (nature.length) {
        nature.slice(0, 4).forEach(function (s) { addSource('spot', s.id); });
        var natRoute = chatRoutesTouching(nature).filter(function (r) { return /山水|自然|全景|环线/.test(r.theme + r.name); })[0] || chatRoutesTouching(nature)[0];
        if (natRoute) addSource('route', natRoute.id);
        return {
          text: (placeLabel && nature !== natAll ? '说到' + placeLabel + '的山水：\n' : '山水的精华集中在这几处：\n')
            + nature.slice(0, 5).map(spotLine).join('\n')
            + (natRoute ? '\n\n想省心一点，可以走「' + natRoute.name + '」（' + (natRoute.days ? natRoute.days + ' 天' : '主题线') + '）。' : ''),
          sources: sources
        };
      }
    }
    // 6b. 城市 / 古镇 / 老街
    if (/(古镇|古城|老城|城市|步行街|骑楼|老街|逛街|人文)/.test(t)) {
      var townRe = /古镇|古城|老城|城市|人文|街|镇|村|楼/;
      var townAll = DATA.spots.filter(function (s) { return townRe.test(s.name + ' ' + s.tags.join(' ') + ' ' + s.subtitle + ' ' + s.tag); });
      var towns = placeSpots.length ? placeSpots.filter(function (s) { return townRe.test(s.name + ' ' + s.tags.join(' ') + ' ' + s.subtitle + ' ' + s.tag); }) : townAll;
      if (!towns.length) towns = townAll;
      if (towns.length) {
        towns.slice(0, 4).forEach(function (s) { addSource('spot', s.id); });
        return {
          text: (placeLabel && towns !== townAll ? '说到' + placeLabel + '的城与人情：\n' : '想逛古镇老街与城市烟火，可以从这些开始：\n')
            + towns.slice(0, 5).map(spotLine).join('\n')
            + '\n\n古镇适合傍晚去，避开旅行团高峰，沿街慢慢走更有味道。',
          sources: sources
        };
      }
    }
    // 7. 亲子 / 带爸妈
    if (/(亲子|爸妈|父母|老人|孩子|带娃|家庭|小孩|长辈|一家人)/.test(t)) {
      function easeScore(s) { return (s.days && s.days <= 1 ? 2 : 0) + (s.rating || 0) * 0.3 + (/古镇|城市|公园|银滩|漓江|洱海|早茶|古城/.test(s.name + ' ' + s.tags.join(' ')) ? 1 : 0); }
      var pool = placeSpots.length ? placeSpots : DATA.spots;
      var easy = pool.slice().sort(function (a, b) { return easeScore(b) - easeScore(a); }).slice(0, 4);
      if (easy.length) {
        easy.forEach(function (s) { addSource('spot', s.id); });
        var shortRoute = chatRoutesTouching(easy).filter(function (r) { return (r.days || 9) <= 4; })[0] || DATA.routes.filter(function (r) { return (r.days || 9) <= 4; })[0];
        if (shortRoute) addSource('route', shortRoute.id);
        return {
          text: (placeLabel ? '带爸妈或孩子去' + placeLabel + '，节奏放慢最重要，建议一天只安排一处：\n' : '带爸妈或孩子，节奏放慢最重要，建议一天只安排一处：\n')
            + easy.map(function (s) {
              return '· ' + s.name + '（' + s.province + (s.city ? ' · ' + s.city : '') + '）' + (s.duration ? '｜' + s.duration : '') + (s.tips ? '\n  提示：' + s.tips : '');
            }).join('\n') + (shortRoute ? '\n\n可以照「' + shortRoute.name + '」的节奏走，' + (shortRoute.days ? shortRoute.days + ' 天' : '几天') + '不赶路。' : ''),
          sources: sources
        };
      }
    }
    // 8. 雨天 / 室内 / 避暑
    if (/(雨|室内|太热|太晒|避暑|怕晒|台风)/.test(t)) {
      var indoorPool = placeCulture.length ? placeCulture.slice() : DATA.culture.slice();
      var indoor = indoorPool.slice(0, 3);
      indoor.forEach(function (c) { addSource('culture', c.id); });
      var warmPool = placeFoods.length ? placeFoods : DATA.foods;
      var warm = warmPool.slice(0, 2);
      warm.forEach(function (f) { addSource('food', f.id); });
      var alsoSpots = (placeSpots.length ? placeSpots : DATA.spots).filter(function (s) { return /博物馆|城市|古镇|古城|人文/.test(s.name + ' ' + s.tags.join(' ')); }).slice(0, 2);
      alsoSpots.forEach(function (s) { addSource('spot', s.id); });
      if (indoor.length || warm.length || alsoSpots.length) {
        return {
          text: (placeLabel ? '在' + placeLabel + '遇到下雨或太晒，把行程换成「手艺 + 热汤」：\n' : '下雨或太晒的时候，把行程换成「手艺 + 热汤」：\n') + lines([
            indoor.length ? '· 看手艺：' + indoor.map(function (c) { return c.name; }).join('、') : '',
            warm.length ? '· 暖胃：' + warm.map(function (f) { return f.name + (f.city ? '（' + f.city + '）' : ''); }).join('、') : '',
            alsoSpots.length ? '· 就近逛：' + alsoSpots.map(function (s) { return s.name; }).join('、') : ''
          ]) + '\n\n如果一定要出门，优先选离住处近的一处，别贪多。',
          sources: sources
        };
      }
    }
    // 9. 季节 / 当季 / 物产
    if (/(现在|当季|季节|时令|几月|这个月|本月|应季|水果|物产|特产)/.test(t)) {
      var prodPool = DATA.products;
      if (place.provinces.length) {
        var placeProds = DATA.products.filter(function (p) {
          return place.provinces.some(function (pv) { return (pv.id && p.provinceId === pv.id) || p.province === pv.name; });
        });
        if (placeProds.length) prodPool = placeProds;
      }
      var seasonal = prodPool.filter(function (p) { return inMonth(p, month); });
      var usedMonth = month;
      for (var off = 1; off <= 11 && !seasonal.length && prodPool.length; off++) {
        usedMonth = ((month - 1 + off) % 12) + 1;
        seasonal = prodPool.filter(function (p) { return inMonth(p, usedMonth); });
      }
      seasonal.slice(0, 3).forEach(function (p) { addSource('product', p.id); });
      var pickPool = placeSpots.length ? placeSpots : DATA.spots;
      var picks = topSpots(pickPool, 3);
      picks.forEach(function (s) { addSource('spot', s.id); });
      return {
        text: (seasonal.length ? '现在是 ' + month + ' 月，' + (usedMonth === month ? '' : '最近应季的是 ' + usedMonth + ' 月，') + (placeLabel || '岭南') + '当季物产：' + seasonal.map(function (p) { return p.name + (p.origin ? '（' + p.origin + '）' : ''); }).join('、') + '。' : (placeLabel || '') + '物产的应季时间还在整理中。')
          + (picks.length ? '\n这个时节口碑最稳的目的地：' + picks.map(function (s) { return s.name + (s.best ? '（最佳 ' + s.best + '）' : ''); }).join('、') + '。' : ''),
        sources: sources
      };
    }
    // 10. 免费 / 省钱
    if (/(免费|省钱|便宜|预算|穷游|不贵|性价比)/.test(t)) {
      var freePool = placeSpots.length ? placeSpots : DATA.spots;
      var freeSpots = freePool.filter(function (s) { return /免费|古镇|古城|城市|公园|银滩|步行街/.test(s.tags.join(' ') + s.name + s.desc) || s.days === 1; });
      if (!freeSpots.length) freeSpots = topSpots(freePool, 3);
      var cheapPool = placeFoods.length ? placeFoods : DATA.foods;
      var cheap = cheapPool.slice().sort(function (a, b) { return (parseInt(str(a.price).replace(/[^\d]/g, ''), 10) || 99) - (parseInt(str(b.price).replace(/[^\d]/g, ''), 10) || 99); }).slice(0, 2);
      freeSpots.slice(0, 3).forEach(function (s) { addSource('spot', s.id); });
      cheap.forEach(function (f) { addSource('food', f.id); });
      return {
        text: '想省预算，重点放在「少挪窝、多走路」：\n' + lines([
          freeSpots.length ? '· 好逛不贵：' + freeSpots.slice(0, 4).map(function (s) { return s.name + (s.city ? '（' + s.city + '）' : ''); }).join('、') : '',
          cheap.length ? '· 吃得实在：' + cheap.map(function (f) { return f.name + (f.price ? '（' + f.price + '）' : ''); }).join('、') : ''
        ]) + '\n\n把同一座城市里的点位放在同一天，交通费自然就下来了。',
        sources: sources
      };
    }
    // 11. 省区 / 城市 / 具体景点
    if (hasPlace) {
      if (placeSpots.length || placeFoods.length || placeCulture.length) {
        topSpots(placeSpots, 3).forEach(function (s) { addSource('spot', s.id); });
        placeFoods.slice(0, 2).forEach(function (f) { addSource('food', f.id); });
        placeCulture.slice(0, 1).forEach(function (c) { addSource('culture', c.id); });
        placeRoutes.slice(0, 1).forEach(function (r) { addSource('route', r.id); });
        var pv0 = place.provinces[0] || null;
        return {
          text: '说到' + placeLabel + '：\n' + lines([
            placeSpots.length ? '· 去走走：' + placeSpots.slice(0, 6).map(function (s) { return s.name + (s.subtitle ? '（' + s.subtitle + '）' : ''); }).join('、') : '',
            placeFoods.length ? '· 去尝尝：' + placeFoods.slice(0, 4).map(function (f) { return f.name + (f.flavor ? '（' + f.flavor + '）' : ''); }).join('、') : '',
            placeCulture.length ? '· 去体验：' + placeCulture.slice(0, 3).map(function (c) { return c.name + (c.category ? '（' + c.category + '）' : ''); }).join('、') : '',
            placeRoutes.length ? '· 顺路路线：' + placeRoutes.slice(0, 2).map(function (r) { return r.name + '（' + (r.days ? r.days + ' 天' : '主题线') + '）'; }).join('、') : '',
            pv0 && pv0.tagline ? '· 一句话印象：' + pv0.tagline : ''
          ]) + '\n\n点来源卡，或直接在「岭南地图」里点选省区，可以只看这里的目的地。',
          sources: sources
        };
      }
      if (place.provinces.length) {
        var pvx = place.provinces[0];
        var fallback = topSpots(DATA.spots, 3);
        fallback.forEach(function (s) { addSource('spot', s.id); });
        return {
          text: '说到' + pvx.name + '：\n' + lines([
            pvx.tagline ? '· 一句话印象：' + pvx.tagline : '',
            pvx.desc ? '· ' + pvx.desc : '',
            '· 图鉴里' + pvx.name + '的景点与美食条目还在补充中，先给你几处南方口碑目的地：' + fallback.map(function (s) { return s.name; }).join('、')
          ]) + '\n\n也可以问我「' + fallback[0].name + '」或「' + pvx.name + '怎么玩」。',
          sources: sources
        };
      }
      var sp = place.spots[0];
      addSource('spot', sp.id);
      var relRoute = DATA.routes.filter(function (r) { return (r.stops || []).indexOf(sp.id) > -1; })[0];
      if (relRoute) addSource('route', relRoute.id);
      var sameCity = DATA.spots.filter(function (s) { return s.id !== sp.id && s.city && s.city === sp.city; }).slice(0, 2);
      sameCity.forEach(function (s) { addSource('spot', s.id); });
      return {
        text: '说到「' + sp.name + '」：\n' + lines([
          sp.subtitle ? '· 一句话：' + sp.subtitle : '',
          sp.desc ? '· 看点：' + sp.desc : '',
          sp.best || sp.duration ? '· 最佳时节与时长：' + [sp.best, sp.duration].filter(Boolean).join('｜') : '',
          sp.tips ? '· 小贴士：' + sp.tips : '',
          relRoute ? '· 所在路线：' + relRoute.name + '（' + (relRoute.days ? relRoute.days + ' 天' : '主题线') + '）' : '',
          sameCity.length ? '· 同城顺路：' + sameCity.map(function (s) { return s.name; }).join('、') : ''
        ]) + '\n\n点来源卡可以在地图或详情里继续看。',
        sources: sources
      };
    }
    // 12. 兜底
    var fallbackSpots = topSpots(DATA.spots, 3);
    fallbackSpots.forEach(function (s) { addSource('spot', s.id); });
    return {
      text: '这个问题我还在学。不过我可以先帮你做这些：\n· 规划几天行程（问「3 天怎么玩广西」「广东怎么玩」）\n· 推荐必吃美食、非遗民俗与当季物产\n· 按海边、山水、亲子、雨天、省钱挑目的地\n· 查某个省区或城市有什么好玩的\n\n先去这几处口碑最稳的地方看看：' + (fallbackSpots.length ? fallbackSpots.map(function (s) { return s.name; }).join('、') : '（数据加载中）'),
      sources: sources
    };
  }

  /* ------------------------------ 联网搜索（BYOK：博查 / Tavily / Serper） ------------------------------ */
  var WS_PROVIDERS = {
    bocha: { name: '博查 Bocha', host: 'api.bochaai.com', hint: '中文网页搜索，Key 在 open.bochaai.com 申请' },
    tavily: { name: 'Tavily', host: 'api.tavily.com', hint: '全球网页搜索，Key 在 tavily.com 申请' },
    serper: { name: 'Serper', host: 'google.serper.dev', hint: 'Google 搜索结果，Key 在 serper.dev 申请' }
  };
  var wsState = { on: false, provider: 'bocha', key: '' };
  var wsModalCfg = null, wsBusy = false, wsSeq = 0;
  function wsLoad() {
    var c = lsGet('ln_search_cfg_v1', null);
    if (c && typeof c === 'object') {
      wsState.provider = WS_PROVIDERS[c.provider] ? c.provider : 'bocha';
      wsState.key = typeof c.key === 'string' ? c.key : '';
    }
    wsState.on = !!lsGet('ln_search_on_v1', false) && !!wsState.key;
  }
  function wsSave() {
    lsSet('ln_search_cfg_v1', { provider: wsState.provider, key: wsState.key });
    lsSet('ln_search_on_v1', !!wsState.on);
  }
  function wsMeta(p) { return WS_PROVIDERS[p] || WS_PROVIDERS.bocha; }
  function updateChatWebUI() {
    var tgl = $('#chatWebToggle'), st = $('#chatWebState'), prov = $('#chatWebProvider'), input = $('#chatInput');
    var meta = wsMeta(wsState.provider);
    if (tgl) { tgl.setAttribute('aria-pressed', wsState.on ? 'true' : 'false'); tgl.classList.toggle('is-on', !!wsState.on); }
    if (st) st.textContent = wsState.on ? '开' : '关';
    if (prov) prov.textContent = meta.name + (wsState.key ? ' · 已配置' : ' · 需 Key');
    if (input) input.placeholder = wsState.on ? '联网搜索已开启，问我：桂林 1 月天气 / 春节活动 / 开放时间…' : '问我：3 天怎么玩岭南？';
  }
  function wsSetStatus(text, kind) {
    var n = $('#searchStatus'); if (!n) return;
    n.textContent = text || '';
    n.className = 'search-status' + (kind ? ' is-' + kind : '');
  }
  function wsFormValues() {
    var p = $('#searchProvider'), k = $('#searchKey');
    return { provider: p ? p.value : wsState.provider, key: k ? k.value.trim() : wsState.key };
  }
  function wsOpenCfg() {
    var modal = $('#searchModal'); if (!modal || wsModalCfg) return;
    var p = $('#searchProvider'), k = $('#searchKey');
    if (p) p.value = wsState.provider;
    if (k) k.value = wsState.key;
    var hint = $('#searchKeyHint');
    if (hint) hint.textContent = wsMeta(wsState.provider).name + '：' + wsMeta(wsState.provider).hint + '。Key 只保存在当前浏览器。';
    wsSetStatus(wsState.key ? '已在本机保存 Key（' + wsMeta(wsState.provider).name + '），可点「测试连接」验证。' : '尚未配置 Key。公开站点无法替所有访客保管 Key，请填入你自己的搜索 API Key。', '');
    modal.hidden = false;
    wsModalCfg = { root: $('.modal-panel', modal) || modal, initialFocus: k || $('#searchModalClose'), close: wsCloseCfg };
    pushLayer(wsModalCfg);
  }
  function wsCloseCfg() {
    if (!wsModalCfg) return;
    var modal = $('#searchModal'); var cfg = wsModalCfg; wsModalCfg = null;
    if (modal) modal.hidden = true;
    popLayer(cfg);
  }
  function wsClean(s, max) {
    var t = String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (max && t.length > max) t = t.slice(0, max - 1) + '…';
    return t;
  }
  function wsHost(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function wsOk(r) {
    if (!r || !r.title || !r.url || String(r.url).length > 2048) return false;
    try {
      var u = new URL(r.url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      if (u.username || u.password) return false;
      r.url = u.href;
      return true;
    } catch (e) { return false; }
  }
  function wsFetchJson(url, options, ms) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 10000);
    var opts = options || {};
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) { var e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
      return res.json();
    }, function (err) { clearTimeout(timer); throw err; });
  }
  function wsSearch(provider, key, query) {
    provider = WS_PROVIDERS[provider] ? provider : 'bocha';
    if (!key) { var e0 = new Error('NO_KEY'); e0.noKey = true; return Promise.reject(e0); }
    if (provider === 'bocha') {
      return wsFetchJson('https://api.bochaai.com/v1/web-search', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query, summary: true, freshness: 'noLimit', count: 5 })
      }, 11000).then(function (j) {
        var data = (j && j.data) ? j.data : (j || {});
        var wp = data.webPages || data.web_pages || (j && j.webPages) || {};
        var arr = Array.isArray(wp.value) ? wp.value : [];
        var results = arr.map(function (x) {
          return { title: wsClean(x.name || x.title, 90), url: x.url || '', snippet: wsClean(x.snippet || x.summary || x.content, 180), source: wsClean(x.siteName || '', 24) || wsHost(x.url), date: wsClean(x.datePublished || '', 16) };
        }).filter(wsOk).slice(0, 4);
        return { provider: provider, label: '博查 Bocha', results: results };
      });
    }
    if (provider === 'tavily') {
      return wsFetchJson('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: key, query: query, search_depth: 'basic', max_results: 5, include_answer: true })
      }, 11000).then(function (j) {
        var results = (j.results || []).map(function (x) {
          return { title: wsClean(x.title, 90), url: x.url || '', snippet: wsClean(x.content, 180), source: wsHost(x.url), date: wsClean(x.published_date || '', 16) };
        }).filter(wsOk).slice(0, 4);
        return { provider: provider, label: 'Tavily', answer: wsClean(j.answer || '', 220), results: results };
      });
    }
    return wsFetchJson('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: query, num: 5, hl: 'zh-cn', gl: 'cn' })
    }, 11000).then(function (j) {
      var results = (j.organic || []).map(function (x) {
        return { title: wsClean(x.title, 90), url: x.link || '', snippet: wsClean(x.snippet, 180), source: wsHost(x.link), date: wsClean(x.date || '', 16) };
      }).filter(wsOk).slice(0, 4);
      var ab = j.answerBox || {};
      return { provider: provider, label: 'Serper', answer: wsClean(ab.answer || ab.snippet || '', 220), results: results };
    });
  }
  function wsErrText(err) {
    if (err && err.noKey) return '还没有配置搜索 API Key。';
    var st = err && err.status;
    if (st === 401 || st === 403) return 'API Key 无效或无权限，请点「设置 Key」检查。';
    if (st === 429) return '搜索服务请求太频繁或额度已用完，请稍后再试。';
    if (st === 400) return '搜索参数被拒绝（HTTP 400），请换一个问法或检查服务配置。';
    if (st) return '搜索服务返回错误（HTTP ' + st + '），请稍后再试。';
    if (err && (err.name === 'AbortError' || /abort|timeout|timed out/i.test(String(err.message || '')))) return '联网搜索超时，请检查网络后重试。';
    return '联网搜索请求失败：请检查网络、Key 是否有效，或稍后再试。';
  }
  function wsQueryOk(t) {
    if (!t || t.length < 2) return false;
    return !/^(?:你好|您好|嗨|哈喽|hi|hello|在吗|阿桂|小导游|帮助|help)[\s!！。.？?]*$/i.test(t);
  }
  function wsPopupNote(text) {
    var msgs = $('#chatMessages'); if (!msgs) return;
    addMsg('bot', text, []);
    scrollChat();
  }
  function wsRunInChat(query) {
    if (!wsState.on) return;
    var key = (wsState.key || '').trim();
    if (!key) { wsPopupNote('联网搜索需要先配置搜索 API Key：点上方「设置 Key」，填入博查 / Tavily / Serper 的 Key 即可（只保存在本机浏览器）。'); return; }
    var msgs = $('#chatMessages'); if (!msgs) return;
    var token = ++wsSeq;
    var bubble = el('div', { class: 'msg msg-bot msg-web' });
    bubble.appendChild(el('div', { class: 'web-search-head' }, [
      el('span', { class: 'web-badge', text: '联网搜索' }),
      el('span', { class: 'web-status', text: '正在搜索「' + wsClean(query, 48) + '」…' })
    ]));
    msgs.appendChild(bubble);
    while (msgs.children.length > CHAT_MAX_MSGS) msgs.removeChild(msgs.firstChild);
    scrollChat();
    wsSearch(wsState.provider, key, query).then(function (res) {
      if (token !== wsSeq) return;
      clear(bubble);
      bubble.appendChild(el('div', { class: 'web-search-head' }, [
        el('span', { class: 'web-badge', text: '联网搜索 · ' + res.label }),
        el('span', { class: 'web-query', text: '「' + wsClean(query, 40) + '」' })
      ]));
      if (res.answer) bubble.appendChild(el('p', { class: 'web-summary', text: res.answer }));
      if (!res.results.length) {
        bubble.appendChild(el('p', { class: 'web-note', text: '没有找到相关结果，换个关键词再试试。' }));
      } else {
        var list = el('div', { class: 'web-list' });
        res.results.forEach(function (r) {
          var a = el('a', { class: 'web-result', href: r.url, target: '_blank', rel: 'noopener noreferrer' });
          a.appendChild(el('span', { class: 'web-result-title', text: r.title }));
          var meta = [r.source || wsHost(r.url), r.date].filter(Boolean).join(' · ');
          if (meta) a.appendChild(el('span', { class: 'web-result-src', text: meta }));
          if (r.snippet) a.appendChild(el('span', { class: 'web-result-snippet', text: r.snippet }));
          list.appendChild(a);
        });
        bubble.appendChild(list);
        bubble.appendChild(el('p', { class: 'web-note', text: '以上为实时搜索结果，开放时间 / 票价 / 天气等请以官方最新公告为准。' }));
      }
      scrollChat();
    }).catch(function (err) {
      if (token !== wsSeq) return;
      clear(bubble);
      bubble.appendChild(el('div', { class: 'web-search-head' }, [
        el('span', { class: 'web-badge', text: '联网搜索' }),
        el('span', { class: 'web-status', text: '搜索未完成' })
      ]));
      var wrap = el('div', { class: 'web-error' });
      wrap.appendChild(document.createTextNode(wsErrText(err)));
      wrap.appendChild(el('span', { class: 'web-error-hint', text: '可点上方「设置 Key」检查或更换服务；也可以关闭联网搜索，继续使用离线图鉴问答。' }));
      bubble.appendChild(wrap);
      scrollChat();
    });
  }
  function wsInit() {
    wsLoad();
    updateChatWebUI();
    var tgl = $('#chatWebToggle');
    if (tgl) tgl.addEventListener('click', function () {
      if (!wsState.on) {
        if (!(wsState.key || '').trim()) {
          wsOpenCfg();
          wsSetStatus('开启联网搜索需要一个搜索 API Key（博查 / Tavily / Serper）。填好后点「保存并开启」。', 'err');
          return;
        }
        wsState.on = true;
        wsSave(); updateChatWebUI();
        toast('联网搜索已开启 · ' + wsMeta(wsState.provider).name);
        return;
      }
      wsState.on = false; wsSave(); updateChatWebUI();
      toast('联网搜索已关闭');
    });
    var cfgBtn = $('#chatSearchCfgBtn'); if (cfgBtn) cfgBtn.addEventListener('click', wsOpenCfg);
    var closeBtn = $('#searchModalClose'); if (closeBtn) closeBtn.addEventListener('click', wsCloseCfg);
    var modal = $('#searchModal'); if (modal) modal.addEventListener('click', function (e) {
      if (e.target && e.target.getAttribute && e.target.getAttribute('data-close') === 'search') wsCloseCfg();
    });
    var saveBtn = $('#searchSaveBtn');
    if (saveBtn) saveBtn.addEventListener('click', function () {
      var v = wsFormValues();
      if (!v.key) { wsSetStatus('请填写 API Key（只保存在本机浏览器）。', 'err'); var k = $('#searchKey'); if (k) k.focus(); return; }
      wsState.provider = WS_PROVIDERS[v.provider] ? v.provider : 'bocha';
      wsState.key = v.key; wsState.on = true;
      wsSave(); updateChatWebUI();
      wsSetStatus('已保存并开启联网搜索（' + wsMeta(wsState.provider).name + '）。', 'ok');
      toast('联网搜索已开启'); wsCloseCfg();
    });
    var testBtn = $('#searchTestBtn');
    if (testBtn) testBtn.addEventListener('click', function () {
      if (wsBusy) return;
      var v = wsFormValues();
      if (!v.key) { wsSetStatus('请先填写 API Key 再测试。', 'err'); return; }
      wsBusy = true; testBtn.disabled = true; wsSetStatus('正在测试连接…', '');
      wsSearch(v.provider, v.key, '桂林漓江 旅游').then(function (res) {
        wsSetStatus('连接成功 · ' + res.label + ' 返回 ' + res.results.length + ' 条结果' + (res.results[0] ? '（首条：' + res.results[0].title + '）' : ''), 'ok');
      }).catch(function (err) {
        wsSetStatus('测试失败：' + wsErrText(err), 'err');
      }).then(function () { wsBusy = false; testBtn.disabled = false; });
    });
    var clearBtn = $('#searchClearBtn');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      wsState.key = ''; wsState.on = false; wsSave(); updateChatWebUI();
      var k = $('#searchKey'); if (k) k.value = '';
      wsSetStatus('已清除本机保存的 API Key，联网搜索已关闭。', 'ok');
    });
    var provSel = $('#searchProvider');
    if (provSel) provSel.addEventListener('change', function () {
      var meta = wsMeta(provSel.value);
      var hint = $('#searchKeyHint'); if (hint) hint.textContent = meta.name + '：' + meta.hint + '。Key 只保存在当前浏览器。';
      wsSetStatus('已选择 ' + meta.name + '（' + meta.hint + '）。', '');
    });
  }

  function initAguDance(c) {
    var launcher = c && c.launcher;
    if (!launcher) return;
    var fig = launcher.querySelector('.chat-launcher-fig');
    var tip = launcher.querySelector('.chat-launcher-tip');
    if (!fig) return;
    var STATIC_SRC = fig.getAttribute('src') || '';
    var DANCE_SRC = 'assets/img/guide-agu-dance.webp';
    if (!STATIC_SRC) return;
    var PHRASES = [
      '右键我，跳支舞给你看～',
      '嘿～要一起跳竹竿舞吗？',
      '绣球抛给你！',
      '三月三，唱山歌咯～',
      '点我问路，我带你逛岭南',
      '我在等你去广西玩呢'
    ];
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var dancing = false, danceTimer = null, tipTimer = null, idleTimer = null, phraseIdx = 0, preloaded = false;

    function preloadDance() {
      if (preloaded) return;
      preloaded = true;
      try { var im = new Image(); im.src = DANCE_SRC; } catch (e) {}
    }
    function say(text, hold) {
      if (!tip) return;
      tip.textContent = text;
      launcher.classList.remove('is-tip-off');
      launcher.classList.add('is-talking');
      if (tipTimer) clearTimeout(tipTimer);
      tipTimer = setTimeout(function () {
        launcher.classList.remove('is-talking');
        if (window.scrollY > 140) launcher.classList.add('is-tip-off');
      }, hold || 2800);
    }
    function stopDance() {
      if (danceTimer) { clearTimeout(danceTimer); danceTimer = null; }
      if (!dancing) return;
      dancing = false;
      launcher.classList.remove('is-dancing');
      fig.src = STATIC_SRC;
    }
    function dance(text, hold) {
      if (state.chat.open) return;
      preloadDance();
      var reduce = !!(mq && mq.matches);
      if (!reduce) {
        dancing = true;
        launcher.classList.add('is-dancing');
        fig.src = DANCE_SRC;
        if (danceTimer) clearTimeout(danceTimer);
        danceTimer = setTimeout(stopDance, 2300);
      }
      if (text) say(text, hold || 2800);
    }
    function nextPhrase() {
      phraseIdx = (phraseIdx + 1) % PHRASES.length;
      return PHRASES[phraseIdx];
    }

    launcher.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      dance(nextPhrase(), 3000);
    });
    launcher.addEventListener('pointerenter', preloadDance, { once: true });
    launcher.addEventListener('touchstart', preloadDance, { once: true, passive: true });

    function scheduleIdle() {
      if (idleTimer) clearTimeout(idleTimer);
      if (mq && mq.matches) return;
      var delay = 24000 + Math.random() * 18000;
      idleTimer = setTimeout(function () {
        if (!state.chat.open && !document.hidden && !dancing) dance(null, 0);
        scheduleIdle();
      }, delay);
    }
    scheduleIdle();
    document.addEventListener('visibilitychange', function () { if (document.hidden) stopDance(); });
  }

  function initChat() {
    ensureChatBadge();
    wsInit();
    var c = chatEls();
    if (c.launcher) c.launcher.addEventListener('click', function () { if (state.chat.open) closeChat(); else openChat(); });
    if (c.launcher) {
      var tipOff = function () { if (window.scrollY > 140) c.launcher.classList.add('is-tip-off'); };
      window.addEventListener('scroll', tipOff, { passive: true });
      tipOff();
    }
    initAguDance(c);
    var closeBtn = $('#chatClose');
    if (closeBtn) closeBtn.addEventListener('click', closeChat);
    if (c.form) c.form.addEventListener('submit', function (e) { e.preventDefault(); sendChat(c.input ? c.input.value : ''); });
    buildQuick(c.quick);
  }

  /* ------------------------------ 背景音乐 ------------------------------ */
  function initMusic() {
    var audio = $('#bgm'), btn = $('#musicBtn'), footBtn = $('#footMusicBtn');
    if (!audio) return;
    audio.volume = 0.35;
    var available = true, playing = false, wantPlay = false;
    function sync() {
      if (btn) {
        btn.classList.toggle('is-playing', playing);
        btn.classList.toggle('is-unavailable', !available);
        btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
        btn.setAttribute('aria-label', playing ? '暂停背景音乐' : (available ? '播放背景音乐' : '背景音乐不可用'));
      }
      if (footBtn) {
        footBtn.classList.toggle('is-playing', playing);
        footBtn.classList.toggle('is-unavailable', !available);
        footBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
        footBtn.textContent = available ? (playing ? '背景音乐 · 开' : '背景音乐 · 关') : '背景音乐 · 不可用';
      }
    }
    audio.addEventListener('error', function () {
      available = false;
      if (wantPlay) { playing = false; wantPlay = false; toast('背景音乐暂不可用', 'error'); }
      sync();
    });
    function toggle() {
      if (!available) { toast('背景音乐暂不可用', 'error'); sync(); return; }
      if (playing) {
        wantPlay = false;
        try { audio.pause(); } catch (e) {}
        playing = false; sync();
        return;
      }
      wantPlay = true;
      try {
        var p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(function () { if (wantPlay) { playing = true; sync(); } })
            .catch(function () { if (wantPlay) { available = false; playing = false; wantPlay = false; toast('背景音乐暂不可用', 'error'); sync(); } });
        } else { playing = true; sync(); }
      } catch (e) { available = false; playing = false; wantPlay = false; toast('背景音乐暂不可用', 'error'); sync(); }
    }
    audio.addEventListener('playing', function () { if (wantPlay) { playing = true; sync(); } });
    audio.addEventListener('pause', function () { if (!wantPlay) { playing = false; sync(); } });
    if (btn) btn.addEventListener('click', toggle);
    if (footBtn) footBtn.addEventListener('click', toggle);
    try {
      if (window.fetch) {
        window.fetch('assets/audio/bgm.mp3', { method: 'HEAD' }).then(function (res) {
          if (!res || !res.ok) { available = false; sync(); }
        }).catch(function () {});
      }
    } catch (e) {}
    sync();
  }

  /* ------------------------------ 启动 ------------------------------ */
  function init() {
    safe('site', initSiteCopy);
    safe('header', initHeader);
    safe('mobilenav', initMobileNav);
    safe('carousel', initCarousel);
    safe('map', initMap);
    safe('scenic', initScenic);
    safe('culture', initCulture);
    safe('food', initFood);
    safe('products', initProducts);
    safe('quiz', initQuiz);
    safe('detail', initDetail);
    safe('plan', initPlan);
    safe('palette', initPalette);
    safe('auth', initAuth);
    safe('credits', initCredits);
    safe('chat', initChat);
    safe('music', initMusic);
    safe('reveal', function () { syncFavButtons(); revealAll(document); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
