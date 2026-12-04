// language: JavaScript
//
// NENHUM SEGREDO ENTRA NO PACOTE
// ---------------------------------------------------------------------------
// O `.env` do APP tem ~594 bytes e 9 variaveis. Ele **nao esta** na lista
// `files` do electron-builder — e tem de continuar assim.
//
// VERIFICADO no pacote real de 20/10: o cabecalho do `app.asar` lista **64
// arquivos**, e **nenhum** tem `.env` no nome. A busca por `YOUTUBE_API_KEY`
// no binario encontra o **`server.mjs` lendo `process.env`** — nome de
// variavel no codigo, nao valor.
//
// **Mas essa verificacao foi manual, e manual nao sobrevive a proxima build.**
//
// ---------------------------------------------------------------------------
// POR QUE ISTO IMPORTA MAIS QUE O COSTUME
// ---------------------------------------------------------------------------
// Um `.env` que entra no `.exe` **nao vaza num servidor**: vaza em cada copia
// que o usuario baixar. E o arquivo continua funcionando — ninguem percebe,
// porque o app sobe normal.
//
// O sintoma seria zero. E zero sintomas nao gera relato de bug.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o `.env` nao esta na lista `files` do build;
// 2. nenhum padrao da lista `files` o alcanca por curinga;
// 3. se um `.asar` construido existir, ele nao tem `.env` dentro;
// 4. o `.gitignore` continua ignorando `.env`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('o `.env` nao esta na lista `files` do build', async () => {
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const padroes = pkg.build?.files ?? [];
  assert.ok(!padroes.some((p) => p === '.env' || p === './.env'),
    'o `.env` nao pode estar declarado no build');
});

test('nenhum padrao da lista `files` alcanca o `.env`', async () => {
  // `.env` nao esta declarado — mas um `"**/*"` o pegaria de carona.
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const padroes = pkg.build?.files ?? [];

  const pegaTudo = padroes.filter((p) => p === '**/*' || p === '*' || p === '.' || p === './');
  assert.deepEqual(pegaTudo, [],
    `padrao que pega tudo incluiria o \`.env\`: ${pegaTudo.join(', ')}`);

  // E o padrao `.*` — curinga para arquivos ocultos — tambem pegaria.
  const ocultos = padroes.filter((p) => p === '.*' || p === '**/.*');
  assert.deepEqual(ocultos, [],
    `padrao de arquivos ocultos incluiria o \`.env\`: ${ocultos.join(', ')}`);
});

test('o `.gitignore` continua ignorando `.env`', async () => {
  const texto = await readFile(join(APP, '.gitignore'), 'utf8').catch(() => '');
  assert.ok(texto.length > 0, 'o APP tem de ter `.gitignore`');
  const linhas = texto.split('\n').map((l) => l.trim());
  assert.ok(linhas.some((l) => l === '.env' || l === '/.env' || l === '*.env'),
    'o `.gitignore` tem de ignorar o `.env`');
});

test('se houver um .asar construido, ele nao contem `.env`', async () => {
  // A verificacao no ARTEFATO, e nao so na configuracao. Uma configuracao certa
  // com um artefato errado seria o pior dos dois mundos.
  const pastas = (await readdir(APP)).filter((n) => n.startsWith('dist-windows-'));
  if (!pastas.length) return; // sem build: nada a conferir

  const { readFile: ler } = await import('node:fs/promises');
  for (const pasta of pastas) {
    const asar = join(APP, pasta, 'win-unpacked', 'resources', 'app.asar');
    const existe = await stat(asar).then((s) => s.isFile(), () => false);
    if (!existe) continue;

    const dados = await ler(asar);
    // O cabecalho do asar e um JSON no inicio. Ler os nomes declarados.
    const tamCabecalho = dados.readUInt32LE(12);
    const cabecalho = dados.subarray(16, 16 + tamCabecalho).toString('utf8');

    assert.ok(!cabecalho.includes('".env"'),
      `${pasta}: o \`.env\` esta declarado dentro do \`app.asar\``);
    assert.ok(!cabecalho.includes('/.env"'),
      `${pasta}: um \`.env\` esta declarado dentro do \`app.asar\``);
  }
});

