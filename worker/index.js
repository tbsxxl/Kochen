// Tobis Kochbuch – Worker für /api/*: Anmeldung per Passkey (Face ID), Sync der Browserdaten
// und Hochladen neuer Rezepte ins GitHub-Repository. Ein Besitzer (lädt hoch, lädt ein) und
// eingeladene Mitglieder (nur eigene Favoriten, Listen usw.). Alle anderen Pfade liefert Cloudflare
// direkt als statische Dateien aus (siehe run_worker_first in wrangler.jsonc).
//
// Einstellungen (Cloudflare → Worker „kochbuch“ → Settings → Variables and Secrets):
//   SETUP_CODE    Secret: Code für die allererste Einrichtung (Besitzer-Profil)
//   GITHUB_TOKEN  Secret: Fine-grained Token, nur dieses Repo, „Contents: Read and write“
//   GITHUB_REPO / GITHUB_BRANCH stehen als vars in wrangler.jsonc.
// Speicher: KV-Namespace mit Binding KV (wird beim Deploy automatisch angelegt).
// Timer-Mitteilungen: Durable Object TimerAlarms (Binding TIMERS), eins pro Profil, weckt sich per Alarm.

import { DurableObject } from "cloudflare:workers";
import { b64url, randomBytes, verifyRegistration, verifyAuthentication } from "./webauthn.js";
import { GitHub } from "./github.js";
import { sendPush, vapidKeys } from "./push.js";

const SESSION_COOKIE = "kb_session";
const CHALLENGE_COOKIE = "kb_chal";
const SESSION_DAYS = 180;
const SYNC_KEYS = ["kochbuch.stats", "kochbuch.freezer", "kochbuch.shopping", "kochbuch.plan", "kochbuch.notes", "kochbuch.shopsections", "kochbuch.spices", "kochbuch.menus", "kochbuch.fridge", "kochbuch.avoid", "kochbuch.wishes", "kochbuch.pantry", "kochbuch.collections", "kochbuch.hhnotes"];

// Hintergrundarbeit (z. B. Mitteilungen) pro Anfrage: request → ctx
const BG = new WeakMap();

export { weeklyBackup };
export default {
  // Erinnerungen aus dem Wochenplan (Dez. 2026): alle 15 Min (wrangler.jsonc „triggers.crons“)
  async scheduled(event, env, ctx){
    ctx.waitUntil(planReminders(env).catch((e) => console.error("Erinnerungen", e)));
    ctx.waitUntil(weeklyBackup(env).catch((e) => console.error("Sicherung", e)));
  },
  async fetch(request, env, ctx){
    if(ctx) BG.set(request, ctx);
    const url = new URL(request.url);
    if(!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try{
      if(!env.KV) return json({ error: "Speicher (KV) ist nicht eingerichtet." }, 503);
      if(request.method !== "GET" && request.method !== "HEAD"){
        const origin = request.headers.get("Origin");
        if(origin !== url.origin) return json({ error: "Ungültige Herkunft" }, 403);
      }
      await migrate(env);
      const limited = rateLimit(request, url);
      if(limited) return limited;
      return await route(request, env, url);
    }catch(err){
      const status = err && err.status || 500;
      const raw = String(err && err.message || err);
      // GitHub-Zugang kaputt: verständlich sagen, was zu tun ist (nur der Besitzer lädt hoch)
      if(/^GitHub (401|403)\b/.test(raw)) return json({ error: "Der Zugang zu GitHub ist abgelaufen oder fehlt (GITHUB_TOKEN in Cloudflare erneuern)." }, 424);
      if(status >= 500){ console.error(raw); return json({ error: "Speichern hat nicht geklappt. Bitte später noch einmal versuchen." }, status); }
      return json({ error: raw }, status);
    }
  }
};

// Ratenbegrenzung (Dez. 2026): je Isolat im Speicher, ohne KV-Schreibvorgänge (KV hat ein Tageslimit). Schützt Anmeldung,
// Einladungen, Import und das Fehlerprotokoll vor Massenanfragen; normale Bedienung erreicht die Grenzen nie.
const RATE = { "/api/auth/": [30, 60], "/api/invites": [10, 60], "/api/household/": [20, 60], "/api/import": [12, 60],
  "/api/import-photo": [6, 60], "/api/log": [20, 60], "/api/suggestions": [10, 60], "/api/ask": [10, 60], "/api/ideas": [6, 60], "/api/ai/": [10, 60] };
const RATE_HITS = new Map();
function rateLimit(request, url){
  const p = url.pathname, m = request.method;
  if(m === "GET" || m === "HEAD") return null;
  const key = Object.keys(RATE).find((k)=> k.endsWith("/") ? p.startsWith(k) : p === k);
  if(!key) return null;
  const [max, win] = RATE[key], now = Date.now();
  const ip = request.headers.get("CF-Connecting-IP") || "?";
  const id = ip + " " + key, list = (RATE_HITS.get(id) || []).filter((t)=> now - t < win * 1000);
  if(list.length >= max){
    RATE_HITS.set(id, list);
    return json({ error: "Zu viele Anfragen in kurzer Zeit. Bitte kurz warten." }, 429, { "Retry-After": String(win) });
  }
  list.push(now); RATE_HITS.set(id, list);
  if(RATE_HITS.size > 5000) RATE_HITS.clear();   // Speicher klein halten
  return null;
}

// Fehlerprotokoll (Dez. 2026): Geräte melden JS-Fehler (assets/error-log.js), der Besitzer sieht die letzten 200 unter Konto.
// Nur technische Angaben (Meldung, Datei, Zeile, Seite ohne Suchparameter, Browser) – keine Rezeptdaten, keine Namen.
const LOG_KEY = "log:errors", LOG_MAX = 200;
const cut = (v, n)=> String(v == null ? "" : v).slice(0, n);
async function logAdd(request, env){
  const b = await readJson(request, 8000);
  const items = (Array.isArray(b.errors) ? b.errors : [b]).slice(0, 5).map((e)=>({
    t: Date.now(), msg: cut(e.msg, 300), src: cut(e.src, 160).replace(/^https?:\/\/[^/]+/, ""), line: Number(e.line) || 0,
    col: Number(e.col) || 0, page: cut(e.page, 120).replace(/[?#].*$/, ""), ua: cut(request.headers.get("User-Agent"), 160),
    skin: cut(e.skin, 20), stack: cut(e.stack, 600)
  })).filter((e)=> e.msg);
  if(!items.length) return json({ ok: true });
  const list = (await env.KV.get(LOG_KEY, "json")) || [];
  // Gleiche Meldung von derselben Stelle nur zählen, nicht doppelt speichern
  for(const e of items){
    const same = list.find((x)=> x.msg === e.msg && x.src === e.src && x.line === e.line);
    if(same){ same.n = (same.n || 1) + 1; same.t = e.t; same.ua = e.ua; same.page = e.page; }
    else list.unshift(e);
  }
  list.sort((a, b)=> b.t - a.t);
  await env.KV.put(LOG_KEY, JSON.stringify(list.slice(0, LOG_MAX)));
  return json({ ok: true });
}
async function logList(request, env){
  await requireOwner(request, env);
  return json({ errors: (await env.KV.get(LOG_KEY, "json")) || [] });
}
async function logClear(request, env){
  await requireOwner(request, env);
  await env.KV.delete(LOG_KEY);
  return json({ ok: true });
}

async function route(request, env, url){
  const p = url.pathname, m = request.method;
  if(p === "/api/me" && m === "GET") return me(request, env, url);
  if(p === "/api/log" && m === "POST") return logAdd(request, env);
  if(p === "/api/log" && m === "GET") return logList(request, env);
  if(p === "/api/log/clear" && m === "POST") return logClear(request, env);
  if(p === "/api/invites" && m === "POST") return inviteCreate(request, env, url);
  if(p === "/api/members/remove" && m === "POST") return memberRemove(request, env);
  if(p === "/api/household/create" && m === "POST") return householdCreate(request, env);
  if(p === "/api/household/invite" && m === "POST") return householdInvite(request, env, url);
  if(p === "/api/household/join" && m === "POST") return householdJoin(request, env);
  if(p === "/api/household/leave" && m === "POST") return householdLeave(request, env);
  if(p === "/api/household/shopping" && m === "POST") return householdShopping(request, env);
  if(p === "/api/ideas" && m === "POST") return cookIdeas(request, env);
  if(p === "/api/ai/week" && m === "POST") return aiWeek(request, env);
  if(p === "/api/ai/adapt" && m === "POST") return aiAdapt(request, env);
  if(p === "/api/ai/fridge" && m === "POST") return aiFridge(request, env);
  if(p === "/api/ai/year" && m === "POST") return aiYear(request, env);
  if(p === "/api/history" && m === "GET") return recipeHistory(request, env, url);
  if(p === "/api/import" && m === "POST") return recipeImport(request, env);
  if(p === "/api/import-photo" && m === "POST") return recipePhotoImport(request, env);
  if(p === "/api/ask" && m === "POST") return cookAsk(request, env);
  if(p === "/api/reminders" && m === "POST") return reminderSettings(request, env);
  if(p === "/api/ical" && m === "POST") return icalToken(request, env, url);
  if(p === "/api/plan.ics" && m === "GET") return icalFeed(request, env, url);
  if(p === "/api/plan-public" && m === "POST") return planPublicSet(request, env);
  if(p === "/api/plan-public" && m === "GET") return planPublicGet(env);
  if(p === "/api/export" && m === "GET") return exportAll(request, env);
  if(p === "/api/backups" && m === "GET") return backupList(request, env);
  if(p === "/api/backup" && m === "GET") return backupGet(request, env, url);
  if(p === "/api/push/key" && m === "GET") return json({ key: (await vapidKeys(env)).publicKey });
  if(p === "/api/push/subscribe" && m === "POST") return pushSubscribe(request, env);
  if(p === "/api/push/unsubscribe" && m === "POST") return pushUnsubscribe(request, env);
  if(p === "/api/push/test" && m === "POST") return pushTest(request, env, url);
  if(p === "/api/timers" && m === "POST") return timerSet(request, env, url);
  if(p === "/api/timers/cancel" && m === "POST") return timerCancel(request, env);
  if(p === "/api/timers/seen" && m === "POST") return timerSeen(request, env);
  if(p === "/api/timers" && m === "GET") return timerList(request, env);
  if(p === "/api/suggestions" && m === "POST") return suggestionCreate(request, env);
  if(p === "/api/suggestions" && m === "GET") return suggestionList(request, env);
  const sm = p.match(/^\/api\/suggestions\/([A-Za-z0-9_-]{8,40})(?:\/(image|reject|withdraw))?$/);
  if(sm && m === "GET") return suggestionGet(request, env, sm[1], sm[2]);
  if(sm && sm[2] === "reject" && m === "POST") return suggestionReject(request, env, sm[1]);
  if(sm && sm[2] === "withdraw" && m === "POST") return suggestionWithdraw(request, env, sm[1]);
  if(p === "/api/auth/register/options" && m === "POST") return registerOptions(request, env, url);
  if(p === "/api/auth/register/verify" && m === "POST") return registerVerify(request, env, url);
  if(p === "/api/auth/login/options" && m === "POST") return loginOptions(request, env, url);
  if(p === "/api/auth/login/verify" && m === "POST") return loginVerify(request, env, url);
  if(p === "/api/auth/logout" && m === "POST") return logout(request, env);
  if(p === "/api/sync" && m === "GET") return syncGet(request, env);
  if(p === "/api/sync" && m === "PUT") return syncPut(request, env);
  if(p === "/api/recipes" && m === "POST") return recipeUpload(request, env, url);
  if(p === "/api/recipe" && m === "GET") return recipeGet(request, env, url);
  if(p === "/api/recipe" && m === "PUT") return recipeUpdate(request, env);
  if(p === "/api/recipe/delete" && m === "POST") return recipeDelete(request, env);
  return json({ error: "Nicht gefunden" }, 404);
}

// ---------- Hilfen ----------
function json(data, status = 200, headers = {}){
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers }
  });
}
function fail(msg, status = 400){ const e = new Error(msg); e.status = status; throw e; }

