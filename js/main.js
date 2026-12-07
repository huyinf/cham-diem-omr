/* UI + dieu phoi. Moi tinh toan ong vao Web Worker; main thread chi doc anh,
 * cham diem bang OMR.grade va luu vao localStorage. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s === undefined || s === null ? '' : s)
    .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEFAULTS = { I: 40, II: 8, III: 6 };
  const LS = { cfg: 'chamomr.config', results: 'chamomr.results', debug: 'chamomr.debug', test: 'chamomr.test' };

  const state = {
    config: load(LS.cfg, null),
    results: load(LS.results, []),
    debug: load(LS.debug, false),
    testOnly: load(LS.test, false),
    busy: false
  };

  function load(key, dflt) {
    try { const v = localStorage.getItem(key); return v === null ? dflt : JSON.parse(v); }
    catch (e) { return dflt; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e) { toast('Không lưu được vào bộ nhớ máy. Hãy xuất bản sao lưu JSON.'); }
  }
  function toast(msg) { $('scanInfo').textContent = msg; }

  // ---------------------------------------------------------------- worker --
  let worker = null, nextId = 1;
  const pending = new Map();
  function initWorker() {
    worker = new Worker(new URL('js/worker.js', location.href));
    worker.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'pong') {
        $('engine').textContent = 'OpenCV sẵn sàng' + (m.version ? ' · 4.9.0' : '');
        $('engine').className = 'pill pill-ok';
        return;
      }
      if (m.type === 'result' && pending.has(m.id)) {
        pending.get(m.id)(m.result);
        pending.delete(m.id);
      }
    };
    worker.onerror = (e) => {
      $('engine').textContent = 'Lỗi OpenCV: ' + e.message;
      $('engine').className = 'pill pill-bad';
    };
    worker.postMessage({ type: 'ping' });
  }
  function scanInWorker(rgba, width, height, opts) {
    return new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      worker.postMessage({
        type: 'scan', id, rgba, width, height,
        codeDigits: opts.codeDigits, counts: opts.counts,
        expectedCode: opts.expectedCode || null, debug: !!opts.debug
      }, [rgba.buffer]);
    });
  }

  // ---------------------------------------------------------------- images --
  async function decodeImage(blob, maxEdge) {
    maxEdge = maxEdge || 2400;
    let bitmap = null;
    try {
      bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch (e) {
      bitmap = await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không mở được ảnh (có thể là HEIC trên trình duyệt không phải Safari).')); };
        img.src = url;
      });
    }
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, w, h);
    if (bitmap.close) bitmap.close();
    const data = ctx.getImageData(0, 0, w, h);
    return { rgba: new Uint8ClampedArray(data.data.buffer), width: w, height: h };
  }

  // ---------------------------------------------------------------- config --
  function renderConfig() {
    const info = $('cfgInfo');
    $('printCode').innerHTML = '';
    if (!state.config) {
      info.textContent = 'Chưa có cấu hình. Nạp file JSON xuất từ tab 4. Chấm Bài của phần mềm gốc.';
      state.config && ($('printCode').disabled = true);
      return;
    }
    const codes = Object.keys(state.config.keys || {});
    const digits = Number(state.config.codeDigits || 4);
    const c = state.config.counts || DEFAULTS;
    info.textContent = `Đã nạp ${codes.length} mã đề (${codes.join(', ')}), mã ${digits} số, ` +
      `số câu I=${c.I || 40}, II=${c.II || 8}, III=${c.III || 6}.`;
    $('printCode').disabled = false;
    for (const code of codes) {
      const o = document.createElement('option');
      o.value = o.textContent = code;
      $('printCode').appendChild(o);
    }
    $('printDigits').value = String(digits);
  }

  async function onConfigFile(file) {
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const obj = JSON.parse(text);
      if (!obj.keys || typeof obj.keys !== 'object' || !Object.keys(obj.keys).length) {
        throw new Error("File JSON không có trường 'keys' chứa đáp án các mã đề.");
      }
      obj.codeDigits = Number(obj.codeDigits || 4);
      obj.counts = Object.assign({}, DEFAULTS, obj.counts || {});
      obj.scoring = Object.assign({ MCQ: 0.25, TF: 0.25, SA: 0.5, ESSAY: 1, TOL: 0.01 }, obj.scoring || {});
      state.config = obj;
      save(LS.cfg, obj);
      renderConfig();
      toast(`Đã nạp cấu hình: ${Object.keys(obj.keys).length} mã đề.`);
    } catch (e) { toast('Lỗi nạp cấu hình: ' + e.message); }
  }

  // ----------------------------------------------------------------- scan --
  function ungraded(rec, reason) {
    return {
      studentId: rec.studentId || '', name: rec.name || '', studentClass: rec.studentClass || '',
      examCode: rec.examCode || '', objective: 0, objectiveMax: 0, essayScore: 0, essayMax: 0,
      total: 0, maxTotal: 0, issues: [reason].concat(rec.omrReview || []), details: [],
      status: 'Cần kiểm tra', image: '', quality: rec.quality || {},
      answers: rec.answers || {}, essayScores: {}, omrReview: rec.omrReview || [],
      rawScan: {}, filename: rec.filename || ''
    };
  }
  function makeRecord(read, filename) {
    const rec = {
      studentId: String(read.sbd || '').trim(), name: '', studentClass: '',
      examCode: read.examCode || '', answers: read.answers || {}, essayScores: {},
      omrReview: read.review || [], quality: read.quality || {}, filename: filename || ''
    };
    if (state.config) {
      const codes = Object.keys(state.config.keys || {}).map(String);
      const raw = String(rec.examCode).replace(/\D/g, '');
      const digits = Number(state.config.codeDigits || 4);
      if (raw && !codes.includes(raw)) {
        const padded = raw.padStart(digits, '0');
        const matches = codes.filter(k => String(k).padStart(digits, '0') === padded);
        if (matches.length === 1) rec.examCode = matches[0];
      }
    }
    return rec;
  }

  async function scanFiles(files) {
    if (state.busy) return;
    if (!state.config && !state.testOnly) {
      toast('Chưa có cấu hình. Nạp JSON ở mục 1 hoặc tick "Chỉ test nhận diện ảnh".');
      return;
    }
    state.busy = true;
    const total = files.length;
    let done = 0;
    const digits = state.config ? Number(state.config.codeDigits || 4)
      : Number(($('printDigits').value) || 4);
    const counts = state.config ? state.config.counts : DEFAULTS;
    $('progressWrap').hidden = false;
    try {
      for (const f of files) {
        $('progressText').textContent = `Đang xử lý ${done + 1}/${total}: ${f.name || 'ảnh'}`;
        $('progressBar').style.width = (100 * done / total) + '%';
        let read;
        try {
          const img = await decodeImage(f);
          read = await scanInWorker(img.rgba, img.width, img.height, {
            codeDigits: digits, counts, debug: state.debug, expectedCode: null
          });
        } catch (e) {
          read = { ok: false, reason: e.message, review: [e.message] };
        }
        done++;
        $('progressBar').style.width = (100 * done / total) + '%';
        if (!read.ok) {
          toast(`Ảnh ${f.name || ''} không đọc được: ${read.reason || 'lỗi không xác định'}`);
          continue;
        }
        if (state.testOnly) {
          renderTestResult(read, f.name || '');
          continue;
        }
        const rec = makeRecord(read, f.name || '');
        let graded;
        try { graded = OMR.grade.gradeRecord(rec, state.config); }
        catch (e) { graded = ungraded(rec, 'Không chấm tự động: ' + e.message); }
        graded.answers = rec.answers;
        graded.essayScores = rec.essayScores;
        graded.omrReview = rec.omrReview || [];
        graded.rawScan = { quality: rec.quality, stats: read.stats, threshold: read.threshold, bubbles: read.stats && read.stats.bubbles };
        graded.filename = rec.filename;
        graded.status = graded.issues && graded.issues.length ? 'Cần kiểm tra' : 'Đã chấm đủ';
        graded.index = state.results.length;
        state.results.push(graded);
        save(LS.results, state.results);
        renderResults();
      }
      $('progressText').textContent = `Xong ${done}/${total} ảnh.`;
    } finally {
      state.busy = false;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    }
  }

  function renderTestResult(read, filename) {
    const box = document.createElement('div');
    box.className = 'card';
    const answerCount = Object.values(read.answers || {}).filter(v => String(v).trim()).length;
    box.innerHTML = `<div class="card-head"><span class="card-title">${esc(filename)}</span>` +
      `<span class="pill pill-ok">SBD: ${esc(read.sbd || '—')} · Mã: ${esc(read.examCode || '—')}</span></div>` +
      `<p class="test-line">Đọc được ${answerCount} câu trả lời · ${(read.review || []).length} mục cần kiểm tra · ` +
      `độ nét ${read.quality ? read.quality.sharpness : '?'} · ngưỡng mực ${read.threshold}</p>` +
      ((read.review || []).length ? `<ul class="issues">${read.review.slice(0, 8).map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : '');
    $('results').prepend(box);
    $('resultCount').textContent = $('results').children.length;
  }

  // --------------------------------------------------------------- results --
  function renderResults() {
    const host = $('results');
    host.innerHTML = '';
    $('resultCount').textContent = state.results.length;
    if (!state.results.length) {
      host.innerHTML = '<p class="empty">Chưa có kết quả. Chọn ảnh ở mục 3 để bắt đầu.</p>';
      return;
    }
    state.results.forEach((r) => {
      const idx = r.index;
      const bad = (r.issues || []).length;
      const cls = r.status === 'Đã chấm đủ' ? 'status-ok' : (bad ? 'status-warn' : 'status-ok');
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML =
        `<div class="card-head"><div><div class="card-title">${esc(r.studentId || '—')} · ${esc(r.name || '')} ` +
        `${esc(r.studentClass || '')} · Mã ${esc(r.examCode || '—')}</div>` +
        `<span class="status ${cls}">${esc(r.status || '')}</span></div>` +
        `<div class="card-score">${r.total} / ${r.maxTotal}</div></div>` +
        (bad ? `<ul class="issues">${r.issues.slice(0, 6).map(i => `<li>${esc(i)}</li>`).join('')}` +
          (bad > 6 ? `<li>… và ${bad - 6} mục khác</li>` : '') + '</ul>' : '') +
        `<div class="card-actions"><button class="btn" data-edit="${idx}">Sửa</button>` +
        `<button class="btn btn-ghost" data-del="${idx}">Xóa</button></div>`;
      host.appendChild(card);
    });
  }

  function openEditor(idx) {
    const r = state.results[idx];
    if (!r) return;
    $('editIndex').textContent = '#' + (idx + 1);
    const fields = [];
    for (const [key, label] of [['studentId', 'SBD'], ['name', 'Họ tên'],
                                ['studentClass', 'Lớp'], ['examCode', 'Mã đề']]) {
      fields.push(`<label>${label}<input type="text" data-field="${key}" value="${esc(r[key] || '')}"></label>`);
    }
    for (const d of (r.details || [])) {
      fields.push(`<label>${esc(d.question)} (đúng: ${esc(d.expected)})` +
        `<input type="text" data-detail="${esc(d.question)}" value="${esc(d.given || '')}"></label>`);
    }
    $('editFields').innerHTML = fields.join('');
    $('clearIssues').checked = false;
    $('modal').hidden = false;
  }
  function saveEdit() {
    const idx = Number($('editIndex').textContent.replace('#', '')) - 1;
    const r = state.results[idx];
    if (!r) return;
    const rec = {
      studentId: r.studentId || '', name: r.name || '', studentClass: r.studentClass || '',
      examCode: r.examCode || '', answers: Object.assign({}, r.answers || {}),
      essayScores: Object.assign({}, r.essayScores || {}),
      omrReview: $('clearIssues').checked ? [] : (r.omrReview || []),
      quality: r.quality || {}
    };
    $('editFields').querySelectorAll('[data-field]').forEach(el => { rec[el.dataset.field] = el.value; });
    $('editFields').querySelectorAll('[data-detail]').forEach(el => {
      const q = el.dataset.detail;
      if (q.startsWith('IV-')) rec.essayScores[q] = el.value;
      else rec.answers[q] = el.value;
    });
    if (!state.config) { toast('Không có cấu hình để chấm lại.'); return; }
    let graded;
    try { graded = OMR.grade.gradeRecord(rec, state.config); }
    catch (e) { graded = ungraded(rec, 'Không chấm tự động: ' + e.message); }
    Object.assign(r, graded);
    r.answers = rec.answers; r.essayScores = rec.essayScores; r.omrReview = rec.omrReview;
    r.index = idx; r.filename = r.filename || '';
    r.status = (r.issues || []).length ? 'Cần kiểm tra' : 'Đã chấm đủ';
    save(LS.results, state.results);
    $('modal').hidden = true;
    renderResults();
  }

  // ---------------------------------------------------------------- export --
  async function saveBlob(blob, filename) {
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  function exportXlsx() {
    if (!state.results.length) return toast('Chưa có kết quả để xuất.');
    try { saveBlob(OMR.report.toXlsx(state.results), 'Ket_Qua_Cham_Bai_OMR.xlsx'); }
    catch (e) { toast('Lỗi xuất Excel: ' + e.message); }
  }
  function exportCsv() {
    if (!state.results.length) return toast('Chưa có kết quả để xuất.');
    saveBlob(OMR.report.toCsv(state.results), 'Ket_Qua_Cham_Bai_OMR.csv');
  }
  function exportBackup() {
    const data = { version: 1, exportedAt: new Date().toISOString(),
                   config: state.config, results: state.results };
    saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
             'cham-omr-sao-luu.json');
  }
  async function restoreBackup(file) {
    try {
      const obj = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      if (!Array.isArray(obj.results)) throw new Error('Không thấy danh sách results.');
      state.results = obj.results.map((r, i) => Object.assign(r, { index: i }));
      if (obj.config) state.config = obj.config;
      save(LS.results, state.results);
      if (state.config) save(LS.cfg, state.config);
      renderConfig(); renderResults();
      toast(`Đã khôi phục ${state.results.length} bài.`);
    } catch (e) { toast('Lỗi khôi phục: ' + e.message); }
  }

  // --------------------------------------------------------------- helpers --
  function updateStoreInfo() {
    if (!navigator.storage || !navigator.storage.estimate) return;
    navigator.storage.estimate().then((e) => {
      const mb = (x) => (x / 1048576).toFixed(1) + ' MB';
      $('storeInfo').textContent = `Bộ nhớ: ${mb(e.usage)} / ${mb(e.quota)}`;
    });
  }
  function updateInstallBanner() {
    const standalone = window.navigator.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    const dismissed = load('chamomr.installDismissed', false);
    $('installBanner').hidden = standalone || dismissed;
  }
  function updateOnline() {
    $('offlineBanner').hidden = navigator.onLine;
  }

  // ------------------------------------------------------------------ init --
  function bind() {
    $('cfgFile').addEventListener('change', (e) => {
      if (e.target.files[0]) onConfigFile(e.target.files[0]);
      e.target.value = '';
    });
    $('cfgClear').addEventListener('click', () => {
      state.config = null; save(LS.cfg, null); renderConfig();
      toast('Đã xóa cấu hình.');
    });
    $('printBtn').addEventListener('click', () => {
      if (!state.config) return toast('Cần nạp cấu hình trước khi in phiếu.');
      const code = $('printCode').value;
      const svg = OMR.template.buildSvg(Number($('printDigits').value), code);
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const a = document.createElement('a');
      a.href = url; a.download = `Phieu_OMR_${code}.svg`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
    $('scanFiles').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length) await scanFiles(files);
    });
    $('sampleBtn').addEventListener('click', async () => {
      try {
        const resp = await fetch(new URL('assets/sample.jpg', location.href));
        if (!resp.ok) throw new Error('Không tìm thấy ảnh mẫu.');
        const blob = await resp.blob();
        await scanFiles([new File([blob], 'phieu_test_sach_0101.png', { type: 'image/png' })]);
      } catch (err) { toast(err.message); }
    });
    $('debugChk').addEventListener('change', (e) => { state.debug = e.target.checked; save(LS.debug, state.debug); });
    $('testChk').addEventListener('change', (e) => { state.testOnly = e.target.checked; save(LS.test, state.testOnly); });
    $('xlsxBtn').addEventListener('click', exportXlsx);
    $('csvBtn').addEventListener('click', exportCsv);
    $('backupBtn').addEventListener('click', exportBackup);
    $('clearBtn').addEventListener('click', () => {
      if (!confirm('Xóa tất cả kết quả trên máy này?')) return;
      state.results = []; save(LS.results, []); renderResults();
    });
    $('restoreFile').addEventListener('change', (e) => {
      if (e.target.files[0]) restoreBackup(e.target.files[0]);
      e.target.value = '';
    });
    $('results').addEventListener('click', (e) => {
      const ed = e.target.closest('[data-edit]');
      const del = e.target.closest('[data-del]');
      if (ed) openEditor(Number(ed.dataset.edit));
      if (del) {
        const i = Number(del.dataset.del);
        state.results.splice(i, 1).forEach((r, k) => { r.index = i + k; });
        save(LS.results, state.results); renderResults();
      }
    });
    $('editClose').addEventListener('click', () => { $('modal').hidden = true; });
    $('editSave').addEventListener('click', saveEdit);
    $('editDelete').addEventListener('click', () => {
      const idx = Number($('editIndex').textContent.replace('#', '')) - 1;
      state.results.splice(idx, 1).forEach((r, k) => { r.index = idx + k; });
      save(LS.results, state.results); $('modal').hidden = true; renderResults();
    });
    $('dismissInstall').addEventListener('click', () => {
      save('chamomr.installDismissed', true); $('installBanner').hidden = true;
    });
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
  }

  function init() {
    $('debugChk').checked = !!state.debug;
    $('testChk').checked = !!state.testOnly;
    renderConfig();
    renderResults();
    updateStoreInfo();
    updateInstallBanner();
    updateOnline();
    bind();
    initWorker();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register(new URL('sw.js', location.href)).catch(() => {});
    }
  }
  // Hook nho de test/kiem thu (va debug tren Safari Web Inspector).
  window.OMR_APP_STATE = state;
  init();
})();