test('o `.env.example` PODE estar — ele nao tem valor SECRETO', async () => {
  // Distincao que importa: o exemplo documenta as variaveis e nao carrega
  // segredo. Bloquear os dois seria perder a documentacao sem ganhar seguranca.
  const existe = await stat(join(APP, '.env.example')).then(() => true, () => false);
  assert.ok(existe, 'o `.env.example` tem de existir para documentar as variaveis');

  const texto = await readFile(join(APP, '.env.example'), 'utf8');

  // =========================================================================
  // O QUE E "VALOR SECRETO" AQUI — e a primeira versao deste teste errou
  // =========================================================================
  // Ela reprovou:
  //
  //     KILO_BASE_URL=https://api.kilo.ai/api/gateway
  //     KILO_MODEL=kilo-auto/free
  //
  // **Nenhum dos dois e segredo.** Uma URL publica de gateway e o nome de um
  // modelo. O cofre registra que o Kilo responde **HTTP 200 sem chave** — poe
  // isso no example e DOCUMENTAR, nao vazar.
  //
  // O teste estava medindo "tem valor depois do `=`", e a pergunta certa e
  // **"esse valor da acesso a alguma coisa?"**.
  //
  // O criterio: a variavel e de credencial (nome com KEY/TOKEN/SECRET/PASSWORD)
  // E tem valor preenchido. URL base e nome de modelo nao sao credencial.
  const linhas = texto.split('\n').filter((l) => /^[A-Z_]+\s*=\s*\S+/.test(l));
  const suspeitas = linhas.filter((l) => {
    const nome = l.split('=')[0].trim();
    const valor = l.slice(l.indexOf('=') + 1).trim();
    // Variavel de credencial com valor preenchido.
    const ehCredencial = /(KEY|TOKEN|SECRET|PASSWORD|PASS|CREDENTIAL)/.test(nome);
    // Placeholder explicito nao conta.
    const ehPlaceholder = /^(<.*>|sua|seu|coloque|exemplo|xxx+|changeme|your.*)$/i.test(valor);
    return ehCredencial && !ehPlaceholder;
  });

  assert.deepEqual(suspeitas, [],
    `o \`.env.example\` tem CREDENCIAL com valor:\n      ${suspeitas.join('\n      ')}`);
});

test('nao ha CREDENCIAL DE PESSOA no que o build empacota', async () => {
  // =========================================================================
  // A SEGUNDA VERSAO DESTE TESTE REPROVOU A CHAVE DO INNERTUBE — e estava errada
  // =========================================================================
  // Ele acusou:
  //
  //     src/youtube-music.mjs: parece Google (AIza)
  //
  // E o que esta la e:
  //
  //     const INNERTUBE_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
  //
  // **Essa chave e PUBLICA de proposito.** O YouTube a entrega a qualquer
  // cliente web; yt-dlp, NewPipe e mpv usam a mesma. Ela **nao identifica
  // usuario nem da cota pessoal** — e o cofre ja classifica isso na categoria
  // (b): endpoint nao documentado com conteudo em claro.
  //
  // Removê-la **pararia a busca no YouTube Music**. Um teste que exige remover
  // uma chave publica nao esta protegendo nada: esta pedindo para o app parar
  // de funcionar.
  //
  // A pergunta certa nao e "parece uma chave?", e **"essa chave e de alguem?"**.
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const padroes = pkg.build?.files ?? [];

  // -------------------------------------------------------------------------
  // CHAVES PUBLICAS CONHECIDAS — a lista tem de ser explicita, e nao um
  // afrouxamento generico. Cada entrada e uma DECISAO registrada.
  // -------------------------------------------------------------------------
  const PUBLICAS = new Map([
    // A chave do InnerTube do YouTube. Publica por design; usada por yt-dlp,
    // NewPipe e mpv. Nao identifica usuario.
    ['AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8', 'InnerTube do YouTube — publica por design'],
  ]);

  const FORMATOS = [
    { nome: 'OpenAI/DeepSeek (sk-)', re: /\bsk-[A-Za-z0-9]{20,}/g },
    { nome: 'Groq (gsk_)', re: /\bgsk_[A-Za-z0-9]{20,}/g },
    { nome: 'River (rv_)', re: /\brv_[A-Za-z0-9]{20,}/g },
    { nome: 'Google (AIza)', re: /\bAIza[A-Za-z0-9_-]{30,}/g },
  ];

  const achados = [];
  for (const padrao of padroes) {
    if (!padrao.endsWith('/**/*')) continue;
    const pasta = join(APP, padrao.slice(0, -5));
    const nomes = await readdir(pasta).catch(() => []);
    for (const nome of nomes) {
      if (!/\.(mjs|js|json|css|html)$/.test(nome)) continue;
      const conteudo = await readFile(join(pasta, nome), 'utf8').catch(() => '');
      for (const formato of FORMATOS) {
        for (const casamento of conteudo.matchAll(formato.re)) {
          const valor = casamento[0];
          if (PUBLICAS.has(valor)) continue; // decisao registrada acima
          achados.push(`${padrao.slice(0, -5)}/${nome}: ${formato.nome} — ${valor.slice(0, 12)}…`);
        }
      }
    }
  }

  assert.deepEqual(achados, [],
    `credencial de pessoa no que o build empacota:\n      ${achados.join('\n      ')}`);
});

test('a lista de chaves publicas e curta e esta justificada', async () => {
  // Guarda contra o teste virar porta aberta: se a lista crescer sem
  // justificativa, ela deixa de ser uma decisao e vira um `allow` generico.
  const fonte = await readFile(new URL(import.meta.url), 'utf8');
  const bloco = fonte.slice(fonte.indexOf('const PUBLICAS'), fonte.indexOf('const FORMATOS'));
  const entradas = (bloco.match(/\[['"][^'"]+['"],\s*['"][^'"]+['"]\]/g) ?? []);
  assert.ok(entradas.length <= 3,
    `a lista de chaves publicas tem ${entradas.length} entradas — cada uma precisa de justificativa escrita`);
});
