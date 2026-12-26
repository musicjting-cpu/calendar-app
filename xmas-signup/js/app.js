(function () {
  var SETTINGS_DOC = 'christmasSettings/current';
  var settings = null;
  var quotaMap = {};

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

  var state = { campus: null, sessionId: null, adultCount: null, childCount: null };

  function el(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function showError(msg) {
    var e = el('errMsg');
    e.textContent = msg;
    e.classList.add('show');
  }
  function clearError() { el('errMsg').classList.remove('show'); }

  function renderHero() {
    el('hero').innerHTML =
      '<div class="badge">活動報名</div>' +
      '<h1>' + esc(settings.title) + '</h1>' +
      '<p>' + esc(settings.description) + '</p>';
  }

  function remainingFor(sessionId) {
    var q = quotaMap[sessionId];
    if (!q) return null;
    return Math.max(0, q.limit - q.count);
  }

  function renderCampuses() {
    var g = el('campusGroup');
    g.innerHTML = '';
    settings.campuses.forEach(function (c) {
      var label = document.createElement('label');
      label.className = 'option';
      label.innerHTML =
        '<input type="radio" name="campus" value="' + esc(c) + '">' +
        '<span class="opt-main"><span class="opt-title">' + esc(c) + '</span></span>';
      label.querySelector('input').addEventListener('change', function () {
        state.campus = c;
        clearError();
        document.querySelectorAll('#campusGroup .option').forEach(function (o) { o.classList.remove('selected'); });
        label.classList.add('selected');
      });
      g.appendChild(label);
    });
  }

  function renderSessions() {
    var g = el('sessionGroup');
    g.innerHTML = '';
    if (!settings.sessions || !settings.sessions.length) {
      g.innerHTML = '<div class="hint">尚未開放報名場次。</div>';
      return;
    }
    settings.sessions.forEach(function (s) {
      var remain = remainingFor(s.id);
      var isFull = (remain !== null && remain <= 0);
      var label = document.createElement('label');
      label.className = 'option' + (isFull ? ' full' : '');
      var badge = isFull
        ? '<span class="opt-badge full-badge">已額滿</span>'
        : (remain !== null ? '<span class="opt-badge">剩餘 ' + remain + ' 組</span>' : '');
      label.innerHTML =
        '<input type="radio" name="session" value="' + esc(s.id) + '"' + (isFull ? ' disabled' : '') + '>' +
        '<span class="opt-main"><span class="opt-title">' + esc(s.name) + '</span>' +
        '<span class="opt-sub">' + esc(s.time) + '</span></span>' + badge;
      if (!isFull) {
        label.querySelector('input').addEventListener('change', function () {
          state.sessionId = s.id;
          clearError();
          document.querySelectorAll('#sessionGroup .option').forEach(function (o) { o.classList.remove('selected'); });
          label.classList.add('selected');
        });
      }
      g.appendChild(label);
    });
  }

  function renderCountGroup(groupId, key) {
    var g = el(groupId);
    g.innerHTML = '';
    settings.countOptions.forEach(function (opt) {
      var isOther = (opt === '其他');
      var label = document.createElement('label');
      label.className = 'option';
      var extra = isOther ? '<input type="number" class="inline-num" min="1" max="99" placeholder="人數">' : '';
      label.innerHTML =
        '<input type="radio" name="' + key + '" value="' + esc(opt) + '">' +
        '<span class="opt-main"><span class="opt-title">' + esc(opt) + '</span></span>' + extra;
      var radio = label.querySelector('input[type=radio]');
      var numInput = label.querySelector('.inline-num');
      function setSelected() {
        state[key] = opt;
        clearError();
        document.querySelectorAll('#' + groupId + ' .option').forEach(function (o) { o.classList.remove('selected'); });
        label.classList.add('selected');
        if (isOther && numInput) numInput.focus();
      }
      radio.addEventListener('change', setSelected);
      if (numInput) {
        numInput.addEventListener('input', function () { if (radio.checked) state[key] = opt; });
        numInput.addEventListener('click', function () { radio.checked = true; setSelected(); });
      }
      g.appendChild(label);
    });
  }

  function countValue(groupId, key) {
    var radio = document.querySelector('input[name="' + key + '"]:checked');
    if (!radio) return null;
    if (radio.value === '其他') {
      var num = document.querySelector('#' + groupId + ' .inline-num');
      var v = num && num.value ? parseInt(num.value, 10) : null;
      return (v && v > 0) ? String(v) : null;
    }
    return radio.value;
  }

  function genCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var s = '';
    for (var i = 0; i < 6; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }

  function setLoading(loading) {
    var b = el('submitBtn');
    b.disabled = loading;
    b.textContent = loading ? '送出中…' : '送出報名';
  }

  function loadData() {
    return Promise.all([
      db.collection('christmasQuota').get(),
      db.doc(SETTINGS_DOC).get()
    ]).then(function (res) {
      res[0].forEach(function (doc) { quotaMap[doc.id] = doc.data(); });
      var snap = res[1];
      if (snap.exists) settings = snap.data();
      else settings = DEFAULT_SETTINGS;
      render();
    });
  }

  function render() {
    renderHero();
    renderCampuses();
    renderSessions();
    renderCountGroup('adultGroup', 'adultCount');
    renderCountGroup('childGroup', 'childCount');
  }

  function submit(e) {
    e.preventDefault();
    clearError();

    var name = el('name').value.trim();
    var adultNames = el('adultNames').value.trim();
    var campus = state.campus;
    var sessionId = state.sessionId;
    var adultCount = countValue('adultGroup', 'adultCount');
    var childCount = countValue('childGroup', 'childCount');

    if (!name) return showError('請填寫幼兒姓名。');
    if (!campus) return showError('請選擇「寶貝目前就讀或欲就讀」。');
    if (!sessionId) return showError('請選擇報名場次。');
    if (!adultNames) return showError('請填寫出席大人姓名。');
    if (!adultCount) return showError('請選擇參與人數（家長人數）。');
    if (!childCount) return showError('請選擇參與人數（幼兒人數）。');

    setLoading(true);

    var quotaRef = db.collection('christmasQuota').doc(sessionId);
    db.runTransaction(function (tx) {
      return tx.get(quotaRef).then(function (doc) {
        if (!doc.exists) throw new Error('尚未開放報名，請稍後再試。');
        var d = doc.data();
        var count = d.count || 0;
        var limit = d.limit || 0;
        if (count >= limit) throw new Error('此場次已額滿，請選擇其他場次。');
        tx.update(quotaRef, { count: count + 1 });
      });
    }).then(function () {
      var code = genCode();
      return db.collection('christmasRegistrations').add({
        name: name,
        campus: campus,
        sessionId: sessionId,
        adultNames: adultNames,
        adultCount: adultCount,
        childCount: childCount,
        code: code,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      }).then(function () { return code; })
        .catch(function (err) {
          // 寫入失敗時退回名額
          quotaRef.get().then(function (doc) {
            if (doc.exists && (doc.data().count || 0) > 0) {
              return quotaRef.update({ count: (doc.data().count || 0) - 1 });
            }
          }).catch(function () {});
          throw err;
        });
    }).then(function (code) {
      showSuccess(code);
    }).catch(function (err) {
      setLoading(false);
      showError(err && err.message ? err.message : '報名失敗，請稍後再試。');
    });
  }

  function showSuccess(code) {
    var form = el('regForm');
    var panel = el('successPanel');
    form.style.display = 'none';
    panel.style.display = 'block';
    panel.innerHTML =
      '<div class="tick">✓</div>' +
      '<h2>報名成功</h2>' +
      '<p>您的報名編號</p>' +
      '<div class="code">' + esc(code) + '</div>' +
      '<p>請記下編號，活動當天出示以利核對。<br>感謝您的報名！</p>';
    panel.scrollIntoView({ behavior: 'smooth' });
  }

  el('regForm').addEventListener('submit', submit);

  loadData().catch(function (e) {
    console.error(e);
    showError('載入失敗，請重新整理頁面。');
  });
})();
