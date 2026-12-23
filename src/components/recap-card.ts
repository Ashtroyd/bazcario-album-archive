import type { AlbumBars } from "@/lib/yearRecap";
import { barHeight } from "@/lib/barHeight";

/** `cover` must be an address the canvas may read, so the picture can be saved. */
export type CardAlbum = { title: string; artist: string; score: string; cover: string | null; bars: AlbumBars | null };
export type CoverCard = { title: string; kicker: string; summary: string; note: string; albums: CardAlbum[] };
type Fonts = { heading: string; body: string };

export const CARD_WIDTH = 1080;
/** With one album there is no second row, so the picture stops below the first. */
export const cardHeight = (albums: number) => (albums > 1 ? 1350 : 1030);

const EDGE = 88, RIGHT = CARD_WIDTH - EDGE;
const PAPER = "#fafafa", INK = "#1c1c1c", MUTED = "#666666", ACCENT = "#b65a39", EMPTY = "#e8e8e8";

/** The year recap as a picture: your top album large, the next four in a row below. */
export function drawCoverCard(ctx: CanvasRenderingContext2D, card: CoverCard, covers: (HTMLImageElement | null)[], fonts: Fonts) {
  const font = (size: number, bold: boolean) => { ctx.font = `${bold ? 800 : 400} ${size}px ${bold ? fonts.heading : fonts.body}`; };
  const fit = (value: string, max: number) => {
    if (ctx.measureText(value).width <= max) return value;
    let line = value;
    while (line && ctx.measureText(line + "…").width > max) line = line.slice(0, -1);
    return line.trimEnd() + "…";
  };
  const text = (value: string, x: number, y: number, size: number, color: string, { bold = false, max = RIGHT - EDGE, align = "left" as CanvasTextAlign } = {}) => {
    font(size, bold);
    ctx.fillStyle = color; ctx.textAlign = align;
    ctx.fillText(fit(value, max), x, y);
    ctx.textAlign = "left";
  };
  /** Break a title over a few lines, cutting only the last one short. */
  const wrap = (value: string, size: number, max: number, rows: number) => {
    font(size, true);
    const lines: string[] = [];
    let words = value.split(/\s+/);
    while (words.length && lines.length < rows - 1) {
      let n = words.length;
      while (n > 1 && ctx.measureText(words.slice(0, n).join(" ")).width > max) n--;
      lines.push(fit(words.slice(0, n).join(" "), max));
      words = words.slice(n);
    }
    if (words.length) lines.push(fit(words.join(" "), max));
    return lines;
  };
  const cover = (image: HTMLImageElement | null, x: number, y: number, size: number) => {
    ctx.fillStyle = EMPTY; ctx.fillRect(x, y, size, size);
    if (!image) return text("♪", x + size / 2, y + size * 0.6, size * 0.3, MUTED, { align: "center" });
    // Crop to a square from the middle, as the site does.
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, x, y, size, size);
  };
  const bars = (data: AlbumBars | null, x: number, bottom: number, width: number, height: number) => {
    if (!data?.tracks.length) return;
    const step = width / data.tracks.length;
    // Same colour as the light theme's `.track-bars`; browsers without oklch keep the ink.
    ctx.fillStyle = INK;
    ctx.fillStyle = `oklch(0.55 ${0.14 * data.tint} ${data.hue})`;
    data.tracks.forEach((t, i) => {
      const h = (barHeight(t.score) / 100) * height;
      ctx.fillRect(x + i * step + step * 0.07, bottom - h, step * 0.86, h);
    });
  };

  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, CARD_WIDTH, cardHeight(card.albums.length));
  text("ALBUM ARCHIVE", EDGE, 116, 30, ACCENT, { bold: true });
  text(card.kicker, RIGHT, 116, 28, MUTED, { align: "right", max: 420 });
  text(card.title, EDGE - 6, 268, 168, INK, { bold: true });
  text(card.summary, EDGE, 334, 32, INK);

  const [first, ...rest] = card.albums;
  const top = 384, big = 520, side = EDGE + big + 40, room = RIGHT - side;
  cover(covers[0], EDGE, top, big);
  const title = wrap(first.title, 46, room, 4);
  title.forEach((line, i) => text(line, side, top + 40 + i * 52, 46, INK, { bold: true, max: room }));
  text(first.artist, side, top + 40 + title.length * 52, 30, MUTED, { max: room });
  text(first.score, side - 3, top + big - 132, 104, INK, { bold: true, max: room });
  bars(first.bars, side, top + big, room, 100);

  const gap = 24, small = (RIGHT - EDGE - gap * 3) / 4, row = top + big + 44;
  rest.slice(0, 4).forEach((album, i) => {
    const x = EDGE + i * (small + gap);
    cover(covers[i + 1], x, row, small);
    text(album.title, x, row + small + 36, 25, INK, { bold: true, max: small });
    text(album.score, x, row + small + 82, 30, INK, { bold: true, max: 76 });
    bars(album.bars, x + 84, row + small + 82, small - 84, 32);
  });
  text(card.note, EDGE, cardHeight(card.albums.length) - 48, 26, MUTED);
}
