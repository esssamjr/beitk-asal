/* بيتك أسهل — storefront */
(function () {
  'use strict';

  /* ---------- config ---------- */
  var CSV_URL = 'products.csv';
  var FREE_SHIP_MIN = 999;   /* free delivery from this subtotal */
  var META_PIXEL_ID = '';    /* left blank until Ahmed sends the Pixel ID */

  /* fallback catalogue: used only if the sheet cannot be reached,
     so the page never renders empty */
  var FALLBACK = [
    { name: 'ماكينة الحشو', desc: '', image: '', options: [{ label: 'واحدة', price: 499 }, { label: 'اتنين', price: 649 }] },
    { name: 'المفصلة', desc: '', image: '', options: [{ label: 'اتنين', price: 649 }] },
    { name: 'الاسبراي', desc: '', image: '', options: [{ label: '٣ عبوات', price: 599 }] },
    { name: 'القطاعة', desc: '', image: '', options: [{ label: 'واحدة', price: 499 }] },
    { name: 'المناديل', desc: '', image: '', options: [{ label: 'اتنين', price: 499 }, { label: 'تلاتة', price: 599 }] }
  ];

  /* ---------- shipping ---------- */
  var TIERS = [
    { fee: 95, label: 'القاهرة والجيزة والإسكندرية', govs: ['القاهرة', 'الجيزة', 'الإسكندرية'] },
    { fee: 100, label: 'الدلتا والقناة', govs: ['القليوبية', 'الدقهلية', 'الغربية', 'المنوفية', 'الشرقية', 'كفر الشيخ', 'البحيرة', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس'] },
    { fee: 105, label: 'الصعيد والمناطق البعيدة', govs: ['الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد', 'مطروح', 'شمال سيناء', 'جنوب سيناء'] }
  ];
  var GOV_FEE = {};
  TIERS.forEach(function (t) { t.govs.forEach(function (g) { GOV_FEE[g] = t.fee; }); });

  var DEFAULT_DESC = 'من تشكيلة بيتك أسهل. الدفع عند الاستلام، والتوصيل 2-5 أيام عمل.';

  /* ---------- state ---------- */
  var PRODUCTS = FALLBACK.slice();
  var loaded = false;
  var CART = readCart();
  var LAST_ORDER = null;
  var app = document.getElementById('app');

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return Number(n || 0).toLocaleString('en-US') + ' ج.م'; }
  function track(event, data) {
    try { if (META_PIXEL_ID && window.fbq) window.fbq('track', event, data || {}); } catch (e) {}
  }
  function freeShip(sub) { return sub >= FREE_SHIP_MIN; }
  function key(p) { return encodeURIComponent(p.name); }
  function findProduct(k) {
    for (var i = 0; i < PRODUCTS.length; i++) { if (key(PRODUCTS[i]) === k) return PRODUCTS[i]; }
    return null;
  }
  function digits(s) {
    return String(s || '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------- cart ---------- */
  function readCart() {
    try {
      var raw = localStorage.getItem('ba_cart_v1');
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveCart() {
    try { localStorage.setItem('ba_cart_v1', JSON.stringify(CART)); } catch (e) {}
    paintCount();
  }
  function paintCount() {
    var n = CART.reduce(function (a, i) { return a + i.qty; }, 0);
    var el = document.getElementById('cartCount');
    if (!el) return;
    el.textContent = n;
    el.classList.toggle('is-empty', n === 0);
  }
  function cartSubtotal() {
    return CART.reduce(function (a, i) { return a + i.price * i.qty; }, 0);
  }
  function addToCart(p, opt, qty) {
    var k = p.name + '|' + opt.label;
    var found = null;
    for (var i = 0; i < CART.length; i++) { if (CART[i].k === k) found = CART[i]; }
    if (found) { found.qty += qty; }
    else { CART.push({ k: k, name: p.name, option: opt.label, price: opt.price, qty: qty }); }
    saveCart();
  }

  /* ---------- products (catalogue comes from products.csv) ---------- */
  function parseCsv(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var firstLine = text.split(/\r?\n/)[0] || '';
    var sep = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
    var rows = [], row = [], field = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (inQ) {
        if (c === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i++; } else { inQ = false; }
        } else { field += c; }
      } else if (c === '"') { inQ = true; }
      else if (c === sep) { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c === '\r') { /* skip */ }
      else { field += c; }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.some(function (v) { return String(v).trim() !== ''; });
    });
  }

  function rowsToProducts(rows) {
    if (!rows || rows.length < 2) return null;
    var out = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i] || [];
      var get = function (n) { return String(r[n] === undefined || r[n] === null ? '' : r[n]).trim(); };
      var name = get(0);
      if (!name) continue;
      var options = [];
      var l1 = get(3), p1 = get(4), l2 = get(5), p2 = get(6);
      if (l1 && p1 && !isNaN(Number(p1))) options.push({ label: l1, price: Number(p1) });
      if (l2 && p2 && !isNaN(Number(p2))) options.push({ label: l2, price: Number(p2) });
      if (!options.length) continue;
      var sortRaw = get(7);
      var stockRaw = get(11);
      out.push({
        name: name,
        desc: get(1),
        image: normalizeImage(get(2)),
        image2: normalizeImage(get(8)),
        image3: normalizeImage(get(9)),
        video: get(10),
        stock: (stockRaw !== '' && !isNaN(Number(stockRaw))) ? Number(stockRaw) : null,
        options: options,
        sort: (sortRaw && !isNaN(Number(sortRaw))) ? Number(sortRaw) : 999,
        row: i + 1
      });
    }
    if (!out.length) return null;
    out.sort(function (a, b) { return a.sort - b.sort || a.row - b.row; });
    return out;
  }

  function normalizeImage(url) {
    if (!url) return '';
    if (!/^https?:\/\//i.test(url)) return url;
    var m = url.match(/drive\.google\.com\/file\/d\/([-\w]{10,})/) ||
            url.match(/drive\.google\.com\/open\?id=([-\w]{10,})/) ||
            url.match(/drive\.google\.com\/thumbnail\?id=([-\w]{10,})/) ||
            url.match(/docs\.google\.com\/[^\s]*[?&]id=([-\w]{10,})/);
    if (m) return 'https://lh3.googleusercontent.com/d/' + m[1] + '=w1200';
    return url;
  }

  function loadProducts(cb) {
    /* المنتجات بتيجي مدموجة جوه الصفحة وقت النشر (window.__PRODUCTS_CSV)
       ولو مش موجودة، بنقرا الملف زي الأول */
    if (typeof window !== 'undefined' && window.__PRODUCTS_CSV) {
      cb(rowsToProducts(parseCsv(window.__PRODUCTS_CSV)));
      return;
    }
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    var opts = { cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    fetch(CSV_URL + '?v=' + Date.now(), opts)
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
      .then(function (txt) { clearTimeout(timer); cb(rowsToProducts(parseCsv(txt))); })
      .catch(function () { clearTimeout(timer); cb(null); });
  }

  /* ---------- markup bits ---------- */
  var HOUSE = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 13 11 31v20h42V31z" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/><path d="M26 51V39h12v12" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function media(p) {
    var ph = '<div class="ph">' + HOUSE + '<div class="ph-name">' + esc(p.name) + '</div><div class="ph-tag">صورة المنتج</div></div>';
    if (p.image) {
      return ph + '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy" onerror="this.style.display=\'none\'">';
    }
    return ph;
  }
  function priceLine(p) {
    var first = p.options[0];
    var html = '<span class="price-now">' + money(first.price) + '</span>';
    if (p.options.length > 1) {
      html += '<span class="chip">' + esc(p.options[1].label) + ' بـ' + money(p.options[1].price) + '</span>';
    } else if (first.label && first.label !== 'واحدة') {
      html += '<span class="chip">' + esc(first.label) + '</span>';
    }
    return html;
  }

  /* ---------- views ---------- */
  function viewHome() {
    var cards = PRODUCTS.map(function (p) {
      return '' +
        '<article class="card">' +
          '<a class="thumb" href="#/p/' + key(p) + '" aria-label="' + esc(p.name) + '">' + media(p) + '</a>' +
          '<div class="card-body">' +
            '<h3 class="card-name"><a href="#/p/' + key(p) + '">' + esc(p.name) + '</a></h3>' +
            (p.desc ? '<p class="card-desc">' + esc(p.desc) + '</p>' : '') +
            '<div class="card-price">' + priceLine(p) + '</div>' +
            '<div class="card-actions"><a class="btn btn-gold btn-sm" href="#/p/' + key(p) + '">اطلب دلوقتي</a></div>' +
          '</div>' +
        '</article>';
    }).join('');

    var shipRows = TIERS.map(function (t) {
      return '<tr><td>' + esc(t.label) + '</td><td>' + esc(t.govs.join('، ')) + '</td><td class="ship-fee">' + t.fee + ' ج.م</td></tr>';
    }).join('');

    app.innerHTML = '' +
      '<section class="hero">' +
        '<span class="hero-kicker">دفع عند الاستلام</span>' +
        '<h1>كل حاجة لبيتك،<br>واطلب في دقيقة.</h1>' +
        '<p>اختار المنتج والعرض اللي يناسبك، ابعت طلبك من غير ما تكلم حد، وإحنا بنكلمك للتأكيد قبل الشحن.</p>' +
        '<button class="hero-cta" data-action="scroll-products">شوف المنتجات</button>' +
        '<div class="hero-badges">' +
          '<span class="hero-badge">الدفع عند الاستلام</span>' +
          '<span class="hero-badge">توصيل 2-5 أيام عمل</span>' +
          '<span class="hero-badge">بنكلمك للتأكيد قبل الشحن</span>' +
        '</div>' +
      '</section>' +

      '<section class="sec" id="products">' +
        '<div class="sec-head"><h2 class="sec-title">منتجاتنا</h2><span class="sec-note">' + PRODUCTS.length + ' منتجات</span></div>' +
        '<div class="grid">' + cards + '</div>' +
      '</section>' +

      '<section class="sec">' +
        '<div class="sec-head"><h2 class="sec-title">إزاي تطلب</h2></div>' +
        '<div class="steps">' +
          '<div class="step"><div class="step-n">1</div><h3>اختار المنتج والعرض</h3><p>كل منتج فيه العرض وسعره واضحين قدامك.</p></div>' +
          '<div class="step"><div class="step-n">2</div><h3>اكتب بياناتك</h3><p>الاسم، رقم الموبايل، المحافظة، والعنوان.</p></div>' +
          '<div class="step"><div class="step-n">3</div><h3>بنكلمك ونشحن</h3><p>بنتصل بيك للتأكيد، والدفع عند الاستلام.</p></div>' +
        '</div>' +
      '</section>' +

      '<section class="sec">' +
        '<div class="sec-head"><h2 class="sec-title">الشحن</h2><span class="sec-note">بيتحسب حسب المحافظة</span></div>' +
        '<div class="panel">' +
          '<table class="ship-table"><thead><tr><th>المنطقة</th><th>المحافظات</th><th>الشحن</th></tr></thead><tbody>' + shipRows + '</tbody></table>' +
          '<p class="micro">' + CHECK + ' التوصيل من 2 لـ 5 أيام عمل، والإجمالي بيظهر قبل ما تأكد الطلب.</p>' +
        '</div>' +
      '</section>' +

      '<section class="sec">' +
        '<div class="sec-head"><h2 class="sec-title">أسئلة سريعة</h2></div>' +
        faq('بدفع إزاي؟', 'الدفع عند الاستلام بس. مفيش أي دفع أونلاين ومفيش فيزا ولا محفظة.') +
        faq('التوصيل بياخد قد إيه؟', 'من 2 لـ 5 أيام عمل، حسب المحافظة.') +
        faq('بتوصلوا فين؟', 'كل محافظات مصر، وسعر الشحن بيتحدد حسب المحافظة وبيظهر قبل تأكيد الطلب.') +
        faq('هتكلموني؟', 'أيوه، بنكلمك على رقمك للتأكيد قبل الشحن.') +
      '</section>';
    paintCount();
  }

  function faq(q, a) {
    return '<details class="faq"><summary>' + esc(q) + '</summary><p>' + esc(a) + '</p></details>';
  }

  function gallery(p) {
    var imgs = [p.image, p.image2, p.image3].filter(Boolean);
    var html = '<div class="pd-media">' + media(p) + '</div>';
    if (imgs.length > 1) {
      html += '<div class="thumbs">' + imgs.map(function (src, i) {
        return '<button type="button" class="thumb-b' + (i === 0 ? ' sel' : '') + '" data-action="gallery" data-src="' + esc(src) + '">' +
          '<img src="' + esc(src) + '" alt="" loading="lazy" onerror="this.parentNode.style.display=\'none\'"></button>';
      }).join('') + '</div>';
    }
    if (p.video) {
      html += '<div class="reel"><video src="' + esc(p.video) + '" controls playsinline preload="none" poster="' + esc(p.image || '') + '"></video></div>';
    }
    return html;
  }

  function stockNote(p) {
    if (p.stock === null || p.stock === undefined) return '';
    if (p.stock <= 0) return '<span class="chip chip-out">خلص من المخزون</span>';
    if (p.stock <= 5) return '<span class="chip chip-low">باقي ' + p.stock + ' بس</span>';
    return '<span class="chip">متوفر</span>';
  }

  function viewProduct(k) {
(function () {
  'use strict';

  /* ---------- config ---------- */
  var CSV_URL = 'products.csv';
  var FREE_SHIP_MIN = 999;   /* free delivery from this subtotal */
  var META_PIXEL_ID = '';    /* left blank until Ahmed sends the Pixel ID */

  /* fallback catalogue: used only if the sheet cannot be reached,
     so the page never renders empty */
  var FALLBACK = [
    { name: 'ماكينة الحشو', desc: '', image: '', options: [{ label: 'واحدة', price: 499 }, { label: 'اتنين', price: 649 }] },
    { name: 'المفصلة', desc: '', image: '', options: [{ label: 'اتنين', price: 649 }] },
    { name: 'الاسبراي', desc: '', image: '', options: [{ label: '٣ عبوات', price: 599 }] },
    { name: 'القطاعة', desc: '', image: '', options: [{ label: 'واحدة', price: 499 }] },
    { name: 'المناديل', desc: '', image: '', options: [{ label: 'اتنين', price: 499 }, { label: 'تلاتة', price: 599 }] }
  ];

  /* ---------- shipping ---------- */
  var TIERS = [
    { fee: 95, label: 'القاهرة والجيزة والإسكندرية', govs: ['القاهرة', 'الجيزة', 'الإسكندرية'] },
    { fee: 100, label: 'الدلتا والقناة', govs: ['القليوبية', 'الدقهلية', 'الغربية', 'المنوفية', 'الشرقية', 'كفر الشيخ', 'البحيرة', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس'] },
    { fee: 105, label: 'الصعيد والمناطق البعيدة', govs: ['الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد', 'مطروح', 'شمال سيناء', 'جنوب سيناء'] }
  ];
  var GOV_FEE = {};
  TIERS.forEach(function (t) { t.govs.forEach(function (g) { GOV_FEE[g] = t.fee; }); });

  var DEFAULT_DESC = 'من تشكيلة بيتك أسهل. الدفع عند الاستلام، والتوصيل 2-5 أيام عمل.';

  /* ---------- state ---------- */
  var PRODUCTS = FALLBACK.slice();
  var loaded = false;
  var CART = readCart();
  var LAST_ORDER = null;
  var app = document.getElementById('app');

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return Number(n || 0).toLocaleString('en-US') + ' ج.م'; }
  function track(event, data) {
    try { if (META_PIXEL_ID && window.fbq) window.fbq('track', event, data || {}); } catch (e) {}
  }
  function freeShip(sub) { return sub >= FREE_SHIP_MIN; }
  /* لينك قصير مقروء لكل منتج، متاخد من اسم صورة المنتج (images/spray-2.jpg => spray) */
  function slugOf(p) {
    var src = String((p && (p.image2 || p.image)) || '');
    var base = src.split('/').pop().replace(/\.[a-z0-9]+$/i, '').replace(/-\d+$/, '');
    base = base.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    return base || encodeURIComponent(p.name);
  }
  function key(p) { return slugOf(p); }
  function findProduct(k) {
    var kk = String(k || '');
    var dec = kk;
    try { dec = decodeURIComponent(kk); } catch (e) {}
    for (var i = 0; i < PRODUCTS.length; i++) {
      var p = PRODUCTS[i];
      if (slugOf(p) === dec || slugOf(p) === kk || encodeURIComponent(p.name) === kk) return p;
    }
    return null;
  }
  function digits(s) {
    return String(s || '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------- cart ---------- */
  function readCart() {
    try {
      var raw = localStorage.getItem('ba_cart_v1');
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveCart() {
    try { localStorage.setItem('ba_cart_v1', JSON.stringify(CART)); } catch (e) {}
    paintCount();
  }
  function paintCount() {
    var n = CART.reduce(function (a, i) { return a + i.qty; }, 0);
    var el = document.getElementById('cartCount');
    if (!el) return;
    el.textContent = n;
    el.classList.toggle('is-empty', n === 0);
  }
  function cartSubtotal() {
    return CART.reduce(function (a, i) { return a + i.price * i.qty; }, 0);
  }
  function addToCart(p, opt, qty) {
    var k = p.name + '|' + opt.label;
    var found = null;
    for (var i = 0; i < CART.length; i++) { if (CART[i].k === k) found = CART[i]; }
    if (found) { found.qty += qty; }
    else { CART.push({ k: k, name: p.name, option: opt.label, price: opt.price, qty: qty }); }
    saveCart();
  }

  /* ---------- products (catalogue comes from products.csv) ---------- */
  function parseCsv(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var firstLine = text.split(/\r?\n/)[0] || '';
    var sep = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
    var rows = [], row = [], field = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (inQ) {
        if (c === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i++; } else { inQ = false; }
        } else { field += c; }
      } else if (c === '"') { inQ = true; }
      else if (c === sep) { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c === '\r') { /* skip */ }
      else { field += c; }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.some(function (v) { return String(v).trim() !== ''; });
    });
  }

  function rowsToProducts(rows) {
    if (!rows || rows.length < 2) return null;
    var out = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i] || [];
      var get = function (n) { return String(r[n] === undefined || r[n] === null ? '' : r[n]).trim(); };
      var name = get(0);
      if (!name) continue;
      var options = [];
      var l1 = get(3), p1 = get(4), l2 = get(5), p2 = get(6);
      if (l1 && p1 && !isNaN(Number(p1))) options.push({ label: l1, price: Number(p1) });
      if (l2 && p2 && !isNaN(Number(p2))) options.push({ label: l2, price: Number(p2) });
      if (!options.length) continue;
      var sortRaw = get(7);
      var stockRaw = get(11);
      out.push({
        name: name,
        desc: get(1),
        image: normalizeImage(get(2)),
        image2: normalizeImage(get(8)),
        image3: normalizeImage(get(9)),
        video: get(10),
        stock: (stockRaw !== '' && !isNaN(Number(stockRaw))) ? Number(stockRaw) : null,
        options: options,
        sort: (sortRaw && !isNaN(Number(sortRaw))) ? Number(sortRaw) : 999,
        row: i + 1
      });
    }
    if (!out.length) return null;
    out.sort(function (a, b) { return a.sort - b.sort || a.row - b.row; });
    return out;
  }

  function normalizeImage(url) {
    if (!url) return '';
    if (!/^https?:\/\//i.test(url)) return url;
    var m = url.match(/drive\.google\.com\/file\/d\/([-\w]{10,})/) ||
            url.match(/drive\.google\.com\/open\?id=([-\w]{10,})/) ||
            url.match(/drive\.google\.com\/thumbnail\?id=([-\w]{10,})/) ||
            url.match(/docs\.google\.com\/[^\s]*[?&]id=([-\w]{10,})/);
    if (m) return 'https://lh3.googleusercontent.com/d/' + m[1] + '=w1200';
    return url;
  }

  function loadProducts(cb) {
    /* المنتجات بتيجي مدموجة جوه الصفحة وقت النشر (window.__PRODUCTS_CSV)
       ولو مش موجودة، بنقرا الملف زي الأول */
    if (typeof window !== 'undefined' && window.__PRODUCTS_CSV) {
      cb(rowsToProducts(parseCsv(window.__PRODUCTS_CSV)));
      return;
    }
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    var opts = { cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    fetch(CSV_URL + '?v=' + Date.now(), opts)
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
      .then(function (txt) { clearTimeout(timer); cb(rowsToProducts(parseCsv(txt))); })
      .catch(function () { clearTimeout(timer); cb(null); });
  }

  /* ---------- markup bits ---------- */
  var HOUSE = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 13 11 31v20h42V31z" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/><path d="M26 51V39h12v12" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function media(p) {
    var ph = '<div class="ph">' + HOUSE + '<div class="ph-name">' + esc(p.name) + '</div><div class="ph-tag">صورة المنتج</div></div>';
    if (p.image) {
      return ph + '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy" onerror="this.style.display=\'none\'">';
    }
    return ph;
  }
  function priceLine(p) {
    var first = p.options[0];
    var html = '<span class="price-now">' + money(first.price) + '</span>';
    if (p.options.length > 1) {
      html += '<span class="chip">' + esc(p.options[1].label) + ' بـ' + money(p.options[1].price) + '</span>';
    } else if (first.label && first.label !== 'واحدة') {
      html += '<span class="chip">' + esc(first.label) + '</span>';
    }
    return html;
  }

  /* ---------- views ---------- */
  function viewHome() {
    var cards = PRODUCTS.map(function (p) {
      return '' +
        '<article class="card">' +
          '<a class="thumb" href="#/p/' + key(p) + '" aria-label="' + esc(p.name) + '">' + media(p) + '</a>' +
          '<div class="card-body">' +
            '<h3 class="card-name"><a href="#/p/' + key(p) + '">' + esc(p.name) + '</a></h3>' +
            (p.desc ? '<p class="card-desc">' + esc(p.desc) + '</p>' : '') +
            '<div class="card-price">' + priceLine(p) + '</div>' +
            '<div class="card-actions"><a class="btn btn-gold btn-sm" href="#/p/' + key(p) + '">اطلب دلوقتي</a></div>' +
          '</div>' +
        '</article>';
    }).join('');

    var shipRows = TIERS.map(function (t) {
      return '<tr><td>' + esc(t.label) + '</td><td>' + esc(t.govs.join('، ')) + '</td><td class="ship-fee">' + t.fee + ' ج.م</td></tr>';
    }).join('');

    app.innerHTML = '' +
      '<section class="hero">' +
        '<span class="hero-kicker">دفع عند الاستلام</span>' +
        '<h1>كل حاجة لبيتك،<br>واطلب في دقيقة.</h1>' +
        '<p>اختار المنتج والعرض اللي يناسبك، ابعت طلبك من غير ما تكلم حد، وإحنا بنكلمك للتأكيد قبل الشحن.</p>' +
        '<button class="hero-cta" data-action="scroll-products">شوف المنتجات</button>' +
        '<div class="hero-badges">' +
          '<span class="hero-badge">الدفع عند الاستلام</span>' +
          '<span class="hero-badge">توصيل 2-5 أيام عمل</span>' +
          '<span class="hero-badge">بنكلمك للتأكيد قبل الشحن</span>' +
        '</div>' +
      '</section>' +

      '<section class="sec" id="products">' +
        '<div class="sec-head"><h2 class="sec-title">منتجاتنا</h2><span class="sec-note">' + PRODUCTS.length + ' منتجات</span></div>' +
        '<div class="grid">' + cards + '</div>' +
      '</section>' +

      '<section class="sec">' +
        '<div class="sec-head"><h2 class="sec-title">إزاي تطلب</h2></div>' +
        '<div class="steps">' +
          '<div class="step"><div class="step-n">1</div><h3>اختار المنتج والعرض</h3><p>كل منتج فيه العرض وسعره واضحين قدامك.</p></div>' +
          '<div class="step"><div class="step-n">2</div><h3>اكتب بياناتك</h3><p>الاسم، رقم الموبايل، المحافظة، والعنوان.</p></div>' +
          '<div class="step"><div class="step-n">3</div><h3>بنكلمك ونشحن</h3><p>بنتصل بيك للتأكيد، والدفع عند الاستلام.</p></div>' +
        '</div>' +
      '</section>' +

      '<section class="sec">' +
        '<div class="sec-head"><h2 class="sec-title">الشحن</h2><span class="sec-note">بيتحسب حسب المحافظة</span></div>' +
        '<div class="panel">' +
          '<table class="ship-table"><thead><tr><th>المنطقة</th><th>المحافظات</th><th>الشحن</th></tr></thead><tbody>' + shipRows + '</tbody></table>' +
          '<p class="micro">' + CHECK + ' التوصيل من 2 لـ 5 أيام عمل، والإجمالي بيظهر قبل ما تأكد الطلب.</p>' +
        '</div>' +
      '</section>' +

      '<section class="sec">' +
        '<div class="sec-head"><h2 class="sec-title">أسئلة سريعة</h2></div>' +
        faq('بدفع إزاي؟', 'الدفع عند الاستلام بس. مفيش أي دفع أونلاين ومفيش فيزا ولا محفظة.') +
        faq('التوصيل بياخد قد إيه؟', 'من 2 لـ 5 أيام عمل، حسب المحافظة.') +
        faq('بتوصلوا فين؟', 'كل محافظات مصر، وسعر الشحن بيتحدد حسب المحافظة وبيظهر قبل تأكيد الطلب.') +
        faq('هتكلموني؟', 'أيوه، بنكلمك على رقمك للتأكيد قبل الشحن.') +
      '</section>';
    paintCount();
  }

  function faq(q, a) {
    return '<details class="faq"><summary>' + esc(q) + '</summary><p>' + esc(a) + '</p></details>';
  }

  function gallery(p) {
    var imgs = [p.image, p.image2, p.image3].filter(Boolean);
    var html = '<div class="pd-media">' + media(p) + '</div>';
    if (imgs.length > 1) {
      html += '<div class="thumbs">' + imgs.map(function (src, i) {
        return '<button type="button" class="thumb-b' + (i === 0 ? ' sel' : '') + '" data-action="gallery" data-src="' + esc(src) + '">' +
          '<img src="' + esc(src) + '" alt="" loading="lazy" onerror="this.parentNode.style.display=\'none\'"></button>';
      }).join('') + '</div>';
    }
    if (p.video) {
      html += '<div class="reel"><video src="' + esc(p.video) + '" controls playsinline preload="none" poster="' + esc(p.image || '') + '"></video></div>';
    }
    return html;
  }

  function stockNote(p) {
    if (p.stock === null || p.stock === undefined) return '';
    if (p.stock <= 0) return '<span class="chip chip-out">خلص من المخزون</span>';
    if (p.stock <= 5) return '<span class="chip chip-low">باقي ' + p.stock + ' بس</span>';
    return '<span class="chip">متوفر</span>';
  }

  function viewProduct(k) {
    var p = findProduct(k);
    if (!p) { location.hash = '#/'; return; }
    var opts = p.options.map(function (o, i) {
      return '<div class="opt' + (i === 0 ? ' sel' : '') + '" data-action="pick-option" data-i="' + i + '" role="radio" aria-checked="' + (i === 0) + '" tabindex="0">' +
        '<span class="opt-name"><span class="opt-dot"></span>' + esc(o.label) + '</span>' +
        '<span class="opt-price">' + money(o.price) + '</span></div>';
    }).join('');

    app.innerHTML = '' +
      '<a class="back" href="#/">← رجوع للمنتجات</a>' +
      '<div class="pd">' +
        '<div class="pd-gallery">' + gallery(p) + '</div>' +
        '<div>' +
          '<h1>' + esc(p.name) + ' ' + stockNote(p) + '</h1>' +
          '<p class="pd-desc">' + esc(p.desc || DEFAULT_DESC) + '</p>' +
          '<span class="field-label">اختار العرض</span>' +
          '<div id="opts">' + opts + '</div>' +
          '<div class="buy-row">' +
            '<div class="qty"><button type="button" data-action="qty" data-d="-1" aria-label="أقل">−</button><span id="qty">1</span><button type="button" data-action="qty" data-d="1" aria-label="أكتر">+</button></div>' +
            '<div class="buy-total"><span id="lineTotal">' + money(p.options[0].price) + '</span><small>الإجمالي قبل الشحن</small></div>' +
          '</div>' +
          '<button class="btn btn-gold" data-action="order-now">اطلب دلوقتي</button>' +
          '<p class="micro">' + CHECK + ' الدفع عند الاستلام — التوصيل 2-5 أيام عمل</p>' +
          '<p class="micro">' + CHECK + ' بنكلمك للتأكيد قبل الشحن</p>' +
        '</div>' +
      '</div>' +
      '<div class="stickybuy">' +
        '<div><span class="sb-price" id="sbPrice">' + money(p.options[0].price) + '</span><small>الدفع عند الاستلام</small></div>' +
        '<button class="btn btn-gold" type="button" data-action="order-now">اطلب دلوقتي</button>' +
      '</div>';

    var state = { i: 0, qty: 1 };
    function paint() {
      var o = p.options[state.i];
      var t = document.getElementById('lineTotal');
      var q = document.getElementById('qty');
      if (t) t.textContent = money(o.price * state.qty);
      var sb = document.getElementById('sbPrice');
      if (sb) sb.textContent = money(o.price * state.qty);
      if (q) q.textContent = state.qty;
      Array.prototype.forEach.call(document.querySelectorAll('.opt'), function (el, i) {
        el.classList.toggle('sel', i === state.i);
        el.setAttribute('aria-checked', String(i === state.i));
      });
    }
    app.onclick = function (ev) {
      var t = ev.target.closest('[data-action]');
      if (!t) return;
      var a = t.getAttribute('data-action');
      if (a === 'pick-option') { state.i = Number(t.getAttribute('data-i')); paint(); }
      if (a === 'gallery') {
        var img = document.querySelector('.pd-media img');
        if (img) img.src = t.getAttribute('data-src');
        Array.prototype.forEach.call(document.querySelectorAll('.thumb-b'), function (b) {
          b.classList.toggle('sel', b === t);
        });
      }
      if (a === 'qty') {
        state.qty = Math.max(1, Math.min(20, state.qty + Number(t.getAttribute('data-d'))));
        paint();
      }
      if (a === 'order-now') {
        addToCart(p, p.options[state.i], state.qty);
        track('AddToCart', { content_name: p.name, value: p.options[state.i].price * state.qty, currency: 'EGP' });
        location.hash = '#/cart';
      }
    };
    paintCount();
    track('ViewContent', { content_name: p.name, value: p.options[0].price, currency: 'EGP' });
  }

  function crossSellHTML() {
    var inCart = {};
    CART.forEach(function (it) { inCart[it.name] = true; });
    var pick = null;
    for (var i = 0; i < PRODUCTS.length; i++) {
      if (!inCart[PRODUCTS[i].name]) { pick = PRODUCTS[i]; break; }
    }
    if (!pick) return '';
    return '<div class="panel cross" style="margin-bottom:16px">' +
      '<div class="cross-txt"><b>ضيف ده كمان</b><span>' + esc(pick.name) + ' — ' + money(pick.options[0].price) + '</span></div>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="cross-add" data-name="' + esc(pick.name) + '">أضف</button>' +
      '</div>';
  }

  function viewCart() {
    if (!CART.length) {
      app.innerHTML = '<a class="back" href="#/">← رجوع للمنتجات</a>' +
        '<div class="done"><h1>السلة فاضية</h1><p>اختار منتج من الصفحة الرئيسية وابدأ طلبك.</p>' +
        '<p style="margin-top:16px"><a class="btn btn-gold" href="#/" style="width:auto;padding:12px 22px">شوف المنتجات</a></p></div>';
      paintCount();
      return;
    }
    var items = CART.map(function (it, idx) {
      var p = null;
      for (var i = 0; i < PRODUCTS.length; i++) { if (PRODUCTS[i].name === it.name) p = PRODUCTS[i]; }
      return '<div class="cart-item">' +
        '<div class="ci-thumb">' + (p ? media(p) : '<div class="ph"></div>') + '</div>' +
        '<div class="ci-main">' +
          '<p class="ci-name">' + esc(it.name) + '</p>' +
          '<p class="ci-opt">' + esc(it.option) + '</p>' +
          '<div class="ci-bottom">' +
            '<div class="qty sm"><button type="button" data-action="cart-qty" data-i="' + idx + '" data-d="-1">−</button><span>' + it.qty + '</span><button type="button" data-action="cart-qty" data-i="' + idx + '" data-d="1">+</button></div>' +
            '<span class="ci-price">' + money(it.price * it.qty) + '</span>' +
          '</div>' +
          '<button class="ci-remove" type="button" data-action="cart-remove" data-i="' + idx + '">شيل من السلة</button>' +
        '</div>' +
      '</div>';
    }).join('');

    var govOptions = TIERS.map(function (t) {
      return '<optgroup label="' + esc(t.label + ' — ' + t.fee + ' ج.م') + '">' +
        t.govs.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + '</option>'; }).join('') +
        '</optgroup>';
    }).join('');

    app.innerHTML = '' +
      '<a class="back" href="#/">← كمّل تسوق</a>' +
      '<h1 style="font-size:22px;margin:0 0 14px">طلبك</h1>' +
      '<div class="panel" style="margin-bottom:16px">' + items + '</div>' +
      '<div class="shipbar" id="shipBar">' + shipBarHTML() + '</div>' +
      crossSellHTML() +
      '<div class="panel" style="margin-bottom:16px">' +
        '<h2 style="font-size:17px;margin:0 0 14px">بيانات التوصيل</h2>' +
        '<div class="form-grid">' +
          '<div class="field" id="f-name"><label for="i-name">الاسم</label><input id="i-name" type="text" autocomplete="name" placeholder="الاسم بالكامل"><span class="err">اكتب الاسم</span></div>' +
          '<div class="field" id="f-phone"><label for="i-phone">رقم الموبايل</label><input id="i-phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="01xxxxxxxxx"><span class="err">رقم غير صحيح — اكتب 11 رقم يبدأ ب 01</span></div>' +
          '<div class="field" id="f-gov"><label for="i-gov">المحافظة</label><select id="i-gov"><option value="">اختار المحافظة</option>' + govOptions + '</select><span class="err">اختار المحافظة</span></div>' +
          '<div class="field" id="f-addr" style="grid-column:1/-1"><label for="i-addr">العنوان بالتفصيل</label><textarea id="i-addr" placeholder="الشارع، رقم العمارة، الدور، الشقة، وأي علامة تسهّل الوصول"></textarea><span class="err">اكتب العنوان بالتفصيل</span></div>' +
          '<div class="field full"><label for="i-notes">ملاحظات (اختياري)</label><input id="i-notes" type="text" placeholder="أي حاجة تحب تقولها للتوصيل"></div>' +
        '</div>' +
      '</div>' +
      '<div class="summary" style="margin-bottom:16px">' +
        '<div class="sum-row"><span class="lbl">إجمالي المنتجات</span><span id="sumSub">' + money(cartSubtotal()) + '</span></div>' +
        '<div class="sum-row"><span class="lbl">الشحن</span><span id="sumShip">اختار المحافظة</span></div>' +
        '<div class="sum-row total"><span class="lbl">الإجمالي الكلي</span><span id="sumTotal">—</span></div>' +
      '</div>' +
      '<div class="notice" style="margin-bottom:14px">' + CHECK + '<span>الدفع عند الاستلام بس. مفيش أي دفع أونلاين، وهنكلمك للتأكيد قبل الشحن.</span></div>' +
      '<button class="btn btn-gold" id="placeOrder" data-action="place-order">تأكيد الطلب</button>' +
      '<p class="micro" style="justify-content:center;margin-top:10px">التوصيل من 2 لـ 5 أيام عمل</p>';

    function shipBarHTML() {
      var sub = cartSubtotal();
      if (freeShip(sub)) {
        return '<div class="shipbar-ok">' + CHECK + '<span>مبروك، التوصيل عليك مجاني</span></div>';
      }
      var left = FREE_SHIP_MIN - sub;
      var pct = Math.min(100, Math.round((sub / FREE_SHIP_MIN) * 100));
      return '<div class="shipbar-top"><span>باقي <b>' + money(left) + '</b> وتوصيلك يبقى مجاني</span><span>' + pct + '%</span></div>' +
             '<div class="shipbar-track"><div class="shipbar-fill" style="width:' + pct + '%"></div></div>';
    }

    var govEl = document.getElementById('i-gov');
    function paintTotals() {
      var sub = cartSubtotal();
      var fee = freeShip(sub) ? 0 : GOV_FEE[govEl.value];
      document.getElementById('sumSub').textContent = money(sub);
      if (fee === undefined) {
        document.getElementById('sumShip').textContent = 'اختار المحافظة';
        document.getElementById('sumTotal').textContent = '—';
      } else if (freeShip(sub)) {
        document.getElementById('sumShip').textContent = 'مجاني';
        document.getElementById('sumTotal').textContent = money(sub);
      } else {
        document.getElementById('sumShip').textContent = money(fee);
        document.getElementById('sumTotal').textContent = money(sub + fee);
      }
    }
    govEl.addEventListener('change', function () {
      paintTotals();
      document.getElementById('f-gov').classList.remove('invalid');
    });
    paintTotals();
    paintCount();

    app.onclick = function (ev) {
      var t = ev.target.closest('[data-action]');
      if (!t) return;
      var a = t.getAttribute('data-action');
      if (a === 'cart-qty') {
        var i = Number(t.getAttribute('data-i'));
        CART[i].qty = Math.max(1, Math.min(20, CART[i].qty + Number(t.getAttribute('data-d'))));
        saveCart(); viewCart();
      }
      if (a === 'cart-remove') {
        CART.splice(Number(t.getAttribute('data-i')), 1);
        saveCart(); viewCart();
      }
      if (a === 'cross-add') {
        var nm = t.getAttribute('data-name');
        for (var j = 0; j < PRODUCTS.length; j++) {
          if (PRODUCTS[j].name === nm) {
            addToCart(PRODUCTS[j], PRODUCTS[j].options[0], 1);
            track('AddToCart', { content_name: nm, value: PRODUCTS[j].options[0].price, currency: 'EGP' });
          }
        }
        viewCart();
      }
      if (a === 'place-order') { placeOrder(); }
    };
  }

  /* ---------- order ---------- */
  function mark(id, bad) {
    var f = document.getElementById(id);
    if (f) f.classList.toggle('invalid', !!bad);
  }
  function placeOrder() {
    var name = document.getElementById('i-name').value.trim();
    var phone = digits(document.getElementById('i-phone').value).replace(/[^\d]/g, '');
    var gov = document.getElementById('i-gov').value;
    var address = document.getElementById('i-addr').value.trim();
    var notes = document.getElementById('i-notes').value.trim();

    var badName = name.length < 3;
    var badPhone = !/^01[0125][0-9]{8}$/.test(phone);
    var badGov = !gov;
    var badAddr = address.length < 10;
    mark('f-name', badName); mark('f-phone', badPhone); mark('f-gov', badGov); mark('f-addr', badAddr);
    if (badName || badPhone || badGov || badAddr) {
      var first = document.querySelector('.field.invalid');
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    var subtotal = cartSubtotal();
    var shipping = freeShip(subtotal) ? 0 : GOV_FEE[gov];
    var total = subtotal + shipping;
    var ref = 'BA-' + String(Date.now()).slice(-6);

    var payload = {
      ref: ref,
      name: name,
      phone: phone,
      gov: gov,
      address: address,
      notes: notes,
      subtotal: subtotal,
      shipping: shipping,
      total: total,
      items: CART.map(function (it) {
        return { name: it.name, option: it.option, qty: it.qty, line: it.price * it.qty };
      }),
      page: location.href
    };

    track('InitiateCheckout', { value: total, currency: 'EGP' });
    var btn = document.getElementById('placeOrder');
    btn.disabled = true;
    btn.textContent = 'بنبعت الطلب…';

    postOrder(payload).then(function (res) {
      if (!res || !res.ok) {
        btn.disabled = false;
        btn.textContent = 'تأكيد الطلب';
        toast('الطلب ما اتبعتش. اتأكد من النت وجرب تاني.');
        return;
      }
      LAST_ORDER = {
        ref: (res && res.id) || ref,
        name: name, phone: phone, gov: gov,
        subtotal: subtotal, shipping: shipping, total: total,
        items: payload.items
      };
      track('Purchase', { value: total, currency: 'EGP', num_items: payload.items.length });
      CART = [];
      saveCart();
      location.hash = '#/done';
    });
  }

  var WEB3FORMS_KEY = '9f31abe0-12f5-4ea1-85ac-0ef10392c8c8';
  var ORDER_ENDPOINT = 'https://api.web3forms.com/submit';

  function orderBody(payload) {
    return {
      access_key: WEB3FORMS_KEY,
      subject: 'طلب جديد — بيتك أسهل — ' + payload.total + ' ج.م',
      from_name: 'متجر بيتك أسهل',
      'رقم الطلب': payload.ref,
      'الاسم': payload.name,
      'الموبايل': payload.phone,
      'المحافظة': payload.gov,
      'العنوان': payload.address,
      'الطلب': payload.items.map(function (it) {
        return it.qty + ' × ' + it.name + ' (' + it.option + ') = ' + it.line + ' ج.م';
      }).join(' | '),
      'إجمالي المنتجات': String(payload.subtotal) + ' ج.م',
      'الشحن': String(payload.shipping) + ' ج.م',
      'الإجمالي الكلي': String(payload.total) + ' ج.م',
      'ملاحظات': payload.notes || '-'
    };
  }

  function sendOnce(payload) {
    return fetch(ORDER_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(orderBody(payload))
    }).then(function (r) {
      return r.json().then(function (j) {
        var ok = r.ok && (j && (j.success === 'true' || j.success === true));
        return { ok: !!ok, id: payload.ref, message: (j && j.message) || '' };
      });
    });
  }

  function postOrder(payload) {
    return sendOnce(payload).catch(function () {
      return new Promise(function (resolve) {
        setTimeout(function () {
          sendOnce(payload).then(resolve).catch(function () { resolve({ ok: false, id: payload.ref }); });
        }, 1200);
      });
    });
  }

  function viewDone() {
    if (!LAST_ORDER) { location.hash = '#/'; return; }
    var o = LAST_ORDER;
    var lines = o.items.map(function (it) {
      return '<div class="sum-row"><span class="lbl">' + esc(it.name) + ' — ' + esc(it.option) + ' × ' + it.qty + '</span><span>' + money(it.line) + '</span></div>';
    }).join('');
    app.innerHTML = '' +
      '<div class="done">' +
        '<div class="done-mark">' + CHECK + '</div>' +
        '<h1>وصلنا طلبك</h1>' +
        '<p>هنكلمك على <strong dir="ltr">' + esc(o.phone) + '</strong> للتأكيد قبل الشحن.</p>' +
        '<div class="done-ref">رقم الطلب: ' + esc(o.ref) + '</div>' +
        '<div class="done-lines">' +
          lines +
          '<div class="sum-row"><span class="lbl">الشحن — ' + esc(o.gov) + '</span><span>' + money(o.shipping) + '</span></div>' +
          '<div class="sum-row total"><span class="lbl">الإجمالي (دفع عند الاستلام)</span><span>' + money(o.total) + '</span></div>' +
        '</div>' +
        '<p class="muted" style="margin-top:18px;font-size:13px">التوصيل من 2 لـ 5 أيام عمل.</p>' +
        '<p style="margin-top:18px"><a class="btn btn-ghost" href="#/" style="width:auto;padding:11px 20px">رجوع للمتجر</a></p>' +
      '</div>';
    paintCount();
  }

  /* ---------- router ---------- */
  function route() {
    if (!loaded) {
      app.innerHTML = '<div style="margin-top:20px"><div class="skeleton"></div><div style="height:12px"></div><div class="skeleton" style="height:120px"></div></div>';
      return;
    }
    app.onclick = null;
    /* /p/<slug>/ من غير هاش، عشان اللينك يبقى قصير ومقروء */
    var h = (location.hash || '').replace(/^#/, '');
    if (h === '') {
      var m = String(location.pathname || '').match(/^\/p\/([^\/]+)\/?$/);
      if (m) { try { h = '/p/' + decodeURIComponent(m[1]); } catch (e) { h = '/p/' + m[1]; } }
    }
    if (h === '') h = '/';
    if (h.indexOf('/p/') === 0) { viewProduct(h.slice(3)); }
    else if (h === '/cart') { viewCart(); }
    else if (h === '/done') { viewDone(); }
    else { viewHome(); }
    window.scrollTo(0, 0);
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-action="scroll-products"]');
    if (t) {
      var el = document.getElementById('products');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  window.addEventListener('hashchange', route);

  /* ---------- boot ---------- */
  paintCount();
  route();
  loadProducts(function (list) {
    if (list) { PRODUCTS = list; }
    loaded = true;
    route();
  });
})();
