// Quais casos do corpus colidem na chave (reference|title)?
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const c = JSON.parse(readFileSync(join(AQUI, '..', 'test', 'fixtures', 'corpus-identidade-30-20261020.json'), 'utf8'));

const vistos = new Map();
let colisoes = 0;
for (const r of c.references) {
  const chave = `${r.reference ?? '(sem)'}|${r.title}`;
  if (vistos.has(chave)) {
    colisoes += 1;
    const antes = vistos.get(chave);
    console.log(`  COLISAO em "${r.title}" / ${r.artist}`);
    console.log(`    caso 1: ${antes.kind}  (expect=${antes.expect})`);
    console.log(`    caso 2: ${r.kind}  (expect=${r.expect})`);
  } else {
    vistos.set(chave, r);
  }
}
console.log();
console.log(`  ${colisoes} colisoes em ${c.references.length} casos`);
console.log();
console.log('  A chave e (reference|title). Dois casos com a MESMA gravacao e o');
console.log('  MESMO titulo sao o mesmo caso — mesmo que exercitem regras diferentes.');
console.log('  A distincao entre "pedida" e "nao pedida" ja vive em `variants`.');
