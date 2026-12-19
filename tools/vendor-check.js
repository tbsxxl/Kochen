// Prüft die eingebetteten Fremdbibliotheken gegen die neueste Version bei npm (Dez. 2026, 100er-Liste A10).
//   node tools/vendor-check.js        → Liste mit „!“ bei neuer Hauptversion; Exit-Code 1 nur, wenn npm die Version als veraltet
//                                        (deprecated, meist wegen Sicherheitslücken) markiert
// Aktualisieren immer von Hand und mit smoke/flows prüfen (three.js: Zusätze in assets/vendor/three/ mit derselben Revision tauschen).
const fs = require("fs"), path = require("path"), { execSync } = require("child_process");
const V = path.join(__dirname, "..", "assets", "vendor");
const LIBS = [
  { name: "jspdf", file: "jspdf.umd.min.js", re: /Version (\d+\.\d+\.\d+)/ },
  // js-yaml trägt keine Versionsnummer in der Datei; „safeLoad“ ist nur noch ein Hinweis auf „load“ → Version 4
  { name: "js-yaml", file: "js-yaml.min.js", re: /safeLoad=\w+\("safeLoad","load"\)/, toVer: () => "4.x" },
  { name: "three", file: "three/three.module.min.js", re: /const \w="(\d+)"/, toVer: (r) => `0.${r}.0` }
];
const major = (v) => v.split(".")[0] === "0" ? v.split(".")[1] : v.split(".")[0];
let warn = 0;
for (const l of LIBS) {
  const src = fs.readFileSync(path.join(V, l.file), "utf8").slice(0, 400000);
  const m = src.match(l.re);
  const have = m ? (l.toVer ? l.toVer(m[1]) : m[1]) : "?";
  let latest = "?", note = "";
  try { latest = execSync(`npm view ${l.name} version`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { note = "(npm nicht erreichbar)"; }
  try {
    const adv = JSON.parse(execSync(`npm view ${l.name}@${have} --json deprecated`, { stdio: ["ignore", "pipe", "ignore"] }).toString() || "null");
    if (adv) { note += ` veraltet: ${adv}`; warn++; }
  } catch {}
  const behind = have !== "?" && latest !== "?" && major(have) !== major(latest);
  console.log(`${behind ? "!" : "✓"} ${l.name.padEnd(8)} eingebaut ${have.padEnd(8)} neueste ${latest} ${note}`.trimEnd());
}
process.exit(warn ? 1 : 0);