function cookies(request){
  const out = {};
  (request.headers.get("Cookie") || "").split(/;\s*/).forEach(c=>{
    const i = c.indexOf("=");
    if(i > 0) out[c.slice(0, i)] = c.slice(i + 1);
  });
  return out;
}
function cookie(name, value, maxAge, path = "/"){
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

async function hmacKey(env){
  let secret = env.SESSION_SECRET;
  if(!secret){
    secret = await env.KV.get("secret:session");
    if(!secret){
      secret = b64url.encode(randomBytes(32));
      await env.KV.put("secret:session", secret);
    }
  }
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function sign(env, payload){
  const body = b64url.encode(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(env), new TextEncoder().encode(body));
  return `${body}.${b64url.encode(sig)}`;
}
async function unsign(env, token){
  if(!token || token.indexOf(".") < 0) return null;
  const [body, sig] = token.split(".");
  let ok = false;
  try{ ok = await crypto.subtle.verify("HMAC", await hmacKey(env), b64url.decode(sig), new TextEncoder().encode(body)); }catch{}
  if(!ok) return null;
  try{
    const data = JSON.parse(new TextDecoder().decode(b64url.decode(body)));
    if(!data.exp || data.exp < Date.now()) return null;
    return data;
  }catch{ return null; }
}

// ---------- Nutzer ----------
// KV-Schlüssel:
//   auth:owner            uid des Besitzers (darf Rezepte hochladen und einladen)
//   auth:users            [uid, …]
//   user:<uid>            { uid, name, role: "owner"|"member", created }
//   creds:<uid>           [{ id, jwk, counter, name, created, lastUsed }]
//   credmap:<credId>      uid
//   epoch:<uid>           Zähler für „überall abmelden“
//   sync:<uid>            { key: { v, t } }
//   invite:<token>        { created, expires } (läuft nach 7 Tagen ab, nur einmal nutzbar)

// Alte Einzelprofil-Daten (erste Version) in das neue Format übernehmen
async function migrate(env){
  if(await env.KV.get("auth:migrated")) return;
  const oldCreds = await env.KV.get("auth:credentials", "json");
  if(oldCreds && oldCreds.length && !(await env.KV.get("auth:owner"))){
    const profile = (await env.KV.get("auth:profile", "json")) || {};
    const uid = profile.userId || b64url.encode(randomBytes(16));
    await env.KV.put(`user:${uid}`, JSON.stringify({ uid, name: profile.name || "Ich", role: "owner", created: oldCreds[0].created || new Date().toISOString() }));
    await env.KV.put(`creds:${uid}`, JSON.stringify(oldCreds));
    for(const c of oldCreds) await env.KV.put(`credmap:${c.id}`, uid);
    const sync = await env.KV.get("sync:data");
    if(sync) await env.KV.put(`sync:${uid}`, sync);
    const epoch = await env.KV.get("auth:epoch");
    if(epoch) await env.KV.put(`epoch:${uid}`, epoch);
    await env.KV.put("auth:users", JSON.stringify([uid]));
    await env.KV.put("auth:owner", uid);
  }
  await env.KV.put("auth:migrated", "1");
}

const getUser = async (env, uid)=> uid ? await env.KV.get(`user:${uid}`, "json") : null;
const getCreds = async (env, uid)=> (await env.KV.get(`creds:${uid}`, "json")) || [];
const getUsers = async (env)=> (await env.KV.get("auth:users", "json")) || [];
const epochOf = async (env, uid)=> Number(await env.KV.get(`epoch:${uid}`)) || 0;

async function session(request, env){
  const data = await unsign(env, cookies(request)[SESSION_COOKIE]);
  if(!data || data.kind !== "session") return null;
  const uid = data.uid || await env.KV.get("auth:owner");   // Sitzungen aus der ersten Version
  const user = await getUser(env, uid);
  if(!user) return null;
  if((data.epoch || 0) !== await epochOf(env, uid)) return null;
  return { uid, user };
}
async function requireSession(request, env){
  const s = await session(request, env);
  if(!s) fail("Bitte zuerst anmelden.", 401);
  return s;
}
async function requireOwner(request, env){
  const s = await requireSession(request, env);
  if(s.user.role !== "owner") fail("Das darf nur der Besitzer des Kochbuchs.", 403);
  return s;
}

function safeEqual(a, b){
  a = String(a || ""); b = String(b || "");
  let d = a.length ^ b.length;
  for(let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

async function readJson(request, limit = 1_000_000){
  const text = await request.text();
  if(text.length > limit) fail("Das ist zu viel auf einmal. Nimm ein kleineres Foto oder kürze den Text.", 413);
  try{ return JSON.parse(text || "{}"); }catch{ fail("Ungültiges JSON"); }
}

// ---------- Profil ----------
async function me(request, env, url){
  const s = await session(request, env);
  const out = { loggedIn: !!s, setupDone: !!(await env.KV.get("auth:owner")) };
  const invite = url.searchParams.get("einladung");
  if(invite) out.inviteValid = !!(await validInvite(env, invite));
  if(!s) return json(out);
  const creds = await getCreds(env, s.uid);
  Object.assign(out, {
    uid: s.uid,
    name: s.user.name,
    role: s.user.role,
    devices: creds.map(c => ({ name: c.name, created: c.created, lastUsed: c.lastUsed })),
    canUpload: s.user.role === "owner" && !!env.GITHUB_TOKEN,
    photoImport: !!env.ANTHROPIC_API_KEY,
    ai: !!env.ANTHROPIC_API_KEY   // KI-Helfer (Ideen, Wochenplan per Satz …), gleiche Voraussetzung wie der Foto-Import
  });
  out.household = await householdInfo(env, await household(env, s.user));
  const hhToken = url.searchParams.get("haushalt");
  if(hhToken && /^[A-Za-z0-9_-]{16,64}$/.test(hhToken)){
    const inv = await env.KV.get(`hhinvite:${hhToken}`, "json");
    const hh = inv && inv.expires > Date.now() ? await env.KV.get(`hh:${inv.hh}`, "json") : null;
    out.householdInvite = hh ? await householdInfo(env, hh) : false;
  }
  if(s.user.role === "owner"){
    out.pendingSuggestions = await pendingCount(env);
    out.planPublic = !!(await env.KV.get(PLAN_PUBLIC));
    const users = await Promise.all((await getUsers(env)).map(uid => getUser(env, uid)));
    out.members = users.filter(u => u && u.role !== "owner").map(u => ({ uid: u.uid, name: u.name, created: u.created }));
  }
  return json(out);
}

// ---------- Einladungen ----------
async function validInvite(env, token){
  if(!/^[A-Za-z0-9_-]{16,64}$/.test(String(token || ""))) return null;
  const inv = await env.KV.get(`invite:${token}`, "json");
  if(!inv || inv.expires < Date.now()) return null;
  return inv;
}
async function inviteCreate(request, env, url){
  await requireOwner(request, env);
  const token = b64url.encode(randomBytes(18));
  const expires = Date.now() + 7 * 86400000;
  await env.KV.put(`invite:${token}`, JSON.stringify({ created: Date.now(), expires }), { expirationTtl: 7 * 86400 });
  return json({ url: `${url.origin}/konto/?einladung=${token}`, expires });
}
async function memberRemove(request, env){
  const s = await requireOwner(request, env);
  const { uid } = await readJson(request);
  if(!uid || uid === s.uid) fail("Dieses Profil kann nicht entfernt werden.");
  const user = await getUser(env, uid);
  if(!user) fail("Profil nicht gefunden.", 404);
  const hh = await household(env, user);
  if(hh) await leaveHousehold(env, user, hh);
  for(const c of await getCreds(env, uid)) await env.KV.delete(`credmap:${c.id}`);
  await Promise.all([`user:${uid}`, `creds:${uid}`, `sync:${uid}`, `push:${uid}`].map(k => env.KV.delete(k)));
  await env.KV.put(`epoch:${uid}`, String((await epochOf(env, uid)) + 1));
  await env.KV.put("auth:users", JSON.stringify((await getUsers(env)).filter(x => x !== uid)));
  return json({ ok: true });
}

// ---------- Passkey registrieren ----------
async function challengeResponse(env, kind, extra, options){
  const challenge = b64url.encode(randomBytes(32));
  const token = await sign(env, { kind, c: challenge, exp: Date.now() + 5 * 60 * 1000, ...extra });
  return json({ ...options, challenge }, 200, { "Set-Cookie": cookie(CHALLENGE_COOKIE, token, 300, "/api/auth") });
}
async function readChallenge(request, env, kind){
  const data = await unsign(env, cookies(request)[CHALLENGE_COOKIE]);
  if(!data || data.kind !== kind) fail("Die Anfrage ist abgelaufen. Bitte noch einmal versuchen.");
  return data;
}

// Drei Wege: erste Einrichtung (SETUP_CODE → Besitzer), Einladung (→ Mitglied),
// angemeldet (weiterer Passkey für das eigene Profil)
async function registerOptions(request, env, url){
  const body = await readJson(request);
  const s = await session(request, env);
  let mode, uid, name, creds = [];
  if(s){
    mode = "add"; uid = s.uid; name = s.user.name; creds = await getCreds(env, uid);
  }else if(body.invite){
    if(!(await validInvite(env, body.invite))) fail("Die Einladung ist ungültig oder abgelaufen. Bitte um einen neuen Link.", 403);
    mode = "invite"; uid = b64url.encode(randomBytes(16));
  }else{
    if(await env.KV.get("auth:owner")) fail("Es ist bereits ein Profil eingerichtet. Melde dich mit deinem Passkey an oder nutze einen Einladungslink.", 403);
    if(!env.SETUP_CODE) fail("SETUP_CODE ist in Cloudflare noch nicht hinterlegt.", 503);
    if(!safeEqual(String(body.setupCode || "").trim(), env.SETUP_CODE)) fail("Der Einrichtungscode stimmt nicht.", 403);
    mode = "setup"; uid = b64url.encode(randomBytes(16));
  }
  if(mode !== "add"){
    name = String(body.name || "").trim().slice(0, 40);
    if(!name) fail("Bitte einen Namen eingeben.");
  }
  return challengeResponse(env, "register", { mode, uid, name, invite: mode === "invite" ? body.invite : undefined }, {
    rp: { id: url.hostname, name: "Tobis Kochbuch" },
    user: { id: uid, name, displayName: name },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    timeout: 120000,
    attestation: "none",
    authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
    excludeCredentials: creds.map(c => ({ type: "public-key", id: c.id }))
  });
}

async function registerVerify(request, env, url){
  const body = await readJson(request);
  const chal = await readChallenge(request, env, "register");
  const s = await session(request, env);
  if(chal.mode === "add" && (!s || s.uid !== chal.uid)) fail("Bitte zuerst anmelden.", 401);
  if(chal.mode === "setup" && await env.KV.get("auth:owner")) fail("Es ist bereits ein Profil eingerichtet.", 403);
  if(chal.mode === "invite" && !(await validInvite(env, chal.invite))) fail("Die Einladung wurde schon benutzt oder ist abgelaufen.", 403);

  const cred = await verifyRegistration({ response: body.response || {}, challenge: chal.c, origins: [url.origin], rpId: url.hostname });
  if(await env.KV.get(`credmap:${cred.id}`)) fail("Dieser Passkey ist schon gespeichert.");
  const now = new Date().toISOString();

  if(chal.mode !== "add"){
    if(chal.mode === "invite") await env.KV.delete(`invite:${chal.invite}`);
    const role = chal.mode === "setup" ? "owner" : "member";
    await env.KV.put(`user:${chal.uid}`, JSON.stringify({ uid: chal.uid, name: chal.name, role, created: now }));
    await env.KV.put("auth:users", JSON.stringify([...(await getUsers(env)), chal.uid]));
    if(role === "owner") await env.KV.put("auth:owner", chal.uid);
  }
  const creds = await getCreds(env, chal.uid);
  creds.push({ ...cred, name: String(body.deviceName || "Gerät").slice(0, 40), created: now, lastUsed: now });
  await env.KV.put(`creds:${chal.uid}`, JSON.stringify(creds));
  await env.KV.put(`credmap:${cred.id}`, chal.uid);
  const user = await getUser(env, chal.uid);
  return newSession(env, user);
}

// ---------- Anmelden ----------
async function loginOptions(request, env, url){
  if(!(await env.KV.get("auth:owner"))) fail("Es ist noch kein Profil eingerichtet.", 404);
  return challengeResponse(env, "login", {}, {
    rpId: url.hostname,
    timeout: 120000,
    userVerification: "required",
    allowCredentials: []
  });
}

async function loginVerify(request, env, url){
  const body = await readJson(request);
  const chal = await readChallenge(request, env, "login");
  const uid = await env.KV.get(`credmap:${String(body.id || "")}`);
  const user = await getUser(env, uid);
  if(!user) fail("Dieser Passkey ist hier nicht (mehr) bekannt.", 403);
  const creds = await getCreds(env, uid);
  const cred = creds.find(c => c.id === body.id);
  if(!cred) fail("Dieser Passkey ist hier nicht bekannt.", 403);
  const { counter } = await verifyAuthentication({ response: body.response || {}, challenge: chal.c, origins: [url.origin], rpId: url.hostname, credential: cred });
  cred.counter = counter;
  cred.lastUsed = new Date().toISOString();
  await env.KV.put(`creds:${uid}`, JSON.stringify(creds));
  return newSession(env, user);
}

async function newSession(env, user){
  const token = await sign(env, { kind: "session", uid: user.uid, epoch: await epochOf(env, user.uid), exp: Date.now() + SESSION_DAYS * 86400000 });
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookie(SESSION_COOKIE, token, SESSION_DAYS * 86400));
  headers.append("Set-Cookie", cookie(CHALLENGE_COOKIE, "", 0, "/api/auth"));
  return new Response(JSON.stringify({ ok: true, uid: user.uid, name: user.name, role: user.role }), { headers });
}

async function logout(request, env){
  const body = await readJson(request);
  if(body.everywhere){
    const s = await requireSession(request, env);
    await env.KV.put(`epoch:${s.uid}`, String((await epochOf(env, s.uid)) + 1));
  }
  return json({ ok: true }, 200, { "Set-Cookie": cookie(SESSION_COOKIE, "", 0) });
}

// ---------- Sync ----------
// sync:<uid> = { "kochbuch.stats": { v: <Wert>, ver: <Zahl>, t: <ms> }, … }
// Das Gerät schickt zu jeder Änderung die Version mit, auf der sie beruht („base“). Passt sie nicht mehr,
// war ein anderes Gerät schneller → Konflikt, das Gerät führt zusammen und sendet erneut.
// Die Einkaufsliste liegt bei Mitgliedern eines Haushalts gemeinsam unter hhsync:<hid>.
const SHOP = "kochbuch.shopping";
// Im Haushalt gemeinsam (Dez. 2026: auch der Wochenplan). Einkaufsliste weiter unter hhsync:<hid>, alles Weitere unter hhsync:<hid>:<key>.
const SHARED = [SHOP, "kochbuch.plan", "kochbuch.wishes", "kochbuch.hhnotes"];   // hhnotes: Bewertungen/geteilte Notizen je Person (Dez. 2026, G67/G68)
const sharedKey = (hid, k)=> k === SHOP ? `hhsync:${hid}` : `hhsync:${hid}:${k}`;
const verOf = (e)=> e ? (Number(e.ver) || (e.t ? 1 : 0)) : 0;

async function household(env, user){
  if(!user || !user.household) return null;
  const hh = await env.KV.get(`hh:${user.household}`, "json");
  if(!hh || !hh.members.includes(user.uid)) return null;
  return hh;
}
async function householdInfo(env, hh){
  if(!hh) return null;
  const users = await Promise.all(hh.members.map(uid => getUser(env, uid)));
  return { id: hh.id, members: users.filter(Boolean).map(u => u.name) };
}
async function loadSync(env, s){
  const data = (await env.KV.get(`sync:${s.uid}`, "json")) || {};
  const hh = await household(env, s.user);
  if(hh){
    for(const k of SHARED){
      const shared = await env.KV.get(sharedKey(hh.id, k), "json");
      if(shared) data[k] = shared; else delete data[k];
    }
  }
  for(const k of Object.keys(data)) data[k] = { v: data[k].v, ver: verOf(data[k]), t: data[k].t };
  return { data, hh };
}

async function syncGet(request, env){
  const s = await requireSession(request, env);
  const { data, hh } = await loadSync(env, s);
  return json({ data, household: await householdInfo(env, hh) });
}

async function syncPut(request, env){
  const s = await requireSession(request, env);
  const body = await readJson(request, 2_000_000);
  const { data, hh } = await loadSync(env, s);
  const conflicts = [];
  let personalChanged = false;
  for(const [k, entry] of Object.entries(body.changes || {})){
    if(!SYNC_KEYS.includes(k) || !entry || typeof entry.base !== "number") continue;
    if(verOf(data[k]) !== entry.base){ conflicts.push(k); continue; }
    const prev = data[k];
    const next = { v: entry.v, ver: verOf(data[k]) + 1, t: Date.now() };
    data[k] = next;
    if(SHARED.includes(k) && hh){
      await env.KV.put(sharedKey(hh.id, k), JSON.stringify(next));
      if(k === SHOP) await notifyShoppingAdded(request, env, s, hh, prev && prev.v, next.v);
    }
    else personalChanged = true;
  }
  if(personalChanged){
    const own = (await env.KV.get(`sync:${s.uid}`, "json")) || {};
    for(const [k, e] of Object.entries(data)) if(!(SHARED.includes(k) && hh)) own[k] = e;
    await env.KV.put(`sync:${s.uid}`, JSON.stringify(own));
  }
  return json({ data, conflicts, household: await householdInfo(env, hh) });
}

// ---------- Rezept per Link importieren (nur Besitzer) ----------
// Viele Rezeptseiten (HelloFresh, Chefkoch, Blogs mit WordPress-Rezeptplugins …) beschreiben ihr Rezept
// maschinenlesbar als schema.org/Recipe in JSON-LD. Das lesen wir aus und geben es fürs Formular zurück.
function findRecipe(node){
  if(!node || typeof node !== "object") return null;
  if(Array.isArray(node)){ for(const n of node){ const r = findRecipe(n); if(r) return r; } return null; }
  const t = node["@type"];
  if(t === "Recipe" || (Array.isArray(t) && t.includes("Recipe"))) return node;
  return findRecipe(node["@graph"]) || findRecipe(node.mainEntity) || null;
}
function isoMinutes(d){
  const m = String(d || "").match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if(!m) return 0;
  return (Number(m[1]) || 0) * 1440 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0);
}
function fmtMinutes(min){
  if(!min) return "";
  if(min < 60) return `ca. ${min} Min`;
  const h = Math.floor(min / 60), r = min % 60;
  return `ca. ${h} Std${r ? ` ${r} Min` : ""}`;
}
function decodeEntities(s){
  return String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/\s+/g, " ").trim();
}
// Importierte Schritte aufräumen: Mengen für andere Portionen („1 EL [1,5 EL | 2 EL]“), Sternchen für
// Vorratszutaten („Öl*“), Grußformeln und Du-Anweisungen am Satzanfang („Erhitze …“, „Heize … vor“).
function tidyStep(t){
  return String(t || "")
    .replace(/\s*\[[^\]]*\|[^\]]*\]/g, "")
    .replace(/(\S)\*/g, "$1")
    .replace(/\s*Guten Appetit!?/gi, "")
    .replace(/(\d) – (\d)/g, "$1–$2")
    .replace(/(^|\.\s+)Heize (den Backofen|den Ofen) auf ([^.]*?) vor\./g, (m, a, b, c) => `${a}Backofen auf ${c} vorheizen.`)
    .replace(/(^|\.\s+)Erhitze ([^.]*?) im Wasserkocher\./g, (m, a, b) => `${a}${b.charAt(0).toUpperCase()}${b.slice(1)} im Wasserkocher erhitzen.`)
    .trim();
}
// ---------- Erinnerungen aus dem Wochenplan (Dez. 2026) ----------
// Alle 15 Min: je Profil mit Mitteilungs-Abo den (ggf. gemeinsamen) Wochenplan lesen und rechtzeitig erinnern:
//  – Gericht aus der Kühltruhe morgen → am Vorabend 20:00 „zum Auftauen in den Kühlschrank“
//  – Vorlauf (marinieren, Teig, über Nacht) → zur Startzeit des Vorlaufs (liegt die nachts, am Vorabend 21:00)
//  – 30 Min vor dem Anfangen → „In 30 Min anfangen – Essen um 19:00“
// Essenszeit und Ein/Aus kommen vom Gerät (`/api/reminders`, `remind:<uid>`), Zeiten in Europe/Berlin. Jede Erinnerung nur einmal
// (`remsent:<uid>:<schlüssel>`, 3 Tage). Rezeptzeiten liest der Worker aus /assets/recipes-min.json (statische Datei).
const TZ = "Europe/Berlin";
function berlinParts(ms){
  const o = {}; new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; });
  return o;
}
// Ortszeit (Berlin) „YYYY-MM-DD“ + Minuten seit Mitternacht → UTC-ms
function berlinMs(day, minutes){
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  const p = berlinParts(guess), shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return guess - (shown - guess);
}
const dayKey = (ms)=>{ const p = berlinParts(ms); return `${p.year}-${p.month}-${p.day}`; };
// wie timeParts() in assets/utils.js
function timeParts(str){
  const out = { active: 0, wait: 0, label: "" };
  String(str || "").split("+").forEach((part) => {
    const t = part.toLowerCase().replace(/\s+/g, " ").trim(); if(!t) return;
    const up = (re) => { const m = t.match(re); return m ? Number(String(m[2] || m[1]).replace(",", ".")) : 0; };
    let min = up(/(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*tag/) * 1440 + up(/(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*std/) * 60 + up(/(\d+)(?:\s*[–-]\s*(\d+))?\s*min/);
    if(/über nacht/.test(t)) min = Math.max(min, 20 * 60);
    const w = t.match(/marinieren|kühlen|ruhen|vorlauf|teigreife|gehen lassen|über nacht/);
    if(w){ out.wait += min; out.label = out.label || (w[0] === "über nacht" || w[0] === "vorlauf" ? "Vorlauf" : w[0] === "teigreife" ? "Teig ansetzen" : w[0]); }
    else out.active += min;
  });
  return out;
}
async function reminderSettings(request, env){
  const s = await requireSession(request, env);
  const b = await readJson(request, 1000);
  const cur = (await env.KV.get(`remind:${s.uid}`, "json")) || {};
  if(typeof b.on === "boolean") cur.off = !b.on;
  if(/^\d{2}:\d{2}$/.test(String(b.eat || ""))) cur.eat = b.eat;
  // Kochmodus über mehrere Tage (Dez. 2026): pausiertes Rezept → Erinnerung zur Startzeit von Teil 2 (planReminders)
  if(b.cook === null) delete cur.cook;
  else if(b.cook && typeof b.cook === "object"){
    const at = Number(b.cook.at), url = String(b.cook.url || "");
    if(at > Date.now() - 3600e3 && at < Date.now() + 4 * 86400e3 && /^\/rezepte\/[a-z0-9-]+\/$/.test(url))
      cur.cook = { at, url, title: clean(String(b.cook.title || "")).slice(0, 80), step: Math.max(0, Math.min(99, Number(b.cook.step) || 0)) };
  }
  await env.KV.put(`remind:${s.uid}`, JSON.stringify(cur));
  return json({ ok: true, on: !cur.off, eat: cur.eat || "19:00" });
}
// ---------- Wochenplan als Kalender-Abo (Dez. 2026) ----------
// Jedes Profil bekommt auf Wunsch eine geheime Adresse (`ical:<token>` → uid, `icaltok:<uid>` → token), die der iPhone-Kalender
// abonniert (webcal://…/api/plan.ics?k=…). Der Kalender holt sie selbst regelmäßig; ohne Anmeldung, darum nur über das Geheimnis.
// Termine: je geplantem Gericht vom Anfangen (Essenszeit − aktive Zeit) bis zur Essenszeit (remind:<uid>, sonst 19:00), 14 Tage zurück, 28 voraus.
async function icalToken(request, env, url){
  const s = await requireSession(request, env);
  const b = await readJson(request, 1000).catch(() => ({}));
  let token = await env.KV.get(`icaltok:${s.uid}`);
  if(token && b && b.renew){ await env.KV.delete(`ical:${token}`); token = null; }
  if(b && b.off){ if(token){ await env.KV.delete(`ical:${token}`); await env.KV.delete(`icaltok:${s.uid}`); } return json({ ok: true, url: "" }); }
  if(!token){
    token = b64url.encode(randomBytes(24));
    await env.KV.put(`ical:${token}`, s.uid);
    await env.KV.put(`icaltok:${s.uid}`, token);
  }
  return json({ ok: true, url: `webcal://${url.host}/api/plan.ics?k=${token}`, https: `${url.origin}/api/plan.ics?k=${token}` });
}
const icsEsc = (t) => String(t || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsTime = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function icsFold(line){ const out = []; let l = line; while(l.length > 74){ out.push(l.slice(0, 74)); l = " " + l.slice(74); } out.push(l); return out.join("\r\n"); }
async function icalFeed(request, env, url){
  const token = url.searchParams.get("k") || "";
  if(!/^[A-Za-z0-9_-]{20,64}$/.test(token)) fail("Unbekannter Kalender.", 404);
  const uid = await env.KV.get(`ical:${token}`);
  const user = uid ? await getUser(env, uid) : null;
  if(!user) fail("Unbekannter Kalender.", 404);
  const hh = await household(env, user);
  const planEntry = hh ? await env.KV.get(sharedKey(hh.id, "kochbuch.plan"), "json") : ((await env.KV.get(`sync:${uid}`, "json")) || {})["kochbuch.plan"];
  const plan = (planEntry && planEntry.v) || {};
  const recipes = env.ASSETS ? await env.ASSETS.fetch(new Request("https://assets.local/assets/recipes-min.json")).then(r => r.ok ? r.json() : {}).catch(() => ({})) : {};
  const set = (await env.KV.get(`remind:${uid}`, "json")) || {};
  const [eh, em] = String(set.eat || "19:00").split(":").map(Number), eatMin = eh * 60 + em;
  const now = Date.now(), from = dayKey(now - 14 * 86400000), to = dayKey(now + 28 * 86400000), stamp = icsTime(now);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tobis Kochbuch//Wochenplan//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Wochenplan", "X-WR-TIMEZONE:Europe/Berlin", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for(const day of Object.keys(plan).sort()){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < from || day > to) continue;
    (plan[day] || []).forEach((e, i) => {
      const r = e && recipes[e.id]; if(!r) return;
      const eat = berlinMs(day, eatMin), active = e.leftover || e.freezer ? 15 : Math.min(240, timeParts(r.z).active || 45);
      const note = e.freezer ? "aus der Kühltruhe" : e.leftover ? "Reste" : (r.z || "");
      lines.push("BEGIN:VEVENT", `UID:${day}-${i}-${String(e.id).replace(/[^a-z0-9]/gi, "")}@kochbuch`, `DTSTAMP:${stamp}`,
        `DTSTART:${icsTime(eat - active * 60000)}`, `DTEND:${icsTime(eat)}`, icsFold(`SUMMARY:${icsEsc(r.t)}`),
        icsFold(`DESCRIPTION:${icsEsc([note, `Essen um ${set.eat || "19:00"}`].filter(Boolean).join(" · "))}`), icsFold(`URL:${url.origin}${e.id}`), "TRANSP:TRANSPARENT", "END:VEVENT");
    });
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n") + "\r\n", { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" } });
}
// ---------- Wochenplan fürs Home-Bildschirm-Widget (Dez. 2026) ----------
// Ohne Anmeldung lesbar, darum nur nach Freigabe durch den Besitzer (Konto → „Wochenplan im Widget“, Standard aus).
// Gibt nur heute + 6 Tage mit Rezept, Titel und „Reste“/„Kühltruhe“ aus: keine Namen, Portionen, Essenszeit oder Notizen.
// KV `planpublic` = uid des Besitzers; fehlt der Schlüssel, ist nichts freigegeben. Antwort dann 200 mit on:false (das Widget verträgt kein 4xx).
const PLAN_PUBLIC = "planpublic";
async function planPublicSet(request, env){
  const s = await requireOwner(request, env);
  const b = await readJson(request, 1000);
  if(typeof b.on !== "boolean") fail("Ungültige Einstellung.");
  if(b.on) await env.KV.put(PLAN_PUBLIC, s.uid);
  else await env.KV.delete(PLAN_PUBLIC);
  return json({ ok: true, on: b.on });
}
async function planPublicGet(env, now = Date.now()){
  const uid = await env.KV.get(PLAN_PUBLIC);
  const user = uid ? await getUser(env, uid) : null;
  if(!user) return json({ on: false, days: {} });
  const hh = await household(env, user);
  const planEntry = hh ? await env.KV.get(sharedKey(hh.id, "kochbuch.plan"), "json") : ((await env.KV.get(`sync:${uid}`, "json")) || {})["kochbuch.plan"];
  const plan = (planEntry && planEntry.v) || {};
  const recipes = env.ASSETS ? await env.ASSETS.fetch(new Request("https://assets.local/assets/recipes-min.json")).then(r => r.ok ? r.json() : {}).catch(() => ({})) : {};
  const [y, m, d] = dayKey(now).split("-").map(Number), days = {};
  for(let i = 0; i < 7; i++){
    const day = new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
    const dishes = (Array.isArray(plan[day]) ? plan[day] : []).filter(e => e && Object.hasOwn(recipes, e.id))
      .map(e => ({ id: e.id, t: recipes[e.id].t, ...(e.leftover ? { leftover: true } : {}), ...(e.freezer ? { freezer: true } : {}) }));
    if(dishes.length) days[day] = dishes;
  }
  return json({ on: true, days });
}
async function planReminders(env, now = Date.now()){
  if(!env.ASSETS) return 0;
  const recipes = await env.ASSETS.fetch(new Request("https://assets.local/assets/recipes-min.json")).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const today = dayKey(now), tomorrow = dayKey(now + 86400000);
  let sent = 0;
  for(const uid of await getUsers(env)){
    const set = (await env.KV.get(`remind:${uid}`, "json")) || {};
    if(!((await env.KV.get(`push:${uid}`, "json")) || []).length) continue;
    // Kochmodus pausiert (über Nacht ruhen …): Teil 2 fällig – gilt auch, wenn die Wochenplan-Erinnerungen aus sind
    if(set.cook && set.cook.at <= now && set.cook.at > now - 20 * 60000){
      const k = `remsent:${uid}:cook:${set.cook.at}`;
      if(!(await env.KV.get(k))){
        await env.KV.put(k, "1", { expirationTtl: 3 * 86400 });
        sent += await notifyUser(env, uid, { title: `Weiterkochen: ${set.cook.title || "Rezept"}`, body: `Die Pause ist vorbei – weiter mit Schritt ${set.cook.step + 1}.`,
          url: `${set.cook.url}?kochen=1`, tag: `cook-${set.cook.at}` }, env.SITE_ORIGIN || "https://kochbuch.tobis.workers.dev").catch(() => 0);
      }
    }
    if(set.off) continue;
    const user = await getUser(env, uid); if(!user) continue;
    const hh = await household(env, user);
    const planEntry = hh ? await env.KV.get(sharedKey(hh.id, "kochbuch.plan"), "json") : ((await env.KV.get(`sync:${uid}`, "json")) || {})["kochbuch.plan"];
    const plan = (planEntry && planEntry.v) || {};
    const [eh, em] = String(set.eat || "19:00").split(":").map(Number), eatMin = eh * 60 + em;
    const due = [];   // { key, at, title, body, url }
    for(const day of [today, tomorrow]){
      for(const e of (plan[day] || [])){
        const r = e && recipes[e.id]; if(!r) continue;
        const eat = berlinMs(day, eatMin), url = e.id;
        if(e.freezer){
          due.push({ key: `${day}:${e.id}:thaw`, at: berlinMs(dayKey(eat - 86400000), 20 * 60), title: `Morgen: ${r.t}`,
            body: "Aus der Kühltruhe – jetzt zum Auftauen in den Kühlschrank legen.", url });
          continue;
        }
        if(e.leftover) continue;
        const tp = timeParts(r.z); if(!tp.active && !tp.wait) continue;
        const kuehlen = tp.label === "kühlen";
        const start = eat - (tp.active + (kuehlen ? tp.wait : 0)) * 60000;
        due.push({ key: `${day}:${e.id}:start`, at: start - 30 * 60000, title: `In 30 Min anfangen: ${r.t}`,
          body: `Essen um ${set.eat || "19:00"}${day === today ? "" : " (morgen)"}`, url: `${url}?kochen=1` });
        if(tp.wait && !kuehlen){
          let at = start - tp.wait * 60000;
          const h = +berlinParts(at).hour;
          if(h >= 22 || h < 7) at = berlinMs(dayKey(h >= 22 ? at : at - 86400000), 21 * 60);   // nachts → Vorabend 21:00
          due.push({ key: `${day}:${e.id}:wait`, at, title: `${tp.label === "marinieren" ? "Jetzt marinieren" : tp.label === "Teig ansetzen" ? "Jetzt den Teig ansetzen" : "Vorlauf beginnen"}: ${r.t}`,
            body: day === today ? `Für heute, Essen um ${set.eat || "19:00"}` : `Für morgen, Essen um ${set.eat || "19:00"}`, url });
        }
      }
    }
    for(const d of due){
      if(d.at > now || d.at < now - 20 * 60000) continue;           // nur, was in den letzten 20 Min fällig wurde
      const k = `remsent:${uid}:${d.key}`;
      if(await env.KV.get(k)) continue;
      await env.KV.put(k, "1", { expirationTtl: 3 * 86400 });
      sent += await notifyUser(env, uid, { title: d.title, body: d.body, url: d.url, tag: `plan-${d.key}` }, env.SITE_ORIGIN || "https://kochbuch.tobis.workers.dev").catch(() => 0);
    }
  }
  return sent;
}

