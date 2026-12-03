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

  /* ---- receipt PNG (Canvas，無外部函式庫) ----
   * 文字全部從頁面 DOM 讀取（改網頁文案，圖片自動同步）。
   * 先以 render(g, 0) 試算總高度，再依高度建立正式畫布，絕不使用固定高度。 */
  function q(sel, root) { return (root || document).querySelector(sel); }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function textLines(el) {          // 保留 <br> 的換行
    if (!el) return [];
    return Array.prototype.map.call(el.childNodes, function (n) { return n.nodeName === 'BR' ? '\n' : n.textContent; })
      .join('').split('\n').map(function (l) { return l.trim(); });
  }
  function sectionByLabel(label) {
    var secs = document.querySelectorAll('#view-done section');
    for (var i = 0; i < secs.length; i++) { var l = q('.lab', secs[i]); if (l && txt(l) === label) return secs[i]; }
    return null;
  }
  function readContent() {
    var sys = q('.sys'), st = q('#view-done .status'), rec = sectionByLabel('DISPATCH RECEIPT'), note = sectionByLabel('DISPATCH NOTE');
    var c = {
      org: textLines(q('.lab', sys)), name: txt(q('h1', sys)), sub: txt(q('.sub', sys)), en: txt(q('.lab.en', sys)), docId: txt(q('.lab.id', sys)),
      status: txt(q('.lab', st)), title: txt(q('h2', st)), desc: textLines(q('p:last-of-type', st)),
      stampMain: txt(q('#stamp-done b')), stampSub: txt(q('#stamp-done small')), stampNote: txt(q('#stamp-done em')),
      recLabel: rec ? txt(q('.lab', rec)) : 'DISPATCH RECEIPT', rows: [],
      noteLabel: note ? txt(q('.lab', note)) : 'DISPATCH NOTE', notes: [],
      foot: Array.prototype.map.call(document.querySelectorAll('#view-done .foot p'), txt)
    };
    if (rec) Array.prototype.forEach.call(rec.querySelectorAll('.tbl > div'), function (d) { c.rows.push([txt(q('dt', d)), txt(q('dd', d))]); });
    if (note) Array.prototype.forEach.call(note.querySelectorAll('.note'), function (p) { c.notes.push(textLines(p)); });
    return c;
  }
  function wrapLines(g, text, maxW) {
    var out = [], line = '';
    text.split('').forEach(function (ch) {
      if (line && g.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch;
    });
    out.push(line); return out;
  }
  var W = 1080, OUT = 60, X = 120, R = W - 120, TOP = 90, BOT = 90;
  function render(g, H, c) {          // H=0：僅試算；回傳內容結束的 y
    var cs = getComputedStyle(document.documentElement), v = function (n) { return cs.getPropertyValue(n).trim(); };
    var SERIF = v('--serif'), MONO = v('--mono'), INK = v('--ink'), SOFT = v('--ink-soft'), LAB = v('--label'), STP = v('--stamp'), LINE = v('--line');
    var dry = !H, ls = g.letterSpacing !== undefined;
    function sp(px) { if (ls) g.letterSpacing = px + 'px'; }
    if (!dry) {
      g.fillStyle = v('--bg'); g.fillRect(0, 0, W, H);
      g.fillStyle = v('--paper'); g.fillRect(OUT, OUT, W - OUT * 2, H - OUT * 2);
      g.strokeStyle = LINE; g.lineWidth = 2; g.strokeRect(OUT, OUT, W - OUT * 2, H - OUT * 2);
    }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    function lab(t, yy, col) { g.fillStyle = col || LAB; g.font = '500 22px ' + MONO; sp(5); g.fillText(t, X, yy); sp(0); }
    function rule(yy) { g.fillStyle = LINE; g.fillRect(X, yy, R - X, 2); }
    var y = OUT + TOP + 20;
    c.org.forEach(function (l, i) { lab(l, y + i * 34); }); y += (c.org.length - 1) * 34;
    g.fillStyle = INK; g.font = '700 76px ' + SERIF; sp(10); g.fillText(c.name, X, y + 110); sp(0); y += 110;
    g.font = '500 26px ' + SERIF; g.fillText(c.sub, X, y + 55); lab(c.en, y + 92, SOFT); y += 92;
    rule(y + 50); y += 120;
    // 狀態區
    lab(c.status, y, STP);
    g.fillStyle = INK; g.font = '700 84px ' + SERIF; g.fillText(c.title, X, y + 100);
    g.font = '500 28px ' + SERIF; var dy = y + 160;
    c.desc.forEach(function (l) { g.fillText(l, X, dy); dy += 46; });
    g.save(); g.translate(R - 105, y + 120); g.rotate(-0.16); g.strokeStyle = STP; g.fillStyle = STP; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 86, 0, 7); g.stroke();
    g.textAlign = 'center'; g.font = '700 42px ' + SERIF; g.fillText(c.stampMain, 0, 8); g.font = '500 16px ' + MONO; g.fillText(c.stampSub, 0, 36);
    g.font = '12px ' + SERIF; g.fillText(c.stampNote, 0, 58); g.restore(); g.textAlign = 'left';
    y = Math.max(dy - 46 + 50, y + 260); rule(y); y += 70;
    // 收據表
    lab(c.recLabel, y); y += 24; g.fillStyle = INK; g.fillRect(X, y, R - X, 2);
    c.rows.forEach(function (r) {
      g.font = (r[0] === '寄件日期' ? '600 30px ' + MONO : '600 28px ' + SERIF);
      var vl = wrapLines(g, r[1], R - X - 300), y0 = y + 62;
      g.fillStyle = SOFT; g.font = '24px ' + SERIF; g.fillText(r[0], X, y0);
      g.fillStyle = INK; g.textAlign = 'right'; g.font = (r[0] === '寄件日期' ? '600 30px ' + MONO : '600 28px ' + SERIF);
      vl.forEach(function (l, i) { g.fillText(l, R, y0 + i * 40); }); g.textAlign = 'left';
      y = y0 + (vl.length - 1) * 40; g.fillStyle = LINE; g.fillRect(X, y + 20, R - X, 1.5);
    });
    y += 90; lab(c.noteLabel, y); y += 14;
    g.fillStyle = INK; g.font = '26px ' + SERIF;
    c.notes.forEach(function (p, pi) {
      p.forEach(function (l) { wrapLines(g, l, R - X).forEach(function (w) { y += 48; g.fillText(w, X, y); }); });
      y += 22;
    });
    y += 40; rule(y); y += 40;
    var id = 'NPC-UNC-2026-DLY', bx = X; g.fillStyle = INK;
    for (var i = 0; i < id.length * 3; i++) { var w2 = 2 * (1 + ((id.charCodeAt(i % id.length) + i * 7) % 3)); if (i % 2 === 0) g.fillRect(bx, y, w2, 44); bx += w2 + 2; }
    g.fillStyle = SOFT; g.font = '500 18px ' + MONO; g.fillText(c.docId, X, y + 78);
    g.textAlign = 'center'; g.fillStyle = INK; g.font = '600 24px ' + SERIF; g.fillText(c.foot[1] || '', W / 2, y + 140);
    g.fillStyle = LAB; g.font = '500 18px ' + MONO; g.fillText(c.foot[2] || '', W / 2, y + 176); g.textAlign = 'left';
    return y + 176;
  }
  function drawReceipt() {
    var c = readContent(), t = document.createElement('canvas'); t.width = W; t.height = 10;
    var endY = render(t.getContext('2d'), 0, c);
    var H = Math.ceil(endY + BOT + OUT);          // 底部留白 = 頂部留白
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    render(cv.getContext('2d'), H, c);
    return cv;
  }
  function closePreview() { $('preview').hidden = true; if (lastFocus) lastFocus.focus(); }
  function saveReceipt() {
    if (!record) return;
    lastFocus = document.activeElement;
    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    ready.then(function () { saveReceiptNow(); }, function () { saveReceiptNow(); });
  }
  function saveReceiptNow() {
    var c = drawReceipt(), img = $('pv-img'), dl = $('pv-dl');
    img.style.cssText = 'display:block;width:100%;height:auto;max-height:none;object-fit:fill'; // 等比例完整顯示，視窗本身可捲動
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
