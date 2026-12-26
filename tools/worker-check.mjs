// Prüft Fehlerprotokoll (/api/log) und Ratenbegrenzung des Workers (Dez. 2026, 100er-Liste A2/A8).
// Aufruf: node --import ./tools/cf-workers-stub.mjs tools/worker-check.mjs
import assert from "node:assert/strict";
import worker, { weeklyBackup, validateRecipe, buildMarkdown, berlinMs, dayKey } from "../worker/index.js";
import { b64url } from "../worker/webauthn.js";

const ORIGIN = "https://kochbuch.test", SECRET = "nur-fuer-den-test";
const store = new Map();
const put = (k, v) => store.set(k, typeof v === "string" ? v : JSON.stringify(v));
const env = {
  SESSION_SECRET: SECRET,
  KV: {
    get: async (k, type) => { const v = store.has(k) ? store.get(k) : null; return v !== null && type === "json" ? JSON.parse(v) : v; },
    put: async (k, v) => { store.set(k, v); },
    delete: async (k) => { store.delete(k); },
    list: async ({ prefix = "" } = {}) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true })
  },
  ASSETS: { fetch: async () => new Response("{}") }
};
async function cookie(uid){
  const body = b64url.encode(new TextEncoder().encode(JSON.stringify({ kind: "session", uid, epoch: 0, exp: Date.now() + 60000 })));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `kb_session=${body}.${b64url.encode(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)))}`;
}
async function call(method, path, { uid, body, ip = "1.1.1.1", origin = ORIGIN } = {}){
  const headers = { "Content-Type": "application/json", "CF-Connecting-IP": ip, "User-Agent": "Testgerät" };
  if(uid) headers.Cookie = await cookie(uid);
  if(method !== "GET") headers.Origin = origin;
  const res = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
put("auth:migrated", "1"); put("auth:owner", "chef"); put("auth:users", ["chef", "gast"]);
put("user:chef", { uid: "chef", name: "Chef", role: "owner" });
put("user:gast", { uid: "gast", name: "Gast", role: "member" });

// --- Fehlerprotokoll ---
const err = { msg: "TypeError: x is undefined", src: "https://kochbuch.test/assets/recipe.js", line: 12, col: 4, page: "/rezepte/dal/?kochen=1", skin: "", stack: "at f" };
assert.equal((await call("POST", "/api/log", { body: { errors: [err] }, origin: "https://boese.example" })).status, 403, "fremde Herkunft abgelehnt");
assert.equal((await call("POST", "/api/log", { body: { errors: [err, err, { msg: "" }] } })).status, 200);
let list = JSON.parse(store.get("log:errors"));
assert.equal(list.length, 1, "gleiche Meldung nur einmal gespeichert");
assert.equal(list[0].n, 2, "gleiche Meldung gezählt");
assert.equal(list[0].src, "/assets/recipe.js", "Adresse ohne Server");
assert.equal([...store.keys()].filter((k) => k.startsWith("logpush:")).length, 1, "neue Meldung: Tag für die Mitteilung an den Besitzer gemerkt (G46)");
assert.equal(list[0].page, "/rezepte/dal/", "Seite ohne Suchparameter");
assert.equal((await call("GET", "/api/log")).status, 401, "ohne Anmeldung nicht lesbar");
assert.equal((await call("GET", "/api/log", { uid: "gast" })).status, 403, "Mitglieder sehen das Protokoll nicht");
const own = await call("GET", "/api/log", { uid: "chef" });
assert.equal(own.status, 200); assert.equal(own.data.errors.length, 1);
const big = await call("POST", "/api/log", { body: { errors: [{ msg: "x".repeat(9000) }] } });
assert.equal(big.status, 413, "zu große Meldung abgelehnt");
for(let i = 0; i < 230; i++) list.push({ t: i, msg: "alt " + i, src: "", line: i });
put("log:errors", list);
await call("POST", "/api/log", { body: { msg: "neu", src: "/assets/utils.js", line: 1 }, ip: "2.2.2.2" });
list = JSON.parse(store.get("log:errors"));
assert.equal(list.length, 200, "höchstens 200 Einträge");
assert.equal(list[0].msg, "neu", "neueste zuerst");
assert.equal((await call("POST", "/api/log/clear", { uid: "gast", body: {} })).status, 403);
assert.equal((await call("POST", "/api/log/clear", { uid: "chef", body: {} })).status, 200);
assert.equal(store.has("log:errors"), false, "geleert");

// --- Ratenbegrenzung ---
let last;
for(let i = 0; i < 21; i++) last = await call("POST", "/api/log", { body: { msg: "Flut " + i }, ip: "9.9.9.9" });
assert.equal(last.status, 429, "21. Meldung in einer Minute wird gebremst");
assert.equal((await call("POST", "/api/log", { body: { msg: "andere IP" }, ip: "8.8.8.8" })).status, 200, "andere Adresse nicht betroffen");
assert.equal((await call("GET", "/api/log", { uid: "chef", ip: "9.9.9.9" })).status, 200, "Lesen wird nicht gebremst");
for(let i = 0; i < 31; i++) last = await call("POST", "/api/auth/login/options", { body: {}, ip: "7.7.7.7" });
assert.equal(last.status, 429, "Anmeldeversuche werden gebremst");

// --- Wöchentliche Sicherung ---
put("sync:chef", { "kochbuch.notes": { v: { r: { t: 1 } }, ver: 2 } });
const sunday = (d, h) => Date.UTC(2026, 11, d, h - 1);   // Dezember 2026, Berlin = UTC+1; 20., 27. = Sonntag
assert.equal(await weeklyBackup(env, sunday(19, 10)), false, "Samstag: keine Sicherung");
assert.equal(await weeklyBackup(env, sunday(20, 2)), false, "Sonntag vor 3 Uhr: noch nicht");
assert.equal(await weeklyBackup(env, sunday(20, 4)), true, "Sonntag 4 Uhr: Sicherung");
assert.equal(await weeklyBackup(env, sunday(20, 5)), false, "nur einmal am Tag");
const snap = JSON.parse(store.get("backup:2026-12-20"));
assert.equal(snap.users.find((u) => u.uid === "chef").sync["kochbuch.notes"].ver, 2, "Daten in der Sicherung");
for(const d of [27, 34, 41, 48]) await weeklyBackup(env, sunday(d, 4));   // Tage über den Monat hinaus rechnet Date.UTC selbst um
assert.deepEqual(JSON.parse(store.get("backup:index")).length, 4, "höchstens 4 Sicherungen");
assert.equal(store.has("backup:2026-12-20"), false, "älteste gelöscht");
assert.equal((await call("GET", "/api/backups", { uid: "gast" })).status, 403);
const bl = await call("GET", "/api/backups", { uid: "chef" });
assert.equal(bl.data.backups.length, 4);
assert.equal((await call("GET", "/api/backup?tag=" + bl.data.backups[0], { uid: "chef" })).status, 200);
assert.equal((await call("GET", "/api/backup?tag=../x", { uid: "chef" })).status, 404);

// --- Claude-Mock für die KI-Helfer ---
const realFetch = globalThis.fetch; let sent = null, reply = null;
globalThis.fetch = async (url, init) => { if(String(url).startsWith("https://api.anthropic.com/")){ sent = JSON.parse(init.body); sent.headers = init.headers; return new Response(JSON.stringify(reply), { status: 200 }); } return realFetch(url, init); };
env.ANTHROPIC_API_KEY = "test";
// --- Was koche ich mit … (/api/ideas) ---
reply = { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ picks: [{ id: "/rezepte/dal/", why: "Linsen und Sauce passen.", missing: ["Kokosmilch"] }, { id: "/rezepte/erfunden/", why: "x", missing: [] }], idea: { title: "Linsensuppe", ingredients: ["200 g Linsen"], steps: ["Linsen kochen."] } }) }] };
const ideasBody = { have: ["Linsen", "Zwiebel"], recipes: [{ id: "/rezepte/dal/", t: "Dal", i: ["Rote Linsen", "Kokosmilch"] }, { id: "javascript:alert(1)", t: "x", i: [] }] };
assert.equal((await call("POST", "/api/ideas", { body: ideasBody, ip: "5.5.5.1" })).status, 401, "Ideen nur angemeldet");
assert.equal((await call("POST", "/api/ideas", { uid: "gast", body: { have: [] , recipes: [] }, ip: "5.5.5.2" })).status, 400, "ohne Zutaten");
const id1 = await call("POST", "/api/ideas", { uid: "gast", body: ideasBody, ip: "5.5.5.3" });
assert.equal(id1.status, 200); assert.equal(id1.data.picks.length, 1, "nur Rezepte aus der Liste"); assert.equal(id1.data.picks[0].why, "Linsen und Soße passen.");
assert.equal(id1.data.idea.title, "Linsensuppe"); assert.equal(sent.output_config.format.type, "json_schema");
assert.equal(sent.model, "claude-opus-5-5"); assert.equal(sent.output_config.effort, "low"); assert.equal(sent.fallbacks, "default");
assert.equal(sent.headers["anthropic-beta"], "server-side-fallback-2026-07-01");
assert.doesNotMatch(sent.messages[0].content, /javascript/, "ungültige Rezept-ids fliegen raus");
// --- Import ohne schema.org (F57) ---
const page = `<html><head><meta property="og:title" content="x"></head><body><nav>Menü</nav><article><h1>Omas Gulasch</h1><p>${"Eine lange Geschichte. ".repeat(20)}</p><ul><li>1 kg Rindergulasch</li><li>2 Zwiebeln</li></ul><ol><li>Fleisch anbraten.</li></ol></article><script>var x=1</script></body></html>`;
const fetch2 = globalThis.fetch;
globalThis.fetch = async (url, init) => String(url).startsWith("https://rezepte.example/") ? new Response(page, { status: 200, headers: { "Content-Type": "text/html" } }) : fetch2(url, init);
reply = { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ isRecipe: true, title: "Gulasch", subtitle: "mit Sauce", time: "ca. 2 Std", servings: 4, category: "Schmorgerichte", categories: ["Rind", "Unsinn"], ingredients: ["1 kg Rindergulasch", "2 Zwiebeln"], steps: ["1. Fleisch anbraten."], tips: [] }) }] };
const imp = await call("POST", "/api/import", { uid: "gast", body: { url: "https://rezepte.example/gulasch" }, ip: "6.6.6.1" });
assert.equal(imp.status, 200, JSON.stringify(imp.data)); assert.equal(imp.data.viaText, true); assert.equal(imp.data.subtitle, "mit Soße");
assert.deepEqual(imp.data.categories, ["Rind"], "nur bekannte Kategorien"); assert.equal(imp.data.steps[0], "Fleisch anbraten.", "ohne Nummer");
assert.match(sent.messages[0].content, /Omas Gulasch/); assert.doesNotMatch(sent.messages[0].content, /var x=1|Menü/, "Skripte und Navigation fliegen raus");
globalThis.fetch = fetch2;
// --- Foto-Import mit mehreren Fotos (F58) ---
const px = Buffer.from("fakejpeg").toString("base64");
const ph = await call("POST", "/api/import-photo", { uid: "gast", body: { images: [{ image: px, type: "image/jpeg" }, { image: px, type: "image/png" }] }, ip: "6.6.6.2" });
assert.equal(ph.status, 200, JSON.stringify(ph.data)); assert.equal(sent.messages[0].content.filter((x)=> x.type === "image").length, 2, "beide Fotos gehen mit");
assert.match(sent.messages[0].content.at(-1).text, /auf 2 Fotos/);
assert.equal((await call("POST", "/api/import-photo", { uid: "gast", body: { images: [1, 2, 3, 4].map(()=> ({ image: px })) }, ip: "6.6.6.3" })).status, 400, "höchstens drei");
// --- Änderungsverlauf (/api/history, F63) ---
env.GITHUB_TOKEN = "t"; let ghCalls = 0;
globalThis.fetch = async (url, init) => { if(String(url).startsWith("https://api.github.com/repos/tbsxxl/Kochen/commits?path=_recipes%2Fdal.md")){ ghCalls++; return new Response(JSON.stringify([{ sha: "abc123", commit: { message: "Dal: Linsen\n\nDetails", author: { name: "Tobi", date: "2026-12-01T10:00:00Z" } } }]), { status: 200 }); } return realFetch(url, init); };
assert.equal((await call("GET", "/api/history?r=dal")).status, 401, "Verlauf nur angemeldet");
assert.equal((await call("GET", "/api/history?r=../x", { uid: "gast" })).status, 400);
const h1 = await call("GET", "/api/history?r=dal", { uid: "gast" });
assert.equal(h1.data.items[0].msg, "Dal: Linsen"); await call("GET", "/api/history?r=dal", { uid: "gast" });
assert.equal(ghCalls, 1, "zwischengespeichert"); delete env.GITHUB_TOKEN;
// --- Claude in der App (K97–100): Antworten werden gegen die Eingaben geprüft ---
globalThis.fetch = async (url, init) => { if(String(url).startsWith("https://api.anthropic.com/")){ sent = JSON.parse(init.body); sent.headers = init.headers; return new Response(JSON.stringify(reply), { status: 200 }); } return realFetch(url, init); };
const R = (o) => { reply = { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(o) }] }; };
const weekBody = { text: "Wenig Zeit, einmal Fisch", days: [{ d: "2030-01-07", w: "Montag" }, { d: "2030-01-08", w: "Dienstag" }, { d: "2030-01-09", w: "Mittwoch" }],
  recipes: [{ id: "/rezepte/dal/", t: "Dal", c: "Curry", z: "30 Min" }, { id: "/rezepte/fisch/", t: "Fisch", c: "Fisch", z: "25 Min" }], recent: [] };
