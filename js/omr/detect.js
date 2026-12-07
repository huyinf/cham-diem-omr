/* Port cua omr/detect.py sang OpenCV.js.
 * C = module OpenCV da duoc await (cv la thenable trong ban 4.9).
 * Anh truyen vao dang RGBA (tu canvas), khong can OffscreenCanvas -> chay duoc
 * tren moi iOS Safari co service worker. */
(function (root) {
  'use strict';
  const OMR = (root.OMR = root.OMR || {});
  const L = OMR.layout;

  const R_IN = L.R_BUB * 0.72;
  const R_MID = L.R_BUB * 1.18;
  const R_OUT = L.R_BUB * 1.62;
  const MIN_ABSOLUTE = 24.0;
  const COLOR_SAT_MAX = 70;
  const FAINT_RATIO = 0.58;
  const MAX_SIDE = 2400;

  class OMRReadError extends Error {}

  /* Python round() lam tron .5 ve so chan (banker's rounding); JS Math.round
   * thi lam tron len. De khop tung pixel voi ban Python, dung ham nay. */
  function pyRound(v) {
    const f = Math.floor(v);
    const diff = v - f;
    if (diff > 0.5) return f + 1;
    if (diff < 0.5) return f;
    return f % 2 === 0 ? f : f + 1;
  }
  const pyRound2 = (v) => pyRound(v * 100) / 100;

  function largestSquareCenters(C, gray) {
    let h = gray.rows, w = gray.cols;
    let src = gray;
    if (Math.max(h, w) > MAX_SIDE) {
      const sc = MAX_SIDE / Math.max(h, w);
      src = new C.Mat();
      C.resize(gray, src, new C.Size(Math.round(w * sc), Math.round(h * sc)), 0, 0, C.INTER_AREA);
      h = src.rows; w = src.cols;
    }
    const bw = new C.Mat();
    C.threshold(src, bw, 95, 255, C.THRESH_BINARY_INV);
    let contours;
    try {
      const r = C.findContours(bw, C.RETR_LIST, C.CHAIN_APPROX_SIMPLE);
      if (r && r.contours) contours = r.contours;
    } catch (e) { /* ban cu dung MatVector */ }
    let vec = null, hierarchy = null;
    if (!contours) {
      vec = new C.MatVector();
      hierarchy = new C.Mat();
      try {
        C.findContours(bw, vec, hierarchy, C.RETR_LIST, C.CHAIN_APPROX_SIMPLE);
        contours = vec;
      } catch (e) {
        vec.delete(); hierarchy.delete(); bw.delete();
        if (src !== gray) src.delete();
        throw new OMRReadError('Khong the tim contour tren anh: ' + e.message);
      }
    }
    const cands = [];
    const n = contours.size ? contours.size() : 0;
    for (let i = 0; i < n; i++) {
      const c = contours.get(i);
      const area = C.contourArea(c);
      if (area < 40) { c.delete(); continue; }
      const r = C.boundingRect(c);
      const rw = r.width, rh = r.height;
      if (rw < 6 || rh < 6) { c.delete(); continue; }
      const ratio = rw / rh;
      if (!(ratio >= 0.65 && ratio <= 1.55)) { c.delete(); continue; }
      if (area / (rw * rh) < 0.55) { c.delete(); continue; }
      cands.push({ area, x: r.x + rw / 2.0, y: r.y + rh / 2.0 });
      c.delete();
    }
    if (hierarchy) hierarchy.delete();
    if (vec) vec.delete();
    bw.delete();
    if (src !== gray) src.delete();
    if (!cands.length) return { centers: [], size: [w, h] };
    const amax = Math.max(...cands.map(c => c.area));
    const big = cands.filter(c => c.area >= amax * 0.42).map(c => [c.x, c.y]);
    return { centers: big, size: [w, h] };
  }

  function align(C, bgr) {
    const gray = new C.Mat();
    C.cvtColor(bgr, gray, C.COLOR_BGR2GRAY);
    const lap = new C.Mat();
    C.Laplacian(gray, lap, C.CV_64F);
    const meanMat = new C.Mat(), stdMat = new C.Mat();
    C.meanStdDev(lap, meanMat, stdMat);
    const sharpness = stdMat.data64F[0] * stdMat.data64F[0];
    meanMat.delete(); stdMat.delete(); lap.delete();
    const brightness = C.mean(gray)[0];

    const found = largestSquareCenters(C, gray);
    gray.delete();
    const quality = {
      sharpness: Math.round(sharpness * 10) / 10,
      brightness: Math.round(brightness * 10) / 10,
      fiducials: found.centers.length,
      inputSize: found.size
    };
    if (found.centers.length < 4) {
      throw new OMRReadError(
        `Khong tim thay du 4 o dinh vi goc (tim thay ${found.centers.length}). ` +
        'Anh co the bi cat goc, qua mo hoac chup nghieng qua muc.');
    }
    const pts = found.centers;
    const sum = pts.map(p => p[0] + p[1]);
    const dif = pts.map(p => p[1] - p[0]);
    const tl = pts[sum.indexOf(Math.min(...sum))];
    const tr = pts[dif.indexOf(Math.min(...dif))];
    const bl = pts[dif.indexOf(Math.max(...dif))];
    const br = pts[sum.indexOf(Math.max(...sum))];

    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const dTop = dist(tr, tl), dLeft = dist(bl, tl);
    if (dTop < 20 || dLeft < 20) {
      throw new OMRReadError('Cac o dinh vi qua gan nhau; anh khong phai phieu OMR hop le.');
    }
    const ratio = dLeft / dTop;
    if (!(ratio >= 1.15 && ratio <= 1.75)) {
      throw new OMRReadError(`Ty le phieu khong hop le (${ratio.toFixed(2)}). Co the da chup sai phieu hoac bi cat.`);
    }
    quality.cornerRatio = Math.round(ratio * 1000) / 1000;

    const s = L.WORK_SCALE;
    const [tlC, trC, blC, brC] = L.cornerFiducials();
    const src = C.matFromArray(4, 2, C.CV_32F, [...tl, ...tr, ...br, ...bl]);
    const dst = C.matFromArray(4, 2, C.CV_32F, [
      tlC[0] * s, tlC[1] * s, trC[0] * s, trC[1] * s,
      brC[0] * s, brC[1] * s, blC[0] * s, blC[1] * s
    ]);
    const M = C.getPerspectiveTransform(src, dst);
    const W = L.CANON_W * s, H = L.CANON_H * s;
    const warped = new C.Mat();
    C.warpPerspective(bgr, warped, M, new C.Size(W, H), C.INTER_CUBIC,
                      C.BORDER_CONSTANT, new C.Scalar(255, 255, 255, 255));
    src.delete(); dst.delete(); M.delete();
    return { warped, quality };
  }

  function measureInk(C, warped, codeDigits, counts, ignoreColor) {
    ignoreColor = ignoreColor !== false;
    const H = warped.rows, W = warped.cols;
    const gray = new C.Mat();
    C.cvtColor(warped, gray, C.COLOR_BGR2GRAY);
    const g = gray.data; // Uint8Array, W*H
    let sat = null;
    if (ignoreColor) {
      const hsv = new C.Mat();
      C.cvtColor(warped, hsv, C.COLOR_BGR2HSV);
      sat = hsv.data;
      // copy S channel before deleting hsv
      const sBuf = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) sBuf[i] = sat[i * 3 + 1];
      hsv.delete();
      sat = sBuf;
    }
    const dark = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) {
      let v = 255 - g[i];
      if (sat && sat[i] >= COLOR_SAT_MAX) v = 0;
      dark[i] = v;
    }
    gray.delete();

    const s = L.WORK_SCALE;
    const rIn = Math.max(3, Math.floor(R_IN * s));
    const rMid = Math.max(rIn + 2, Math.floor(R_MID * s));
    const rOut = Math.max(rMid + 2, Math.floor(R_OUT * s));
    const inIdx = [], ringIdx = [];
    const rIn2 = rIn * rIn, rMid2 = rMid * rMid, rOut2 = rOut * rOut;
    for (let yy = -rOut; yy <= rOut; yy++) {
      for (let xx = -rOut; xx <= rOut; xx++) {
        const d2 = xx * xx + yy * yy;
        if (d2 <= rIn2) inIdx.push([yy, xx]);
        if (d2 >= rMid2 && d2 <= rOut2) ringIdx.push([yy, xx]);
      }
    }

    const scores = {}, vals = [];
    for (const [part, key, x, y] of L.allBubbleCenters(codeDigits, counts)) {
      const cx = pyRound(x * s), cy = pyRound(y * s);
      if (cx - rOut < 0 || cy - rOut < 0 || cx + rOut >= W || cy + rOut >= H) continue;
      let sumIn = 0, sumBg = 0;
      for (const [dy, dx] of inIdx) sumIn += dark[(cy + dy) * W + (cx + dx)];
      for (const [dy, dx] of ringIdx) sumBg += dark[(cy + dy) * W + (cx + dx)];
      const v = Math.max(0, sumIn / inIdx.length - sumBg / ringIdx.length);
      scores[key] = pyRound2(v);
      vals.push(v);
    }
    if (!vals.length) throw new OMRReadError('Khong tim thay o doc nao tren phieu.');

    // numpy dtype=uint8: truncate + wrap modulo 256
    const u8 = new Uint8Array(vals.length);
    for (let i = 0; i < vals.length; i++) u8[i] = ((vals[i] | 0) % 256 + 256) % 256;
    const srcMat = C.matFromArray(vals.length, 1, C.CV_8U, u8);
    const dstMat = new C.Mat();
    let thr = Number(C.threshold(srcMat, dstMat, 0, 255, C.THRESH_BINARY + C.THRESH_OTSU));
    srcMat.delete(); dstMat.delete();
    thr = Math.max(thr, MIN_ABSOLUTE);
    const vmax = Math.max(...vals);
    if (vmax > 0) thr = Math.min(thr, vmax * 0.72);
    const stats = {
      min: Math.round(Math.min(...vals) * 100) / 100,
      max: Math.round(vmax * 100) / 100,
      mean: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100,
      threshold: Math.round(thr * 100) / 100,
      bubbles: vals.length
    };
    return { scores, thr, stats };
  }

  function pick(scores, thr, keys, label) {
    const marked = keys.filter(k => k in scores && scores[k] >= thr).map(k => [k, scores[k]]);
    const faint = keys.filter(k => k in scores && FAINT_RATIO * thr <= scores[k] && scores[k] < thr)
                      .map(k => [k, scores[k]]);
    if (marked.length === 1) return [marked[0][0], null];
    if (marked.length > 1) {
      return [null, `Tô nhiều ô (${marked.map(m => m[0].split('-').pop()).join(', ')}) ở ${label}`];
    }
    if (faint.length) return [null, `Tô mờ/không rõ ở ${label}`];
    return [null, null];
  }
  const tail = (v) => String(v).split('-').pop();

  function decode(scores, thr, codeDigits, counts, expectedCode) {
    counts = counts || {};
    const review = [], answers = {};
    const geo = L.digitGridGeometry(codeDigits);
    const decoded = {};
    for (const name of ['sbd', 'code']) {
      const cols = geo[name].cols;
      let value = '';
      const bad = [];
      for (let c = 0; c < cols; c++) {
        const keys = [];
        for (let d = 0; d < 10; d++) keys.push(`${name}-${c}-${d}`);
        const [v, why] = pick(scores, thr, keys, `cột ${c + 1} ${name}`);
        if (why) bad.push(`${name} cột ${c + 1}: ${why}`);
        value += v ? tail(v) : ' ';
      }
      decoded[name] = value;
      if (bad.length || value.trim() === '') review.push(bad.length ? bad.join('; ') : `Thiếu thông tin ${name}`);
    }
    const sbd = decoded.sbd;
    const examCode = decoded.code.replace(/ /g, '');
    if (expectedCode && examCode && String(examCode).padStart(String(expectedCode).length, '0') !== String(expectedCode)) {
      review.push(`Mã đề đọc được (${examCode}) khác mã đề mong đợi (${expectedCode})`);
    }
    if (examCode.length !== codeDigits) {
      review.push(`Mã đề đọc được '${examCode}' chưa đủ ${codeDigits} chữ số`);
    }
    const ab = L.answerBubbles(codeDigits, counts);

    for (const q of Object.keys(ab.I)) {
      const keys = [...'ABCD'].map(o => `I-${q}-${o}`);
      const [v, why] = pick(scores, thr, keys, `câu I-${q}`);
      if (why) review.push(why);
      if (v) answers[`I-${q}`] = tail(v);
      else if (!why) review.push(`Bỏ trống câu I-${q}`);
    }
    for (const q of Object.keys(ab.II)) {
      const chars = [];
      let flag = null;
      for (const sub of Object.keys(ab.II[q])) {
        const [v, why] = pick(scores, thr, [`II-${q}-${sub}-D`, `II-${q}-${sub}-S`], `câu II-${q} ý ${sub}`);
        if (why) flag = why;
        chars.push(v ? (v.endsWith('-D') ? 'Đ' : 'S') : ' ');
      }
      answers[`II-${q}`] = chars.join('');
      if (flag) review.push(flag);
      if (!chars.join('').trim()) review.push(`Bỏ trống câu II-${q}`);
    }
    for (const q of Object.keys(ab.III)) {
      const node = ab.III[q];
      let out = '';
      const [minus, w1] = pick(scores, thr, [`III-${q}-minus`], `câu III-${q} dấu trừ`);
      const [comma, w2] = pick(scores, thr, [`III-${q}-comma`], `câu III-${q} dấu phẩy`);
      if (w1 || w2) review.push((w1 || '') + (w1 && w2 ? ' ' + w2 : w2 || ''));
      if (minus) out += '-';
      const digits = [];
      for (let col = 0; col < 4; col++) {
        const keys = [];
        for (let d = 0; d < 10; d++) keys.push(`III-${q}-d${col}-${d}`);
        const [v, why] = pick(scores, thr, keys, `câu III-${q} chữ số ${col + 1}`);
        if (why) review.push(why);
        digits.push(v ? tail(v) : '');
      }
      let body = digits.join('');
      if (comma && body) body = body[0] + ',' + body.slice(1);
      answers[`III-${q}`] = out + body;
      if (!body) review.push(`Bỏ trống câu III-${q}`);
    }
    return { sbd, examCode, answers, review };
  }

  function readSheet(C, rgba, width, height, opts) {
    opts = opts || {};
    const codeDigits = opts.codeDigits || 4;
    const counts = opts.counts || { I: 40, II: 8, III: 6 };
    const rgbaView = new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength);
    const srcMat = C.matFromArray(height, width, C.CV_8UC4, rgbaView);
    const bgr = new C.Mat();
    C.cvtColor(srcMat, bgr, C.COLOR_RGBA2BGR);
    srcMat.delete();

    let aligned;
    try {
      aligned = align(C, bgr);
    } catch (e) {
      bgr.delete();
      if (e instanceof OMRReadError) return { ok: false, reason: e.message, review: [e.message] };
      return { ok: false, reason: 'Lỗi căn chỉnh ảnh: ' + e.message, review: [e.message] };
    }
    bgr.delete();
    const { warped, quality } = aligned;
    let measured;
    try {
      measured = measureInk(C, warped, codeDigits, counts, true);
    } finally {
      warped.delete();
    }
    const { scores, thr, stats } = measured;
    const result = decode(scores, thr, codeDigits, counts, opts.expectedCode || null);
    result.ok = true;
    result.quality = quality;
    result.stats = stats;
    result.threshold = Math.round(thr * 100) / 100;
    if (quality.sharpness < 35) result.review.push(`Ảnh hơi mờ (độ nét ${quality.sharpness.toFixed(0)}) - nên kiểm tra lại`);
    if (quality.brightness < 120) result.review.push(`Ảnh tối (độ sáng ${quality.brightness.toFixed(0)}) - nên chụp lại`);
    if (opts.debug) {
      result.debug = { scores, thr, width: L.CANON_W * L.WORK_SCALE, height: L.CANON_H * L.WORK_SCALE };
    }
    return result;
  }

  OMR.detect = { readSheet, align, measureInk, decode, pick, OMRReadError,
                 constants: { R_IN, R_MID, R_OUT, FAINT_RATIO } };
})(typeof self !== 'undefined' ? self : globalThis);
