import fs from "node:fs";
import path from "node:path";

const messagesDir = path.resolve(process.cwd(), "apps", "web", "messages");
const locales = ["en", "ru", "uk", "pl"];

function flattenKeys(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

const data = {};
for (const locale of locales) {
  const filePath = path.join(messagesDir, `${locale}.json`);
  const raw = fs.readFileSync(filePath, "utf8");
  data[locale] = flattenKeys(JSON.parse(raw));
}

const base = data.en;
let hasMismatch = false;
for (const locale of locales.slice(1)) {
  const missing = base.filter((k) => !data[locale].includes(k));
  const extra = data[locale].filter((k) => !base.includes(k));
  if (missing.length > 0 || extra.length > 0) {
    hasMismatch = true;
    console.error(`Locale ${locale} mismatch:`, { missing, extra });
  }
}

if (hasMismatch) {
  process.exit(1);
}
console.log(`i18n parity OK across ${locales.join(", ")} (${base.length} keys)`);