R({ plan: [{ day: "2030-01-07", id: "/rezepte/dal/", why: "schnell", leftover: false, guests: 0 }, { day: "2030-01-08", id: "/rezepte/dal/", why: "Reste", leftover: true, guests: 0 },
  { day: "2030-01-09", id: "/rezepte/erfunden/", why: "x", leftover: false, guests: 0 }, { day: "2031-01-01", id: "/rezepte/fisch/", why: "x", leftover: false, guests: 0 }], note: "Eine ruhige Woche mit Sauce." });
assert.equal((await call("POST", "/api/ai/week", { body: weekBody, ip: "6.6.6.1" })).status, 401, "Woche per Satz nur angemeldet");
const wk = await call("POST", "/api/ai/week", { uid: "gast", body: weekBody, ip: "6.6.6.2" });
assert.equal(wk.status, 200); assert.equal(wk.data.plan.length, 2, "nur Rezepte und Tage aus der Anfrage"); assert.equal(wk.data.plan[1].leftover, true); assert.match(wk.data.note, /Soße/);
R({ plan: [{ day: "2030-01-07", id: "/rezepte/dal/", why: "a", leftover: false, guests: 0 }, { day: "2030-01-08", id: "/rezepte/dal/", why: "b", leftover: false, guests: 0 }], note: "" });
assert.equal((await call("POST", "/api/ai/week", { uid: "gast", body: weekBody, ip: "6.6.6.3" })).data.plan.length, 1, "ein Rezept nicht zweimal (außer als Reste)");
const adaptBody = { wish: "ohne Sahne", title: "Pasta", servings: 2, ingredients: [{ i: 0, text: "200 g Sahne" }, { i: 2, text: "250 g Nudeln" }], steps: [{ s: 0, text: "Sahne aufkochen." }] };
R({ summary: "Ohne Sahne.", servings: 0, changes: [{ kind: "i", idx: 0, text: "statt Sahne Kochcreme" }, { kind: "i", idx: 1, text: "gibt es nicht" }, { kind: "s", idx: 0, text: "Kochcreme erwärmen" }, { kind: "s", idx: 0, text: "doppelt" }] });
const ad = await call("POST", "/api/ai/adapt", { uid: "gast", body: adaptBody, ip: "6.6.6.4" });
assert.equal(ad.status, 200); assert.deepEqual(ad.data.changes.map((c) => c.kind + c.idx), ["i0", "s0"], "nur vorhandene Zutaten/Schritte, je einmal");
R({ seen: ["Milch", "Butter"], present: ["Butter", "Erfunden"] });
const fr = await call("POST", "/api/ai/fridge", { uid: "gast", body: { image: "aGFsbG8=", type: "image/jpeg", needed: ["Butter", "Sahne"] }, ip: "6.6.6.5" });
assert.equal(fr.status, 200); assert.deepEqual(fr.data.present, ["Butter"]); assert.deepEqual(fr.data.missing, ["Sahne"]); assert.equal(sent.messages[0].content[0].type, "image");
assert.equal((await call("POST", "/api/ai/fridge", { uid: "gast", body: { image: "x y", needed: ["Butter"] }, ip: "6.6.6.6" })).status, 400, "kaputtes Foto");
R({ text: "Du hast 42 Gerichte gekocht, am liebsten mit Sauce." });
const yr = await call("POST", "/api/ai/year", { uid: "gast", body: { year: 2026, facts: { gekocht: 42, liebste: "Curry" } }, ip: "6.6.6.7" });
assert.equal(yr.status, 200); assert.match(yr.data.text, /Soße/);
assert.equal((await call("POST", "/api/ai/year", { uid: "gast", body: { facts: {} }, ip: "6.6.6.8" })).status, 400, "ohne Zahlen nichts");

