/* بيتك أسهل — قفل المتجر بكلمة سر
   ================================================
   لتغيير كلمة السر: غيّر الكلمة في السطر اللي تحت بس
   (STORE_PASSWORD) وارفع الملف تاني على GitHub.
   ملاحظة: ده قفل بسيط على المتصفح، مش حماية سيرفر.
   ================================================ */
(function () {
  'use strict';

  var STORE_PASSWORD = 'beitk2027';   /* ← كلمة سر المتجر */
  var STORE_KEY = 'bk_unlock';

  var already = false;
  try { already = window.localStorage.getItem(STORE_KEY) === STORE_PASSWORD; } catch (e) {}
  if (already) return;

  var style = document.createElement('style');
  style.textContent = [
    'html.bk-locked .topbar,html.bk-locked #app,html.bk-locked .foot,html.bk-locked #toast{visibility:hidden!important}',
    '#bkGate{position:fixed;inset:0;z-index:99999;background:#FAF6EC;display:flex;align-items:center;justify-content:center;padding:24px;font-family:"IBM Plex Sans Arabic",system-ui,-apple-system,"Segoe UI",sans-serif;color:#1A1A17}',
    '#bkGate .bk-card{width:100%;max-width:380px;background:#fff;border:1px solid #E7E1D3;border-radius:18px;padding:26px 22px;box-shadow:0 12px 40px rgba(14,59,46,.12);text-align:center;box-sizing:border-box}',
    '#bkGate .bk-mark{width:44px;height:44px;margin:0 auto 10px;display:block;color:#0E3B2E}',
    '#bkGate h1{margin:0 0 8px;font-size:21px;font-weight:700;color:#0E3B2E}',
    '#bkGate p{margin:0 0 18px;font-size:13.5px;color:#6B6B63;line-height:1.8}',
    '#bkGate input{width:100%;box-sizing:border-box;padding:13px 14px;border:1px solid #D9D2C2;border-radius:12px;font-size:16px;font-family:inherit;text-align:center;background:#FDFCF8;color:#1A1A17}',
    '#bkGate input:focus{outline:none;border-color:#C6A15B;box-shadow:0 0 0 3px rgba(198,161,91,.18)}',
    '#bkGate button{margin-top:12px;width:100%;padding:13px 14px;border:0;border-radius:12px;background:#0E3B2E;color:#fff;font-size:15.5px;font-weight:600;font-family:inherit;cursor:pointer}',
    '#bkGate button:active{transform:translateY(1px)}',
    '#bkGate .bk-err{margin-top:10px;font-size:13px;color:#B3261E;min-height:18px}',
    '#bkGate .bk-foot{margin-top:14px;font-size:12px;color:#9A968A}'
  ].join('');
  document.head.appendChild(style);
  document.documentElement.className += ' bk-locked';

  function unlock(wrap) {
    try { window.localStorage.setItem(STORE_KEY, STORE_PASSWORD); } catch (e) {}
    document.documentElement.className = document.documentElement.className.replace(/\bbk-locked\b/g, '').replace(/\s+/g, ' ').trim();
    if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
    if (style.parentNode) style.parentNode.removeChild(style);
  }

  function build() {
    var wrap = document.createElement('div');
    wrap.id = 'bkGate';
    wrap.setAttribute('dir', 'rtl');
    wrap.innerHTML =
      '<form class="bk-card" autocomplete="off" novalidate>' +
        '<svg class="bk-mark" viewBox="0 0 64 64" aria-hidden="true">' +
          '<path d="M32 13 11 31v20h42V31z" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>' +
          '<path d="M26 51V39h12v12" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>' +
        '</svg>' +
        '<h1>بيتك أسهل</h1>' +
        '<p>المتجر ده للي معاه اللينك.<br>اكتب كلمة السر اللي وصلك عشان تدخل.</p>' +
        '<input type="password" name="pw" placeholder="كلمة السر" aria-label="كلمة السر" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<button type="submit">دخول</button>' +
        '<div class="bk-err" role="alert"></div>' +
        '<div class="bk-foot">الدفع عند الاستلام · التوصيل 2-5 أيام عمل</div>' +
      '</form>';
    document.body.appendChild(wrap);

    var form = wrap.querySelector('form');
    var input = wrap.querySelector('input');
    var err = wrap.querySelector('.bk-err');

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = String(input.value || '').trim();
      if (v === STORE_PASSWORD) {
        unlock(wrap);
      } else {
        err.textContent = 'كلمة السر غلط، جرب تاني.';
        input.value = '';
        input.focus();
      }
    });

    setTimeout(function () { try { input.focus(); } catch (e) {} }, 60);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
