// Diagnostico: os casos de recusa tem a variante NO TITULO da consulta?
//
// Se tiverem, o app aceitar e COMPORTAMENTO CORRETO — o usuario pediu a
// variante. O defeito estaria no corpus, nao no app.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { versaoFoiPedida, tipoDeVariante } from '../src/marcadores-de-versao.mjs';

// O corpus vive em `test/fixtures/`, nao em `sondas/`. O caminho relativo ao
// modulo seria `sondas/fixtures/...`, que nao existe.
const AQUI = dirname(fileURLToPath(import.meta.url));
const c = JSON.parse(readFileSync(join(AQUI, '..', 'test', 'fixtures', 'corpus-identidade-30-20261020.json'), 'utf8'));

console.log('='.repeat(82));
console.log('CASOS DE RECUSA — o titulo declara variante?');
console.log('='.repeat(82));
console.log();

let problematicos = 0;
for (const r of c.references.filter(x => x.expect === 'refuse')) {
  const pede = versaoFoiPedida(r.title);
  const tipo = tipoDeVariante(r.title);
  const marca = pede ? '  <<< A CONSULTA PEDE A VARIANTE' : '';
  if (pede) problematicos += 1;
  console.log(`  ${r.kind.padEnd(30)} "${r.title}"`);
  console.log(`      versaoFoiPedida=${pede}  tipoDeVariante=${tipo}${marca}`);
}
console.log();
console.log(`  ${problematicos} de ${c.references.filter(x => x.expect === 'refuse').length} casos tem a variante na consulta.`);
console.log();
if (problematicos) {
  console.log('  ==> Nesses casos, ACEITAR e o comportamento CORRETO:');
  console.log('      quem digita "Creep cover" esta pedindo a cover.');
  console.log('      O CORPUS esta errado, nao o app. A variante pertence a');
  console.log('      `variants`, que diz o que OFERECER como candidato.');
  console.log();
  console.log('  CORRECAO: tirar a variante do titulo e deixa-la so em `variants`.');
}
