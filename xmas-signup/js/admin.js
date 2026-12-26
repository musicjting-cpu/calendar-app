(function () {
  var SETTINGS_DOC = 'christmasSettings/current';
  var settings = null;
  var registrations = [];
  var quotaMap = {};
  var currentFilter = 'all';

  var DEFAULT_SETTINGS = {
    title: '116年聖誕故事屋',
    description: '歡迎報名聖誕故事屋活動！\n請填寫以下資料完成報名。',
    campuses: ['袋鼠媽咪', '袋鼠貝比', '袋鼠家藝術空間', '親子藝術派對', '舊生（袋鼠媽咪及袋鼠貝比的畢業生）'],
    sessions: [
      { id: 's1', name: '第一梯次', time: '09:30 ~ 10:15', limit: 25 },
      { id: 's2', name: '第二梯次', time: '10:45 ~ 11:30', limit: 25 }
    ],
    countOptions: ['1', '2', '3', '4', '5', '其他']
  };

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toast(msg) {
    var t = el('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('show'); }, 2000);
  }

  function sessionById(id) {
    if (!settings) return null;
    for (var i = 0; i < settings.sessions.length; i++) {
      if (settings.sessions[i].id === id) return settings.sessions[i];
    }
    return null;
  }

  function loadData() {
    return Promise.all([
      db.doc(SETTINGS_DOC).get(),
      db.collection('christmasRegistrations').orderBy('createdAt', 'asc').get(),
      db.collection('christmasQuota').get()
    ]).then(function (res) {
      var s = res[0];
      settings = s.exists ? s.data() : DEFAULT_SETTINGS;
      registrations = [];
      res[1].forEach(function (doc) {
        registrations.push({ id: doc.id, data: doc.data() });
      });
      quotaMap = {};
      res[2].forEach(function (doc) { quotaMap[doc.id] = doc.data(); });
    });
  }

  function renderSummary() {
    var html = '';
    settings.sessions.forEach(function (s) {
      var q = quotaMap[s.id] || { count: 0, limit: s.limit };
      html += '<div class="stat"><div class="num">' + q.count + ' / ' + q.limit + '</div>' +
        '<div class="lbl">' + esc(s.name) + '（已報 / 上限）</div></div>';
    });
    html += '<div class="stat"><div class="num">' + registrations.length + '</div><div class="lbl">總報名組數</div></div>';
    el('summary').innerHTML = html;
  }

  function renderFilter() {
    var sel = el('filterSession');
    var cur = sel.value;
    sel.innerHTML = '<option value="all">全部場次</option>';
    settings.sessions.forEach(function (s) {
      sel.innerHTML += '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>';
    });
    if (cur) sel.value = currentFilter;
  }

  function fmtTime(t) {
    if (!t) return '';
    var d = t.toDate ? t.toDate() : new Date(t);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function renderTable() {
    var body = el('tableBody');
    body.innerHTML = '';
    var list = registrations.filter(function (r) {
      return currentFilter === 'all' || r.data.sessionId === currentFilter;
    });
    el('emptyMsg').style.display = list.length ? 'none' : 'block';
    list.forEach(function (r) {
      var s = sessionById(r.data.sessionId);
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + esc(r.data.code) + '</td>' +
        '<td>' + esc(r.data.name) + '</td>' +
        '<td>' + esc(r.data.campus) + '</td>' +
        '<td>' + esc(s ? (s.name + ' ' + s.time) : r.data.sessionId) + '</td>' +
        '<td>' + esc(r.data.adultNames) + '</td>' +
        '<td>' + esc(r.data.adultCount) + '</td>' +
        '<td>' + esc(r.data.childCount) + '</td>' +
        '<td>' + esc(fmtTime(r.data.createdAt)) + '</td>' +
        '<td><button class="del" data-id="' + esc(r.id) + '">刪除</button></td>';
      body.appendChild(tr);
    });
    body.querySelectorAll('.del').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteReg(btn.dataset.id); });
    });
  }

  function deleteReg(id) {
    var target = null;
    for (var i = 0; i < registrations.length; i++) {
      if (registrations[i].id === id) { target = registrations[i]; break; }
    }
    if (!target) return;
    if (!confirm('確定刪除「' + target.data.name + '」的報名？\n（將釋出一個名額）')) return;

    db.collection('christmasRegistrations').doc(id).delete().then(function () {
      var qref = db.collection('christmasQuota').doc(target.data.sessionId);
      return qref.get().then(function (doc) {
        if (doc.exists && (doc.data().count || 0) > 0) {
          return qref.update({ count: (doc.data().count || 0) - 1 });
        }
      });
    }).then(function () {
      toast('已刪除並釋出名額');
      refresh();
    }).catch(function (e) { toast('刪除失敗：' + e.message); });
  }

  function exportCsv() {
    var head = ['編號', '幼兒姓名', '就讀/欲就讀', '場次', '出席大人姓名', '家長人數', '幼兒人數', '報名時間'];
    var rows = registrations.map(function (r) {
      var s = sessionById(r.data.sessionId);
      var sessionLabel = s ? (s.name + ' ' + s.time) : r.data.sessionId;
      return [r.data.code, r.data.name, r.data.campus, sessionLabel, r.data.adultNames,
        r.data.adultCount, r.data.childCount, fmtTime(r.data.createdAt)];
    });
    var csv = head.concat(rows.map(function (row) {
      return row.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(',');
    })).join('\r\n');
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '報名名單.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---------- 設定 ----------
  function renderSettingsForm() {
    el('stTitle').value = settings.title || '';
    el('stDesc').value = settings.description || '';
    el('stCampuses').value = (settings.campuses || []).join('\n');
    el('stCountOptions').value = (settings.countOptions || []).join('\n');
    renderSessionEditor();
  }

  function renderSessionEditor() {
    var wrap = el('sessionEditor');
    wrap.innerHTML = '';
    settings.sessions.forEach(function (s, idx) {
      var row = document.createElement('div');
      row.className = 'session-row';
      row.innerHTML =
        '<div class="row">' +
        '<input class="s-name" value="' + esc(s.name) + '" placeholder="場次名稱">' +
        '<input class="s-time" value="' + esc(s.time) + '" placeholder="時間">' +
        '<input class="s-limit" type="number" min="1" value="' + (s.limit || '') + '" placeholder="組數上限">' +
        '</div>' +
        '<div class="row" style="justify-content:flex-end;">' +
        '<button class="remove" type="button">刪除此場次</button>' +
        '</div>';
      wrap.appendChild(row);
      row.querySelector('.remove').addEventListener('click', function () {
        if (confirm('確定刪除場次「' + s.name + '」？')) {
          settings.sessions.splice(idx, 1);
          renderSessionEditor();
        }
      });
    });
  }

  function collectSettingsFromForm() {
    var newSessions = [];
    var rows = el('sessionEditor').querySelectorAll('.session-row');
    rows.forEach(function (row) {
      var name = row.querySelector('.s-name').value.trim();
      var time = row.querySelector('.s-time').value.trim();
      var limit = parseInt(row.querySelector('.s-limit').value, 10);
      if (name) {
        newSessions.push({ id: 's' + (newSessions.length + 1), name: name, time: time, limit: limit || 1 });
      }
    });
    return {
      title: el('stTitle').value.trim(),
      description: el('stDesc').value,
      campuses: el('stCampuses').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
      countOptions: el('stCountOptions').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
      sessions: newSessions
    };
  }

  function saveSettings() {
    var newSettings = collectSettingsFromForm();
    if (!newSettings.title) { toast('請填寫活動標題'); return; }
    if (!newSettings.sessions.length) { toast('至少需要一個場次'); return; }

    var btn = el('saveSettingsBtn');
    btn.disabled = true;
    btn.textContent = '儲存中…';

    db.doc(SETTINGS_DOC).set(newSettings).then(function () {
      settings = newSettings;
      var tasks = newSettings.sessions.map(function (s) {
        var qref = db.collection('christmasQuota').doc(s.id);
        return qref.get().then(function (doc) {
          if (doc.exists) {
            return qref.update({ limit: s.limit });
          }
          return qref.set({ count: 0, limit: s.limit });
        });
      });
      return Promise.all(tasks);
    }).then(function () {
      toast('已儲存設定');
      btn.disabled = false;
      btn.textContent = '儲存設定';
      refresh();
    }).catch(function (e) {
      toast('儲存失敗：' + e.message);
      btn.disabled = false;
      btn.textContent = '儲存設定';
    });
  }

  function refresh() {
    loadData().then(function () {
      renderSummary();
      renderFilter();
      renderTable();
    }).catch(function (e) { toast('載入失敗：' + e.message); });
  }

  // ---------- 初始化 ----------
  firebase.auth().onAuthStateChanged(function (user) {
    if (!user) { window.location.href = 'login.html'; return; }
    el('userEmail').textContent = user.email;
    refresh();
  });

  el('logoutBtn').addEventListener('click', function () {
    firebase.auth().signOut().then(function () { window.location.href = 'login.html'; });
  });
  el('refreshBtn').addEventListener('click', refresh);
  el('exportBtn').addEventListener('click', exportCsv);
  el('filterSession').addEventListener('change', function () {
    currentFilter = this.value;
    renderTable();
  });

  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      var isList = tab.dataset.tab === 'list';
      el('tab-list').style.display = isList ? 'block' : 'none';
      el('tab-settings').style.display = isList ? 'none' : 'block';
      if (!isList && settings) renderSettingsForm();
    });
  });

  el('addSessionBtn').addEventListener('click', function () {
    settings.sessions.push({ id: 's' + (settings.sessions.length + 1), name: '', time: '', limit: 25 });
    renderSessionEditor();
  });
  el('saveSettingsBtn').addEventListener('click', saveSettings);
})();
