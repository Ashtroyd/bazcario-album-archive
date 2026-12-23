// Made-up album covers, so previews need no real artwork and no network.
const wrap = (bg, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600"><rect width="600" height="600" fill="${bg}"/>${body}</svg>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const grain = `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/></filter><rect width="600" height="600" filter="url(#g)"/>`;
const text = (t, x, y, s, fill, extra = "") => `<text x="${x}" y="${y}" font-family="Helvetica,Arial,sans-serif" font-weight="800" font-size="${s}" fill="${fill}" ${extra}>${t}</text>`;

const styles = {
  sun: (a, b, c) => wrap(a, `<circle cx="300" cy="330" r="170" fill="${b}"/>${range(9, (i) => `<rect y="${330 + i * 22}" width="600" height="${3 + i * 1.9}" fill="${a}"/>`)}<rect y="540" width="600" height="60" fill="${c}"/>${grain}`),
  rings: (a, b, c) => wrap(a, `${range(11, (i) => `<circle cx="${300 + i * 9}" cy="${300 - i * 6}" r="${285 - i * 25}" fill="${i % 2 ? b : c}"/>`)}${grain}`),
  stripes: (a, b, c) => wrap(a, `<g transform="rotate(-18 300 300)">${range(16, (i) => `<rect x="-200" y="${i * 58 - 160}" width="1000" height="${12 + (i % 5) * 7}" fill="${i % 3 ? b : c}"/>`)}</g>${grain}`),
  blobs: (a, b, c) => wrap(a, `<defs><filter id="b"><feGaussianBlur stdDeviation="55"/></filter></defs><g filter="url(#b)"><circle cx="150" cy="180" r="190" fill="${b}"/><circle cx="460" cy="420" r="210" fill="${c}"/><circle cx="430" cy="110" r="95" fill="${a}"/></g>${grain}`),
  type: (a, b, c, word) => wrap(a, `${range(6, (i) => text(word, -14, 118 + i * 98, 128, i % 2 ? b : c, `textLength="640" lengthAdjust="spacingAndGlyphs"`))}`),
  grid: (a, b, c) => wrap(a, `${range(36, (i) => { const x = (i % 6) * 100, y = Math.floor(i / 6) * 100, k = (i * 7 + Math.floor(i / 6) * 3) % 5; return k < 2 ? `<circle cx="${x + 50}" cy="${y + 50}" r="42" fill="${k ? b : c}"/>` : k < 4 ? `<path d="M${x} ${y}h100a100 100 0 0 1-100 100z" fill="${k === 2 ? b : c}"/>` : ""; })}`),
  peaks: (a, b, c) => wrap(a, `<circle cx="430" cy="150" r="58" fill="${c}"/>${range(5, (i) => `<path d="M-40 640L${90 + i * 60} ${250 + i * 62}L${230 + i * 45} ${370 + i * 44}L${380 + i * 28} ${240 + i * 74}L680 640z" fill="${b}" opacity="${0.28 + i * 0.17}"/>`)}${grain}`),
  minimal: (a, b, c, word) => wrap(a, `<rect x="252" y="196" width="96" height="208" fill="${b}"/>${text(word, 40, 560, 24, c)}`),
};
export const cover = (style, colors, word = "") => (styles[style] ?? styles.sun)(...colors, word.toUpperCase());