// ---------- Rezept aus einem Foto (Dez. 2026) ----------
// Foto einer Kochbuchseite oder eines Zettels → Formular. Liest es mit der Claude API (Secret ANTHROPIC_API_KEY, per
// `npx wrangler secret put ANTHROPIC_API_KEY`); ohne Secret antwortet die Adresse mit 412 (Fehler des Lesedienstes: 424 – Status ≥ 500
// würde der Fehler-Handler durch „Speichern hat nicht geklappt“ ersetzen) und der Knopf bleibt verborgen
// (`photoImport` in /api/me). Höchstens 20 Fotos pro Profil und Tag (Kosten). Antwort im selben Format wie /api/import.
const PHOTO_CATS = ["Schnell", "Meal Prep", "Wochenendprojekt", "Pasta", "Curry", "Bowls & Salate", "Burger & Sandwiches", "Pizza & Brot",
  "Knusprig & Frittiert", "Suppen & Eintöpfe", "Schmorgerichte", "Hähnchen", "Rind", "Hackfleisch", "Schwein", "Ente", "Fisch", "Vegetarisch",
  "Amerikanisch", "Italienisch", "Indisch", "Asiatisch", "Mexikanisch", "Süßes & Backen", "Saucen & Basics"];   // wie _data/categories.yml
