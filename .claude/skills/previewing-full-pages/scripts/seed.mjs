// Prints SQL that fills the preview database. Fixed "random" numbers, so
// screenshots taken before and after a change can be compared.
import { albums, people } from "./data.mjs";
const base = process.env.PREVIEW_API ?? "http://127.0.0.1:54321";
let s = 42;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const id = (kind, n) => `${String(kind).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const q = (v) => (v == null ? "null" : typeof v === "number" ? v : `'${String(v).replaceAll("'", "''")}'`);
const ago = (days) => `now() - interval '${days.toFixed(2)} days'`;
const out = [];
const add = (table, cols, vals) => out.push(`insert into ${table} (${cols}) values (${vals.join(",")});`);
const user = (i) => id(1, i), album = (i) => id(2, i), track = (a, t) => id(3, a * 100 + t);

people.forEach((name, i) => add("auth.users", "id,email,raw_user_meta_data", [q(user(i)), q(`${name.split(" ")[0].toLowerCase()}@example.test`), q(JSON.stringify({ display_name: name }))]));
for (let i = 1; i < 6; i++) add("public.friendships", "user_id,friend_id,status", [q(user(0)), q(user(i)), q("accepted")]);
for (let i = 1; i < 5; i++) add("public.friendships", "user_id,friend_id,status", [q(user(i)), q(user(i + 1)), q("accepted")]);
add("public.friendships", "user_id,friend_id,status", [q(user(6)), q(user(0)), q("pending")]);

albums.forEach(([title, artist, year, genre, , , palette, tracks], a) => {
  add("public.albums", "id,title,artist,release_year,genre,cover_image_url,cover_colors,created_by,created_at",
    [q(album(a)), q(title), q(artist), q(year), q(genre), q(`${base}/storage/v1/object/public/covers/${a}.svg`), q(JSON.stringify(palette)), q(user(a % 6)), ago(200 - a * 9)]);
  // Albums added later take no random number, so everyone's scores stay as they were.
  tracks.forEach((name, t) => add("public.tracks", "id,album_id,name,track_order,duration_ms", [q(track(a, t)), q(album(a)), q(name), t + 1, Math.round(130000 + (a < 14 ? rnd() : 0.5) * 210000)]));
});

// Who rated what. The first person has one album in progress, several done and
// a few left untouched; friends overlap enough for comparisons.
const rated = [
  [0, 1, 2, 3, 4, 5, 6, 8, 9, 10], [0, 1, 2, 4, 6, 8, 10, 12], [0, 2, 3, 5, 7, 9, 11],
  [0, 1, 4, 5, 8, 10, 12, 13], [0, 3, 6, 9, 13], [1, 2, 8, 10], [],
];
const mood = [7.6, 8.3, 6.4, 7.9, 7.2, 8.8, 7];
const replay = ["Low", "Medium", "High", "Very High"];
const when = {};
rated.forEach((list, u) => list.forEach((a, k) => {
  const tracks = albums[a][7], quality = ((a * 37) % 11) / 5 - 1, days = u === 0 && a === 2 ? 0.1 : (k * 11 + u * 3) % 90 + 0.4;
  const total = u === 0 && a === 2 ? 5 : tracks.length;
  when[`${u}-${a}`] = days;
  tracks.slice(0, total).forEach((_, t) => {
    const score = Math.min(10, Math.max(1.5, mood[u] + quality + (rnd() - 0.45) * 4 - (t / tracks.length) * ((a % 3) - 0.6)));
    add("public.track_ratings", "track_id,user_id,rating,replay_value,updated_at", [q(track(a, t)), q(user(u)), Math.round(score * 10) / 10, q(replay[Math.min(3, Math.max(0, Math.round(score) - 6))]), ago(days)]);
  });
  const note = u === 0 && a === 0 ? "Side B is where it opens up. Best played late, on headphones." : u === 1 && a === 0 ? "Kestrel is a perfect song and I will not be taking questions." : null;
  out.push(`update public.ratings set updated_at=${ago(days)}, first_listen_date=current_date-${Math.round(days + 4)}, notes=${q(note)}, favorite_track_id=${q(track(a, 1 + (a + u) % (total - 1)))} where user_id=${q(user(u))} and album_id=${q(album(a))};`);
  add("public.listens", "user_id,album_id,listened_on,relisten,score,created_at", [q(user(u)), q(album(a)), `current_date-${Math.round(days)}`, k % 3 === 1, "null", ago(days)]);
}));
[[11, "want"], [12, "listening"], [13, "want"]].forEach(([a, st]) => add("public.album_listening_queue", "user_id,album_id,status", [q(user(0)), q(album(a)), q(st)]));
[[1, "The bridge on Harbour Song though."], [3, "Took me three listens. Now I can’t stop."], [0, "Told you."]].forEach(([u, body], i) =>
  add("public.comments", "target_type,target_id,user_id,body,created_at", [q("album"), q(album(0)), q(user(u)), q(body), ago(2 - i * 0.5)]));
out.push(`insert into public.reactions (user_id,target_type,target_id,target_owner,emoji,created_at) select ${q(user(1))},'rating',id,user_id,'🔥',now() from public.ratings where user_id=${q(user(0))} limit 3;`);
[[0, "Sodium Lights", 0], [1, "Window Seat", 1], [4, "Glitter Tax", 4], [8, "Hotel Pool", 8]].forEach(([a, title], i) =>
  add("public.monthly_favorites", "user_id,month,position,title,artist,cover_url", [q(user(0)), "date_trunc('month',now())", i + 1, q(title), q(albums[a][1]), q(`${base}/storage/v1/object/public/covers/${a}.svg`)]));
