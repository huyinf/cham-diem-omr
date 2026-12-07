/* Port cua omr/report.py bang SheetJS. Khac biet: ban mien phi phi cua SheetJS
 * khong ghi duoc mau/freeze pane, nen bo qua style; du lieu va 3 sheet giong nhau. */
(function (root) {
  'use strict';
  const OMR = (root.OMR = root.OMR || {});

  function ketQuaRows(results) {
    const rows = [['SBD', 'Họ tên', 'Lớp', 'Mã đề', 'Điểm TN', 'TN tối đa',
      'Điểm TL', 'TL tối đa', 'Tổng', 'Tổng tối đa', 'Trạng thái',
      'Ghi chú / cần kiểm tra', 'Ảnh phiếu']];
    for (const r of results) {
      rows.push([r.studentId || '', r.name || '', r.studentClass || '', r.examCode || '',
        r.objective || 0, r.objectiveMax || 0, r.essayScore || 0, r.essayMax || 0,
        r.total || 0, r.maxTotal || 0, r.status || '',
        (r.issues || []).join(' | '), r.image || '']);
    }
    return rows;
  }
  function chiTietRows(results) {
    const rows = [['SBD', 'Họ tên', 'Mã đề', 'Câu', 'Phần', 'Loại',
      'Đáp án đúng', 'Bài làm', 'Điểm', 'Tối đa']];
    for (const r of results) {
      for (const d of (r.details || [])) {
        rows.push([r.studentId || '', r.name || '', r.examCode || '',
          d.question || '', d.part || '', d.type || '', d.expected || '', d.given || '',
          d.score || 0, d.max || 0]);
      }
    }
    return rows;
  }
  function thongKeRows(results) {
    const rows = [];
    if (results.length) {
      const tot = results.map(r => r.total || 0);
      const mx = results.map(r => r.maxTotal || 1);
      const pct = tot.map((t, i) => mx[i] ? 100 * t / mx[i] : 0);
      const r2 = (x) => Math.round(x * 100) / 100;
      rows.push(['Chỉ số', 'Giá trị'],
        ['Số bài', results.length],
        ['Điểm trung bình', r2(pct.reduce((a, b) => a + b, 0) / pct.length)],
        ['Cao nhất', r2(Math.max(...pct))],
        ['Thấp nhất', r2(Math.min(...pct))],
        ['Tỷ lệ đạt (>=50%)', r2(100 * pct.filter(p => p >= 50).length / pct.length)],
        ['Cần kiểm tra', results.filter(r => (r.issues || []).length).length],
        [],
        ['Phổ điểm', 'Số bài']);
      for (const [lo, hi] of [[0, 50], [50, 65], [65, 80], [80, 90], [90, 101]]) {
        rows.push([`${lo} - ${hi < 101 ? hi : 100}%`, pct.filter(p => p >= lo && p < hi).length]);
      }
    } else {
      rows.push(['Chưa có kết quả']);
    }
    return rows;
  }
  function widths(rows) {
    const n = Math.max(...rows.map(r => r.length));
    return Array.from({ length: n }, (_, i) => {
      let w = 14;
      for (const r of rows) if (r[i] !== undefined && r[i] !== null) w = Math.max(w, Math.min(42, String(r[i]).length + 2));
      return { wch: w };
    });
  }

  function toWorkbook(results) {
    const XLSX = root.XLSX;
    if (!XLSX) throw new Error('SheetJS chưa được tải.');
    const wb = XLSX.utils.book_new();
    for (const [name, rows] of [['KetQua', ketQuaRows(results)],
                                ['ChiTiet', chiTietRows(results)],
                                ['ThongKe', thongKeRows(results)]]) {
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = widths(rows);
      XLSX.utils.book_append_sheet(wb, ws, name);
    }
    return wb;
  }
  function toXlsx(results) {
    const XLSX = root.XLSX;
    const buf = XLSX.write(toWorkbook(results), { type: 'array', bookType: 'xlsx' });
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function csvCell(v) {
    const s = String(v === undefined || v === null ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(results) {
    const rows = [['studentId', 'name', 'class', 'examCode', 'objective', 'objectiveMax',
      'essayScore', 'essayMax', 'total', 'maxTotal', 'status', 'issues']];
    for (const r of results) {
      rows.push([r.studentId || '', r.name || '', r.studentClass || '', r.examCode || '',
        r.objective || 0, r.objectiveMax || 0, r.essayScore || 0, r.essayMax || 0,
        r.total || 0, r.maxTotal || 0, r.status || '', (r.issues || []).join(' | ')]);
    }
    const text = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
    return new Blob([text], { type: 'text/csv;charset=utf-8' });
  }

  OMR.report = { toWorkbook, toXlsx, toCsv, ketQuaRows, chiTietRows, thongKeRows };
})(typeof self !== 'undefined' ? self : globalThis);
