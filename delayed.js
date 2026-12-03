/* =====================================================================
 * 《無人簽收 UNCLAIMED》延後寄出頁面
 * localStorage Key 請勿更動，以維持舊紀錄相容：
 */
var KEY = 'npc_unclaimed_2026_delayed_receipt_v1';
/* 開發測試：於瀏覽器 Console 執行 localStorage.removeItem('npc_unclaimed_2026_delayed_receipt_v1'); 後重新整理即可清除。
 * 資料格式：{ status:'dispatched', date:'YYYY.MM.DD', completedAt:ISO字串 }
 * ===================================================================== */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var storageOK = true, busy = false, lastFocus = null, record = null;

  var STEPS_PENDING = [
    ['申報完成', 'DECLARATION RECEIVED', ''], ['貨件受理', 'PACKAGE ACCEPTED', ''],
    ['貨件暫存', 'IN STORAGE', 'now'], ['等待寄件指示', 'AWAITING DISPATCH', 'todo']];
  var STEPS_DONE = [
    ['申報完成', 'DECLARATION RECEIVED'], ['貨件受理', 'PACKAGE ACCEPTED'], ['貨件暫存', 'IN STORAGE'],
    ['寄件指示受理', 'DISPATCH REQUEST RECEIVED'], ['離開本站', 'DEPARTED']];
  var NOTE = ['謝謝您再次回到這裡。', '', '我們不知道這件貨物在您心中停留了多久，', '也不知道您是在怎樣的一天，', '決定完成這次寄件。', '',
    '但現在，', '本件貨物已正式離開本站。', '', '至於接下來的路，', '就不必再由您負責追蹤了。', '', '這一次，我們就送到這裡。'];

  function load() {
    try { var r = JSON.parse(localStorage.getItem(KEY)); return r && r.status === 'dispatched' && r.date ? r : null; }
    catch (e) { storageOK = false; return null; }
  }
  function save(r) {
    try { localStorage.setItem(KEY, JSON.stringify(r)); return localStorage.getItem(KEY) !== null; }
    catch (e) { storageOK = false; return false; }
  }
  function today() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function buildTimelines() {
    $('tl-pending').innerHTML = STEPS_PENDING.map(function (s) {
      return '<li class="' + s[2] + '"><b>' + s[0] + '</b><small>' + s[1] + '</small></li>';
    }).join('');
    $('tl-done').innerHTML = STEPS_DONE.map(function (s, i) {
      var last = i === STEPS_DONE.length - 1;
      return '<li class="' + (last ? 'end' : '') + '"><b>' + s[0] + '</b><small>' + s[1] +
        (last && record ? '　' + record.date : '') + '</small></li>';
    }).join('');
  }
  function buildBarcode() {
    var id = 'NPC-UNC-2026-DLY', x = 0, out = '';
    for (var i = 0; i < id.length * 3; i++) {
      var c = id.charCodeAt(i % id.length) + i * 7, w = 1 + (c % 3);
      if (i % 2 === 0) out += '<rect x="' + x + '" y="0" width="' + w + '" height="26"/>';
      x += w + 1;
    }
    var s = $('barcode'); s.setAttribute('viewBox', '0 0 ' + x + ' 26'); s.innerHTML = out;
  }
  function showDone(animate) {
    $('out-date').textContent = record.date;
    buildTimelines();
    $('view-pending').hidden = true; $('view-done').hidden = false;
    $('warn-storage').hidden = storageOK;
    window.scrollTo(0, 0);
    var st = $('stamp-done');
    st.classList.remove('press');
    if (animate && !reduce) { void st.offsetWidth; setTimeout(function () { st.classList.add('press'); }, 500); }
  }

  /* ---- confirm dialog (focus trap / ESC) ---- */
  function openModal() {
    lastFocus = document.activeElement; $('modal').hidden = false; $('btn-no').focus();
  }
  function closeModal() {
    $('modal').hidden = true; if (lastFocus) lastFocus.focus();
  }
  document.addEventListener('keydown', function (e) {
    var m = !$('modal').hidden ? $('modal') : (!$('preview').hidden ? $('preview') : null);
    if (!m) return;
    if (e.key === 'Escape') { m === $('modal') ? closeModal() : closePreview(); return; }
    if (e.key === 'Tab') {
      var f = m.querySelectorAll('button:not([disabled]),a[href]');
      if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
  $('modal').addEventListener('click', function (e) { if (e.target === this) closeModal(); });

  /* ---- dispatch ---- */
  function dispatch() {
    if (busy || record) return;
    busy = true; $('btn-yes').disabled = true; $('btn-no').disabled = true;
    record = { status: 'dispatched', date: today(), completedAt: new Date().toISOString() };
    save(record);                           // 立即記錄，日期一旦寫入不再改變
    $('modal').hidden = true; $('btn-dispatch').disabled = true;
    var texts = ['正在受理寄件指示……', '正在解除暫存狀態……', '正在更新貨件紀錄……', '寄件作業已完成。'];
    var p = $('proc'), t = $('proc-text'), b = $('proc-bar');
    var gap = reduce ? 0 : 650;
    if (reduce) { showDone(false); busy = false; return; }
    p.hidden = false; t.textContent = texts[0]; b.style.transition = 'width ' + (gap * 3 / 1000) + 's linear';
    requestAnimationFrame(function () { b.style.width = '100%'; });
    texts.forEach(function (s, i) { setTimeout(function () { t.textContent = s; }, i * gap); });
    setTimeout(function () {
      p.hidden = true; b.style.width = '0'; showDone(true); busy = false;
    }, gap * 3 + 700);
  }

  /* ---- receipt PNG (Canvas，無外部函式庫) ---- */
  function wrap(ctx, text, x, y, maxW, lh) {
    var line = '';
    text.split('').forEach(function (ch) {
      if (ctx.measureText(line + ch).width > maxW) { ctx.fillText(line, x, y); y += lh; line = ch; } else line += ch;
    });
    ctx.fillText(line, x, y); return y + lh;
  }
  function drawReceipt() {
    var W = 1080, H = 1960, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), cs = getComputedStyle(document.documentElement);
    var v = function (n) { return cs.getPropertyValue(n).trim(); };
    var SERIF = v('--serif'), MONO = v('--mono'), INK = v('--ink'), SOFT = v('--ink-soft'), LAB = v('--label'), STP = v('--stamp'), LINE = v('--line');
    g.fillStyle = v('--bg'); g.fillRect(0, 0, W, H);
    g.fillStyle = v('--paper'); g.fillRect(60, 60, W - 120, H - 120);
    g.strokeStyle = LINE; g.lineWidth = 2; g.strokeRect(60, 60, W - 120, H - 120);
    var X = 120, R = W - 120, y = 150;
    g.textBaseline = 'alphabetic';
    function lab(t, yy, col) { g.fillStyle = col || LAB; g.font = '500 22px ' + MONO; if (g.letterSpacing !== undefined) g.letterSpacing = '5px'; g.fillText(t, X, yy); if (g.letterSpacing !== undefined) g.letterSpacing = '0px'; }
    lab('NPC project', y); lab('UNCLAIMED 2026', y + 34);
    g.fillStyle = INK; g.font = '700 76px ' + SERIF; if (g.letterSpacing !== undefined) g.letterSpacing = '10px'; g.fillText('遺憾滯留所', X, y + 140); if (g.letterSpacing !== undefined) g.letterSpacing = '0px';
    g.font = '500 26px ' + SERIF; g.fillText('貨件處理系統', X, y + 195);
    lab('DELIVERY MANAGEMENT SYSTEM', y + 232, SOFT);
    y += 290; g.fillStyle = LINE; g.fillRect(X, y, R - X, 2); y += 70;
    lab('DISPATCH COMPLETED', y, STP);
    g.fillStyle = INK; g.font = '700 84px ' + SERIF; g.fillText('已完成寄件', X, y + 100);
    g.font = '500 28px ' + SERIF; g.fillText('本件貨物已離開本站。', X, y + 160);
    // stamp
    g.save(); g.translate(R - 105, y + 100); g.rotate(-0.16); g.strokeStyle = STP; g.fillStyle = STP; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 86, 0, 7); g.stroke();
    g.textAlign = 'center'; g.font = '700 42px ' + SERIF; g.fillText('已寄出', 0, 8); g.font = '500 16px ' + MONO; g.fillText('DISPATCHED', 0, 36); g.restore();
    g.textAlign = 'left';
    y += 230; g.fillStyle = LINE; g.fillRect(X, y, R - X, 2); y += 60;
    lab('DISPATCH RECEIPT', y); y += 24; g.fillStyle = INK; g.fillRect(X, y, R - X, 2);
    [['受理單位', '遺憾滯留所'], ['貨件類型', '情感申報貨件'], ['原始處理方式', '延後寄出'], ['最終處理方式', '自主寄出'], ['寄件人', '收據持有人'],
     ['寄件日期', record.date], ['目的地', '未指定'], ['目前狀態', '已離開本站'], ['後續處理', '不再追蹤']].forEach(function (r) {
      y += 62; g.fillStyle = SOFT; g.font = '24px ' + SERIF; g.fillText(r[0], X, y);
      g.fillStyle = INK; g.textAlign = 'right'; g.font = (r[0] === '寄件日期' ? '600 30px ' + MONO : '600 28px ' + SERIF); g.fillText(r[1], R, y); g.textAlign = 'left';
      g.fillStyle = LINE; g.fillRect(X, y + 20, R - X, 1.5);
    });
    y += 90; lab('DISPATCH NOTE', y); y += 20;
    g.fillStyle = INK; g.font = '26px ' + SERIF;
    NOTE.forEach(function (l) { y += l ? 48 : 22; if (l) g.fillText(l, X, y); });
    y += 70; g.fillStyle = LINE; g.fillRect(X, y, R - X, 2);
    // barcode
    var id = 'NPC-UNC-2026-DLY', bx = X; g.fillStyle = INK; y += 40;
    for (var i = 0; i < id.length * 3; i++) { var w = 2 * (1 + ((id.charCodeAt(i % id.length) + i * 7) % 3)); if (i % 2 === 0) g.fillRect(bx, y, w, 44); bx += w + 2; }
    g.fillStyle = SOFT; g.font = '500 18px ' + MONO; g.fillText('DOC-ID  NPC-UNC-2026-DLY', X, y + 78);
    g.textAlign = 'center'; g.fillStyle = INK; g.font = '600 24px ' + SERIF; g.fillText('2026《無人簽收 UNCLAIMED》', W / 2, y + 140);
    g.fillStyle = LAB; g.font = '500 18px ' + MONO; g.fillText('END OF RECORD', W / 2, y + 176);
    return c;
  }
  function closePreview() { $('preview').hidden = true; if (lastFocus) lastFocus.focus(); }
  function saveReceipt() {
    if (!record) return;
    lastFocus = document.activeElement;
    var c = drawReceipt(), img = $('pv-img'), dl = $('pv-dl');
    var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    function show(url) {
      img.src = url; dl.href = url; dl.download = 'UNCLAIMED_dispatch_receipt_' + record.date.replace(/\./g, '') + '.png';
      dl.hidden = ios; $('preview').hidden = false; $('pv-close').focus();
    }
    if (c.toBlob) c.toBlob(function (b) { show(b ? URL.createObjectURL(b) : c.toDataURL('image/png')); }, 'image/png');
    else show(c.toDataURL('image/png'));
  }

  /* ---- boot ---- */
  record = load();
  buildBarcode(); buildTimelines();
  if (record) showDone(false);
  $('btn-dispatch').addEventListener('click', openModal);
  $('btn-no').addEventListener('click', closeModal);
  $('btn-yes').addEventListener('click', dispatch);
  $('btn-save').addEventListener('click', saveReceipt);
  $('pv-close').addEventListener('click', closePreview);
  $('preview').addEventListener('click', function (e) { if (e.target === this) closePreview(); });
  setTimeout(function () {
    $('sheet').hidden = false; $('boot').classList.add('out');
    setTimeout(function () { $('boot').hidden = true; }, 450);
  }, reduce ? 0 : 1000);
})();