add("public.album_lists", "id,user_id,title,description,ranked", [q(id(4, 0)), q(user(0)), q("Best of the decade so far"), q("Subject to change without notice."), "true"]);
[0, 8, 10, 1].forEach((a, i) => add("public.album_list_items", "list_id,album_id,position,note", [q(id(4, 0)), q(album(a)), i + 1, q(i ? null : "Still nothing close.")]));
out.push(`update public.profiles set share_listening=true, favorite_track_id=${q(track(0, 5))};`);
add("public.now_playing", "user_id,spotify_track_id,spotify_album_id,track_name,artist_name,album_name,cover_url,playing_until", [q(user(1)), q("0".repeat(22)), q("0".repeat(22)), q("Undertow"), q("Coda Bloom"), q("Ultramarine"), q(`${base}/storage/v1/object/public/covers/10.svg`), "now() + interval '1 day'"]);
// Sent to the first person: not started (the same album from two friends), queued
// (with a long note), being scored and finished. Then one they sent.
const longNote = "Start with Mile Marker and let it run. The lighthouse song sounds like a joke for two minutes, then it isn't. Play it on a long drive, not at your desk, then tell me about the ending.";
[[2, 0, 7, "For a quiet evening.", 0.2], [1, 0, 11, longNote, 0.5], [3, 0, 2, null, 1], [4, 0, 0, "You'll like side B.", 3], [5, 0, 12, null, 6], [3, 0, 7, null, 8], [0, 1, 3, "Made me think of you.", 2]].forEach(([from, to, a, note, days], i) =>
  add("public.album_sends", "id,sender_id,recipient_id,album_id,note,created_at", [q(id(5, i)), q(user(from)), q(user(to)), q(album(a)), q(note), ago(days)]));
// Rate Together, for the first person, one state each. Everything goes through the
// real functions, so the hiding is real too. Not on album:0, 2 or 11, which other checks use.
const as = (u, sql) => out.push(`select set_config('request.jwt.claims','{"sub":"${user(u)}"}',false);`, sql);
const pairing = (a, x, y) => `(select id from private.rate_together where album_id=${q(album(a))} and least(inviter_id,invitee_id)=${q(user(Math.min(x, y)))} and greatest(inviter_id,invitee_id)=${q(user(Math.max(x, y)))} and status<>'declined')`;
const invite = (from, to, a, answer) => { as(from, `select public.invite_to_rate_together(${q(album(a))},${q(user(to))});`); if (answer) as(to, `select public.${answer}_rate_together(${pairing(a, from, to)});`); };
const scoreAll = (u, a, upTo = Infinity) => albums[a][7].slice(0, upTo).forEach((_, t) => add("public.track_ratings", "track_id,user_id,rating", [q(track(a, t)), q(user(u)), 6 + ((t * 7 + u) % 8) / 2]));
invite(1, 0, 13);                                        // waiting for the first person's answer
invite(0, 5, 13);                                        // waiting for a friend's
invite(0, 4, 12, "decline");                             // declined
invite(0, 1, 7, "accept"); scoreAll(1, 7, 3); // both still scoring
invite(3, 0, 12, "accept");                              // the friend has finished
invite(0, 5, 9, "accept"); scoreAll(5, 9);               // both finished: revealed
invite(4, 0, 13, "accept"); as(4, `select public.leave_rate_together(${pairing(13, 0, 4)});`); // the friend left
// The decline and the leaving were seen on the last visit; the rest is new.
out.push(`update private.rate_together set created_at=${ago(3)}, accepted_at=${ago(2)}, ended_at=${ago(1)} where status in ('declined','left');`);
out.push("select set_config('request.jwt.claims','',false);");
out.push(`update public.profiles set last_seen_notifications=${ago(0.75)} where id=${q(user(0))};`);
// The artist page: more by Mara Vance, one finished (with a 0), one started, plus songs and a follow.
const scoreLater = (u, a, scores) => {
  scores.forEach((score, t) => add("public.track_ratings", "track_id,user_id,rating,updated_at", [q(track(a, t)), q(user(u)), score, ago(80)]));
  out.push(`update public.ratings set updated_at=${ago(80)} where user_id=${q(user(u))} and album_id=${q(album(a))};`);
};
scoreLater(0, 14, [8.5, 7.25, 9.4, 0, 6.8, 8, 9.4]);
scoreLater(0, 15, [9.4, 6]);
scoreLater(1, 14, [7, 7, 8, 5, 7, 7, 8]);
scoreLater(2, 14, [6, 7]);
[["Kestrel (Live at the Pier)", "Mara Vance", 9.15], ["Harbour Song (Night Mix)", "Mara Vance", 7]].forEach(([title, artist, score], i) => {
  add("public.songs", "id,apple_track_id,title,artist", [q(id(6, i)), q(String(9000 + i)), q(title), q(artist)]);
  add("public.song_ratings", "song_id,user_id,rating,updated_at", [q(id(6, i)), q(user(0)), score, ago(80)]);
});
add("public.followed_artists", "user_id,name,apple_artist_id,source", [q(user(0)), q("Mara Vance"), q("9001"), q("apple")]);
[["Salt Letters (Deluxe)", "album", 40], ["Breakwater", "single", 5], ["Pilot Light", "ep", 200]].forEach(([title, type, days], i) =>
  add("public.artist_releases", "apple_artist_id,apple_collection_id,artist_name,title,album_type,release_date", [q("9001"), q(String(9100 + i)), q("Mara Vance"), q(title), q(type), `current_date-${days}`]));
console.log(out.join("\n"));
