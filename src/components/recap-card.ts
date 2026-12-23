import type { AlbumBars } from "@/lib/yearRecap";
import { barHeight } from "@/lib/barHeight";

/** `cover` must be an address the canvas may read, so the picture can be saved. */
export type CardAlbum = { title: string; artist: string; score: string; cover: string | null; bars: AlbumBars | null };
export type CoverCard = { title: string; kicker: string; summary: string; note: string; albums: CardAlbum[] };

export const CARD_WIDTH = 1080;
/** The picture stops below its last row: nothing scored, one album, or more. */
export const cardHeight = (albums: number) => (albums > 1 ? 1350 : albums === 1 ? 980 : 560);

const EDGE = 64, RIGHT = CARD_WIDTH - EDGE;
// The light theme's page, words and accent, whichever theme you save it from.
const PAPER = "#f2f2f7", INK = "#000000", MUTED = "#636368", ACCENT = "#b5442a", EMPTY = "#e1e1e6";
/** Chats show the picture at about a quarter of its size, so nothing here is smaller. */
const SMALL = 38;

/** A recap as a picture: your top album large, the next four in a row below. */
export function drawCoverCard(ctx: CanvasRenderingContext2D, card: CoverCard, covers: (HTMLImageElement | null)[], family: string) {
  const height = cardHeight(card.albums.length);
  const font = (size: number, weight: number) => { ctx.font = `${weight} ${size}px ${family}`; };
  const fit = (value: string, max: number) => {
    if (ctx.measureText(value).width <= max) return value;
    let line = value;
    while (line && ctx.measureText(line + "…").width > max) line = line.slice(0, -1);
    return line.trimEnd() + "…";
  };
  const text = (value: string, x: number, y: number, size: number, color: string, { weight = 400, max = RIGHT - EDGE, align = "left" as CanvasTextAlign } = {}) => {
    font(size, weight);
    ctx.fillStyle = color; ctx.textAlign = align;
    ctx.fillText(fit(value, max), x, y);
    ctx.textAlign = "left";
  };
  /** Break a title over a few lines, cutting only the last one short. */
  const wrap = (value: string, size: number, max: number, rows: number) => {
    font(size, 700);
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
  /** Safari before 16 has no rounded rectangles; square corners will do there. */
  const shape = (x: number, y: number, w: number, h: number, radius: number) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
    else ctx.rect(x, y, w, h);
  };
  const cover = (image: HTMLImageElement | null, x: number, y: number, size: number, radius: number) => {
    shape(x, y, size, size, radius);
    ctx.fillStyle = EMPTY; ctx.fill();
    if (!image) return text("♪", x + size / 2, y + size * 0.6, size * 0.3, MUTED, { align: "center" });
    // Crop to a square from the middle, as the site does.
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.save();
    ctx.clip();
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, x, y, size, size);
    ctx.restore();
  };
  const bars = (data: AlbumBars | null, x: number, bottom: number, width: number, tall: number) => {
    const count = data?.tracks.length;
    if (!count) return;
    // Gaps only between bars, so the row starts and ends flush however few tracks there are.
    const gap = Math.min(8, (width / count) * 0.16);
    const each = (width - gap * (count - 1)) / count;
    // Same colour as the light theme's `.track-bars`; browsers without oklch keep the ink.
    ctx.fillStyle = INK;
    ctx.fillStyle = `oklch(0.58 ${0.12 * data.tint} ${data.hue})`;
    data.tracks.forEach((t, i) => {
      const h = (barHeight(t.score) / 100) * tall;
      shape(x + i * (each + gap), bottom - h, each, h, Math.min(6, each * 0.25));
      ctx.fill();
    });
  };

  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, CARD_WIDTH, height);
  text(card.kicker, EDGE, 104, 40, MUTED, { weight: 600, max: 600 });
  text("Album Archive", RIGHT, 104, 40, ACCENT, { weight: 700, align: "right", max: 340 });
  text(card.title, EDGE - 6, 250, 152, INK, { weight: 700 });
  text(card.summary, EDGE, 322, 42, INK, { weight: 500 });

  const [first, ...rest] = card.albums;
  if (!first) {
    text("Nothing scored here yet.", EDGE, 424, 42, MUTED);
  } else {
    const top = 372, big = 480, side = EDGE + big + 40, room = RIGHT - side;
    cover(covers[0], EDGE, top, big, 36);
    const title = wrap(first.title, 56, room, 3);
    title.forEach((line, i) => text(line, side, top + 46 + i * 62, 56, INK, { weight: 700, max: room }));
    text(first.artist, side, top + 46 + title.length * 62 - 6, 40, MUTED, { max: room });
    const barred = Boolean(first.bars?.tracks.length);
    text(first.score, side - 5, top + big - (barred ? 124 : 6), 120, INK, { weight: 700, max: room });
    bars(first.bars, side, top + big, room, 96);

    const gap = 24, small = (RIGHT - EDGE - gap * 3) / 4, row = top + big + 48;
    rest.slice(0, 4).forEach((album, i) => {
      const x = EDGE + i * (small + gap);
      cover(covers[i + 1], x, row, small, 22);
      text(album.title, x, row + small + 48, SMALL, INK, { weight: 600, max: small });
      text(album.score, x, row + small + 104, 48, INK, { weight: 700, max: small });
      const used = Math.max(96, ctx.measureText(album.score).width + 16);
      bars(album.bars, x + used, row + small + 104, small - used, 40);
    });
  }
  text(card.note, EDGE, height - 42, SMALL, MUTED);
}
