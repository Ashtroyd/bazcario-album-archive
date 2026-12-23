"use client";
import { useEffect, useRef, useState } from "react";
import { CARD_WIDTH, cardHeight, drawCoverCard, type CoverCard } from "./recap-card";

export type RecapCardData = {
  month: string;
  count: number;
  countLabel: string;
  detail: string;
  highlights: { title: string; detail: string }[];
  extra?: string[];
  /** Overrides for non-monthly cards (e.g. the year recap). */
  title?: string;
  kicker?: string;
  footer?: string;
};

/** Load a cover without blocking the canvas from being saved. Null if it fails. */
function loadCover(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    // A cover that never arrives leaves a blank square rather than no card.
    setTimeout(() => resolve(null), 10_000);
    image.src = url;
  });
}

export function RecapShareCard({ data, variant, covers }: { data: RecapCardData; variant: "backlog" | "album"; covers?: CoverCard }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pending, setPending] = useState(false);
  const [drawn, setDrawn] = useState<CoverCard | null>(null);
  const ready = !covers || drawn === covers;
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const album = variant === "album";
    if (covers) {
      const fonts = {
        heading: getComputedStyle(document.documentElement).getPropertyValue("--font-display-face") || "sans-serif",
        body: getComputedStyle(document.body).fontFamily,
      };
      let current = true;
      Promise.all([
        Promise.all(covers.albums.map((a) => loadCover(a.cover))),
        document.fonts.load(`800 100px ${fonts.heading}`).catch(() => []),
        document.fonts.load(`400 30px ${fonts.body}`).catch(() => []),
      ]).then(([images]) => {
        if (!current) return;
        drawCoverCard(ctx, covers, images, fonts);
        setDrawn(covers);
      });
      return () => { current = false; };
    }
    // The site's own heading font; the canvas needs its real name and it to be loaded.
    const heading = getComputedStyle(document.documentElement).getPropertyValue("--font-display-face") || "sans-serif";
    const draw = () => {
    const bg = album ? "#fafafa" : "#ffffff", ink = "#1c1c1c", muted = "#666666", accent = album ? "#b65a39" : "#c94a17";
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1350);
    const text = (value: string, x: number, y: number, size: number, color: string, bold = false, max = 896) => {
      ctx.font = `${bold ? (album ? "800" : "600") : "400"} ${size}px ${album && bold ? heading : "sans-serif"}`;
      ctx.fillStyle = color;
      let line = value.replace(/[\r\n\t]/g, " ").slice(0, 300);
      if (ctx.measureText(line).width > max) {
        while (line.length && ctx.measureText(line + "…").width > max) line = line.slice(0, -1);
        line += "…";
      }
      ctx.fillText(line, x, y);
    };
    text(album ? "ALBUM ARCHIVE" : "Backlog.", 88, 115, 32, accent, true);
    const split = data.month.lastIndexOf(" ");
    text(data.kicker ?? data.month.slice(split + 1) + " · MONTHLY RECAP", 88, 182, 24, muted);
    text(data.title ?? data.month.slice(0, split), 88, 293, 100, ink, true);
    text(String(data.count), 88, 438, 112, accent, true, 250);
    text(data.countLabel, 88 + Math.min(ctx.measureText(String(data.count)).width + 35, 270), 432, 34, ink, false, 590);
    text(data.detail, 88, 494, 28, muted);
    ctx.strokeStyle = album ? "#dddddd" : "#dedbd3"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(88, 542); ctx.lineTo(992, 542); ctx.stroke();
    text("THE HIGHLIGHTS", 88, 605, 24, accent, true);
    if (!data.highlights.length) text(data.title ? "Nothing scored here yet." : "A quieter month. There’s more ahead.", 88, 700, 34, ink);
    data.highlights.slice(0, 3).forEach((line, index) => {
      const y = 694 + index * 128;
      text(line.title, 88, y, 44, ink, true);
      text(line.detail, 88, y + 44, 28, muted);
    });
    (data.extra ?? []).slice(0, 2).forEach((line, index) => text(line, 88, 1100 + index * 42, 27, muted));
    ctx.fillStyle = accent; ctx.fillRect(88, 1210, 904, 5);
    text(data.footer ?? (album ? "Rated or revisited · latest saved scores" : "Recorded completions · public titles only"), 88, 1270, 24, muted);
    };
    let live = true;
    draw();
    if (album) document.fonts.load(`800 100px ${heading.split(",")[0]}`).then(() => live && draw(), () => {});
    return () => { live = false; };
  }, [data, variant, covers]);

  async function download() {
    setError(null); setPending(true);
    try {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("No card");
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("No image")), "image/png"));
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = `${variant}-recap-${data.month.replace(/\s+/g, "-").toLowerCase()}.png`;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError("The card couldn’t download. Try again."); }
    finally { setPending(false); }
  }

  return <section aria-label="Shareable recap card" className="space-y-3">
    <canvas ref={canvasRef} width={CARD_WIDTH} height={covers ? cardHeight(covers.albums.length) : 1350} role="img" aria-label={`${data.month}: ${data.count} ${data.countLabel}. ${data.detail}. ${data.highlights.map(line => line.title + ", " + line.detail).join(". ")}`} className="h-auto w-full border border-line" />
    <button type="button" disabled={pending || !ready} onClick={download} className={variant === "album" ? "btn btn-primary w-full" : "min-h-11 w-full bg-accent px-5 py-2.5 text-subhead font-medium text-white disabled:opacity-60"}>{pending || !ready ? "Preparing card…" : "Download card"}</button>
    <p className="text-xs text-muted">Save the PNG to share wherever you like. Notes and friends’ names are never included{variant === "backlog" ? "; private titles are excluded too." : "."}</p>
    {error && <p role="status" className="text-sm text-accent">{error}</p>}
  </section>;
}
