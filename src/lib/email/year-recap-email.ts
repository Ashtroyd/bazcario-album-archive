/** The year-in-music email. Pure: no imports, so it's easy to test. */

export type RecapEmailData = {
  year: number;
  albums: number;
  tracksRated: number;
  listens: number;
  activeDays: number;
  longestStreak: number;
  average: number | null;
  top: { title: string; artist: string; score: number }[];
  genre: string | null;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (n: number) => n.toLocaleString("en-GB");
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const score = (n: number) => String(Math.round(n * 100) / 100);

/** Headline numbers as [value, label] pairs; zeroes left out. */
export function recapStats(d: RecapEmailData): [string, string][] {
  const out: [string, string][] = [];
  if (d.albums) out.push([num(d.albums), d.albums === 1 ? "album rated" : "albums rated"]);
  if (d.tracksRated) out.push([num(d.tracksRated), d.tracksRated === 1 ? "track scored" : "tracks scored"]);
  if (d.listens) out.push([num(d.listens), d.listens === 1 ? "listen logged" : "listens logged"]);
  if (d.activeDays) out.push([num(d.activeDays), d.activeDays === 1 ? "active day" : "active days"]);
  return out;
}

export function yearRecapEmail(input: { data: RecapEmailData; name: string | null; yearUrl: string; unsubscribeUrl: string; preview?: boolean }) {
  const { data: d, yearUrl, unsubscribeUrl } = input;
  const subject = `${input.preview ? "[Preview] " : ""}Your ${d.year} in music`;
  const hello = input.name ? `Hi ${input.name.split(/\s+/)[0]},` : "Hi,";
  const stats = recapStats(d);
  const extras = [
    d.average != null ? `Average score ${score(d.average)}` : null,
    d.genre ? `Top genre ${d.genre}` : null,
    d.longestStreak > 1 ? `Longest streak ${plural(d.longestStreak, "day")}` : null,
  ].filter((s): s is string => !!s);
  const top = d.top.slice(0, 3);

  const text = [
    `${hello} here's your ${d.year} in the Album Archive.`,
    stats.map(([v, l]) => `• ${v} ${l}`).join("\n"),
    extras.join(" · "),
    top.length ? `Top albums:\n${top.map((a, i) => `${i + 1}. ${a.title} — ${a.artist} (${score(a.score)})`).join("\n")}` : "",
    `See the whole year: ${yearUrl}`,
    `—\nYou're getting this once a year because you have an Album Archive account. Stop year-in-music emails: ${unsubscribeUrl}`,
  ].filter(Boolean).join("\n\n");

  const serif = "Georgia,'Times New Roman',serif";
  const sans = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const cells = stats.map(([v, l]) => `<td style="padding:12px 6px;text-align:center;vertical-align:top"><div style="font-family:${serif};font-size:26px;font-weight:700;color:#262521">${esc(v)}</div><div style="font-size:13px;color:#6e6a5f">${esc(l)}</div></td>`).join("");
  const rows = top.map((a, i) => `<tr><td style="padding:7px 0;font-size:15px;color:#262521;vertical-align:top;width:22px">${i + 1}.</td><td style="padding:7px 0;font-size:15px;color:#262521">${esc(a.title)}<div style="font-size:13px;color:#6e6a5f">${esc(a.artist)}</div></td><td style="padding:7px 0;font-size:15px;font-weight:600;color:#936024;text-align:right;white-space:nowrap;vertical-align:top">${score(a.score)}</td></tr>`).join("");

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f0eee6;font-family:${sans}">
<div style="display:none;max-height:0;overflow:hidden">${esc(stats.map(([v, l]) => `${v} ${l}`).join(" · "))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0eee6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px">
<tr><td style="padding:32px 28px 8px">
<p style="margin:0 0 6px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#ac5031">Year in music</p>
<h1 style="margin:0 0 12px;font-family:${serif};font-size:30px;line-height:1.2;color:#262521">Your ${d.year}</h1>
<p style="margin:0;font-size:16px;line-height:1.5;color:#403d36">${esc(hello)} here's what your year in the archive sounded like.</p>
</td></tr>
${cells ? `<tr><td style="padding:12px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf9f5;border:1px solid #e8e5db;border-radius:12px"><tr>${cells}</tr></table></td></tr>` : ""}
${extras.length ? `<tr><td style="padding:4px 28px 0;font-size:15px;color:#403d36">${esc(extras.join(" · "))}</td></tr>` : ""}
${rows ? `<tr><td style="padding:20px 28px 0"><p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#6e6a5f">Top albums</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>` : ""}
<tr><td style="padding:28px 28px 32px"><a href="${esc(yearUrl)}" style="display:inline-block;background:#ac5031;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:14px 24px;border-radius:999px">See your whole year</a></td></tr>
</table>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#6e6a5f">You're getting this once a year because you have an Album Archive account. <a href="${esc(unsubscribeUrl)}" style="color:#6e6a5f">Stop year-in-music emails</a>.</p>
</td></tr></table></body></html>`;

  return { subject, html, text };
}
