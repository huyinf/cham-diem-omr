/* Port cua omr/layout.py. DAY LA single source of truth cho toa do phieu.
 * Don vi: viewBox SVG 800 x 1130. Moi toa do la tam cua o (x, y). */
(function (root) {
  'use strict';
  const OMR = (root.OMR = root.OMR || {});

  const CANON_W = 800;
  const CANON_H = 1130;
  const WORK_SCALE = 2;
  const R_BUB = 5.5;

  const FID_BASE = [[42, 34], [546, 34], [734, 34], [42, 318],
                    [734, 308], [42, 1062], [734, 1062]];
  const FID_EXTRA_4 = [506, 308];
  const P1_COL_X = [85, 250, 415, 580];
  const P1_TOP = 358, P1_BOX_H = 198;
  const P2_TOP = 582, P2_BOX_H = 112;
  const P3_TOP = 720, P3_BOX_H = 312;
  const P3_TOTAL_W = 635;
  const P3_COL_W = P3_TOTAL_W / 6.0;
  const SUB_BOX_W = 20.5;

  function isFourDigit(code) {
    return String(code).replace(/\D/g, '').length >= 4;
  }
  function sbdGeometry(digits) {
    return digits === 4 ? { x0: 528, w: 15.2, cols: 8 } : { x0: 576, w: 15.8, cols: 6 };
  }
  function codeGeometry(digits) {
    return digits === 4 ? { x0: 671, w: 15.8, cols: 4 } : { x0: 687, w: 15.8, cols: 3 };
  }
  function largeFiducials(digits) {
    const pts = FID_BASE.map(([x, y]) => [x + 11, y + 11, 22]);
    if (digits === 4) pts.push([FID_EXTRA_4[0] + 11, FID_EXTRA_4[1] + 11, 22]);
    return pts;
  }
  function cornerFiducials() {
    // TL, TR, BL, BR
    return [[53, 45], [745, 45], [53, 1073], [745, 1073]];
  }
  function allFiducials(digits) {
    const pts = FID_BASE.map(([x, y]) => [x, y, 22]);
    if (digits === 4) pts.push([FID_EXTRA_4[0], FID_EXTRA_4[1], 22]);
    const midX = digits === 4 ? 656 : 672;
    pts.push([midX, 198, 11], [midX, 294, 11]);
    for (const mx of [231, 396, 561]) {
      pts.push([mx, P1_TOP - 5, 12], [mx, P1_TOP + P1_BOX_H - 7, 12]);
      pts.push([mx, P2_TOP - 5, 12], [mx, P2_TOP + P2_BOX_H - 7, 12]);
    }
    for (let q = 2; q <= 6; q++) {
      const qx = 85 + (q - 1) * P3_COL_W;
      pts.push([qx - 6, P3_TOP - 13, 11], [qx - 6, P3_TOP + P3_BOX_H + 5, 11]);
    }
    return pts;
  }
  function digitGridGeometry(digits) {
    const gridY = 107, rowH = 19.3;
    const out = {};
    for (const name of ['sbd', 'code']) {
      const g = name === 'sbd' ? sbdGeometry(digits) : codeGeometry(digits);
      const rows = {};
      for (let d = 0; d < 10; d++) {
        const cy = gridY + d * rowH + rowH / 2.0;
        rows[d] = [];
        for (let c = 0; c < g.cols; c++) rows[d].push([g.x0 + c * g.w + g.w / 2.0, cy]);
      }
      out[name] = { cols: g.cols, rows };
    }
    return out;
  }
  function answerBubbles(digits, counts) {
    counts = counts || {};
    const n1 = Math.min(Math.max(1, parseInt(counts.I, 10) || 40), 40);
    const n2 = Math.min(Math.max(1, parseInt(counts.II, 10) || 8), 8);
    const n3 = Math.min(Math.max(1, parseInt(counts.III, 10) || 6), 6);

    const part1 = {};
    P1_COL_X.forEach((cx0, colIdx) => {
      for (let r = 1; r <= 10; r++) {
        const q = colIdx * 10 + r;
        if (q > n1) continue;
        const cy = P1_TOP + 12 + r * 17.8;
        const opts = {};
        [...'ABCD'].forEach((opt, i) => { opts[opt] = [cx0 + 34 + i * 30, cy]; });
        part1[q] = opts;
      }
    });

    const part2 = {};
    P1_COL_X.forEach((cx0, pairIdx) => {
      const qL = pairIdx * 2 + 1, qR = pairIdx * 2 + 2;
      for (let s = 0; s < 4; s++) {
        const cy = P2_TOP + 42 + s * 18.5;
        if (qL <= n2) {
          (part2[qL] = part2[qL] || {})[s + 1] = {
            D: [cx0 + 31, cy], S: [cx0 + 58, cy]
          };
        }
        if (qR <= n2) {
          (part2[qR] = part2[qR] || {})[s + 1] = {
            D: [cx0 + 91, cy], S: [cx0 + 120, cy]
          };
        }
      }
    });

    const part3 = {};
    for (let q = 1; q <= 6; q++) {
      if (q > n3) continue;
      const qx = 85 + (q - 1) * P3_COL_W;
      const x0 = qx + 16;
      const digitsGrid = {};
      for (let col = 0; col < 4; col++) {
        const row = {};
        for (let d = 0; d < 10; d++) row[d] = [x0 + (col + 0.5) * SUB_BOX_W, P3_TOP + 91 + d * 21.2];
        digitsGrid[col] = row;
      }
      part3[q] = {
        minus: [x0 + 0.5 * SUB_BOX_W, P3_TOP + 53],
        comma: [x0 + 1.5 * SUB_BOX_W, P3_TOP + 71],
        digits: digitsGrid
      };
    }
    return { I: part1, II: part2, III: part3 };
  }

  function allBubbleCenters(digits, counts) {
    const out = [];
    const g = digitGridGeometry(digits);
    for (const name of ['sbd', 'code']) {
      for (const d of Object.keys(g[name].rows)) {
        g[name].rows[d].forEach(([x, y], c) => out.push([name, `${name}-${c}-${d}`, x, y]));
      }
    }
    const ab = answerBubbles(digits, counts);
    for (const q of Object.keys(ab.I)) {
      for (const opt of Object.keys(ab.I[q])) out.push(['I', `I-${q}-${opt}`, ...ab.I[q][opt]]);
    }
    for (const q of Object.keys(ab.II)) {
      for (const s of Object.keys(ab.II[q])) {
        for (const opt of Object.keys(ab.II[q][s])) out.push(['II', `II-${q}-${s}-${opt}`, ...ab.II[q][s][opt]]);
      }
    }
    for (const q of Object.keys(ab.III)) {
      const node = ab.III[q];
      out.push(['III', `III-${q}-minus`, ...node.minus]);
      out.push(['III', `III-${q}-comma`, ...node.comma]);
      for (const col of Object.keys(node.digits)) {
        for (const d of Object.keys(node.digits[col])) {
          out.push(['III', `III-${q}-d${col}-${d}`, ...node.digits[col][d]]);
        }
      }
    }
    return out;
  }

  OMR.layout = {
    CANON_W, CANON_H, WORK_SCALE, R_BUB,
    P1_COL_X, P3_COL_W, SUB_BOX_W, P1_TOP, P2_TOP, P3_TOP,
    isFourDigit, sbdGeometry, codeGeometry, largeFiducials, cornerFiducials,
    allFiducials, digitGridGeometry, answerBubbles, allBubbleCenters
  };
})(typeof self !== 'undefined' ? self : globalThis);
