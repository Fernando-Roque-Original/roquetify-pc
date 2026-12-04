// language: JavaScript
//
// AS PROMESSAS DA UI, VERIFICADAS UMA A UMA
// ---------------------------------------------------------------------------
// A UI faz afirmacoes ao usuario. **Cada uma e uma promessa**, e uma promessa
// nao verificada e uma promessa que pode estar mentindo.
//
// Esta sessao mediu tres:
//
//   1. "Backup ... mas nao credenciais"     -> VERIFICADO (3 camadas de defesa)
//   2. "Backup ... nao inclui ... audio offline" -> VERDADEIRO (e o plano confirma)
//   3. "Historico armazenado somente neste dispositivo"
//   4. "A fonte ainda nao permite avancar"
//
// ---------------------------------------------------------------------------
// POR QUE ISTO VALE UM TESTE
// ---------------------------------------------------------------------------
// **Uma frase de UI que promete demais e pior que frase nenhuma.** O usuario
// planeja em cima dela: "meu historico e local, entao posso ouvir o que quiser".
//
// E a frase "somente neste dispositivo" e uma afirmacao de PRIVACIDADE. Se um
// dia o app sincronizar o historico, a frase vira mentira **sem o codigo
// mudar** — e ninguem vai olhar para o texto.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('"Historico armazenado somente neste dispositivo" e verdade', async () => {
  // =======================================================================
  // UMA AFIRMACAO DE PRIVACIDADE
  // =======================================================================
  // Se o app passar a ENVIAR o historico para qualquer lugar, esta frase vira
  // mentira **sem o codigo da tela mudar** — e ninguem olha para o texto.
  //
  // O teste procura o historico saindo: `fetch` que mencione historico, ou o
  // `HISTORY_KEY` perto de uma chamada de rede.
  const codigo = soCodigo(await lerApp());

  // O historico e lido e escrito em `localStorage`.
  assert.match(codigo, /readPlaybackHistory\(\)/,
    'o historico tem de ser lido localmente');
  assert.match(codigo, /writeStored\(HISTORY_KEY/,
    'o historico tem de ser escrito localmente');

  // E NAO sai por rede. A busca e por `fetch` com historico no argumento, ou
  // por `HISTORY_KEY` dentro de 120 caracteres de um `fetch(`.
  const saidasPorFetch = [...codigo.matchAll(/fetch\((.{0,120})/gs)]
    .filter((m) => /histor|HISTORY_KEY/i.test(m[1]));
  assert.deepEqual(saidasPorFetch.map((m) => m[1].slice(0, 60)), [],
    'o historico aparece perto de um `fetch` — a frase "somente neste dispositivo" viraria mentira');
});

test('"A fonte ainda nao permite avancar" so aparece em falha real', async () => {
  // =======================================================================
  // A FRASE NAO PODE SER USADA COMO DESCANSO
  // =======================================================================
  // Ela esta dentro de um `catch`. **Isso e o certo:** ela descreve uma falha
  // do seek, e nao uma politica do app.
  //
  // Se ela estivesse num `if` de capacidade, seria o app dizendo "nao posso" —
  // que e diferente de "tentei e nao deu".
  const codigo = soCodigo(await lerApp());
  const pos = codigo.indexOf('A fonte ainda n');
  assert.ok(pos > 0, 'a frase tem de existir');

  const antes = codigo.slice(Math.max(0, pos - 260), pos);
  assert.match(antes, /\bcatch\b/,
    'a frase tem de estar num `catch` — ela descreve uma FALHA, nao uma politica');
});

test('as frases de backup na UI sao as mesmas que os testes cobrem', async () => {
  // Ligacao entre a UI e a verificacao: se o texto mudar, o teste tem de
  // continuar encontrando o que ele promete.
  const ui = await readFile(join(APP, 'src', 'library-backup-ui.mjs'), 'utf8');

  const promessas = [
    { texto: /N[ãa]o inclui/, sobre: 'o que fica de fora' },
    { texto: /chaves/i, sobre: 'chaves' },
    { texto: /sess[õo]es/i, sobre: 'sessoes' },
    { texto: /[áa]udio offline/i, sobre: 'audio offline' },
    { texto: /n[ãa]o credenciais|mas n[ãa]o credenciais/i, sobre: 'credenciais' },
  ];

  for (const p of promessas) {
    assert.match(ui, p.texto, `a UI deixou de dizer algo sobre ${p.sobre}`);
  }
});

test('nenhuma frase da UI promete sincronizacao ou nuvem', async () => {
  // Promessa que o app nao faz. Se aparecer, e um recurso planejado — e o
  // texto veio antes do codigo.
  const arquivos = ['src/app.js', 'src/library-backup-ui.mjs', 'src/qol-ui.mjs'];
  const proibidas = [/sincroniz\w+ (autom|entre|na nuvem)/i, /na nuvem/i, /backup autom[áa]tico/i];

  for (const arquivo of arquivos) {
    const texto = await readFile(join(APP, arquivo), 'utf8').catch(() => '');
    for (const rx of proibidas) {
      const m = texto.match(rx);
      if (m) {
        assert.fail(`${arquivo} promete "${m[0]}" — o app nao sincroniza nada`);
      }
    }
  }
});
