// language: JavaScript
//
// O ROUTER NAO E DONO DE TODOS OS HASHES — o skip-link que nao funcionava
// ---------------------------------------------------------------------------
// O DEFEITO
// ---------------------------------------------------------------------------
// MEDIDO: o *"Pular para o conteudo"* aponta para `#results`. O navegador
// **focaliza o alvo** — e **o foco se perde 16 ms depois**:
//
//     t=8111  focusin  -> results
//     t=8127  focusout -> de results, para null
//     ativo: BODY
//
// **A causa, isolada:**
//
//     window.addEventListener("hashchange", runRoute);      // L4793
//
// `#results` dispara `hashchange` -> `runRoute()` -> `parseRoute()` **nao
// reconhece `results` como rota** -> cai no padrao -> **a tela inteira e
// re-renderizada** -> o foco vai junto.
//
// > *O link de acessibilidade era interpretado como navegacao de rota.*
//
// ---------------------------------------------------------------------------
// A REGRA QUE SEPARA OS DOIS
// ---------------------------------------------------------------------------
// **O app usa `#/` para rotas, sempre:**
//
//     rota    `#/home` `#/library` `#/search/x` `#/playlist/id`
//     ancora  `#results` `#qualquer-coisa`
//
// **A barra e o discriminante.** Se o hash nao comeca com `#/`, nao e rota.
//
// ---------------------------------------------------------------------------
// E A PROVA DE QUE O DEFEITO ERA DO APP
// ---------------------------------------------------------------------------
// Numa **pagina minima**, sem o app, o mesmo padrao FUNCIONA:
//
//     log: [in A] -> [out A] -> [in alvo]      ativo: "alvo"
//
// **O navegador faz o certo. Quem atrapalhava era o router.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. todo hash de rota comeca com `#/`;
// 2. o `hashchange` ignora o que nao for rota;
// 3. o alvo do skip-link tem `tabindex="-1"` — sem ele o foco nao vai.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('o `hashchange` ignora ancoras — so rotas com `#/`', async () => {
  // =======================================================================
  // A GUARDA QUE FAZ O SKIP-LINK FUNCIONAR
  // =======================================================================
  // Sem ela, **qualquer `#algo` re-renderiza a tela** — e o foco se perde.
  const app = await lerApp();

  const m = app.match(/addEventListener\(\s*["']hashchange["'][\s\S]{0,400}/);
  assert.ok(m, 'nao ha ouvinte de `hashchange`');

  assert.match(m[0], /startsWith\(\s*["']#\/["']\s*\)/,
    'o `hashchange` nao verifica se o hash e uma rota — uma ancora vai re-renderizar a tela e perder o foco');
});

test('toda rota do app usa `#/`', async () => {
  // =======================================================================
  // A CONVENCAO QUE TORNA A GUARDA POSSIVEL
  // =======================================================================
  // **A guarda so funciona porque as rotas tem barra e as ancoras nao.**
  // Se alguem criar uma rota sem barra, ela para de funcionar — em silencio.
  const app = await lerApp();

  const atribuicoes = [...app.matchAll(/location\.hash\s*=\s*[`"']([^`"'$]*)/g)]
    .map((m) => m[1])
    .filter((h) => h.length > 0);

  const semBarra = atribuicoes.filter((h) => !h.startsWith('#/') && h.startsWith('#'));

  assert.deepEqual(semBarra, [],
    `rota(s) sem a barra — elas param de navegar com a guarda nova:\n      ${semBarra.join('\n      ')}`);

  assert.ok(atribuicoes.length >= 5,
    `apenas ${atribuicoes.length} rota(s) encontrada(s) — o padrao pode ter mudado`);
});

test('o alvo do skip-link tem `tabindex="-1"`', async () => {
  // =======================================================================
  // SEM `tabindex`, O FOCO NAO VAI
  // =======================================================================
  // Um `<section>` **nao e focalizavel por padrao** — e o link rola ate ele
  // sem mover o foco. **Rolar ate o lugar nao e o mesmo que estar no lugar.**
  const html = await readFile(join(APP, 'index.html'), 'utf8');

  const link = html.match(/<a[^>]*class="skip-link"[^>]*>/);
  assert.ok(link, 'o skip-link sumiu');

  const alvo = link[0].match(/href="#([\w-]+)"/)?.[1];
  assert.ok(alvo, 'o skip-link nao aponta para um id');

  const alvoTag = html.match(new RegExp(`<[^>]*id="${alvo}"[^>]*>`));
  assert.ok(alvoTag, `o alvo do skip-link (\`#${alvo}\`) nao existe no HTML`);

  assert.match(alvoTag[0], /tabindex="-1"/,
    `o alvo \`#${alvo}\` nao tem \`tabindex="-1"\` — o skip-link rola mas nao move o foco`);
});

test('a sonda do skip-link existe', async () => {
  // **A medicao do foco exige um navegador.** O teste le o codigo; a sonda
  // mede o comportamento.
  const sonda = join(APP, 'sondas', 'medir-skip-link.py');
  const { stat } = await import('node:fs/promises');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe, 'falta `sondas/medir-skip-link.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /focusin|focusout/,
    'a sonda nao rastreia o foco — sem isso ela nao ve o foco sair');
});
