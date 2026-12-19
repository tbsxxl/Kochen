// Prüft Fehlerprotokoll (/api/log) und Ratenbegrenzung des Workers (Dez. 2026, 100er-Liste A2/A8).
// Aufruf: node --import ./tools/cf-workers-stub.mjs tools/worker-check.mjs
import assert from "node:assert/strict";
import worker, { weeklyBackup } from "../worker/index.js";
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

// --- Frag den Koch (/api/ask) ---
const realFetch = globalThis.fetch; let sent = null, reply = { stop_reason: "end_turn", content: [{ type: "text", text: "Etwa **5 Min**, bis die Sauce glänzt." }] };
globalThis.fetch = async (url, init) => { if(String(url).startsWith("https://api.anthropic.com/")){ sent = JSON.parse(init.body); sent.headers = init.headers; return new Response(JSON.stringify(reply), { status: 200 }); } return realFetch(url, init); };
const askBody = { question: "Wie lange noch rühren?", step: 1, recipe: { title: "Biergulasch", ingredients: ["1 kg Rindergulasch"], steps: ["Anbraten.", "Mit Bier ablöschen."] } };
assert.equal((await call("POST", "/api/ask", { body: askBody, ip: "3.3.3.1" })).status, 401, "nur angemeldet");
assert.equal((await call("POST", "/api/ask", { uid: "gast", body: askBody, ip: "3.3.3.2" })).status, 412, "ohne Schlüssel nicht eingerichtet");
env.ANTHROPIC_API_KEY = "test";
const ok = await call("POST", "/api/ask", { uid: "gast", body: askBody, ip: "3.3.3.3" });
assert.equal(ok.status, 200); assert.equal(ok.data.answer, "Etwa 5 Min, bis die Soße glänzt.", "ohne Markdown, Soße statt Sauce");
assert.equal(sent.model, "claude-opus-5-5"); assert.equal(sent.output_config.effort, "low"); assert.equal(sent.fallbacks, "default");
assert.equal(sent.headers["anthropic-beta"], "server-side-fallback-2026-07-01");
assert.match(sent.messages[0].content, /Gerade dran: Schritt 2\./); assert.match(sent.messages[0].content, /Frage: Wie lange noch rühren\?/);
assert.equal((await call("POST", "/api/ask", { uid: "gast", body: { ...askBody, question: "x" }, ip: "3.3.3.4" })).status, 400, "leere Frage");
reply = { stop_reason: "refusal", content: [] };
assert.equal((await call("POST", "/api/ask", { uid: "gast", body: askBody, ip: "3.3.3.5" })).status, 422, "Ablehnung verständlich");
put(`ask:gast:${new Date().toISOString().slice(0, 10)}`, "40");
assert.equal((await call("POST", "/api/ask", { uid: "gast", body: askBody, ip: "3.3.3.6" })).status, 429, "Tageslimit");
// --- Was koche ich mit … (/api/ideas) ---
reply = { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ picks: [{ id: "/rezepte/dal/", why: "Linsen und Sauce passen.", missing: ["Kokosmilch"] }, { id: "/rezepte/erfunden/", why: "x", missing: [] }], idea: { title: "Linsensuppe", ingredients: ["200 g Linsen"], steps: ["Linsen kochen."] } }) }] };
const ideasBody = { have: ["Linsen", "Zwiebel"], recipes: [{ id: "/rezepte/dal/", t: "Dal", i: ["Rote Linsen", "Kokosmilch"] }, { id: "javascript:alert(1)", t: "x", i: [] }] };
assert.equal((await call("POST", "/api/ideas", { body: ideasBody, ip: "5.5.5.1" })).status, 401, "Ideen nur angemeldet");
assert.equal((await call("POST", "/api/ideas", { uid: "gast", body: { have: [] , recipes: [] }, ip: "5.5.5.2" })).status, 400, "ohne Zutaten");
const id1 = await call("POST", "/api/ideas", { uid: "gast", body: ideasBody, ip: "5.5.5.3" });
assert.equal(id1.status, 200); assert.equal(id1.data.picks.length, 1, "nur Rezepte aus der Liste"); assert.equal(id1.data.picks[0].why, "Linsen und Soße passen.");
assert.equal(id1.data.idea.title, "Linsensuppe"); assert.equal(sent.output_config.format.type, "json_schema");
assert.doesNotMatch(sent.messages[0].content, /javascript/, "ungültige Rezept-ids fliegen raus");
globalThis.fetch = realFetch; delete env.ANTHROPIC_API_KEY;

// --- „Ich bin einkaufen“ (/api/household/shopping) ---
assert.equal((await call("POST", "/api/household/shopping", { uid: "gast", ip: "4.4.4.1" })).data.ok, false, "ohne Haushalt nichts");
put("hh:h1", { id: "h1", members: ["chef", "gast"] });
put("user:chef", { uid: "chef", name: "Chef", role: "owner", household: "h1" });
put("user:gast", { uid: "gast", name: "Gast", role: "member", household: "h1" });
const sh1 = await call("POST", "/api/household/shopping", { uid: "chef", ip: "4.4.4.2" });
assert.equal(sh1.data.sent, 1, "andere Mitglieder werden benachrichtigt");
assert.equal((await call("POST", "/api/household/shopping", { uid: "chef", ip: "4.4.4.3" })).data.sent, 0, "höchstens einmal je 30 Min");

console.log("worker-check: Fehlerprotokoll, Ratenbegrenzung, Sicherung, Frag den Koch, Ideen und Einkaufen-Meldung in Ordnung");