const PHOTO_PROMPT = `Du liest ein Foto (Kochbuchseite, Zeitschrift, Bildschirmfoto oder handgeschriebener Zettel) und überträgst das Rezept für ein deutsches Kochbuch.
Regeln:
- title: der echte, gängige Name des Gerichts, kurz (höchstens etwa 40 Zeichen), nicht eindeutschen, nichts erfinden.
- subtitle: kurze deutsche Beschreibung bzw. Beilagen, z. B. „mit Romanesco und Kartoffelpüree“; „Soße“ statt „Sauce“ (außer Eigennamen wie Worcestersauce).
- time: „ca. 55 Min“, „ca. 1 Std 30 Min“ oder Spanne „25–35 Min“ (Halbgeviertstrich); Wartezeit dahinter: „ca. 45 Min + über Nacht marinieren“. Unbekannt: schätzen.
- servings: Zahl der Portionen laut Rezept, sonst 2.
- ingredients: eine Zutat pro Eintrag, Menge und Einheit vorn („500 g Hackfleisch“, „2 EL Olivenöl“, „1 Zwiebel, fein gewürfelt“, „Salz“). Zwischenüberschriften als „## Teig“. Nur die Mengen für die angegebenen Portionen.
- steps: ein Schritt pro Eintrag, im Infinitiv („Backofen auf 200 °C vorheizen.“, nicht „Heize …“), keine Nummern, Zeiten wie „10 Min“. Tipps nicht als Schritt.
- tips: Tipps/Hinweise aus der Vorlage (oder leer).
- category: die beste Hauptkategorie aus der Liste (Art des Gerichts, sonst Hauptzutat); categories: bis zu drei weitere passende aus derselben Liste.
- Schreib Unleserliches nicht dazu, sondern lass es weg. Ist auf dem Foto kein Rezept, setze isRecipe auf false und lass die Felder leer.`;
// „Frag den Koch“ (Dez. 2026, 100er-Liste C21): eine kurze Frage zum aktuellen Schritt im Kochmodus → 1–3 Sätze von Claude.
// Nur angemeldet, höchstens 40 Fragen pro Profil und Tag (Kosten). Rezept und Schritt schickt das Gerät mit (es ist das eigene Rezept).
const ASK_PROMPT = `Du bist ein erfahrener, ruhiger Koch und hilfst jemandem, der gerade nach einem Rezept kocht und das Handy mit
mehligen Fingern hält. Antworte auf Deutsch in höchstens drei kurzen Sätzen, ohne Aufzählungen, ohne Markdown und ohne Einleitung.
Beziehe dich auf das Rezept und den aktuellen Schritt. Nenne konkrete Zeiten, Temperaturen, Mengen und woran man etwas erkennt.
Wenn etwas unsicher oder gefährlich ist (rohes Geflügel, Allergien, heißes Fett), sag das klar. Schreibe „Soße“ statt „Sauce“.
Wenn die Frage nichts mit Kochen zu tun hat, sag freundlich, dass du nur beim Kochen hilfst.`;
async function cookAsk(request, env){
  const s = await requireSession(request, env);
  if(!env.ANTHROPIC_API_KEY) fail("„Frag den Koch“ ist noch nicht eingerichtet.", 412);
  const b = await readJson(request, 40_000);
  const q = String(b.question || "").trim().slice(0, 400);
  if(q.length < 3) fail("Bitte eine Frage eingeben.");
  const r = b.recipe || {}, list = (x, n, m)=> (Array.isArray(x) ? x : []).slice(0, n).map((v)=> String(v || "").slice(0, m));
  const title = String(r.title || "").slice(0, 120), ings = list(r.ingredients, 60, 160), steps = list(r.steps, 40, 900);
  const idx = Math.max(-1, Math.min(steps.length - 1, Number(b.step) || 0));
  const dayKey = `ask:${s.uid}:${new Date().toISOString().slice(0, 10)}`;
  const used = Number(await env.KV.get(dayKey)) || 0;
  if(used >= 40) fail("Für heute sind genug Fragen gestellt (40). Morgen geht es weiter.", 429);
  await env.KV.put(dayKey, String(used + 1), { expirationTtl: 2 * 86400 });
  const ctx = `Rezept: ${title}\nZutaten:\n${ings.map((x)=> "- " + x).join("\n")}\nSchritte:\n${steps.map((x, i)=> `${i + 1}. ${x}`).join("\n")}\n` +
    (idx >= 0 ? `Gerade dran: Schritt ${idx + 1}.` : "Gerade dran: Vorbereiten.");
  let res;
  try{
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01" },
      body: JSON.stringify({
        model: "claude-opus-5-5", max_tokens: 4000,
        fallbacks: "default",                                   // bei einer Ablehnung durch Schutzfilter übernimmt ein anderes Modell
        output_config: { effort: "low" },
        system: ASK_PROMPT,
        messages: [{ role: "user", content: `${ctx}\n\nFrage: ${q}` }]
      })
    });
  }catch{ fail("Keine Verbindung zum Koch. Bitte gleich noch einmal versuchen.", 424); }
  const out = await res.json().catch(() => null);
  if(!res.ok || !out){ console.log("ask", res.status, JSON.stringify(out || {}).slice(0, 300)); fail(res.status === 429 || res.status === 529 ? "Der Koch ist gerade sehr beschäftigt. Bitte gleich noch einmal versuchen." : "Darauf gibt es gerade keine Antwort.", 424); }
  if(out.stop_reason === "refusal") fail("Darauf kann ich hier nicht antworten.", 422);
  const text = (out.content || []).filter((x)=> x.type === "text").map((x)=> x.text).join("").trim()
    .replace(/[*_#`]/g, "").replace(/(\p{L}*?)([Ss])auce\b/gu, (m, pre, S)=> /worcester|worcestershire|hollandaise|sriracha|hoisin|tabasco/i.test(m) ? m : `${pre}${S === "S" && !pre ? "S" : "s"}oße`).slice(0, 900);
  if(!text) fail("Darauf gibt es gerade keine Antwort.", 424);
  return json({ answer: text, left: Math.max(0, 39 - used) });
}

// ---------- Gemeinsamer Claude-Aufruf für die KI-Helfer (Dez. 2026, 100er-Liste E50, F57, K97–100) ----------
// Gleiche Einstellungen wie Foto-Import/„Frag den Koch“. Ein Tageskontingent für alle Helfer zusammen (`ai:<uid>:<datum>`, 40).
// Antwort mit json_schema → geparstes Objekt. Fehler des Dienstes als 424 (nicht ≥ 500, sonst überschreibt der Fehler-Handler den Text).
async function aiBudget(env, s, max = 40){
  const dayKey = `ai:${s.uid}:${new Date().toISOString().slice(0, 10)}`;
  const used = Number(await env.KV.get(dayKey)) || 0;
  if(used >= max) fail(`Für heute ist genug gefragt (${max}). Morgen geht es weiter.`, 429);
  await env.KV.put(dayKey, String(used + 1), { expirationTtl: 2 * 86400 });
  return max - used - 1;
}
async function claudeJson(env, { system, content, schema, maxTokens = 8000, what = "Der Koch" }){
  if(!env.ANTHROPIC_API_KEY) fail(`${what} ist noch nicht eingerichtet.`, 412);
  let res;
  try{
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01" },
      body: JSON.stringify({
        model: "claude-opus-5-5", max_tokens: maxTokens,
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema } },
        system,
        messages: [{ role: "user", content }]
      })
    });
  }catch{ fail(`Keine Verbindung zu ${what === "Der Koch" ? "dem Koch" : what}. Bitte gleich noch einmal versuchen.`, 424); }
  const out = await res.json().catch(() => null);
  if(!res.ok || !out){ console.log("claude", what, res.status, JSON.stringify(out || {}).slice(0, 300)); fail(res.status === 429 || res.status === 529 ? "Gerade sehr viel los. Bitte gleich noch einmal versuchen." : "Darauf gibt es gerade keine Antwort.", 424); }
  if(out.stop_reason === "refusal") fail("Darauf kann ich hier nicht antworten.", 422);
  if(out.stop_reason === "max_tokens") fail("Die Antwort wurde zu lang. Bitte etwas kürzer fragen.", 424);
  const text = (out.content || []).filter((x)=> x.type === "text").map((x)=> x.text).join("");
  try{ return JSON.parse(text); }catch{ fail("Darauf gibt es gerade keine Antwort.", 424); }
}
const sosse = (t)=> String(t || "").replace(/[*_#`]/g, "").replace(/(\p{L}*?)([Ss])auce\b/gu, (m, pre, S)=> /worcester|worcestershire|hollandaise|sriracha|hoisin|tabasco/i.test(m) ? m : `${pre}${S === "S" && !pre ? "S" : "s"}oße`);

// „Was koche ich mit …“ (E50): vorhandene Zutaten → bis zu drei passende Rezepte aus dem Kochbuch (mit Begründung und was fehlt)
// und eine schnelle Idee außerhalb des Kochbuchs. Rezeptliste schickt das Gerät mit (Titel + Zutatennamen), ids werden geprüft.
const IDEAS_PROMPT = `Du bist ein erfahrener Hobbykoch und hilfst, aus dem, was gerade zu Hause ist, ein Abendessen zu machen.
Wähle aus der Rezeptliste bis zu drei Rezepte, die am besten passen (möglichst wenig fehlt, Hauptzutaten vorhanden); Salz, Pfeffer, Öl,
Wasser und gängige Gewürze gelten als vorhanden. Begründe jede Wahl in einem kurzen deutschen Satz und nenne, was fehlt (höchstens fünf
Zutaten, leer wenn nichts). Schlage zusätzlich ein einfaches eigenes Gericht vor, das nur mit den genannten Zutaten (plus Grundzutaten)
geht: Name, Zutatenliste mit Mengen für zwei Portionen und höchstens sechs kurze Schritte im Infinitiv. Schreibe „Soße“ statt „Sauce“.`;
async function cookIdeas(request, env){
  const s = await requireSession(request, env);
  const b = await readJson(request, 120_000);
  const have = (Array.isArray(b.have) ? b.have : []).map((x)=> String(x || "").trim().slice(0, 60)).filter(Boolean).slice(0, 25);
  if(!have.length) fail("Bitte mindestens eine Zutat nennen.");
  const recipes = (Array.isArray(b.recipes) ? b.recipes : []).slice(0, 200).map((r)=> ({ id: String(r && r.id || "").slice(0, 160), t: String(r && r.t || "").slice(0, 80), i: (Array.isArray(r && r.i) ? r.i : []).slice(0, 30).map((x)=> String(x || "").slice(0, 60)) })).filter((r)=> /^\/rezepte\/[a-z0-9-]+\/$/.test(r.id) && r.t);
  const left = await aiBudget(env, s);
  const str = { type: "string" }, strs = { type: "array", items: str };
  const schema = { type: "object", additionalProperties: false, required: ["picks", "idea"],
    properties: { picks: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "why", "missing"], properties: { id: str, why: str, missing: strs } } },
      idea: { type: "object", additionalProperties: false, required: ["title", "ingredients", "steps"], properties: { title: str, ingredients: strs, steps: strs } } } };
  const list = recipes.map((r)=> `${r.id} | ${r.t} | ${r.i.join(", ")}`).join("\n");
  const out = await claudeJson(env, { system: IDEAS_PROMPT, schema, what: "Der Koch",
    content: `Zu Hause: ${have.join(", ")}\n\nRezeptliste (id | Name | Zutaten):\n${list}` });
  const ids = new Set(recipes.map((r)=> r.id));
  const picks = (Array.isArray(out.picks) ? out.picks : []).filter((p)=> p && ids.has(p.id)).slice(0, 3)
    .map((p)=> ({ id: p.id, why: sosse(p.why).slice(0, 240), missing: (Array.isArray(p.missing) ? p.missing : []).slice(0, 5).map((x)=> sosse(x).slice(0, 60)) }));
  const i = out.idea || {};
  const idea = i.title ? { title: sosse(i.title).slice(0, 80), ingredients: (i.ingredients || []).slice(0, 14).map((x)=> sosse(x).slice(0, 80)), steps: (i.steps || []).slice(0, 6).map((x)=> sosse(x).slice(0, 300)) } : null;
  return json({ picks, idea, left });
}

// ---------- Claude in der App (Dez. 2026, 100er-Liste K97–100) – alle über claudeJson()/aiBudget(), Ergebnisse gegen die Eingaben geprüft ----------
const clip = (v, n)=> sosse(String(v || "")).replace(/\s+/g, " ").trim().slice(0, n);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/, RID_RE = /^\/rezepte\/[a-z0-9-]+\/$/;

// K97 Wochenplan per Satz: „Nächste Woche wenig Zeit, einmal Fisch, Samstag Gäste“ → Gerichte aus dem Kochbuch für die freien Tage
const WEEK_PROMPT = `Du planst für einen Haushalt das Abendessen der kommenden Tage aus seinem eigenen Kochbuch und hältst dich an den Wunsch.
Regeln: nur Rezepte aus der Liste (id) und nur die genannten Tage; jedes Rezept höchstens einmal kochen; nichts aus der Liste „kürzlich
gekocht“; nicht zweimal hintereinander dieselbe Hauptkategorie, wenn es sich vermeiden lässt. „Wenig Zeit“ heißt Zeitangabe bis etwa 35 Min
ohne Wartezeit (über Nacht, marinieren). Gäste: ein Gericht, das sich für mehrere eignet, und die Personenzahl in guests (sonst 0).
Soll ein Tag frei bleiben (auswärts essen, nicht zu Hause), plane dort nichts. Reste: ein Tag darf die Reste des Vortags sein
(leftover true, gleiche id wie am Vortag), wenn das zum Wunsch passt. Begründe jede Wahl in höchstens acht Wörtern. In note ein kurzer Satz
zur ganzen Woche. Schreibe „Soße“ statt „Sauce“.`;
async function aiWeek(request, env){
  const s = await requireSession(request, env);
  const b = await readJson(request, 120_000);
  const text = clip(b.text, 400); if(!text) fail("Bitte in einem Satz sagen, wie die Woche aussehen soll.");
  const days = (Array.isArray(b.days) ? b.days : []).filter((d)=> d && DAY_RE.test(d.d)).slice(0, 14).map((d)=> ({ d: d.d, w: clip(d.w, 12) }));
  if(!days.length) fail("Es ist kein Tag frei.");
  const recipes = (Array.isArray(b.recipes) ? b.recipes : []).slice(0, 200).map((r)=> ({ id: String(r && r.id || ""), t: clip(r && r.t, 80), c: clip(r && r.c, 40), z: clip(r && r.z, 40) })).filter((r)=> RID_RE.test(r.id) && r.t);
  const recent = new Set((Array.isArray(b.recent) ? b.recent : []).map(String).filter((x)=> RID_RE.test(x)).slice(0, 60));
  const avoid = (Array.isArray(b.avoid) ? b.avoid : []).map((x)=> clip(x, 30)).filter(Boolean).slice(0, 20);
  const left = await aiBudget(env, s);
  const schema = { type: "object", additionalProperties: false, required: ["plan", "note"], properties: {
    plan: { type: "array", items: { type: "object", additionalProperties: false, required: ["day", "id", "why", "leftover", "guests"],
      properties: { day: { type: "string" }, id: { type: "string" }, why: { type: "string" }, leftover: { type: "boolean" }, guests: { type: "integer" } } } },
    note: { type: "string" } } };
  const out = await claudeJson(env, { system: WEEK_PROMPT, schema, what: "Der Koch",
    content: `Wunsch: ${text}\n\nFreie Tage: ${days.map((d)=> `${d.d} (${d.w})`).join(", ")}${avoid.length ? `\nNicht gemocht: ${avoid.join(", ")}` : ""}`
      + `\nKürzlich gekocht: ${[...recent].join(", ") || "–"}\n\nRezeptliste (id | Name | Hauptkategorie | Zeit):\n${recipes.map((r)=> `${r.id} | ${r.t} | ${r.c} | ${r.z}`).join("\n")}` });
  const ids = new Set(recipes.map((r)=> r.id)), okDays = new Set(days.map((d)=> d.d)), seenDay = new Set(), used = new Set();
  const plan = [];
  (Array.isArray(out.plan) ? out.plan : []).slice().sort((a, b)=> String(a && a.day).localeCompare(String(b && b.day))).forEach((e)=>{
    if(!e || !okDays.has(e.day) || seenDay.has(e.day) || !ids.has(e.id)) return;
    const prev = plan[plan.length - 1], leftover = !!e.leftover && !!prev && prev.id === e.id;
    if(!leftover && used.has(e.id)) return;
    seenDay.add(e.day); used.add(e.id);
    plan.push({ day: e.day, id: e.id, why: clip(e.why, 80), leftover, guests: Math.max(0, Math.min(20, Number(e.guests) || 0)) });
  });
  return json({ plan, note: clip(out.note, 200), left });
}

