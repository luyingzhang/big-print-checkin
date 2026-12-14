(function () {
  'use strict';
  var KEY = 'bigprint-checkin-v1';
  var TYPES = ['健康操', '共餐', '手作', '關懷訪視'];
  var COLORS = ['#1b5e20', '#0b3d6b', '#7a2e00', '#6a1b9a'];
  var $ = function (id) { return document.getElementById(id); };

  var data = load();
  var undoStack = [];
  var selType = TYPES[0];
  var selSession = null;
  var viewMonth = ym(today());
  var successTimer = null;

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.sessions) && Array.isArray(d.checkins)) return d;
    } catch (e) {}
    return { sessions: [], checkins: [] };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { alert('無法儲存資料，瀏覽器空間可能不足或被禁止。'); }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function ym(s) { return s.slice(0, 7); }
  function mlabel(m) { return m.slice(0, 4) + ' 年 ' + parseInt(m.slice(5), 10) + ' 月'; }
  function sessionById(id) { for (var i = 0; i < data.sessions.length; i++) if (data.sessions[i].id === id) return data.sessions[i]; return null; }
  function sessName(s) { return s.date + ' ' + s.type + (s.note ? '（' + s.note + '）' : ''); }

  /* ---------- 畫面切換 ---------- */
  var titles = { home: '大字版活動簽到表', 'new': '新增活動', checkin: '我要簽到', stats: '看統計' };
  function show(name) {
    ['home', 'new', 'checkin', 'stats'].forEach(function (v) { $('v-' + v).hidden = (v !== name); });
    $('btnHome').hidden = (name === 'home');
    document.title = titles[name] + '－大字版活動簽到表';
    if (name === 'new') renderNew();
    if (name === 'checkin') renderCheckin();
    if (name === 'stats') renderStats();
    window.scrollTo(0, 0);
    $('main').focus();
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-go]') : null;
    if (t) show(t.getAttribute('data-go'));
  });
  $('btnHome').onclick = function () { show('home'); };

  /* ---------- 復原 ---------- */
  function pushUndo(item, msg) {
    undoStack.push(item);
    updateUndo('可以取消：' + msg);
  }
  function updateUndo(msg) {
    $('btnUndo').disabled = undoStack.length === 0;
    $('undoMsg').textContent = msg || '';
  }
  $('btnUndo').onclick = function () {
    var it = undoStack.pop();
    if (!it) return;
    var msg;
    if (it.kind === 'checkin') {
      data.checkins = data.checkins.filter(function (c) { return c.id !== it.id; });
      msg = '已取消「' + it.name + '」的簽到';
    } else if (it.kind === 'session') {
      data.sessions = data.sessions.filter(function (s) { return s.id !== it.id; });
      data.checkins = data.checkins.filter(function (c) { return c.sessionId !== it.id; });
      if (selSession === it.id) selSession = null;
      msg = '已取消剛才新增的活動';
    } else if (it.kind === 'import') {
      data = it.before;
      selSession = null;
      msg = '已還原匯入前的資料';
    }
    save();
    updateUndo(msg);
    refresh();
  };
  function refresh() {
    if (!$('v-checkin').hidden) renderCheckin();
    if (!$('v-stats').hidden) renderStats();
    if (!$('v-new').hidden) renderNew();
  }

  /* ---------- 新增活動 ---------- */
  function typeButtons(box, list, isSel, onPick) {
    box.textContent = '';
    list.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = it.label;
      b.setAttribute('aria-pressed', isSel(it.value) ? 'true' : 'false');
      b.onclick = function () { onPick(it.value); };
      box.appendChild(b);
    });
  }
  function renderNew() {
    typeButtons($('newTypes'), TYPES.map(function (t) { return { label: t, value: t }; }),
      function (v) { return v === selType; },
      function (v) { selType = v; renderNew(); });
    if (!$('newDate').value) $('newDate').value = today();
  }
  $('btnCreate').onclick = function () {
    var date = $('newDate').value || today();
    var note = $('newNote').value.trim();
    var dup = data.sessions.filter(function (s) { return s.date === date && s.type === selType && (s.note || '') === note; })[0];
    var s = dup;
    if (!dup) {
      s = { id: uid(), type: selType, date: date, note: note };
      data.sessions.push(s);
      save();
      pushUndo({ kind: 'session', id: s.id }, '新增活動 ' + sessName(s));
    }
    selSession = s.id;
    $('newNote').value = '';
    $('newDate').value = today();
    show('checkin');
  };

  /* ---------- 簽到 ---------- */
  function recentSessions() {
    return data.sessions.slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    }).slice(0, 6);
  }
  function renderCheckin() {
    var list = recentSessions();
    $('noSession').hidden = list.length > 0;
    $('yesSession').hidden = list.length === 0;
    if (!list.length) return;
    if (!selSession || !sessionById(selSession)) {
      var t = today();
      var pick = list.filter(function (s) { return s.date === t; })[0] || list[0];
      selSession = pick.id;
    }
    typeButtons($('sessionList'), list.map(function (s) { return { label: sessName(s), value: s.id }; }),
      function (v) { return v === selSession; },
      function (v) { selSession = v; renderCheckin(); });
    var signed = data.checkins.filter(function (c) { return c.sessionId === selSession; });
    var signedSet = {};
    signed.forEach(function (c) { signedSet[c.name] = true; });

    // 常來的長輩：依簽到次數排序
    var cnt = {};
    data.checkins.forEach(function (c) { cnt[c.name] = (cnt[c.name] || 0) + 1; });
    var names = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || (a < b ? -1 : 1); });
    var q = $('quickList');
    q.textContent = '';
    $('quickBox').hidden = names.length === 0;
    names.forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = n + (signedSet[n] ? ' ✔' : '');
      if (signedSet[n]) { b.className = 'done'; b.setAttribute('aria-label', n + '，已簽到'); }
      b.onclick = function () { sign(n); };
      q.appendChild(b);
    });

    $('todayTitle').textContent = '這場已簽到：' + signed.length + ' 人';
    var ul = $('todayList');
    ul.textContent = '';
    signed.forEach(function (c) {
      var li = document.createElement('li');
      li.textContent = c.name;
      ul.appendChild(li);
    });
  }
  function sign(name) {
    name = (name || '').replace(/\s+/g, ' ').trim();
    if (!name) { flash('請先輸入暱稱或編號', true); $('nameInput').focus(); return; }
    var s = sessionById(selSession);
    if (!s) return;
    var exists = data.checkins.some(function (c) { return c.sessionId === s.id && c.name === name; });
    if (exists) { flash(name + ' 已經簽到過了', true); return; }
    var c = { id: uid(), sessionId: s.id, name: name, time: nowTime() };
    data.checkins.push(c);
    save();
    pushUndo({ kind: 'checkin', id: c.id, name: name }, name + ' 簽到');
    $('nameInput').value = '';
    renderCheckin();
    flash(name + '　簽到成功', false);
  }
  function flash(text, warn) {
    if (warn) {
      $('undoMsg').textContent = text;
      alertBox(text);
      return;
    }
    var box = $('success');
    box.style.background = '';
    $('successText').textContent = text.indexOf('　') > -1 ? text.split('　')[0] + ' 簽到成功' : text;
    box.hidden = false;
    clearTimeout(successTimer);
    successTimer = setTimeout(function () { box.hidden = true; $('nameInput').focus(); }, 1600);
  }
  function alertBox(text) {
    var box = $('success');
    box.style.background = 'rgba(139,0,0,.96)';
    $('successText').textContent = text;
    box.querySelector('.check').textContent = '！';
    box.hidden = false;
    clearTimeout(successTimer);
    successTimer = setTimeout(function () {
      box.hidden = true; box.style.background = ''; box.querySelector('.check').textContent = '✔';
    }, 1800);
  }
  // 避免成功畫面殘留警告符號
  var origFlash = flash;
  flash = function (t, w) { if (!w) $('success').querySelector('.check').textContent = '✔'; origFlash(t, w); };
  $('success').onclick = function () { this.hidden = true; clearTimeout(successTimer); };
  $('btnSign').onclick = function () { sign($('nameInput').value); };
  $('nameInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') sign(this.value); });

  /* ---------- 統計 ---------- */
  function renderStats() {
    $('monthLabel').textContent = mlabel(viewMonth);
    var sessMonth = {};
    data.sessions.forEach(function (s) { if (ym(s.date) === viewMonth) sessMonth[s.id] = s; });
    var perType = {};
    TYPES.forEach(function (t) { perType[t] = 0; });
    var perPerson = {};
    data.checkins.forEach(function (c) {
      var s = sessMonth[c.sessionId];
      if (s) { perType[s.type]++; perPerson[c.name] = (perPerson[c.name] || 0) + 1; }
    });
    var max = Math.max.apply(null, TYPES.map(function (t) { return perType[t]; }).concat([1]));
    var chart = $('chart');
    chart.textContent = '';
    var tb = $('chartTable').querySelector('tbody');
    tb.textContent = '';
    TYPES.forEach(function (t, i) {
      var row = document.createElement('div');
      row.className = 'bar';
      var lab = document.createElement('strong');
      lab.textContent = t;
      var track = document.createElement('div');
      track.className = 'track';
      var fill = document.createElement('div');
      fill.className = 'fill';
      fill.style.width = (perType[t] / max * 100) + '%';
      fill.style.background = COLORS[i];
      var num = document.createElement('span');
      num.className = 'num';
      num.textContent = perType[t] + ' 人次';
      track.appendChild(fill); track.appendChild(num);
      row.appendChild(lab); row.appendChild(track);
      chart.appendChild(row);
      var tr = document.createElement('tr');
      var th = document.createElement('th'); th.scope = 'row'; th.textContent = t;
      var td = document.createElement('td'); td.textContent = perType[t] + ' 人次';
      tr.appendChild(th); tr.appendChild(td); tb.appendChild(tr);
    });

    // 本月最少來的長輩（含曾經來過、本月 0 次的人）
    var everyone = {};
    data.checkins.forEach(function (c) { everyone[c.name] = true; });
    var names = Object.keys(everyone);
    var care = $('care');
    care.textContent = '';
    var h = document.createElement('h3');
    h.textContent = '這個月最少來的長輩';
    care.appendChild(h);
    var p = document.createElement('p');
    if (!names.length) {
      p.textContent = '還沒有簽到資料。';
    } else if (!Object.keys(sessMonth).length) {
      p.textContent = '這個月還沒有活動。';
    } else {
      var min = Math.min.apply(null, names.map(function (n) { return perPerson[n] || 0; }));
      var low = names.filter(function (n) { return (perPerson[n] || 0) === min; }).sort();
      var shown = low.slice(0, 20).join('、') + (low.length > 20 ? ' 等 ' + low.length + ' 位' : '');
      p.textContent = shown + '：這個月來了 ' + min + ' 次。' + (min === 0 ? '請主動打個電話或探望關心一下。' : '可以多邀請他們參加。');
    }
    care.appendChild(p);
  }
  function shiftMonth(d) {
    var y = parseInt(viewMonth.slice(0, 4), 10), m = parseInt(viewMonth.slice(5), 10) + d;
    while (m < 1) { m += 12; y--; }
    while (m > 12) { m -= 12; y++; }
    viewMonth = y + '-' + pad(m);
    renderStats();
  }
  $('prevM').onclick = function () { shiftMonth(-1); };
  $('nextM').onclick = function () { shiftMonth(1); };

  /* ---------- 匯出／匯入 ---------- */
  function csvCell(v) {
    v = String(v);
    if (/^[=+\-@]/.test(v)) v = "'" + v; // 避免試算表公式
    return '"' + v.replace(/"/g, '""') + '"';
  }
  $('btnExport').onclick = function () {
    var rows = [['日期', '活動種類', '活動名稱', '暱稱或編號', '簽到時間']];
    data.checkins.forEach(function (c) {
      var s = sessionById(c.sessionId);
      if (s) rows.push([s.date, s.type, s.note || '', c.name, c.time || '']);
    });
    // 沒人簽到的活動也保留
    data.sessions.forEach(function (s) {
      if (!data.checkins.some(function (c) { return c.sessionId === s.id; })) rows.push([s.date, s.type, s.note || '', '', '']);
    });
    var text = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '簽到紀錄-' + today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    $('dataMsg').textContent = '已匯出，共 ' + (rows.length - 1) + ' 列。檔案在「下載」資料夾。';
  };
  function parseCSV(t) {
    var rows = [], row = [], cell = '', q = false, i, ch;
    t = t.replace(/^﻿/, '');
    for (i = 0; i < t.length; i++) {
      ch = t[i];
      if (q) {
        if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && t[i + 1] === '\n') i++;
        row.push(cell); cell = ''; rows.push(row); row = [];
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  $('btnImport').onclick = function () { $('fileImport').click(); };
  $('fileImport').onchange = function () {
    var f = this.files[0];
    var inp = this;
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var rows = parseCSV(String(r.result));
        if (!rows.length || rows[0][0] !== '日期' || rows[0].length < 4) throw new Error('格式不對');
        var before = JSON.parse(JSON.stringify(data));
        var added = 0;
        rows.slice(1).forEach(function (c) {
          var date = (c[0] || '').trim(), type = (c[1] || '').trim(), note = (c[2] || '').trim();
          var name = (c[3] || '').replace(/^'/, '').trim(), time = (c[4] || '').trim();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !type) return;
          var s = data.sessions.filter(function (x) { return x.date === date && x.type === type && (x.note || '') === note; })[0];
          if (!s) { s = { id: uid(), type: type, date: date, note: note }; data.sessions.push(s); }
          if (!name) return;
          var has = data.checkins.some(function (x) { return x.sessionId === s.id && x.name === name; });
          if (!has) { data.checkins.push({ id: uid(), sessionId: s.id, name: name, time: time }); added++; }
        });
        save();
        pushUndo({ kind: 'import', before: before }, '匯入備份');
        $('dataMsg').textContent = '匯入完成，新增 ' + added + ' 筆簽到。若錯了可按「按錯了，上一步」。';
        renderStats();
      } catch (e) {
        $('dataMsg').textContent = '匯入失敗：請選擇由本工具匯出的表格檔（.csv）。';
      }
      inp.value = '';
    };
    r.readAsText(f, 'utf-8');
  };
  $('btnClear').onclick = function () {
    if (!confirm('確定要清除這台機器上所有的活動與簽到資料嗎？清除後無法復原，建議先匯出備份。')) return;
    data = { sessions: [], checkins: [] };
    selSession = null; undoStack = [];
    save(); updateUndo('');
    $('dataMsg').textContent = '資料已全部清除。';
    renderStats();
  };

  /* ---------- 離線 ---------- */
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  updateUndo('');
})();
