// Diagnostico: por que a remocao de comentarios nao pegou a citacao?
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');

// A funcao ATUAL do teste.
const semComentariosAtual = (codigo) => codigo
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/^\s*\/\/.*$/gm, ' ');

// A linha que cita o padrao.
const i = fonte.indexOf('Aqui era');
const ini = fonte.lastIndexOf('\n', i) + 1;
const fim = fonte.indexOf('\n', i);
const linha = fonte.slice(ini, fim);

console.log('=== A LINHA QUE CITA O PADRAO ===');
console.log(`  [${linha}]`);
console.log(`  comeca com // ? ${/^\s*\/\//.test(linha)}`);
console.log();

const atual = semComentariosAtual(fonte);
console.log('=== A FUNCAO ATUAL REMOVEU? ===');
console.log(`  a citacao sobreviveu? ${atual.includes('Aqui era')}`);
console.log(`  catch {} no cru  : ${(fonte.match(/\}\s*catch\s*\{\s*\}/g) ?? []).length}`);
console.log(`  catch {} no limpo: ${(atual.match(/\}\s*catch\s*\{\s*\}/g) ?? []).length}`);
console.log();

// A versao corrigida: remove `//` em QUALQUER posicao da linha, nao so no inicio.
const semComentariosCorrigido = (codigo) => codigo
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

const corrigido = semComentariosCorrigido(fonte);
console.log('=== A FUNCAO CORRIGIDA ===');
console.log(`  a citacao sobreviveu? ${corrigido.includes('Aqui era')}`);
console.log(`  catch {} no limpo: ${(corrigido.match(/\}\s*catch\s*\{\s*\}/g) ?? []).length}`);
console.log();

// Onde estao os que sobraram, depois da limpeza correta?
const restantes = [...corrigido.matchAll(/\}\s*catch\s*\{\s*\}/g)];
console.log('=== OS QUE RESTAM (codigo de verdade) ===');
for (const m of restantes) {
  const antes = corrigido.slice(0, m.index);
  const linhaN = antes.split('\n').length;
  const ctx = corrigido
    .slice(Math.max(0, m.index - 120), m.index + 20)
    .replace(/\s+/g, ' ');
  console.log(`  linha ~${linhaN}: ...${ctx}`);
}
console.log();

// ATENCAO: `[^:]` antes de `//` evita comer `https://`, mas `https://` aparece
// em STRINGS. O teste que isso protege e o de contagem — nao o de conteudo.
const urlsQuebradas = (fonte.match(/https:\/\//g) ?? []).length;
const urlsNoLimpo = (corrigido.match(/https:\/\//g) ?? []).length;
console.log('=== A LIMPEZA PRESERVOU AS URLs? ===');
console.log(`  https:// no fonte: ${urlsQuebradas}`);
console.log(`  https:// no limpo: ${urlsNoLimpo}`);
console.log(`  ${urlsQuebradas === urlsNoLimpo ? '[ok] preservadas' : '[XX] PERDEU URLs — a limpeza esta errada'}`);
