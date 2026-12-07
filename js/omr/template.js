/* Port cua omr/template.py: build_svg(). Cung toa do voi layout.js de phieu in
 * ra va phieu doc khop nhau. */
(function (root) {
  'use strict';
  const OMR = (root.OMR = root.OMR || {});
  const L = OMR.layout;
  const C_RED = '#be185d', C_PINK_BG = '#fdf2f8', R = L.R_BUB;

  function buildSvg(digits, prefillCode) {
    digits = digits === 4 ? 4 : 3;
    const is4 = digits === 4;
    const svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1130" ' +
      'width="800" height="1130" style="background:#ffffff; ' +
      "font-family:'Times New Roman', Times, serif;\">"];
    svg.push('<rect x="4" y="4" width="792" height="1122" fill="#ffffff" stroke="#94a3b8" stroke-width="1"/>');
    for (const [x, y, sz] of L.allFiducials(digits)) {
      svg.push(`<rect x="${x}" y="${y}" width="${sz}" height="${sz}" fill="#000000"/>`);
    }
    svg.push('<text x="378" y="64" text-anchor="middle" font-size="18.5" font-weight="bold" fill="#000000">PHIẾU TRẢ LỜI TRẮC NGHIỆM</text>');
    svg.push('<text x="250" y="85" font-size="12" fill="#000000">Kỳ thi:...........................................................</text>');
    svg.push('<text x="62" y="106" font-size="12" fill="#000000">Bài thi:...................................................................... Ngày thi: ......../......../ 20.......</text>');

    if (!is4) {
      svg.push(`<rect x="58" y="115" width="162" height="188" fill="none" stroke="${C_RED}" stroke-width="1.3"/>`);
      svg.push(`<line x1="58" y1="209" x2="220" y2="209" stroke="${C_RED}" stroke-width="1.2"/>`);
      for (const [y, t] of [[130, 'Họ tên, chữ ký'], [143, 'của cán bộ coi thi 1'], [224, 'Họ tên, chữ ký'], [237, 'của cán bộ coi thi 2']]) {
        svg.push(`<text x="139" y="${y}" text-anchor="middle" font-size="11" fill="#000000">${t}</text>`);
      }
      svg.push(`<rect x="227" y="115" width="322" height="188" fill="none" stroke="${C_RED}" stroke-width="1.3"/>`);
      for (const [y, t] of [[137, '1. Hội đồng thi:'], [167, '2. Điểm thi:'], [197, '3. Phòng thi số:'], [227, '4. Họ và tên thí sinh:'], [257, '5. Ngày sinh:'], [287, '6. Chữ ký của thí sinh:']]) {
        svg.push(`<text x="234" y="${y}" font-size="11.5" fill="#000000">${t}</text>`);
      }
      svg.push('<text x="310" y="320" text-anchor="middle" font-size="11" font-style="italic" font-weight="bold" fill="#000000">Chú ý: Thí sinh cần đọc kỹ hướng dẫn ở mặt sau Phiếu này.</text>');
    } else {
      svg.push(`<rect x="68" y="115" width="152" height="185" fill="none" stroke="${C_RED}" stroke-width="1.3"/>`);
      for (const y of [136, 190, 245]) svg.push(`<line x1="68" y1="${y}" x2="220" y2="${y}" stroke="${C_RED}" stroke-width="1.2"/>`);
      for (const [y, t, fs] of [[130, 'Điểm', 11.5], [205, 'Họ tên, chữ ký', 10.5], [218, 'của cán bộ coi thi 1', 10.5], [260, 'Họ tên, chữ ký', 10.5], [273, 'của cán bộ coi thi 2', 10.5]]) {
        svg.push(`<text x="144" y="${y}" text-anchor="middle" font-size="${fs}" fill="#000000">${t}</text>`);
      }
      svg.push(`<rect x="227" y="115" width="270" height="185" fill="none" stroke="${C_RED}" stroke-width="1.3"/>`);
      for (const [y, t] of [[137, '1. Hội đồng thi:'], [167, '2. Điểm thi:'], [197, '3. Phòng thi số:'], [227, '4. Họ và tên thí sinh:'], [257, '5. Ngày sinh:'], [287, '6. Chữ ký của thí sinh:']]) {
        svg.push(`<text x="234" y="${y}" font-size="11.5" fill="#000000">${t}</text>`);
      }
    }

    const sb = L.sbdGeometry(digits), cg = L.codeGeometry(digits);
    svg.push(`<text x="${sb.x0 + sb.cols * sb.w / 2}" y="77" text-anchor="middle" font-size="10.5" fill="#000000">7. Số báo danh</text>`);
    svg.push(`<text x="${cg.x0 + cg.cols * cg.w / 2}" y="77" text-anchor="middle" font-size="10.5" fill="#000000">8. Mã đề thi</text>`);
    for (let c = 0; c < sb.cols; c++) svg.push(`<rect x="${sb.x0 + c * sb.w}" y="82" width="${sb.w}" height="21" fill="none" stroke="${C_RED}" stroke-width="1.2"/>`);
    for (let c = 0; c < cg.cols; c++) svg.push(`<rect x="${cg.x0 + c * cg.w}" y="82" width="${cg.w}" height="21" fill="none" stroke="${C_RED}" stroke-width="1.2"/>`);

    for (let d = 0; d < 10; d++) {
      const cy = 107 + d * 19.3 + 19.3 / 2;
      for (const [name, x0, w, cols] of [['sbd', sb.x0, sb.w, sb.cols], ['code', cg.x0, cg.w, cg.cols]]) {
        svg.push(`<circle cx="${x0 - 10}" cy="${cy}" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1.1"/>`);
        svg.push(`<text x="${x0 - 10}" y="${cy + 3.3}" text-anchor="middle" font-size="9" font-weight="bold" fill="${C_RED}">${d}</text>`);
        for (let c = 0; c < cols; c++) {
          const bx = x0 + c * w;
          svg.push(`<rect x="${bx}" y="${107 + d * 19.3}" width="${w}" height="19.3" fill="none" stroke="${C_RED}" stroke-width="0.9"/>`);
          svg.push(`<circle cx="${bx + w / 2}" cy="${cy}" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1"/>`);
        }
      }
      if (is4) {
        const rx = cg.x0 + cg.cols * cg.w + 10;
        svg.push(`<circle cx="${rx}" cy="${cy}" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1.1"/>`);
        svg.push(`<text x="${rx}" y="${cy + 3.3}" text-anchor="middle" font-size="9" font-weight="bold" fill="${C_RED}">${d}</text>`);
      }
    }
    if (is4) svg.push(`<rect x="68" y="335" width="664" height="712" fill="${C_PINK_BG}" stroke="none"/>`);

    svg.push('<text x="85" y="353" font-size="12" font-weight="bold" fill="#000000">PHẦN I</text>');
    for (const cx0 of L.P1_COL_X) {
      svg.push(`<rect x="${cx0}" y="358" width="140" height="198" fill="#ffffff" stroke="${C_RED}" stroke-width="1.2"/>`);
      [...'ABCD'].forEach((lbl, i) => svg.push(`<text x="${cx0 + 34 + i * 30}" y="372" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#64748b">${lbl}</text>`));
      for (let rr = 1; rr <= 10; rr++) {
        const cy = 358 + 12 + rr * 17.8;
        svg.push(`<text x="${cx0 + 14}" y="${cy + 3.5}" text-anchor="middle" font-size="10" font-weight="bold" fill="#000000">${rr}</text>`);
        for (let i = 0; i < 4; i++) svg.push(`<circle cx="${cx0 + 34 + i * 30}" cy="${cy}" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1.05"/>`);
      }
    }
    svg.push('<text x="85" y="577" font-size="12" font-weight="bold" fill="#000000">PHẦN II</text>');
    L.P1_COL_X.forEach((cx0, pi) => {
      svg.push(`<rect x="${cx0}" y="582" width="140" height="112" fill="#ffffff" stroke="${C_RED}" stroke-width="1.2"/>`);
      svg.push(`<line x1="${cx0 + 74}" y1="582" x2="${cx0 + 74}" y2="694" stroke="${C_RED}" stroke-width="1.1"/>`);
      const ql = pi * 2 + 1, qr = pi * 2 + 2;
      svg.push(`<text x="${cx0 + 42}" y="597" text-anchor="middle" font-size="10" font-weight="bold" fill="#000000">Câu ${ql}</text>`);
      svg.push(`<text x="${cx0 + 107}" y="597" text-anchor="middle" font-size="10" font-weight="bold" fill="#000000">Câu ${qr}</text>`);
      for (const [x, t] of [[31, 'Đúng'], [58, 'Sai'], [91, 'Đúng'], [120, 'Sai']]) {
        svg.push(`<text x="${cx0 + x}" y="611" text-anchor="middle" font-size="8.5" font-weight="bold" fill="#000000">${t}</text>`);
      }
      ['a)', 'b)', 'c)', 'd)'].forEach((lbl, si) => {
        const cy = 582 + 42 + si * 18.5;
        svg.push(`<text x="${cx0 + 12}" y="${cy + 3.5}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#000000">${lbl}</text>`);
        for (const dx of [31, 58, 91, 120]) svg.push(`<circle cx="${cx0 + dx}" cy="${cy}" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1.05"/>`);
      });
    });

    svg.push('<text x="85" y="715" font-size="12" font-weight="bold" fill="#000000">PHẦN III</text>');
    svg.push(`<rect x="85" y="720" width="635" height="312" fill="#ffffff" stroke="${C_RED}" stroke-width="1.3"/>`);
    for (let q = 1; q <= 6; q++) {
      const qx = 85 + (q - 1) * L.P3_COL_W;
      if (q > 1) svg.push(`<line x1="${qx}" y1="720" x2="${qx}" y2="1032" stroke="${C_RED}" stroke-width="1.2"/>`);
      svg.push(`<text x="${qx + 28}" y="737" text-anchor="middle" font-size="10" font-weight="bold" fill="#000000">Câu ${q}</text>`);
      const x0 = qx + 16;
      for (let c = 0; c < 4; c++) svg.push(`<rect x="${x0 + c * 20.5}" y="743" width="20.5" height="18" fill="none" stroke="${C_RED}" stroke-width="1"/>`);
      svg.push(`<text x="${qx + 8}" y="776.5" text-anchor="middle" font-size="11" font-weight="bold" fill="#000000">-</text>`);
      svg.push(`<circle cx="${x0 + 10.25}" cy="773" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1.05"/>`);
      svg.push(`<text x="${qx + 8}" y="793.5" text-anchor="middle" font-size="11" font-weight="bold" fill="#000000">,</text>`);
      svg.push(`<circle cx="${x0 + 30.75}" cy="791" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1.05"/>`);
      for (let d = 0; d < 10; d++) {
        const dy = 720 + 91 + d * 21.2;
        svg.push(`<text x="${qx + 8}" y="${dy + 3.5}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#000000">${d}</text>`);
        for (let c = 0; c < 4; c++) svg.push(`<circle cx="${x0 + (c + 0.5) * 20.5}" cy="${dy}" r="${R}" fill="none" stroke="${C_RED}" stroke-width="1.05"/>`);
      }
    }
    if (prefillCode) {
      const ds = String(prefillCode).replace(/\D/g, '').padStart(cg.cols, '0').slice(-cg.cols);
      [...ds].forEach((ch, c) => {
        const cx = cg.x0 + (c + 0.5) * cg.w;
        svg.push(`<text x="${cx}" y="92.5" text-anchor="middle" font-size="13.5" font-weight="bold" fill="#0f172a">${ch}</text>`);
        const cy = 107 + (parseInt(ch, 10) + 0.5) * 19.3;
        svg.push(`<circle cx="${cx}" cy="${cy}" r="5.6" fill="#0f172a"/>`);
      });
    }
    svg.push('</svg>');
    return svg.join('\n');
  }

  OMR.template = { buildSvg };
})(typeof self !== 'undefined' ? self : globalThis);
