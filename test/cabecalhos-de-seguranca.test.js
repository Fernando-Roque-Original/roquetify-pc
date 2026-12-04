// language: JavaScript
//
// OS CABECALHOS DE SEGURANCA — e a diretiva que o `<meta>` NAO entrega
// ---------------------------------------------------------------------------
// O cofre registrava "CSP no Electron" como pendencia. A politica foi escrita
// no `<meta>` do `index.html`, e o navegador respondeu com uma correcao:
//
//     "The Content Security Policy directive 'frame-ancestors' is ignored
//      when delivered via a <meta> element."
//
// **O navegador estava certo e a primeira versao estava errada.** Uma linha de
// CSP no `<meta>` que nao protege nada e pior que nao ter a linha: ela da a
// impressao de cobertura.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a politica do `<meta>` existe e nao tem script inline liberado;
// 2. `frame-ancestors` NAO esta no `<meta>` (onde seria ignorada);
// 3. ela VAI no cabecalho, junto com as outras tres defesas;
// 4. o servidor realmente as envia.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const server = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');

/** O conteudo do `<meta>` de CSP, ou null. */
function cspDoMeta() {
  const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  return m ? m[1] : null;
}

test('a politica existe no <meta>', () => {
  assert.ok(cspDoMeta(), 'o index.html tem de declarar a CSP');
});

test('script-src NAO libera inline — e isto que impede script injetado', () => {
  // Se `'unsafe-inline'` entrar aqui, a CSP perde o unico efeito que importa
  // contra injecao de HTML: um `<script>` injetado voltaria a rodar.
  const csp = cspDoMeta();
  const m = csp.match(/script-src([^;]*)/);
  assert.ok(m, 'tem de haver uma diretiva script-src');
  assert.ok(!m[1].includes('unsafe-inline'),
    `script-src nao pode ter unsafe-inline, tem: ${m[1].trim()}`);
  assert.ok(!m[1].includes('unsafe-eval'),
    `script-src nao pode ter unsafe-eval, tem: ${m[1].trim()}`);
  assert.ok(m[1].includes("'self'"), 'script-src tem de permitir o proprio host');
});

test('style-src PODE ter unsafe-inline — e a decisao, e ela esta justificada', () => {
  // Estilo inline nao executa codigo. O app escreve `element.style.background`
  // no toast e as `--var` do tema; tirar isso exigiria migrar cada um.
  const csp = cspDoMeta();
  const m = csp.match(/style-src([^;]*)/);
  assert.ok(m, 'tem de haver uma diretiva style-src');
  assert.ok(m[1].includes('unsafe-inline'),
    'style-src precisa de unsafe-inline enquanto houver estilo inline legitimo');
});

test('object-src e base-uri estao fechados', () => {
  const csp = cspDoMeta();
  assert.match(csp, /object-src 'none'/,
    'object-src none fecha o vetor de plugin/Flash');
  assert.match(csp, /base-uri 'self'/,
    'base-uri self impede que um <base> injetado redirecione todo caminho relativo');
});

test('frame-ancestors NAO esta no <meta>', () => {
  // O navegador IGNORA essa diretiva vinda de <meta>. Deixa-la ali seria uma
  // linha que nao protege e que faz o console acusar.
  const csp = cspDoMeta();
  assert.ok(!csp.includes('frame-ancestors'),
    'frame-ancestors no <meta> e ignorada — ela tem de ir por cabecalho');
});

test('frame-ancestors VAI no cabecalho do servidor', () => {
  assert.match(server, /"content-security-policy":\s*"frame-ancestors 'none'"/,
    'o server.mjs tem de enviar frame-ancestors por cabecalho');
});

test('as quatro defesas de cabecalho estao no servidor', () => {
  const cabecalhos = {
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  };
  for (const [nome, valor] of Object.entries(cabecalhos)) {
    const re = new RegExp(`"${nome}":\\s*"${valor}"`);
    assert.match(server, re, `o cabecalho ${nome}: ${valor} tem de estar no server.mjs`);
  }
  assert.match(server, /frame-ancestors 'none'/,
    'a diretiva frame-ancestors tem de estar presente');
});

test('os cabecalhos vao na resposta do HTML, nao noutro lugar', () => {
  // De nada adianta declarar cabecalho numa rota que nao serve a pagina.
  //
  // MEDIR O BLOCO DO writeHead, NAO UMA JANELA DE TEXTO.
  //
  // A primeira versao olhava 900 caracteres antes do cabecalho — e via so o
  // COMENTARIO que o explica. E a nona vez nesta sessao que uma verificacao
  // por proximidade de texto encontra a documentacao em vez do codigo.
  //
  // Aqui se acha o `writeHead` que contem o cabecalho e se confere que ele
  // tambem serve o arquivo. Se os dois estao no MESMO bloco, o cabecalho vai
  // junto com a pagina.
  const pos = server.indexOf('"content-security-policy"');
  assert.ok(pos > 0, 'o cabecalho tem de existir');

  // Sobe ate o `writeHead(` mais proximo ANTES do cabecalho.
  const antes = server.lastIndexOf('writeHead(', pos);
  assert.ok(antes > 0, 'o cabecalho tem de estar num writeHead');

  // Desce ate o fim daquela chamada (o `)` que fecha, antes do `;`).
  const fim = server.indexOf(');', pos);
  assert.ok(fim > pos, 'o writeHead tem de fechar');

  const bloco = server.slice(antes, fim);
  assert.match(bloco, /createReadStream|"content-type"/,
    'o mesmo writeHead tem de servir o arquivo (content-type ou createReadStream)');
  assert.ok(bloco.includes('content-security-policy'),
    'o cabecalho tem de estar DENTRO daquele writeHead');
});
