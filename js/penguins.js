// 企鵝插圖：三個品種的辨識特徵、散佈圖用的小企鵝圖示、測量方式示意圖
(function (global) {
  const SPECIES = ['Adelie', 'Chinstrap', 'Gentoo'];
  const COLOR = { Adelie: '#e8770e', Chinstrap: '#9b3fbf', Gentoo: '#0f8a8a' };
  const NAME = { Adelie: '阿德利企鵝', Chinstrap: '頰帶企鵝', Gentoo: '巴布亞企鵝' };
  const TRAIT = {
    Adelie: '眼睛周圍有一圈白色眼環，嘴短而粗。',
    Chinstrap: '下巴有一條像帽帶的黑線，臉是白色的。',
    Gentoo: '頭頂有白色條紋，嘴是橘紅色，體型最大。',
  };
  const DARK = '#263040';

  // 各品種的臉部特徵（插圖座標 0 0 100 120，企鵝面向右）
  const FACE = {
    Adelie:
      `<circle cx="61" cy="32" r="5.5" fill="#fff"/><circle cx="62" cy="32" r="2.4" fill="#111"/>` +
      `<path d="M72 37 L87 40.5 L72 44 Z" fill="#4a2f2a"/>`,
    Chinstrap:
      `<path d="M38 40 Q40 22 56 20 Q72 20 75 34 Q76 50 58 54 Q42 54 38 40 Z" fill="#fff"/>` +
      `<path d="M30 36 Q36 24 52 18 Q66 15 74 28 Q60 22 46 28 Q36 32 30 36 Z" fill="${DARK}"/>` +
      `<path d="M42 47 Q58 57 74 44" stroke="${DARK}" stroke-width="2.4" fill="none"/>` +
      `<circle cx="62" cy="31" r="2.4" fill="#111"/>` +
      `<path d="M73 36 L86 38.5 L73 41 Z" fill="#222"/>`,
    Gentoo:
      `<path d="M46 22 Q56 13 67 25" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>` +
      `<circle cx="63" cy="31" r="3.4" fill="#fff"/><circle cx="64" cy="31" r="2" fill="#111"/>` +
      `<path d="M72 36 L91 39.5 L72 44 Z" fill="#f26b1d"/>`,
  };

  // 大張插圖（介紹卡片、預測結果）
  function art(species, size) {
    const s = species && FACE[species] ? species : null;
    return (
      `<svg viewBox="0 0 100 120" width="${size}" height="${size * 1.2}" role="img" aria-label="${s ? NAME[s] : '未知企鵝'}">` +
      `<ellipse cx="40" cy="113" rx="9" ry="4" fill="#f4a259"/><ellipse cx="60" cy="113" rx="9" ry="4" fill="#f4a259"/>` +
      `<ellipse cx="50" cy="72" rx="30" ry="40" fill="${DARK}"/>` +
      `<ellipse cx="54" cy="80" rx="20" ry="30" fill="#fff"/>` +
      `<ellipse cx="24" cy="76" rx="7" ry="21" fill="#1a2230" transform="rotate(14 24 76)"/>` +
      `<circle cx="52" cy="36" r="22" fill="${DARK}"/>` +
      (s ? FACE[s] : `<circle cx="62" cy="32" r="2.6" fill="#fff"/><path d="M72 37 L86 40 L72 43 Z" fill="#999"/><text x="50" y="92" text-anchor="middle" font-size="34" font-weight="700" fill="${DARK}">?</text>`) +
      `</svg>`
    );
  }

  // 散佈圖用的小企鵝符號：實心（訓練資料）、空心（測試資料）、新企鵝
  function symbols() {
    const glyph = (id, body, belly, stroke, eye) =>
      `<symbol id="${id}" viewBox="-11 -13 22 26" overflow="visible">` +
      `<ellipse cx="0" cy="3" rx="7.5" ry="9" fill="${body}" ${stroke ? `stroke="${stroke}" stroke-width="1.8"` : ''}/>` +
      `<circle cx="0.5" cy="-6" r="5.2" fill="${body}" ${stroke ? `stroke="${stroke}" stroke-width="1.8"` : ''}/>` +
      (belly ? `<ellipse cx="1.4" cy="4.5" rx="4.5" ry="6.3" fill="${belly}"/>` : '') +
      `<path d="M5.2 -7.2 L10 -5.9 L5.2 -4.6 Z" fill="#f4a259"/>` +
      `<circle cx="2.5" cy="-7" r="1.4" fill="${eye}"/>` +
      `</symbol>`;
    return (
      SPECIES.map((s) => glyph(`pg-${s}`, COLOR[s], '#fff', null, '#fff')).join('') +
      SPECIES.map((s) => glyph(`pgt-${s}`, '#fff', null, COLOR[s], COLOR[s])).join('') +
      glyph('pg-q', '#1d1d1b', '#fff', null, '#fff')
    );
  }

  // 圖例用的小圖示
  function icon(species, hollow) {
    const id = species ? `${hollow ? 'pgt' : 'pg'}-${species}` : 'pg-q';
    return `<svg width="16" height="19" viewBox="-11 -13 22 26" class="icon"><use href="#${id}" x="-11" y="-13" width="22" height="26"/></svg>`;
  }

  // 測量方式示意圖
  function measureArt() {
    return (
      `<svg viewBox="-14 6 184 94" width="100%" style="max-width:200px" role="img" aria-label="嘴長與嘴深的測量方式">` +
      `<defs><marker id="mm-a" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1f5fbf"/></marker></defs>` +
      `<circle cx="22" cy="60" r="34" fill="${DARK}"/><circle cx="34" cy="50" r="3" fill="#fff"/>` +
      `<path d="M46 46 L148 60 L46 74 Z" fill="#f4a259"/>` +
      `<line x1="46" y1="30" x2="148" y2="30" stroke="#1f5fbf" stroke-width="1.6" marker-start="url(#mm-a)" marker-end="url(#mm-a)"/>` +
      `<line x1="46" y1="34" x2="46" y2="44" stroke="#1f5fbf" stroke-dasharray="2 2"/><line x1="148" y1="34" x2="148" y2="58" stroke="#1f5fbf" stroke-dasharray="2 2"/>` +
      `<text x="97" y="24" text-anchor="middle" font-size="12" font-weight="700" fill="#1f5fbf">嘴長</text>` +
      `<line x1="58" y1="47" x2="58" y2="73" stroke="#c0392b" stroke-width="1.6" marker-start="url(#mm-a)" marker-end="url(#mm-a)"/>` +
      `<text x="64" y="92" font-size="12" font-weight="700" fill="#c0392b">嘴深</text>` +
      `</svg>`
    );
  }

  global.Penguins = { SPECIES, COLOR, NAME, TRAIT, art, symbols, icon, measureArt };
})(window);
