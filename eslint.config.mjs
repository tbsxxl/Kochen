// ESLint (Dez. 2026, 20er-Liste 17): wenige Regeln, die echte Fehler finden – nicht definierte Namen, doppelte Schlüssel,
// unerreichbarer Code und Lookbehind in Regexen (alte iOS-Versionen werfen dann beim Laden einen Syntaxfehler, die ganze Datei fällt aus).
// Läuft im GitHub-Check: npx eslint@9 (ohne package.json, Version unten in check.yml).
import globals from "globals";

const LOOKBEHIND = [
  { selector: "Literal[regex.pattern=/\\(\\?<[=!]/]", message: "Kein Lookbehind (?<= / (?<! – alte iOS-Versionen können das nicht." },
  { selector: "NewExpression[callee.name='RegExp'] > Literal[value=/\\(\\?<[=!]/]", message: "Kein Lookbehind (?<= / (?<! – alte iOS-Versionen können das nicht." }
];
const RULES = {
  "no-undef": "error",
  "no-dupe-keys": "error",
  "no-unreachable": "error",
  "no-redeclare": "error",
  "no-self-assign": "error",
  "no-dupe-else-if": "error",
  "no-unsafe-finally": "error",
  "valid-typeof": "error",
  "no-restricted-syntax": ["error", ...LOOKBEHIND]
};

export default [
  { ignores: ["_site/**", "node_modules/**", "assets/vendor/**", ".agents/**", "**/*.min.js"] },
  { files: ["assets/**/*.js", "sw.js"], languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: { ...globals.browser, ...globals.serviceworker } }, rules: RULES },
  { files: ["assets/skins/*-3d.js", "assets/skins/cx-post.js", "assets/skins/cx-pano.js", "assets/skins/cx-paint.js", "assets/skins/stained-glass.js", "assets/skins/*-glass.js"], languageOptions: { sourceType: "module" } },
  { files: ["worker/**/*.js"], languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: { ...globals.worker, ...globals.serviceworker } }, rules: RULES },
  { files: ["tools/**/*.js"], languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: { ...globals.node, ...globals.browser } }, rules: { ...RULES, "no-undef": "off" } },
  { files: ["tools/**/*.mjs", "eslint.config.mjs"], languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: globals.node }, rules: RULES }
];
