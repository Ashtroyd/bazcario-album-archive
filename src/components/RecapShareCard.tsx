"use client";
import { useEffect, useRef, useState } from "react";
import { CARD_WIDTH, cardHeight, drawCoverCard, type CoverCard } from "./recap-card";

/** Load a cover without blocking the canvas from being saved. Null if it fails. */
function loadCover(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    // A cover that never arrives leaves a placeholder rather than no picture.
    setTimeout(() => resolve(null), 10_000);
    image.src = url;
  });
}

/** The recap as a picture to save. `name` goes in the file name, e.g. "2026". */
export function RecapShareCard({ card, name }: { card: CoverCard; name: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [saving, setSaving] = useState(false);
  const [drawn, setDrawn] = useState<CoverCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = saving || drawn !== card;

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    let current = true;
    const family = getComputedStyle(document.body).fontFamily;
    // A canvas doesn't wait for a font. Naming the words fetches the accented letters too.
    const words = JSON.stringify(card);
    const fonts = Promise.all([400, 600, 700].map((weight) => document.fonts.load(`${weight} 40px ${family}`, words))).catch(() => null);
    Promise.all([Promise.all(card.albums.map((a) => loadCover(a.cover))), fonts]).then(([covers]) => {
      if (!current) return;
      drawCoverCard(ctx, card, covers, family);
      setDrawn(card);
    });
    return () => { current = false; };
  }, [card]);

  async function download() {
    if (busy) return;
    setError(null); setSaving(true);
    try {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("No picture");
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("No image")), "image/png"));
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = `album-recap-${name.replace(/\s+/g, "-").toLowerCase()}.png`;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError("The picture couldn’t download. Try again."); }
    finally { setSaving(false); }
  }

  const words = [`${card.title}, ${card.kicker}: ${card.summary}.`, ...card.albums.map((a) => `${a.title} by ${a.artist}, ${a.score}.`), card.note].filter(Boolean).join(" ");
  return (
    <section aria-labelledby="recap-picture" className="card space-y-3">
      <h2 id="recap-picture" className="card-title">Picture to Share</h2>
      <canvas ref={canvasRef} width={CARD_WIDTH} height={cardHeight(card.albums.length)} role="img" aria-label={words} className="h-auto w-full rounded-field" />
      {/* Not `disabled` while it works: that would drop keyboard focus. */}
      <button type="button" aria-disabled={busy} onClick={download} className="btn btn-lg btn-primary w-full aria-disabled:opacity-60">
        {busy ? "Preparing…" : "Download Picture"}
      </button>
      <p className="text-xs text-muted">Notes and friends’ names are never included.</p>
      {error && <p role="alert" data-tone="bad" className="notice">{error}</p>}
    </section>
  );
}