// K98 Rezept anpassen per Satz: „ohne Ofen“, „für 6 Personen in der Heißluftfritteuse“ → Notizen zu Zutaten/Schritten (= eigene Änderungen)
const ADAPT_PROMPT = `Du passt ein Rezept an einen Wunsch an (z. B. „ohne Ofen“, „in der Heißluftfritteuse“, „ohne Sahne“, „für 6 Personen“).
Gib nur die nötigen Änderungen zurück, als kurze Notizen zu einzelnen Zutaten (kind "i", Index aus der Liste) und Schritten (kind "s"),
je höchstens 150 Zeichen, z. B. „statt 200 g Sahne 200 g Kochcreme“ oder „in der Heißluftfritteuse bei 180 °C 12–14 Min garen statt im Ofen“.
Ändere nichts, was nicht nötig ist, und nenne neue Zutaten nur als Ersatz. Geht es um eine andere Personenzahl, setze servings auf diese
Zahl (sonst 0) und rechne Mengen in den Notizen nur um, wo das Umrechnen nicht einfach linear ist (Backzeit, Form, Eier). Ist der Wunsch
nicht sinnvoll umsetzbar, erkläre es in summary und gib keine Änderungen zurück. summary = ein kurzer Satz, was sich ändert.
Schritte im Infinitiv, „Soße“ statt „Sauce“, deutsche Einheiten.`;
async function aiAdapt(request, env){
  const s = await requireSession(request, env);
  const b = await readJson(request, 120_000);
  const wish = clip(b.wish, 300); if(!wish) fail("Bitte sagen, wie das Rezept anders werden soll.");
  const ings = (Array.isArray(b.ingredients) ? b.ingredients : []).slice(0, 80).map((x)=> ({ i: Number(x && x.i), text: clip(x && x.text, 120) })).filter((x)=> Number.isInteger(x.i) && x.i >= 0 && x.text);
  const steps = (Array.isArray(b.steps) ? b.steps : []).slice(0, 40).map((x)=> ({ s: Number(x && x.s), text: clip(x && x.text, 700) })).filter((x)=> Number.isInteger(x.s) && x.s >= 0 && x.text);
  if(!ings.length || !steps.length) fail("Das Rezept fehlt.");
  const left = await aiBudget(env, s);
  const schema = { type: "object", additionalProperties: false, required: ["summary", "servings", "changes"], properties: {
    summary: { type: "string" }, servings: { type: "integer" },
    changes: { type: "array", items: { type: "object", additionalProperties: false, required: ["kind", "idx", "text"],
      properties: { kind: { type: "string", enum: ["i", "s"] }, idx: { type: "integer" }, text: { type: "string" } } } } } };
  const out = await claudeJson(env, { system: ADAPT_PROMPT, schema, what: "Der Koch",
    content: `Wunsch: ${wish}\n\nRezept: ${clip(b.title, 80)} (${Math.max(1, Number(b.servings) || 1)} Portionen)\nZutaten:\n${ings.map((x)=> `i${x.i}: ${x.text}`).join("\n")}\n\nSchritte:\n${steps.map((x)=> `s${x.s}: ${x.text}`).join("\n")}` });
  const iOk = new Set(ings.map((x)=> x.i)), sOk = new Set(steps.map((x)=> x.s)), seen = new Set();
  const changes = (Array.isArray(out.changes) ? out.changes : []).filter((c)=> c && (c.kind === "i" ? iOk.has(c.idx) : c.kind === "s" && sOk.has(c.idx)))
    .filter((c)=>{ const k = c.kind + c.idx; if(seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 20).map((c)=> ({ kind: c.kind, idx: c.idx, text: clip(c.text, 160) })).filter((c)=> c.text);
  return json({ summary: clip(out.summary, 240), servings: Math.max(0, Math.min(40, Number(out.servings) || 0)), changes, left });
}

// K99 Einkaufsliste aus einem Kühlschrank-Foto: was von dem, was die geplanten Gerichte brauchen, ist zu sehen? Der Rest fehlt.
const FRIDGE_PROMPT = `Du siehst ein Foto vom Inneren eines Kühlschranks oder Vorratsschranks. Liste in seen auf, welche Lebensmittel du erkennst
(kurze deutsche Namen, höchstens 40). Gib in present genau die Einträge aus der Liste „gebraucht“ zurück (Wortlaut unverändert), die auf
dem Foto zu sehen sind oder sehr wahrscheinlich gemeint sind (z. B. „Sahne“ bei einem Becher Schlagsahne). Im Zweifel nicht aufnehmen.`;
async function aiFridge(request, env){
  const s = await requireSession(request, env);
  const b = await readJson(request, 8_000_000);
  const type = /^image\/(jpeg|png|webp)$/.test(String(b.type || "")) ? b.type : "image/jpeg";
  const data = String(b.image || "").replace(/^data:[^,]*,/, "");
  if(!data || data.length > 7_000_000 || !/^[A-Za-z0-9+/=]+$/.test(data)) fail("Das Foto ist zu groß oder beschädigt.");
  const needed = [...new Set((Array.isArray(b.needed) ? b.needed : []).map((x)=> clip(x, 60)).filter(Boolean))].slice(0, 120);
  if(!needed.length) fail("Für die geplanten Gerichte steht noch nichts fest.");
  const left = await aiBudget(env, s);
  const schema = { type: "object", additionalProperties: false, required: ["seen", "present"], properties: { seen: { type: "array", items: { type: "string" } }, present: { type: "array", items: { type: "string" } } } };
  const out = await claudeJson(env, { system: FRIDGE_PROMPT, schema, what: "Der Koch", maxTokens: 4000,
    content: [{ type: "image", source: { type: "base64", media_type: type, data } }, { type: "text", text: `Gebraucht:\n${needed.join("\n")}` }] });
  const need = new Set(needed);
  const present = [...new Set((Array.isArray(out.present) ? out.present : []).map(String).filter((x)=> need.has(x)))];
  return json({ seen: (Array.isArray(out.seen) ? out.seen : []).slice(0, 40).map((x)=> clip(x, 40)).filter(Boolean), present, missing: needed.filter((x)=> !present.includes(x)), left });
}

// K100 „Dein Kochjahr“ als kurzer persönlicher Absatz – nur aus den mitgeschickten Zahlen, nichts dazuerfinden
const YEAR_PROMPT = `Schreibe einen kurzen, warmen, persönlichen Absatz (drei bis vier Sätze, du-Form, Deutsch) über das Kochjahr einer Person.
Benutze nur die mitgeschickten Angaben; erfinde keine Zahlen, Gerichte, Personen oder Anlässe. Kein Emoji, keine Ausrufezeichen-Ketten,
keine Floskeln wie „Was für ein Jahr“. Nenne höchstens drei Zahlen. Schreibe „Soße“ statt „Sauce“.`;
async function aiYear(request, env){
  const s = await requireSession(request, env);
  const b = await readJson(request, 20_000);
  const f = b.facts && typeof b.facts === "object" ? b.facts : {};
  const lines = Object.entries(f).slice(0, 20).map(([k, v])=> `${clip(k, 40)}: ${clip(Array.isArray(v) ? v.join(", ") : v, 300)}`).filter((l)=> !/: $/.test(l));
  if(!lines.length) fail("Für dieses Jahr gibt es noch nichts zu erzählen.");
  const left = await aiBudget(env, s);
  const schema = { type: "object", additionalProperties: false, required: ["text"], properties: { text: { type: "string" } } };
  const out = await claudeJson(env, { system: YEAR_PROMPT, schema, what: "Der Koch", maxTokens: 2000,
    content: `Jahr: ${Number(b.year) || new Date().getFullYear()}\n${lines.join("\n")}` });
  const text = clip(out.text, 900); if(!text) fail("Darauf gibt es gerade keine Antwort.", 424);
  return json({ text, left });
}

async function recipePhotoImport(request, env){
  const s = await requireSession(request, env);
  if(!env.ANTHROPIC_API_KEY) fail("Der Foto-Import ist noch nicht eingerichtet.", 412);
  const b = await readJson(request, 16_000_000);
  // Mehrere Fotos (Dez. 2026, 100er-Liste F58): `images: [{ image, type }]` (höchstens 3, z. B. Rezept über zwei Buchseiten) oder wie bisher eins
  const raw = Array.isArray(b.images) && b.images.length ? b.images.slice(0, 3) : [{ image: b.image, type: b.type }];
  const pics = raw.map((x)=> ({ type: /^image\/(jpeg|png|webp)$/.test(String(x && x.type || "")) ? x.type : "image/jpeg", data: String(x && x.image || "").replace(/^data:[^,]*,/, "") }));
  if(Array.isArray(b.images) && b.images.length > 3) fail("Höchstens drei Fotos auf einmal.");
  let total = 0;
  for(const p of pics){ total += p.data.length; if(!p.data || p.data.length > 7_000_000 || !/^[A-Za-z0-9+/=]+$/.test(p.data)) fail("Ein Foto ist zu groß oder beschädigt."); }
  if(total > 15_000_000) fail("Die Fotos sind zusammen zu groß.");
  const dayKey = `photoimp:${s.uid}:${new Date().toISOString().slice(0, 10)}`;
  const used = Number(await env.KV.get(dayKey)) || 0;
  if(used >= 20) fail("Für heute sind genug Fotos gelesen (20). Morgen geht es weiter.", 429);
  await env.KV.put(dayKey, String(used + 1), { expirationTtl: 2 * 86400 });
  const str = { type: "string" }, strs = { type: "array", items: str };
  const schema = { type: "object", additionalProperties: false,
    required: ["isRecipe", "title", "subtitle", "time", "servings", "category", "categories", "ingredients", "steps", "tips"],
    properties: { isRecipe: { type: "boolean" }, title: str, subtitle: str, time: str, servings: { type: "integer" },
      category: { type: "string", enum: [...PHOTO_CATS, ""] }, categories: { type: "array", items: { type: "string", enum: PHOTO_CATS } },
      ingredients: strs, steps: strs, tips: strs } };
  let res;
  try{
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01" },
      body: JSON.stringify({
        model: "claude-opus-5-5", max_tokens: 16000,
        fallbacks: "default",                                   // bei einer Ablehnung durch Schutzfilter übernimmt ein anderes Modell
        output_config: { effort: "low", format: { type: "json_schema", schema } },
        system: PHOTO_PROMPT,
        messages: [{ role: "user", content: [
          ...pics.map((p)=> ({ type: "image", source: { type: "base64", media_type: p.type, data: p.data } })),
          { type: "text", text: pics.length > 1 ? `Übertrage dieses Rezept. Es steht auf ${pics.length} Fotos in dieser Reihenfolge; setze es zu einem Rezept zusammen.` : "Übertrage dieses Rezept." }
        ] }]
      })
    });
  }catch{ fail("Keine Verbindung zum Foto-Lesedienst. Bitte gleich noch einmal versuchen.", 424); }
  const out = await res.json().catch(() => null);
  if(!res.ok || !out){ console.log("photo import", res.status, JSON.stringify(out || {}).slice(0, 300)); fail(res.status === 429 || res.status === 529 ? "Der Foto-Lesedienst ist gerade ausgelastet. Bitte gleich noch einmal versuchen." : "Das Foto ließ sich gerade nicht lesen.", 424); }
  if(out.stop_reason === "refusal") fail("Dieses Foto lässt sich nicht übertragen.", 422);
  if(out.stop_reason === "max_tokens") fail("Das Rezept ist zu lang für ein Foto. Bitte in zwei Fotos aufteilen.", 422);
  const text = (out.content || []).filter(x => x.type === "text").map(x => x.text).join("");
  let r; try{ r = JSON.parse(text); }catch{ fail("Das Foto ließ sich gerade nicht lesen.", 424); }
  if(!r.isRecipe || !(r.ingredients || []).length) fail("Auf dem Foto ist kein Rezept zu erkennen. Am besten die ganze Seite gerade und hell fotografieren.", 422);
  // „Sauce“ → „Soße“ (Hausstil), Eigennamen wie Worcestersauce bleiben
  const sosse = (t)=> t.replace(/(\p{L}*?)([Ss])auce\b/gu, (m, pre, S)=> /worcester|worcestershire|hollandaise|sriracha|hoisin|tabasco/i.test(m) ? m : `${pre}${S === "S" && !pre ? "S" : "s"}oße`);
  const clip = (x, n)=> sosse(String(x || "").replace(/[<>]/g, "").slice(0, n).trim());
  const steps = (r.steps || []).map(x => tidyStep(clip(x, 1200)).replace(/^\d+[.)]\s*/, "")).filter(Boolean).slice(0, 40);
  return json({
    title: clip(r.title, 80), subtitle: clip(r.subtitle, 120), time: clip(r.time, 60),
    servings: Math.max(1, Math.min(24, Number(r.servings) || 2)),
    category: PHOTO_CATS.includes(r.category) ? r.category : "",
    categories: (r.categories || []).filter(c => PHOTO_CATS.includes(c) && c !== r.category).slice(0, 3),
    tags: [], ingredients: (r.ingredients || []).map(x => clip(x, 200)).filter(Boolean).slice(0, 60), steps,
    tips: (r.tips || []).map(x => clip(x, 400)).filter(Boolean).slice(0, 10)
  });
}

// Quelle als Name statt Adresse („hellofresh.de“ → „HelloFresh“)
function sourceName(host){
  const h = String(host || "").toLowerCase().replace(/^www\./, "");
  const known = { hellofresh: "HelloFresh", chefkoch: "Chefkoch", kitchenstories: "Kitchen Stories", lecker: "Lecker",
    essen_und_trinken: "essen & trinken", "eat-club": "EAT CLUB", marleyspoon: "Marley Spoon", emmikochteinfach: "Emmi kocht einfach" };
  const base = h.split(".").slice(-2, -1)[0] || h;
  return known[base.replace(/-/g, "_")] || known[base] || h;
}
function instructionsOf(ins){
  const steps = [];
  const walk = (x, section)=>{
    if(!x) return;
    if(typeof x === "string"){ x.split(/\n+/).map(decodeEntities).filter(Boolean).forEach(s => steps.push(s)); return; }
    if(Array.isArray(x)){ x.forEach(y => walk(y, section)); return; }
    if(x["@type"] === "HowToSection" || x.itemListElement){
      const before = steps.length;
      walk(x.itemListElement, x.name);
      if(x.name && steps.length > before) steps[before] = `**${decodeEntities(x.name)}:** ${steps[before]}`;
      return;
    }
    const text = decodeEntities(x.text || x.name || "");
    if(text) steps.push(text);
  };
  walk(ins);
  return steps.slice(0, 60);
}
function imageUrlOf(img){
  if(!img) return "";
  if(typeof img === "string") return img;
  if(Array.isArray(img)) return imageUrlOf(img[img.length - 1]) || imageUrlOf(img[0]);
  return img.url || img.contentUrl || "";
}
async function fetchLimited(target, limit, accept){
  const res = await fetch(target, { headers: { "User-Agent": "Mozilla/5.0 (Kochbuch-Import)", "Accept": accept }, redirect: "follow", cf: { cacheTtl: 0 } });
  if(!res.ok) fail("Diese Seite lässt sich gerade nicht abrufen. Versuch es später oder trag das Rezept selbst ein.");
  const len = Number(res.headers.get("Content-Length") || 0);
  if(len > limit) fail("Die Seite ist zu groß.");
  const buf = new Uint8Array(await res.arrayBuffer());
  if(buf.length > limit) fail("Die Seite ist zu groß.");
  return { buf, type: res.headers.get("Content-Type") || "" };
}

