// Prüft die Freigabe des Wochenplans fürs Widget (/api/plan-public): Standard aus, nur der Besitzer schaltet,
// nur heute + 6 Tage, nur Rezept, Titel und Reste/Kühltruhe, nach dem Ausschalten sofort leer.
// Aufruf: node --import ./tools/cf-workers-stub.mjs tools/plan-public-check.mjs
import assert from "node:assert/strict";
import worker from "../worker/index.js";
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
  ASSETS: { fetch: async () => new Response(JSON.stringify({ "/rezepte/dal/": { t: "Dal", z: "40 Min" }, "/rezepte/tacos/": { t: "Tacos", z: "50 Min" } })) }
};
const berlin = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const day = (n) => { const [y, m, d] = berlin.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

async function cookie(uid){
  const body = b64url.encode(new TextEncoder().encode(JSON.stringify({ kind: "session", uid, epoch: 0, exp: Date.now() + 60000 })));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `kb_session=${body}.${b64url.encode(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)))}`;
}
async function call(method, path, { uid, body, origin = ORIGIN } = {}){
  const headers = { "Content-Type": "application/json" };
  if(uid) headers.Cookie = await cookie(uid);
  if(method !== "GET") headers.Origin = origin;
  const res = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, data: await res.json() };
}
const P = "/api/plan-public", OFF = { on: false, days: {} };

put("auth:migrated", "1"); put("auth:owner", "chef"); put("auth:users", ["chef", "gast"]);
put("user:chef", { uid: "chef", name: "Chef", role: "owner" });
put("user:gast", { uid: "gast", name: "Gast", role: "member" });
put("sync:chef", { "kochbuch.notes": { v: { geheim: 1 }, ver: 1 }, "kochbuch.plan": { ver: 1, v: {
  [day(-1)]: [{ id: "/rezepte/dal/" }],
  [day(0)]: [{ id: "/rezepte/dal/", servings: 4, side: "naan" }, { id: "/rezepte/gibt-es-nicht/" }, { id: "constructor" }],
  [day(2)]: [{ id: "/rezepte/tacos/", servings: 2, leftover: true, freezer: true }],
  [day(6)]: [{ id: "/rezepte/tacos/", leftover: true }],
  [day(7)]: [{ id: "/rezepte/dal/" }]
} } });

assert.deepEqual((await call("GET", P)).data, OFF, "ohne Freigabe muss die Antwort leer sein");
assert.equal((await call("POST", P, { body: { on: true } })).status, 401, "ohne Anmeldung nicht schaltbar");
assert.equal((await call("POST", P, { uid: "gast", body: { on: true } })).status, 403, "Mitglieder dürfen nicht freigeben");
assert.equal((await call("POST", P, { uid: "chef", body: { on: true }, origin: "https://fremd.test" })).status, 403, "fremde Herkunft abgelehnt");
assert.equal((await call("POST", P, { uid: "chef", body: { on: "ja" } })).status, 400, "nur true/false");
assert.deepEqual((await call("GET", P)).data, OFF, "abgelehnte Versuche geben nichts frei");
assert.equal((await call("GET", "/api/me", { uid: "chef" })).data.planPublic, false);

assert.equal((await call("POST", P, { uid: "chef", body: { on: true } })).data.on, true);
assert.equal((await call("GET", "/api/me", { uid: "chef" })).data.planPublic, true);
assert.equal((await call("GET", "/api/me", { uid: "gast" })).data.planPublic, undefined);
assert.deepEqual((await call("GET", P)).data, { on: true, days: {
  [day(0)]: [{ id: "/rezepte/dal/", t: "Dal" }],
  [day(2)]: [{ id: "/rezepte/tacos/", t: "Tacos", leftover: true, freezer: true }],
  [day(6)]: [{ id: "/rezepte/tacos/", t: "Tacos", leftover: true }]
} }, "genau heute + 6 Tage, ohne weitere Felder");

// Im Haushalt gilt der gemeinsame Plan
put("user:chef", { uid: "chef", name: "Chef", role: "owner", household: "h1" });
put("hh:h1", { id: "h1", members: ["chef", "gast"] });
put("hhsync:h1:kochbuch.plan", { ver: 1, v: { [day(1)]: [{ id: "/rezepte/tacos/" }] } });
assert.deepEqual((await call("GET", P)).data.days, { [day(1)]: [{ id: "/rezepte/tacos/", t: "Tacos" }] }, "Haushaltsplan");

await call("POST", P, { uid: "chef", body: { on: false } });
assert.deepEqual((await call("GET", P)).data, OFF, "nach dem Ausschalten sofort leer");
console.log("Freigegebener Wochenplan ok");