globalThis.fetch = realFetch; delete env.ANTHROPIC_API_KEY;

// --- „Ich bin einkaufen“ (/api/household/shopping) ---
assert.equal((await call("POST", "/api/household/shopping", { uid: "gast", ip: "4.4.4.1" })).data.ok, false, "ohne Haushalt nichts");
put("hh:h1", { id: "h1", members: ["chef", "gast"] });
put("user:chef", { uid: "chef", name: "Chef", role: "owner", household: "h1" });
put("user:gast", { uid: "gast", name: "Gast", role: "member", household: "h1" });
const sh1 = await call("POST", "/api/household/shopping", { uid: "chef", ip: "4.4.4.2" });
assert.equal(sh1.data.sent, 1, "andere Mitglieder werden benachrichtigt");
assert.equal((await call("POST", "/api/household/shopping", { uid: "chef", ip: "4.4.4.3" })).data.sent, 0, "höchstens einmal je 30 Min");

// --- 20er-Liste 9: `vegetarian: false` bleibt beim Bearbeiten stehen, sonst kommt nichts dazu ---
const vr = (extra) => buildMarkdown(validateRecipe({ title: "Test", category: "Schnell", servings: 2, ingredients: [{ qty: 1, unit: "", item: "Zwiebel" }], markdown: "1. Schneiden.", ...extra }), null, "2026-12-20", "Tobi");
assert.match(vr({ vegetarian: false }), /^vegetarian: false$/m);
assert.doesNotMatch(vr({}), /vegetarian/);
assert.doesNotMatch(vr({ vegetarian: "nein" }), /vegetarian/);