// Keine Anfragen an lokale/interne Adressen (nur öffentliche Rezeptseiten)
function isPrivateHost(u){
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if(h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if(/^\d+\.\d+\.\d+\.\d+$/.test(h)){
    const [a, b] = h.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if(h.includes(":")) return h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80");
  return !!u.port && u.port !== "80" && u.port !== "443";
}

async function recipeImport(request, env){
  const s = await requireSession(request, env);
  const { url: target } = await readJson(request);
  let u;
  try{ u = new URL(String(target || "").trim()); }catch{ fail("Bitte einen gültigen Link einfügen."); }
  if(!/^https?:$/.test(u.protocol)) fail("Bitte einen Link einfügen, der mit https:// beginnt.");
  if(!env.ALLOW_LOCAL_IMPORT && isPrivateHost(u)) fail("Diese Adresse ist nicht erlaubt.");
  const { buf } = await fetchLimited(u.toString(), 4_000_000, "text/html");
  const html = new TextDecoder().decode(buf);
  let recipe = null;
  for(const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{ recipe = findRecipe(JSON.parse(m[1].trim())); }catch{}
    if(recipe) break;
  }
  // Ohne schema.org-Daten (Dez. 2026, 100er-Liste F57): sichtbaren Seitentext an Claude geben (wie beim Foto-Import, Hausstil)
  if(!recipe){
    if(!env.ANTHROPIC_API_KEY) fail("Auf dieser Seite wurde kein Rezept gefunden. Nicht jede Seite stellt ihre Rezepte maschinenlesbar bereit.", 404);
    return json(await importFromText(env, s, html, u));
  }

  const yieldRaw = Array.isArray(recipe.recipeYield) ? recipe.recipeYield[0] : recipe.recipeYield;
  const servings = Number(String(yieldRaw || "").match(/\d+/)?.[0]) || 2;
  const min = isoMinutes(recipe.totalTime) || (isoMinutes(recipe.prepTime) + isoMinutes(recipe.cookTime));
  const kw = Array.isArray(recipe.keywords) ? recipe.keywords : String(recipe.keywords || "").split(",");
  const out = {
    title: decodeEntities(recipe.name).slice(0, 120),
    servings,
    time: fmtMinutes(min),
    ingredients: (Array.isArray(recipe.recipeIngredient) ? recipe.recipeIngredient : []).map(decodeEntities).filter(Boolean).slice(0, 100),
    steps: instructionsOf(recipe.recipeInstructions).map(tidyStep).filter(Boolean),
    tags: kw.map(decodeEntities).filter(Boolean).slice(0, 10),
    source: u.toString(),
    sourceName: sourceName(u.hostname)
  };
  // Foto gleich mitliefern (der Browser darf fremde Bilder wegen CORS nicht direkt verarbeiten)
  const imgUrl = imageUrlOf(recipe.image);
  if(imgUrl){
    try{
      const { buf: ib, type } = await fetchLimited(new URL(imgUrl, u).toString(), 8_000_000, "image/*");
      if(/^image\//.test(type)){
        let s = "";
        for(let i = 0; i < ib.length; i += 0x8000) s += String.fromCharCode.apply(null, ib.subarray(i, i + 0x8000));
        out.image = { type, data: btoa(s) };
      }
    }catch{}
  }
  return json(out);
}

const PAGE_PROMPT = PHOTO_PROMPT.replace(/^Du liest ein Foto[^\n]*/, "Du liest den Text einer Webseite mit einem Rezept (Blog, Zeitschrift, Shop) und überträgst das Rezept für ein persönliches deutsches Kochbuch. Lass Werbung, Geschichten und Kommentare weg; formuliere die Schritte knapp in eigenen Worten.")
  .replace("Ist auf dem Foto kein Rezept", "Steht auf der Seite kein Rezept").replace("Schreib Unleserliches nicht dazu, sondern lass es weg. ", "");
function pageText(html){
  return html.replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|li|h\d|div|tr)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#039;/g, "'").replace(/&lt;/g, "‹").replace(/&gt;/g, "›")
    .replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
async function importFromText(env, s, html, u){
  const text = pageText(html).slice(0, 40000);
  if(text.length < 200) fail("Auf dieser Seite wurde kein Rezept gefunden.", 404);
  await aiBudget(env, s);
  const str = { type: "string" }, strs = { type: "array", items: str };
  const schema = { type: "object", additionalProperties: false,
    required: ["isRecipe", "title", "subtitle", "time", "servings", "category", "categories", "ingredients", "steps", "tips"],
    properties: { isRecipe: { type: "boolean" }, title: str, subtitle: str, time: str, servings: { type: "integer" },
      category: { type: "string", enum: [...PHOTO_CATS, ""] }, categories: { type: "array", items: { type: "string", enum: PHOTO_CATS } },
      ingredients: strs, steps: strs, tips: strs } };
  const r = await claudeJson(env, { system: PAGE_PROMPT, schema, maxTokens: 16000, what: "Der Rezept-Leser", content: `Adresse: ${u.toString()}\n\n${text}` });
  if(!r.isRecipe || !(r.ingredients || []).length) fail("Auf dieser Seite wurde kein Rezept gefunden.", 404);
  const clip = (x, n)=> sosse(String(x || "").replace(/[<>]/g, "").slice(0, n).trim());
  const out = {
    title: clip(r.title, 80), subtitle: clip(r.subtitle, 120), time: clip(r.time, 60),
    servings: Math.max(1, Math.min(24, Number(r.servings) || 2)),
    category: PHOTO_CATS.includes(r.category) ? r.category : "",
    categories: (r.categories || []).filter(c => PHOTO_CATS.includes(c) && c !== r.category).slice(0, 3),
    tags: [], ingredients: (r.ingredients || []).map(x => clip(x, 200)).filter(Boolean).slice(0, 60),
    steps: (r.steps || []).map(x => tidyStep(clip(x, 1200)).replace(/^\d+[.)]\s*/, "")).filter(Boolean).slice(0, 40),
    tips: (r.tips || []).map(x => clip(x, 400)).filter(Boolean).slice(0, 10),
    source: u.toString(), sourceName: sourceName(u.hostname), viaText: true
  };
  // Foto aus og:image
  const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  if(og){
    try{
      const img = new URL(og[1].replace(/&amp;/g, "&"), u);
      if(!env.ALLOW_LOCAL_IMPORT && isPrivateHost(img)) throw 0;
      const { buf: ib, type } = await fetchLimited(img.toString(), 8_000_000, "image/*");
      if(/^image\//.test(type)){ let b = ""; for(let i = 0; i < ib.length; i += 0x8000) b += String.fromCharCode.apply(null, ib.subarray(i, i + 0x8000)); out.image = { type, data: btoa(b) }; }
    }catch{}
  }
  return out;
}

async function notifyShoppingAdded(request, env, s, hh, before, after){
  const key = (i) => `${String(i && i.item || "").trim().toLowerCase()}|${String(i && i.unit || "").trim().toLowerCase()}`;
  const had = new Set((Array.isArray(before) ? before : []).map(key));
  const added = (Array.isArray(after) ? after : []).filter(i => !had.has(key(i)) && !i.checked).map(i => String(i.item || "").trim()).filter(Boolean);
  if(!added.length) return;
  const throttle = `pushthrottle:${hh.id}:${s.uid}`;
  if(await env.KV.get(throttle)) return;
  await env.KV.put(throttle, "1", { expirationTtl: 600 });
  const list = added.slice(0, 4).join(", ") + (added.length > 4 ? " …" : "");
  for(const uid of hh.members){
    if(uid === s.uid) continue;
    notifyLater(request, env, uid, { title: "Einkaufsliste", body: `${s.user.name} hat ${added.length === 1 ? "etwas" : `${added.length} Sachen`} hinzugefügt: ${list}`, url: "/shopping/", tag: `shop-${hh.id}` });
  }
}

// „Ich bin einkaufen“ (Dez. 2026, 100er-Liste D43): wer im Haushalt den Einkaufsmodus startet, meldet das den anderen –
// „Tobi ist einkaufen. Noch etwas auf die Liste?“. Höchstens einmal je 30 Min und Person.
async function householdShopping(request, env){
  const s = await requireSession(request, env);
  const hh = await household(env, s.user);
  if(!hh || hh.members.length < 2) return json({ ok: false });
  const throttle = `shopnow:${hh.id}:${s.uid}`;
  if(await env.KV.get(throttle)) return json({ ok: true, sent: 0 });
  await env.KV.put(throttle, "1", { expirationTtl: 1800 });
  let sent = 0;
  for(const uid of hh.members){
    if(uid === s.uid) continue;
    notifyLater(request, env, uid, { title: "Einkaufsliste", body: `${s.user.name} ist gerade einkaufen. Noch etwas auf die Liste?`, url: "/shopping/", tag: `shopnow-${hh.id}` });
    sent++;
  }
  return json({ ok: true, sent });
}

// ---------- Haushalt: gemeinsame Einkaufsliste ----------
async function householdCreate(request, env){
  const s = await requireSession(request, env);
  if(await household(env, s.user)) fail("Du bist schon in einem Haushalt.");
  const id = b64url.encode(randomBytes(12));
  await env.KV.put(`hh:${id}`, JSON.stringify({ id, members: [s.uid], created: Date.now() }));
  // Die eigene Liste (und der eigene Wochenplan) werden zu den gemeinsamen
  const own = (await env.KV.get(`sync:${s.uid}`, "json")) || {};
  for(const k of SHARED) if(own[k]) await env.KV.put(sharedKey(id, k), JSON.stringify({ v: own[k].v, ver: 1, t: Date.now() }));
  await env.KV.put(`user:${s.uid}`, JSON.stringify({ ...s.user, household: id }));
  return json({ ok: true });
}
async function householdInvite(request, env, url){
  const s = await requireSession(request, env);
  const hh = await household(env, s.user);
  if(!hh) fail("Erstelle zuerst einen Haushalt.");
  const token = b64url.encode(randomBytes(18));
  await env.KV.put(`hhinvite:${token}`, JSON.stringify({ hh: hh.id, expires: Date.now() + 7 * 86400000 }), { expirationTtl: 7 * 86400 });
  return json({ url: `${url.origin}/konto/?haushalt=${token}` });
}
async function householdJoin(request, env){
  const s = await requireSession(request, env);
  const { token } = await readJson(request);
  if(!/^[A-Za-z0-9_-]{16,64}$/.test(String(token || ""))) fail("Ungültiger Link.");
  const inv = await env.KV.get(`hhinvite:${token}`, "json");
  const hh = inv && inv.expires > Date.now() ? await env.KV.get(`hh:${inv.hh}`, "json") : null;
  if(!hh) fail("Der Link ist ungültig oder abgelaufen. Bitte um einen neuen.", 403);
  const current = await household(env, s.user);
  if(current && current.id === hh.id) return json({ ok: true });
  if(current) await leaveHousehold(env, s.user, current);
  if(!hh.members.includes(s.uid)) hh.members.push(s.uid);
  await env.KV.put(`hh:${hh.id}`, JSON.stringify(hh));
  await env.KV.delete(`hhinvite:${token}`);
  await env.KV.put(`user:${s.uid}`, JSON.stringify({ ...(await getUser(env, s.uid)), household: hh.id }));
  return json({ ok: true });
}
async function leaveHousehold(env, user, hh){
  // Eine Kopie der gemeinsamen Liste (und des Plans) wird wieder zur eigenen
  const own = (await env.KV.get(`sync:${user.uid}`, "json")) || {};
  for(const k of SHARED){
    const shared = await env.KV.get(sharedKey(hh.id, k), "json");
    if(!shared && k !== SHOP) continue;
    own[k] = { v: shared ? shared.v : (k === SHOP ? [] : {}), ver: verOf(own[k]) + 1 + verOf(shared), t: Date.now() };
  }
  await env.KV.put(`sync:${user.uid}`, JSON.stringify(own));
  hh.members = hh.members.filter(x => x !== user.uid);
  if(hh.members.length){ await env.KV.put(`hh:${hh.id}`, JSON.stringify(hh)); }
  else { await env.KV.delete(`hh:${hh.id}`); for(const k of SHARED) await env.KV.delete(sharedKey(hh.id, k)); }
  const fresh = await getUser(env, user.uid);
  if(fresh){ delete fresh.household; await env.KV.put(`user:${user.uid}`, JSON.stringify(fresh)); }
}
async function householdLeave(request, env){
  const s = await requireSession(request, env);
  const hh = await household(env, s.user);
  if(hh) await leaveHousehold(env, s.user, hh);
  return json({ ok: true });
}

// ---------- Rezept hochladen ----------
function slugify(s){
  return String(s).toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "rezept";
}
// Liquid-Tags im Text entschärfen, damit Jekyll nichts ausführt
// Texte aus Formular/Import entschärfen, bevor sie ins Repository gehen:
// - Liquid-Tags ({{ }}, {% %}) würde Jekyll ausführen
// - < und > würden als HTML ausgegeben (Titel, Zutaten, Markdown) → durch ähnlich aussehende Zeichen ersetzen
// - javascript:/data:-Links in Markdown unschädlich machen
function clean(s, max = 500){
  return String(s ?? "")
    .replace(/\{\{|\}\}|\{%|%\}/g, m => m.split("").join(" "))
    .replace(/</g, "‹").replace(/>/g, "›")
    .replace(/\b(javascript|vbscript|data)\s*:/gi, "$1 :")
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
    .trim().slice(0, max);
}
const q = (s) => JSON.stringify(s);

function buildMarkdown(r, imagePath, date, author){
  const lines = ["---"];
  lines.push(`title: ${q(r.title)}`);
  if(r.subtitle) lines.push(`subtitle: ${q(r.subtitle)}`);
  if(r.source) lines.push(`source: ${q(r.source)}`);
  lines.push(`date: ${date || new Date().toISOString().slice(0, 10)}`);
  if(author) lines.push(`author: ${q(clean(author, 40))}`);
  lines.push(`category: ${q(r.category)}`);
  if(r.categories.length) lines.push(`categories: [${r.categories.map(q).join(", ")}]`);
  if(r.tags.length) lines.push(`tags: [${r.tags.map(q).join(", ")}]`);
  if(r.time) lines.push(`time: ${q(r.time)}`);
  if(r.active) lines.push(`active: ${q(r.active)}`);
  if(imagePath) lines.push(`image: ${imagePath}`);
  lines.push(`servings: ${r.servings}`);
  if(r.form) lines.push(`form: ${q(r.form)}`);
  if((r.sides || []).length) lines.push(`sides: [${r.sides.map(q).join(", ")}]`);
  if((r.sides || []).length && r.sides_at) lines.push(`sides_at: ${r.sides_at}`);
  if((r.sides_airfryer || []).length) lines.push(`sides_airfryer: [${r.sides_airfryer.map(q).join(", ")}]`);
  lines.push("ingredients:");
  for(const i of r.ingredients){
    if(i.section){ lines.push(`  - { section: ${q(i.section)} }`); continue; }
    const qty = typeof i.qty === "number" ? String(i.qty) : q(i.qty);
    lines.push(`  - { qty: ${qty}, unit: ${q(i.unit)}, item: ${q(i.item)} }`);
  }
  // Vorbereiten (Kochmodus, vor Schritt 1): Aufgaben, „start“ = gleich anstellen, „later“ = erst während des Kochens
  if(r.prep && r.prep.length){
    lines.push("prep:");
    for(const p of r.prep) lines.push(p.kind === "task" ? `  - ${q(p.text)}` : `  - { ${p.kind}: ${q(p.text)} }`);
  }
  if(r.airfryer) lines.push(`airfryer: ${JSON.stringify(r.airfryer)}`);
  if(r.variants){
    if(r.variant_label) lines.push(`variant_label: ${q(r.variant_label)}`);
    if(r.variant_base) lines.push(`variant_base: ${q(r.variant_base)}`);
    lines.push(`variants: ${JSON.stringify(r.variants)}`);
  }
  if(r.subs) lines.push(`subs: ${JSON.stringify(r.subs)}`);
  // Bearbeiten: Zubereitung wird als Markdown-Text 1:1 übernommen
  if(r.markdown){ lines.push("---", "", r.markdown, ""); return lines.join("\n"); }
  lines.push("---", "", "## Schritte");
  r.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  // Tipps: eigener Abschnitt; beginnt der Text schon mit einer Überschrift (z. B. „## Hinweise“), bleibt sie
  if(r.notes){ lines.push("", /^(#{2,3} |---)/.test(r.notes) ? r.notes : `## Tipps\n\n${r.notes}`); }
  lines.push("");
  return lines.join("\n");
}

function validateRecipe(b){
  const title = clean(b.title, 120);
  if(!title) fail("Bitte einen Titel angeben.");
  const category = clean(b.category, 60);
  if(!category) fail("Bitte eine Kategorie wählen.");
  const servings = Math.round(Number(b.servings));
  if(!(servings >= 1 && servings <= 100)) fail("Portionen: bitte eine Zahl zwischen 1 und 100.");
  const ingItem = (i) => {
    if(!i || typeof i !== "object") return {};
    if(i.section) return { section: clean(i.section, 80) };
    const n = typeof i.qty === "number" ? i.qty : Number(String(i.qty ?? "").replace(",", "."));
    const qty = (String(i.qty ?? "").trim() !== "" && isFinite(n)) ? Math.round(n * 1000) / 1000 : clean(i.qty, 20);
    return { qty, unit: clean(i.unit, 20), item: clean(i.item, 120) };
  };
  const ingredients = (Array.isArray(b.ingredients) ? b.ingredients : []).slice(0, 100).map(ingItem).filter(i => i.item || i.section);
  if(!ingredients.some(i => i.item)) fail("Bitte mindestens eine Zutat angeben.");
  const steps = (Array.isArray(b.steps) ? b.steps : []).map(s => clean(s, 1000).replace(/\s*\n\s*/g, " ")).filter(Boolean).slice(0, 60);
  const markdown = clean(String(b.markdown || "").replace(/\r\n?/g, "\n"), 30000);
  if(!steps.length && !markdown) fail("Bitte mindestens einen Schritt angeben.");
  const list = (a, n, max) => (Array.isArray(a) ? a : []).map(x => clean(x, max)).filter(Boolean).slice(0, n);
  return {
    title, category, servings, ingredients, steps, markdown,
    subtitle: clean(b.subtitle, 120),
    source: clean(b.source, 60),
    categories: list(b.categories, 10, 60).filter(c => c !== category),
    tags: list(b.tags, 20, 40),
    time: clean(b.time, 160),
    active: /^(ca\. )?\d{1,3} (Min|Std)( \d{1,2} Min)?$/.test(clean(b.active, 30)) ? clean(b.active, 30) : "",   // Arbeitszeit, nur beim Bearbeiten durchgereicht
    form: /^\d{1,3}(?:[.,]\d)?\s*(?:[x×]\s*\d{1,3}(?:[.,]\d)?\s*)?cm$/i.test(clean(b.form, 20)) ? clean(b.form, 20) : "",
    notes: clean(b.notes, 3000),
    sides: list(b.sides, 8, 30).filter(s => /^[a-z0-9-]+$/.test(s)),   // Beilagen-Schlüssel aus _data/sides.yml
    sides_at: Math.max(0, Math.min(40, Math.round(Number(b.sides_at) || 0))),
    sides_airfryer: list(b.sides_airfryer, 8, 30).filter(s => /^[a-z0-9-]+$/.test(s)),
    airfryer: cleanAirfryer(b.airfryer, ingItem),   // Variante für die Heißluftfritteuse (nur beim Bearbeiten unverändert durchgereicht)
    variants: cleanVariants(b.variants, ingItem),
    subs: ((a)=> a.length ? a : null)((Array.isArray(b.subs) ? b.subs : []).slice(0, 20).map((x)=> x && clean(x.for, 60) && clean(x.tip, 300) ? { for: clean(x.for, 60), tip: clean(x.tip, 300) } : null).filter(Boolean)),   // eigene Ersatz-Tipps (nur beim Bearbeiten durchgereicht)
    variant_label: clean(b.variant_label, 30),
    variant_base: clean(b.variant_base, 40),
    prep: (Array.isArray(b.prep) ? b.prep : []).map(p => ({ kind: ["start", "later"].includes(p && p.kind) ? p.kind : "task", text: clean(p && p.text, 200).replace(/\s*\n\s*/g, " ") })).filter(p => p.text).slice(0, 30)
  };
}

// airfryer: { note, drop, add, prep, steps: { "<Nr>": Text } } – kommt beim Bearbeiten unverändert aus dem Front Matter zurück
function cleanAirfryer(a, ingItem){
  if(!a || typeof a !== "object" || !a.steps || typeof a.steps !== "object") return null;
  const steps = {};
  for(const [k, v] of Object.entries(a.steps).slice(0, 40)){ if(/^\d{1,2}$/.test(k) && clean(v, 1000)) steps[k] = clean(v, 1000).replace(/\s*\n\s*/g, " "); }
  if(!Object.keys(steps).length) return null;
  const out = {};
  if(a.note) out.note = clean(a.note, 300);
  const drop = (Array.isArray(a.drop) ? a.drop : []).map(x => clean(x, 60)).filter(Boolean).slice(0, 10);
  if(drop.length) out.drop = drop;
  const add = (Array.isArray(a.add) ? a.add : []).slice(0, 10).map(ingItem).filter(i => i.item);
  if(add.length) out.add = add;
  const prep = (Array.isArray(a.prep) ? a.prep : []).slice(0, 30).map(p => {
    if(p && typeof p === "object"){ const k = p.start ? "start" : p.later ? "later" : ""; return k ? { [k]: clean(p[k], 200) } : null; }
    return clean(p, 200) || null;
  }).filter(Boolean);
  if(prep.length) out.prep = prep;
  out.steps = steps;
  return out;
}

// variants: [{ name, note?, swap: [{ from, qty, unit, item }], steps: { "<Nr>": Text }, af_steps: { … }, prep?, af_prep? }] – höchstens vier
function cleanVariants(v, ingItem){
  if(!Array.isArray(v)) return null;
  const stepsOf = (o) => { const r = {}; if(o && typeof o === "object") for(const [k, x] of Object.entries(o).slice(0, 40)) if(/^\d{1,2}$/.test(k) && clean(x, 1000)) r[k] = clean(x, 1000).replace(/\s*\n\s*/g, " "); return r; };
  const out = v.slice(0, 4).map((x) => {
    if(!x || typeof x !== "object" || !clean(x.name, 40)) return null;
    const r = { name: clean(x.name, 40) };
    if(x.note) r.note = clean(x.note, 300);
    const swap = (Array.isArray(x.swap) ? x.swap : []).slice(0, 10).map((w) => { const from = clean(w && w.from, 60), i = ingItem(w || {}); return from && i.item ? { from, ...i } : null; }).filter(Boolean);
    if(swap.length) r.swap = swap;
    const st = stepsOf(x.steps); if(Object.keys(st).length) r.steps = st;
    const af = stepsOf(x.af_steps); if(Object.keys(af).length) r.af_steps = af;
    const prepOf = (a) => (Array.isArray(a) ? a : []).slice(0, 30).map((p) => {
      if(p && typeof p === "object"){ const k = p.start ? "start" : p.later ? "later" : ""; return k ? { [k]: clean(p[k], 200) } : null; }
      return clean(p, 200) || null;
    }).filter(Boolean);
    const prep = prepOf(x.prep), afPrep = prepOf(x.af_prep);
    if(prep.length) r.prep = prep;
    if(afPrep.length) r.af_prep = afPrep;
    return r;
  }).filter(Boolean);
  return out.length ? out : null;
}

function b64Size(s){ return Math.floor(String(s || "").length * 3 / 4); }

function imageFiles(img, stem){
  const files = [];
  if(!img || !img.jpg) return { files, imagePath: "" };
  if(b64Size(img.jpg) > 8_000_000) fail("Das Foto ist zu groß (höchstens etwa 8 MB).");
  files.push({ path: `recipes/images/${stem}.jpg`, content: img.jpg });
  if(img.webp480 && img.webp960 && b64Size(img.webp480) < 2_000_000 && b64Size(img.webp960) < 4_000_000){
    files.push({ path: `recipes/images/${stem}-480.webp`, content: img.webp480 });
    files.push({ path: `recipes/images/${stem}-960.webp`, content: img.webp960 });
  }
  return { files, imagePath: `/recipes/images/${stem}.jpg` };
}

// Änderungsverlauf eines Rezepts (Dez. 2026, 100er-Liste F63): Commits zu _recipes/<name>.md aus der GitHub-API, 6 Std zwischengespeichert
// (`hist:<name>`). Nur angemeldet (das Repo ist öffentlich, aber so bleibt die API-Grenze des Tokens unberührt von Fremden).
async function recipeHistory(request, env, url){
  await requireSession(request, env);
  const name = String(url.searchParams.get("r") || "");
  if(!/^[a-z0-9-]{1,120}$/.test(name)) fail("Unbekanntes Rezept.");
  const key = `hist:${name}`, cached = await env.KV.get(key, "json");
  if(cached) return json(cached);
  const gh = github(env);
  const list = await gh.api(`/commits?path=${encodeURIComponent(`_recipes/${name}.md`)}&sha=${encodeURIComponent(gh.branch)}&per_page=30`, { allow404: true }) || [];
  const out = { items: (Array.isArray(list) ? list : []).map((c)=> ({
    sha: String(c.sha || "").slice(0, 40), date: c.commit && c.commit.author && c.commit.author.date || "",
    msg: String(c.commit && c.commit.message || "").split("\n")[0].slice(0, 140),
    by: /claude|bot/i.test(String(c.commit && c.commit.author && c.commit.author.name || "")) ? "Kochbuch" : String(c.commit && c.commit.author && c.commit.author.name || "").slice(0, 40)
  })) };
  await env.KV.put(key, JSON.stringify(out), { expirationTtl: 6 * 3600 });
  return json(out);
}
function github(env){
  if(!env.GITHUB_TOKEN) fail("GITHUB_TOKEN ist in Cloudflare noch nicht hinterlegt.", 503);
  return new GitHub(env.GITHUB_TOKEN, env.GITHUB_REPO || "tbsxxl/Kochen", env.GITHUB_BRANCH || "main", env.GITHUB_API);
}
function checkRecipePath(path){
  path = String(path || "");
  if(!/^_recipes\/[^/\\]+\.md$/.test(path) || path.includes("..")) fail("Ungültiger Rezeptpfad.");
  return path;
}
function checkPdfPath(path){
  path = String(path || "");
  return /^assets\/pdf\/[a-z0-9-]+\.pdf$/.test(path) ? path : "";
}
// Zum Rezept gehörende Bilddateien (JPG + WebP-Varianten) aus dem Markdown ermitteln
function imagePathsOf(md){
  const m = String(md).match(/^image:\s*"?\/?(recipes\/images\/[^"\s]+)"?\s*$/m);
  if(!m || m[1].includes("..")) return [];
  const stem = m[1].replace(/\.(jpe?g|png)$/i, "");
  return [m[1], `${stem}-480.webp`, `${stem}-960.webp`];
}

// ---------- Rezept bearbeiten / löschen (nur Besitzer) ----------
async function recipeGet(request, env, url){
  await requireOwner(request, env);
  const path = checkRecipePath(url.searchParams.get("path"));
  const file = await github(env).read(path);
  if(!file) fail("Rezept nicht gefunden.", 404);
  return json({ path, sha: file.sha, content: file.text });
}

async function recipeUpdate(request, env){
  await requireOwner(request, env);
  const body = await readJson(request, 15_000_000);
  const path = checkRecipePath(body.path);
  const gh = github(env);
  const current = await gh.read(path);
  if(!current) fail("Rezept nicht gefunden.", 404);
  if(body.sha && body.sha !== current.sha) fail("Das Rezept wurde inzwischen woanders geändert. Deine Änderungen bleiben hier stehen – kopiere sie, lade die Seite neu und füge sie wieder ein.", 409);
  const r = validateRecipe(body);

  const files = [];
  const oldImages = imagePathsOf(current.text);
  let imagePath = oldImages.length ? "/" + oldImages[0] : "";
  if(body.removeImage) imagePath = "";
  if(body.image && body.image.jpg){
    // Neuer Dateiname, damit Browser und Service Worker nicht das alte Bild aus dem Cache zeigen
    const res = imageFiles(body.image, `${slugify(r.title)}-${Date.now().toString(36)}`);
    files.push(...res.files);
    imagePath = res.imagePath;
  }
  if(imagePath !== (oldImages.length ? "/" + oldImages[0] : "")){
    for(const p of oldImages) if(await gh.exists(p)) files.push({ path: p, delete: true });
  }
  const date = (current.text.match(/^date:\s*(\S+)/m) || [])[1];
  const author = fmString(current.text, "author");
  files.unshift({ path, content: b64FromText(buildMarkdown(r, imagePath, date, author)) });
  // Vorab erzeugtes PDF ist jetzt veraltet → entfernen (die Seite erzeugt es dann live)
  const pdf = checkPdfPath(body.pdf);
  if(pdf && await gh.exists(pdf)) files.push({ path: pdf, delete: true });
  const sha = await gh.commit(files, `Rezept bearbeitet: ${r.title}\n\nÜber die Kochbuch-Seite geändert.`);
  return json({ ok: true, commit: sha });
}

async function recipeDelete(request, env){
  await requireOwner(request, env);
  const body = await readJson(request);
  const path = checkRecipePath(body.path);
  const gh = github(env);
  const current = await gh.read(path);
  if(!current) fail("Rezept nicht gefunden.", 404);
  if(body.sha && body.sha !== current.sha) fail("Das Rezept wurde inzwischen woanders geändert. Deine Änderungen bleiben hier stehen – kopiere sie, lade die Seite neu und füge sie wieder ein.", 409);
  const files = [{ path, delete: true }];
  for(const p of imagePathsOf(current.text)) if(await gh.exists(p)) files.push({ path: p, delete: true });
  const pdf = checkPdfPath(body.pdf);
  if(pdf && await gh.exists(pdf)) files.push({ path: pdf, delete: true });
  const title = (current.text.match(/^title:\s*"?(.*?)"?\s*$/m) || [])[1] || path;
  const sha = await gh.commit(files, `Rezept gelöscht: ${title}\n\nÜber die Kochbuch-Seite gelöscht.`);
  return json({ ok: true, commit: sha });
}

// Einfacher Text-Wert aus dem Front Matter (title/author …), auch in Anführungszeichen
function fmString(md, key){
  const m = String(md).match(new RegExp(`^${key}:\\s*(.*?)\\s*$`, "m"));
  if(!m) return "";
  try{ return m[1].startsWith('"') ? JSON.parse(m[1]) : m[1]; }catch{ return m[1].replace(/^"|"$/g, ""); }
}

async function recipeUpload(request, env){
  const s = await requireOwner(request, env);
  const body = await readJson(request, 15_000_000);
  // Warteschlange ohne Netz (Dez. 2026, F62): dieselbe Sendung (clientId) nicht zweimal committen, falls die erste Antwort unterwegs verloren ging
  const cid = /^[a-z0-9]{8,40}$/.test(String(body.clientId || "")) ? `upl:${body.clientId}` : "";
  if(cid){ const done = await env.KV.get(cid, "json"); if(done) return json({ ...done, repeated: true }); }
  const r = validateRecipe(body);
  const gh = github(env);
  // Freigabe eines Vorschlags: Autor ist die Person, die ihn eingereicht hat
  let sug = null;
  if(body.suggestion){
    sug = await env.KV.get(`sug:${String(body.suggestion)}`, "json");
    if(!sug || sug.status !== "pending") fail("Dieser Vorschlag ist nicht mehr offen.", 404);
  }
  const author = sug ? sug.name : s.user.name;

  let slug = slugify(r.title);
  for(let i = 2; await gh.exists(`_recipes/${slug}.md`); i++){
    if(i > 20) fail("Es gibt schon zu viele Rezepte mit diesem Namen.");
    slug = `${slugify(r.title)}-${i}`;
  }

  const { files, imagePath } = imageFiles(body.image, slug);
  const md = buildMarkdown(r, imagePath, null, author);
  files.unshift({ path: `_recipes/${slug}.md`, content: b64FromText(md) });
  const msg = sug ? `Neues Rezept: ${r.title}\n\nVorschlag von ${sug.name}, über die Kochbuch-Seite freigegeben.` : `Neues Rezept: ${r.title}\n\nÜber die Kochbuch-Seite hochgeladen.`;
  const sha = await gh.commit(files, msg);
  if(sug){
    await env.KV.put(`sug:${sug.id}`, JSON.stringify({ ...sug, image: null, status: "approved", url: `/rezepte/${slug}/`, decided: Date.now() }), { expirationTtl: 30 * 86400 });
    await changePending(env, -1);
    notifyLater(request, env, sug.uid, { title: "Dein Rezept ist im Kochbuch 🎉", body: `${r.title} – in ein paar Minuten online`, url: `/rezepte/${slug}/`, tag: `sug-${sug.id}` });
  }
  if(cid) await env.KV.put(cid, JSON.stringify({ ok: true, slug, url: `/rezepte/${slug}/`, commit: sha }), { expirationTtl: 3 * 86400 });
  return json({ ok: true, slug, url: `/rezepte/${slug}/`, commit: sha });
}

// ---------- Mitteilungen (Web Push) ----------
// push:<uid> = [{ endpoint, keys: { p256dh, auth }, created }]
async function pushSubscribe(request, env){
  const s = await requireSession(request, env);
  const { subscription } = await readJson(request);
  const ep = String(subscription && subscription.endpoint || "");
  if(!(/^https:\/\//.test(ep) || (env.ALLOW_LOCAL_IMPORT && /^http:\/\/127\.0\.0\.1:/.test(ep))) || !subscription.keys || !subscription.keys.p256dh || !subscription.keys.auth) fail("Mitteilungen ließen sich nicht einrichten. Schalte sie aus und wieder ein.");
  const list = ((await env.KV.get(`push:${s.uid}`, "json")) || []).filter(x => x.endpoint !== ep);
  list.push({ endpoint: ep, keys: { p256dh: String(subscription.keys.p256dh), auth: String(subscription.keys.auth) }, created: Date.now() });
  await env.KV.put(`push:${s.uid}`, JSON.stringify(list.slice(-10)));
  return json({ ok: true });
}
async function pushUnsubscribe(request, env){
  const s = await requireSession(request, env);
  const { endpoint } = await readJson(request);
  const list = ((await env.KV.get(`push:${s.uid}`, "json")) || []).filter(x => x.endpoint !== endpoint);
  await env.KV.put(`push:${s.uid}`, JSON.stringify(list));
  return json({ ok: true });
}
// Mitteilung an alle Geräte eines Profils; tote Abos werden entfernt
async function notifyUser(env, uid, message, subject){
  const list = (await env.KV.get(`push:${uid}`, "json")) || [];
  if(!list.length) return 0;
  const keep = [];
  let sent = 0;
  for(const sub of list){
    try{
      const status = await sendPush(env, sub, message, subject);
      if(status === 404 || status === 410) continue;
      if(status < 300) sent++;
      keep.push(sub);
    }catch{ keep.push(sub); }
  }
  if(keep.length !== list.length) await env.KV.put(`push:${uid}`, JSON.stringify(keep));
  return sent;
}
// Im Hintergrund senden, damit die eigentliche Antwort nicht wartet
function notifyLater(request, env, uid, message){
  const subject = new URL(request.url).origin;
  const job = notifyUser(env, uid, message, subject).catch(() => {});
  const ctx = BG.get(request);
  if(ctx) ctx.waitUntil(job);
}
async function pushTest(request, env, url){
  const s = await requireSession(request, env);
  const sent = await notifyUser(env, s.uid, { title: "Tobis Kochbuch", body: "Mitteilungen sind eingerichtet 👍", url: "/konto/" }, url.origin);
  if(!sent) fail("Keine Mitteilung zugestellt. Sind Mitteilungen auf diesem Gerät erlaubt?");
  return json({ ok: true, sent });
}

// ---------- Timer: Mitteilung, wenn ein Kochmodus-Timer abläuft ----------
// Das Gerät meldet gestartete Timer; bemerkt es den Ablauf selbst (Seite sichtbar), sagt es ab.
// Sonst (Bildschirm gesperrt, App im Hintergrund) schickt das Durable Object kurz nach Ablauf eine Push-Mitteilung.
const TIMER_GRACE = 4000;   // ms Vorsprung fürs Gerät, damit bei offener Seite keine doppelte Meldung kommt
// Aufruf ans Durable Object über fetch
function timerCall(env, uid, action, data){
  const stub = env.TIMERS.get(env.TIMERS.idFromName(uid));
  return stub.fetch("https://timers/" + action, { method: "POST", body: JSON.stringify(data) });
}
// Timer-Abgleich (Dez. 2026): jedes Gerät eines Profils meldet seine Timer hier an und holt die Liste ab (GET, alle ~10 s bei
// offener App). Beendete Timer bleiben 2 Std als `removed` stehen, damit die anderen Geräte sie auch entfernen. Abgelaufene
// bleiben in der Liste (bis „OK“ auf einem Gerät), der Push kommt trotzdem nur einmal (`pushed`).
// Timer anderer Haushaltsmitglieder: `o` = deren Profil (aus GET /api/timers); nur innerhalb desselben Haushalts erlaubt.
async function timerOwner(env, s, o){
  if(!o || o === s.uid) return s.uid;
  const hh = await household(env, s.user);
  if(!hh || !hh.members.includes(String(o))) fail("Kein Timer aus deinem Haushalt", 403);
  return String(o);
}
async function timerSet(request, env, url){
  const s = await requireSession(request, env);
  if(!env.TIMERS) return json({ ok: false });
  const b = await readJson(request, 4000);
  const owner = await timerOwner(env, s, b.o);
  const id = String(b.id || "");
  const end = Number(b.end);
  if(!/^[a-z0-9]{4,24}$/.test(id)) fail("Ungültiger Timer");
  if(!isFinite(end) || end < Date.now() - 3600e3 || end > Date.now() + 48 * 3600e3) fail("Ungültige Zeit");
  const path = String(b.url || ""), img = String(b.image || "");
  const total = Number(b.total);
  const timer = {
    id, end,
    total: isFinite(total) && total > 0 && total <= 48 * 3600 ? Math.round(total) : Math.max(1, Math.round((end - Date.now()) / 1000)),
    label: String(b.label || "Timer").slice(0, 80),
    title: String(b.title || "").slice(0, 120),
    url: /^\/(?!\/)[^\s]{0,300}$/.test(path) ? path : "/",
    image: /^\/(?!\/)[^\s"'<>]{0,300}$/.test(img) ? img : "",
    u: Date.now(),
    origin: url.origin
  };
  const r = await timerCall(env, owner, "set", { uid: owner, timer });
  return json({ ok: true, ...(await r.json().catch(() => ({}))) });
}
async function timerCancel(request, env){
  const s = await requireSession(request, env);
  if(!env.TIMERS) return json({ ok: false });
  const b = await readJson(request, 1000);
  await timerCall(env, await timerOwner(env, s, b.o), "cancel", { id: String(b.id || "").slice(0, 24) });
  return json({ ok: true });
}
// Ablauf schon auf einem offenen Gerät bemerkt → keine Push-Mitteilung mehr, Timer bleibt aber bis „OK“ für alle stehen
async function timerSeen(request, env){
  const s = await requireSession(request, env);
  if(!env.TIMERS) return json({ ok: false });
  const b = await readJson(request, 1000);
  await timerCall(env, await timerOwner(env, s, b.o), "seen", { id: String(b.id || "").slice(0, 24) });
  return json({ ok: true });
}
async function timerList(request, env){
  const s = await requireSession(request, env);
  if(!env.TIMERS) return json({ ok: false });
  // eigene Timer und die der anderen Haushaltsmitglieder (mit `o` = Profil und `by` = Name)
  const hh = await household(env, s.user);
  const uids = hh ? hh.members : [s.uid];
  const timers = [], removed = [];
  await Promise.all(uids.map(async (uid) => {
    const d = await (await timerCall(env, uid, "list", {})).json().catch(() => ({}));
    const by = uid === s.uid ? "" : ((await getUser(env, uid))?.name || "");
    (d.timers || []).forEach(({ origin, pushed, ...t }) => timers.push(uid === s.uid ? t : { ...t, o: uid, by }));
    removed.push(...(d.removed || []));
  }));
  return json({ ok: true, now: Date.now(), timers, removed });
}
// SQLite-Durable-Objects müssen von DurableObject erben (Node/GitHub-Check: Ersatz in tools/cf-workers-stub.mjs)
export { planReminders, berlinMs, dayKey };
export class TimerAlarms extends DurableObject {
  async fetch(request){
    const action = new URL(request.url).pathname.slice(1);
    const d = await request.json();
    if(action === "set") await this.set(d.uid, d.timer);
    else if(action === "cancel") await this.cancel(d.id);
    else if(action === "seen") await this.seen(d.id);
    else if(action === "list") return Response.json({ timers: await this.list(), removed: await this.removed() });
    return Response.json({ ok: true });
  }
  async list(){ return ((await this.ctx.storage.get("timers")) || []).filter(t => t.end > Date.now() - 3600e3); }
  async removed(){ return ((await this.ctx.storage.get("removed")) || []).filter(r => r.t > Date.now() - 2 * 3600e3).map(r => r.id); }
  async save(list){
    await this.ctx.storage.put("timers", list);
    const open = list.filter(t => !t.pushed);
    if(open.length) await this.ctx.storage.setAlarm(Math.min(...open.map(t => t.end)) + TIMER_GRACE);
    else await this.ctx.storage.deleteAlarm();
  }
  async set(uid, timer){
    await this.ctx.storage.put("uid", uid);
    const list = (await this.list()).filter(t => t.id !== timer.id);
    list.push(timer);   // neues Ende (z. B. +1 Min) → Push wieder offen
    await this.save(list.slice(-20));
    const rm = ((await this.ctx.storage.get("removed")) || []).filter(r => r.id !== timer.id);
    await this.ctx.storage.put("removed", rm);
  }
  async cancel(id){
    const list = await this.list();
    await this.save(list.filter(t => t.id !== id));
    const rm = ((await this.ctx.storage.get("removed")) || []).filter(r => r.id !== id && r.t > Date.now() - 2 * 3600e3);
    rm.push({ id, t: Date.now() });
    await this.ctx.storage.put("removed", rm.slice(-50));
  }
  async seen(id){
    const list = await this.list();
    const t = list.find(x => x.id === id);
    if(t && !t.pushed && t.end <= Date.now() + 1000){ t.pushed = true; await this.save(list); }
  }
  async alarm(){
    const uid = await this.ctx.storage.get("uid");
    const now = Date.now();
    const list = await this.list();
    const due = list.filter(t => !t.pushed && t.end + TIMER_GRACE <= now + 1000);
    due.forEach(t => { t.pushed = true; });
    await this.save(list);
    for(const t of due){
      if(!uid) break;
      await notifyUser(this.env, uid, {
        title: "Timer abgelaufen",
        body: t.title ? `${t.label} · ${t.title}` : t.label,
        url: t.url, tag: `timer-${t.id}`, timer: true
      }, t.origin).catch(() => {});
    }
  }
}

// ---------- Komplettsicherung (nur Besitzer) ----------
// Alle Profile mit ihren synchronisierten Daten, Haushalte und offene Vorschläge (ohne Fotos).
async function exportAll(request, env){
  await requireOwner(request, env);
  const day = new Date().toISOString().slice(0, 10);
  return json(await buildExport(env), 200, { "Content-Disposition": `attachment; filename="kochbuch-komplettsicherung-${day}.json"` });
}
// Wöchentliche Sicherung im eigenen Speicher (Dez. 2026, 100er-Liste A7): das Repo ist öffentlich, darum nicht nach GitHub.
// Sonntags ab 3 Uhr (Berlin) einmal je Woche backup:<JJJJ-MM-TT>, die letzten 4 bleiben. Schützt vor kaputten Daten (z. B. durch
// einen Fehler beim Abgleich); der Besitzer lädt sie unter Konto herunter.
const BACKUP_KEEP = 4;
async function weeklyBackup(env, now = Date.now()){
  const p = berlinParts(now);
  if(new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay() !== 0 || +p.hour < 3) return false;
  const day = dayKey(now), index = (await env.KV.get("backup:index", "json")) || [];
  if(index.includes(day)) return false;
  await env.KV.put(`backup:${day}`, JSON.stringify(await buildExport(env)));
  const keep = [day, ...index].sort().reverse();
  for(const old of keep.slice(BACKUP_KEEP)) await env.KV.delete(`backup:${old}`);
  await env.KV.put("backup:index", JSON.stringify(keep.slice(0, BACKUP_KEEP)));
  return true;
}
async function backupList(request, env){
  await requireOwner(request, env);
  return json({ backups: (await env.KV.get("backup:index", "json")) || [] });
}
async function backupGet(request, env, url){
  await requireOwner(request, env);
  const day = String(url.searchParams.get("tag") || "");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) fail("Unbekannte Sicherung", 404);
  const data = await env.KV.get(`backup:${day}`);
  if(!data) fail("Unbekannte Sicherung", 404);
  return new Response(data, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="kochbuch-sicherung-${day}.json"` } });
}
async function buildExport(env){
  const users = [];
  for(const uid of await getUsers(env)){
    const u = await getUser(env, uid);
    if(!u) continue;
    users.push({ ...u, credentials: await getCreds(env, uid), sync: (await env.KV.get(`sync:${uid}`, "json")) || {} });
  }
  const households = [];
  const seen = new Set();
  for(const u of users){
    if(!u.household || seen.has(u.household)) continue;
    seen.add(u.household);
    households.push({ ...(await env.KV.get(`hh:${u.household}`, "json")), shopping: await env.KV.get(sharedKey(u.household, SHOP), "json"), plan: await env.KV.get(sharedKey(u.household, "kochbuch.plan"), "json") });
  }
  const suggestions = (await listSuggestions(env)).map(x => ({ ...x, image: x.image ? "(Foto nicht enthalten)" : null }));
  return { version: 1, created: new Date().toISOString(), owner: await env.KV.get("auth:owner"), users, households, suggestions };
}

// ---------- Vorschläge von Mitgliedern ----------
// sug:<id> = { id, uid, name, created, status: pending|approved|rejected, recipe, image, url?, reason? }
// Anzahl offener Vorschläge als gespeicherter Zähler: /api/me wird bei jedem Seitenaufruf des Besitzers
// abgefragt, eine KV-Auflistung dort würde das Gratis-Kontingent (1.000 Auflistungen/Tag) schnell aufbrauchen.
// Er wird beim Einreichen/Entscheiden hoch- bzw. runtergezählt (KV-Auflistungen sind bis zu 60 s verzögert)
// und jedes Mal richtiggestellt, wenn der Besitzer die Vorschläge-Seite öffnet.
async function pendingCount(env){
  const v = await env.KV.get("sugcount:pending");
  if(v !== null) return Math.max(0, Number(v) || 0);
  const n = (await listSuggestions(env)).filter(x => x.status === "pending").length;
  await env.KV.put("sugcount:pending", String(n));
  return n;
}
async function changePending(env, delta){
  await env.KV.put("sugcount:pending", String(Math.max(0, (await pendingCount(env)) + delta)));
}

async function listSuggestions(env){
  const out = [];
  let cursor;
  do{
    const page = await env.KV.list({ prefix: "sug:", cursor });
    for(const k of page.keys){ const v = await env.KV.get(k.name, "json"); if(v) out.push(v); }
    cursor = page.list_complete ? null : page.cursor;
  }while(cursor);
  return out.sort((a, b) => b.created - a.created);
}
const sugMeta = (x)=> ({ id: x.id, name: x.name, uid: x.uid, created: x.created, status: x.status, url: x.url, reason: x.reason, title: x.recipe.title, category: x.recipe.category, time: x.recipe.time, ingredients: x.recipe.ingredients.length, hasImage: !!(x.image && x.image.jpg) });

async function suggestionCreate(request, env){
  const s = await requireSession(request, env);
  const body = await readJson(request, 15_000_000);
  const recipe = validateRecipe(body);
  const img = body.image && body.image.jpg ? body.image : null;
  if(img && b64Size(img.jpg) > 8_000_000) fail("Das Foto ist zu groß (höchstens etwa 8 MB).");
  const mine = (await listSuggestions(env)).filter(x => x.uid === s.uid && x.status === "pending");
  if(mine.length >= 20) fail("Du hast schon 20 offene Vorschläge. Warte, bis sie angeschaut wurden.");
  const id = b64url.encode(randomBytes(12));
  await env.KV.put(`sug:${id}`, JSON.stringify({ id, uid: s.uid, name: s.user.name, created: Date.now(), status: "pending", recipe, image: img }));
  await changePending(env, +1);
  const owner = await env.KV.get("auth:owner");
  if(owner && owner !== s.uid) notifyLater(request, env, owner, { title: "Neuer Rezeptvorschlag", body: `${s.user.name}: ${recipe.title}`, url: "/vorschlaege/", tag: `sug-${id}` });
  return json({ ok: true, id });
}
async function suggestionList(request, env){
  const s = await requireSession(request, env);
  const all = await listSuggestions(env);
  const list = s.user.role === "owner" ? all.filter(x => x.status === "pending") : all.filter(x => x.uid === s.uid);
  if(s.user.role === "owner") await env.KV.put("sugcount:pending", String(list.length));
  return json({ suggestions: list.map(sugMeta) });
}
async function suggestionGet(request, env, id, part){
  const s = await requireSession(request, env);
  const x = await env.KV.get(`sug:${id}`, "json");
  if(!x || (s.user.role !== "owner" && x.uid !== s.uid)) fail("Vorschlag nicht gefunden.", 404);
  if(part === "image"){
    if(!x.image || !x.image.jpg) fail("Kein Foto.", 404);
    const bin = atob(x.image.jpg);
    return new Response(Uint8Array.from(bin, c => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
  }
  return json({ ...sugMeta(x), recipe: x.recipe, image: x.image });
}
async function suggestionReject(request, env, id){
  await requireOwner(request, env);
  const { reason } = await readJson(request);
  const x = await env.KV.get(`sug:${id}`, "json");
  if(!x || x.status !== "pending") fail("Dieser Vorschlag ist nicht mehr offen.", 404);
  await env.KV.put(`sug:${id}`, JSON.stringify({ ...x, image: null, status: "rejected", reason: clean(reason, 300), decided: Date.now() }), { expirationTtl: 30 * 86400 });
  await changePending(env, -1);
  notifyLater(request, env, x.uid, { title: "Vorschlag nicht übernommen", body: reason ? `${x.recipe.title}: ${clean(reason, 120)}` : x.recipe.title, url: "/vorschlaege/", tag: `sug-${id}` });
  return json({ ok: true });
}
async function suggestionWithdraw(request, env, id){
  const s = await requireSession(request, env);
  const x = await env.KV.get(`sug:${id}`, "json");
  if(!x || x.uid !== s.uid) fail("Vorschlag nicht gefunden.", 404);
  await env.KV.delete(`sug:${id}`);
  if(x.status === "pending") await changePending(env, -1);
  return json({ ok: true });
}

function b64FromText(text){
  const bytes = new TextEncoder().encode(text);
  let s = "";
  for(let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
