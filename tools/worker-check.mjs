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

console.log("worker-check: Fehlerprotokoll, Ratenbegrenzung und Sicherung in Ordnung");
