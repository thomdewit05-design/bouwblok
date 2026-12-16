// Controleert of elke tekst in t('...') en n_('...') een Engelse vertaling heeft,
// en of de {variabelen} in de vertaling overeenkomen.
// Gebruik: node scripts/check-i18n.mjs [bestand-of-map ...]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'i18n' ? [] : files(p);
    return ['.ts', '.tsx'].includes(extname(p)) ? [p] : [];
  });
}

// Woordenboeken inlezen (eenvoudige parser: 'sleutel': 'waarde' paren, ook met " of `)
function loadDict() {
  const dict = new Map();
  for (const f of readdirSync(join(src, 'i18n'))) {
    if (!f.startsWith('en-')) continue;
    const text = readFileSync(join(src, 'i18n', f), 'utf8');
    const re = /(['"`])((?:\\.|(?!\1).)*)\1\s*:\s*(['"`])((?:\\.|(?!\3).)*)\3/gs;
    let m;
    while ((m = re.exec(text))) {
      const k = unescape(m[2]);
      if (dict.has(k) && dict.get(k).file !== f) console.log(`dubbel in ${f} en ${dict.get(k).file}: ${JSON.stringify(k)}`);
      dict.set(k, { v: unescape(m[4]), file: f });
    }
  }
  return dict;
}
const unescape = (s) => s.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');

const targets = process.argv.slice(2);
const list = targets.length
  ? targets.flatMap((t) => (statSync(t).isDirectory() ? files(t) : [t]))
  : files(src);

const dict = loadDict();
let problems = 0;
const seen = new Set();
for (const f of list) {
  const text = readFileSync(f, 'utf8');
  const re = /\b(?:t|n_)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/gs;
  let m;
  while ((m = re.exec(text))) {
    if (m[1] === '`' && m[2].includes('${')) {
      console.log(`${f}: template met \${} in t(): gebruik {naam} + vars: ${m[2].slice(0, 60)}`);
      problems++;
      continue;
    }
    const k = unescape(m[2]);
    if (seen.has(k)) continue;
    seen.add(k);
    const d = dict.get(k);
    if (!d) {
      console.log(`ONTBREEKT (${f.replace(root, '')}): ${JSON.stringify(k)}`);
      problems++;
      continue;
    }
    const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(',');
    if (vars(k) !== vars(d.v)) {
      console.log(`VARIABELEN VERSCHILLEN: ${JSON.stringify(k)} -> ${JSON.stringify(d.v)}`);
      problems++;
    }
  }
}
console.log(problems ? `${problems} probleem/problemen` : `OK: ${seen.size} teksten, alles vertaald`);
process.exit(problems ? 1 : 0);
