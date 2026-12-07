/* Port cua omr/grade.py - cham diem tu ket qua OMR. Khong doi thuat toan. */
(function (root) {
  'use strict';
  const OMR = (root.OMR = root.OMR || {});

  function num(v, dflt) {
    if (dflt === undefined) dflt = 0.0;
    const x = parseFloat(String(v === null || v === undefined ? '' : v).replace(',', '.').trim());
    return Number.isFinite(x) ? x : dflt;
  }
  const round4 = (x) => Math.round(x * 10000) / 10000;

  function gradeRecord(record, config) {
    const code = String(record.examCode || '').trim();
    const keys = (config.keys || {})[code];
    if (keys === undefined || keys === null) {
      throw new Error(`Khong tim thay ma de '${code}' trong cau hinh da tai.`);
    }
    const sc = config.scoring || {};
    const pMcq = num(sc.MCQ, 0.25);
    const pTf = num(sc.TF, 0.25);
    const pSa = num(sc.SA, 0.5);
    const tol = num(sc.TOL, 0.01);
    const pEssay = num(sc.ESSAY, 1);

    const answers = record.answers || {};
    const essay = record.essayScores || {};
    const issues = [...(record.omrReview || [])];
    const details = [];
    let obj = 0, objMax = 0, essayScore = 0, essayMax = 0;

    // Phan I - trac nghiem A/B/C/D
    for (const k of Object.keys(keys.I || {})) {
      const exp = String(keys.I[k]).trim().toUpperCase();
      const raw = String(answers['I-' + k] || '').trim().toUpperCase();
      objMax += pMcq;
      if (!/^[A-D]$/.test(exp)) issues.push(`Thieu/sai dap an chuan cau I-${k}`);
      if (!raw) issues.push(`Thieu dap an cau I-${k}`);
      const ok = !!(raw && exp && raw === exp);
      if (ok) obj += pMcq;
      details.push({
        question: `I-${k}`, part: 'I', type: 'MCQ', expected: exp, given: raw,
        score: ok ? pMcq : 0, max: pMcq
      });
    }

    // Phan II - dung/sai tung y
    for (const k of Object.keys(keys.II || {})) {
      const exp = String(keys.II[k]).toUpperCase().replace(/[^ĐS]/g, '');
      const raw0 = String(answers['II-' + k] || '');
      const raw = raw0.replace(/[\s.\-]/g, '').toUpperCase();
      const cnt = Math.max(1, exp.length);
      objMax += cnt * pTf;
      if (!exp) issues.push(`Thieu/sai dap an chuan cau II-${k}`);
      if (!raw) issues.push(`Thieu dap an cau II-${k}`);
      let got = 0;
      if (raw && exp && raw.length === exp.length) {
        for (let i = 0; i < exp.length; i++) if (raw[i] === exp[i]) got += pTf;
      } else if (raw) {
        issues.push(`Dap an Dan/Sai cau II-${k} sai so y (>${exp.length} ky tu)`);
      }
      obj += got;
      details.push({
        question: `II-${k}`, part: 'II', type: 'TF', expected: exp, given: raw0.trim(),
        score: round4(got), max: round4(cnt * pTf)
      });
    }

    // Phan III - short answer, cho phep sai so tol
    for (const k of Object.keys(keys.III || {})) {
      const exp = String(keys.III[k]).trim();
      const raw = String(answers['III-' + k] || '').trim();
      objMax += pSa;
      if (!exp || exp === '?') issues.push(`Thieu dap an chuan cau III-${k}`);
      let ok = false;
      if (raw) {
        const a = raw.replace(',', '.'), b = exp.replace(',', '.');
        const fa = parseFloat(a), fb = parseFloat(b);
        if (Number.isFinite(fa) && Number.isFinite(fb)) ok = Math.abs(fa - fb) <= tol;
        else ok = a.toLowerCase() === b.toLowerCase();
        if (!ok) issues.push(`Cau III-${k} chua khop dap an`);
      } else {
        issues.push(`Thieu dap an cau III-${k}`);
      }
      if (ok) obj += pSa;
      details.push({
        question: `III-${k}`, part: 'III', type: 'SA', expected: exp, given: raw,
        score: ok ? pSa : 0, max: pSa
      });
    }

    // Phan IV - tu luan, nhap diem tay
    const essayKeys = keys.IV || {};
    const iterable = (essayKeys && typeof essayKeys === 'object' && !Array.isArray(essayKeys))
      ? Object.entries(essayKeys)
      : Array.from({ length: parseInt(essayKeys, 10) || 0 }, (_, i) => [String(i + 1), 1]);
    for (const [k, mxRaw] of iterable) {
      const mx = num(mxRaw, pEssay);
      essayMax += mx;
      const raw = essay['IV-' + k];
      if (raw === undefined || raw === null || raw === '') {
        issues.push(`Chua cham tu luan cau IV-${k}`);
        details.push({ question: `IV-${k}`, part: 'IV', type: 'ESSAY',
                       expected: 'chấm tay', given: '', score: 0, max: mx });
        continue;
      }
      let val = num(raw, -1);
      if (val < 0 || val > mx + 1e-9) {
        issues.push(`Diem tu luan cau IV-${k} khong hop le (toi da ${mx})`);
        val = 0;
      }
      essayScore += val;
      details.push({ question: `IV-${k}`, part: 'IV', type: 'ESSAY',
                     expected: 'chấm tay', given: String(raw), score: round4(val), max: mx });
    }

    const total = obj + essayScore;
    return {
      studentId: String(record.studentId || ''),
      name: String(record.name || ''),
      studentClass: String(record.studentClass || ''),
      examCode: code,
      objective: round4(obj), objectiveMax: round4(objMax),
      essayScore: round4(essayScore), essayMax: round4(essayMax),
      total: round4(total), maxTotal: round4(objMax + essayMax),
      issues, details,
      status: issues.length ? 'Cần kiểm tra' : 'Đã chấm đủ',
      image: record.image || '',
      quality: record.quality || {}
    };
  }

  OMR.grade = { gradeRecord, num };
})(typeof self !== 'undefined' ? self : globalThis);