// --- Stress-Runde: Erinnerungen in der Zeitzone des Geräts (Urlaub), ohne Angabe Berlin ---
assert.equal(berlinMs("2026-07-01", 19 * 60), Date.UTC(2026, 6, 1, 17, 0), "Berlin im Sommer = UTC+2");
assert.equal(berlinMs("2026-07-01", 19 * 60, "America/New_York"), Date.UTC(2026, 6, 1, 23, 0), "New York = UTC−4");
assert.equal(dayKey(Date.UTC(2026, 6, 1, 23, 30), "Asia/Tokyo"), "2026-07-02", "Tag in Tokio");
await call("POST", "/api/reminders", { uid: "chef", ip: "5.5.5.1", body: { tz: "Asia/Tokyo" } });
assert.equal(JSON.parse(store.get("remind:chef")).tz, "Asia/Tokyo");
await call("POST", "/api/reminders", { uid: "chef", ip: "5.5.5.2", body: { tz: "Quatsch/Zone" } });
assert.equal(JSON.parse(store.get("remind:chef")).tz, "Europe/Berlin", "ungültige Zone → Berlin");

console.log("worker-check: Fehlerprotokoll, Ratenbegrenzung, Sicherung, Ideen, Text-Import, Verlauf, Einkaufen-Meldung, vegetarian-Feld, Zeitzone und Claude-Helfer (Woche, Anpassen, Kühlschrank, Jahr) in Ordnung");
