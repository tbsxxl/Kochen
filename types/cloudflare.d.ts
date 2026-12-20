// Typen für die Typprüfung des Workers (20er-Liste 16, tsc --checkJs, nur Prüfung – nichts wird übersetzt).
// Nur das, was der Worker von der Cloudflare-Laufzeit nutzt; kein @cloudflare/workers-types, damit der Check ohne Abhängigkeiten auskommt.
declare module "cloudflare:workers" {
  export class DurableObject {
    constructor(ctx: any, env: any);
    ctx: { storage: any; id: any; blockConcurrencyWhile(fn: () => Promise<any>): Promise<any> };
    env: any;
  }
}
interface RequestInit { cf?: Record<string, any>; }
