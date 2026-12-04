// Extrai a captura PNG de uma saida do REA para um arquivo, para poder OLHAR.
//
// Por que isto existe: as sondas erraram quatro vezes hoje afirmando coisas
// sobre a interface. Uma captura responde em um segundo o que a sonda discutiu
// por cinco minutos.
import { readFileSync, writeFileSync } from 'node:fs';

const origem = process.argv[2];
const destino = process.argv[3];
if (!origem || !destino) {
  console.error('uso: node extrair-captura.mjs <arquivo-do-rea.txt> <saida.png>');
  process.exit(1);
}

const texto = readFileSync(origem, 'utf8');
const m = texto.match(/"data_base64":"([A-Za-z0-9+/=]{2000,})"/);
if (!m) {
  console.error('  nao achei data_base64 no arquivo');
  process.exit(1);
}
const buf = Buffer.from(m[1], 'base64');
writeFileSync(destino, buf);
console.log(`  ${buf.length} bytes escritos em ${destino}`);
