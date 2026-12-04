// language: JavaScript
//
// O BACKUP NAO LEVA CREDENCIAL — e isto foi MEDIDO, nao suposto
// ---------------------------------------------------------------------------
// A UI diz, em `library-backup-ui.mjs:24`:
//
//     "Backup exportado. Guarde-o em local privado: contem seus nomes de
//      playlists e musicas, mas **nao credenciais**."
//
// **Uma promessa dessas tem de ser verificada por medicao.** Semear o
// armazenamento com credenciais e exportar e o unico jeito de saber.
//
// ---------------------------------------------------------------------------
// O QUE A MEDICAO MOSTROU
// ---------------------------------------------------------------------------
// Semeando `youtube-api-key`, `spotify-token` e uma playlist com `origin`
// contendo token:
//
//     backup tem 89 bytes
//     credenciais encontradas: NENHUMA
//     campos: format, version, playlists, favorites
//
// **E o backup REJEITOU a playlist com `origin` malformado:**
//
//     Error: Backup invalido: origem de playlist.
//
// **A defesa e em tres camadas, e cada uma esta no codigo:**
//
//   1. `portableTracks`  — remove `streamUrl` assinado e URL com query
//   2. `portableUrl`     — allowlist de hosts para `externalUrl`
//   3. `parsePlaylistReference` — recusa `origin` que nao parseia
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a UI promete "nao credenciais", e o backup cumpre;
// 2. `streamUrl` assinado NAO sai no backup;
// 3. URL com query string NAO sai (uma URL assinada tem query);
// 4. `externalUrl` so passa de hosts conhecidos;
// 5. a lista de campos exportados e curta e conhecida.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportLibraryBackup } from '../src/library-backup.mjs';

/** Um armazenamento falso, com o que o app grava. */
function armazenamento(itens) {
  const dados = new Map(Object.entries(itens));
  return {
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: () => {},
    removeItem: () => {},
    _dados: dados,
  };
}

const VAZIO = {
  'roquetify:playlists': JSON.stringify([]),
  'roquetify:favorites': JSON.stringify([]),
};

test('o backup NAO leva credenciais — a promessa da UI, verificada', () => {
  const s = armazenamento({
    ...VAZIO,
    'roquetify:youtube-api-key': 'AIzaSyTESTE_CHAVE_PRIVADA_1234567890',
    'roquetify:spotify-token': 'BQ_token_secreto_do_usuario',
    'roquetify:playback-session': JSON.stringify({ currentTrack: null }),
  });

  const texto = exportLibraryBackup(s);
  for (const agulha of ['AIzaSy', 'BQ_token', 'youtube-api-key', 'spotify-token']) {
    assert.ok(!texto.includes(agulha),
      `o backup contem "${agulha}" — a UI promete que nao contem credenciais`);
  }
});

test('a lista de campos do backup e curta e conhecida', () => {
  // Um campo novo que apareca sozinho seria um vazamento silencioso.
  const s = armazenamento(VAZIO);
  const campos = Object.keys(JSON.parse(exportLibraryBackup(s))).sort();

  const CONHECIDOS = ['appearance', 'favorites', 'format', 'playlists',
    'recordingChoices', 'version'];
  const inesperados = campos.filter((c) => !CONHECIDOS.includes(c));

  assert.deepEqual(inesperados, [],
    `campo(s) novo(s) no backup: ${inesperados.join(', ')} — confirme que nao vazam nada`);
  assert.ok(campos.includes('format') && campos.includes('version'),
    'o backup tem de declarar formato e versao');
});

test('`streamUrl` assinado NAO sai no backup', () => {
  // Uma URL de stream costuma carregar token na query. **O backup e um arquivo
  // que o usuario guarda e compartilha** — uma URL assinada ali expira em
  // minutos e vaza o token no intervalo.
  const s = armazenamento({
    'roquetify:playlists': JSON.stringify([]),
    'roquetify:favorites': JSON.stringify([{
      id: 't1', name: 'Faixa', creator: 'Artista', source: 'audius',
      streamUrl: 'https://api.audius.co/stream?token=ASSINADO_123',
      externalUrl: 'https://audius.co/artista/faixa',
    }]),
  });

  const texto = exportLibraryBackup(s);
  assert.ok(!texto.includes('ASSINADO_123'),
    'o backup contem um token de URL assinada');
  assert.ok(!/streamUrl"?\s*:/.test(texto) || !texto.includes('token='),
    'o backup contem `streamUrl` com query — uma URL assinada');
});

test('`externalUrl` so passa de host conhecido', () => {
  // A allowlist existe no codigo (`portableUrl`). Um host fora dela nao entra.
  const s = armazenamento({
    'roquetify:playlists': JSON.stringify([]),
    'roquetify:favorites': JSON.stringify([{
      id: 't1', name: 'Faixa', creator: 'Artista', source: 'audius',
      externalUrl: 'https://site-desconhecido.example/faixa',
    }]),
  });

  const texto = exportLibraryBackup(s);
  assert.ok(!texto.includes('site-desconhecido.example'),
    'um host fora da allowlist entrou no backup');
});

test('o backup rejeita `origin` malformado em vez de o exportar cru', () => {
  // MEDIDO: `Error: Backup invalido: origem de playlist.`
  //
  // **RECUSAR e a resposta certa.** Exportar o `origin` cru levaria junto o que
  // ele tiver dentro — e o campo pode conter token de sincronizacao.
  const s = armazenamento({
    'roquetify:playlists': JSON.stringify([{
      id: 'pl-1', nome: 'Teste', criadaEm: '2026-10-20T00:00:00.000Z',
      origin: { url: 'nao-e-url', token: 'BQ_secreto_no_origin' },
      faixas: [],
    }]),
    'roquetify:favorites': JSON.stringify([]),
  });

  assert.throws(() => exportLibraryBackup(s), /origem de playlist/,
    'um `origin` invalido tem de ser RECUSADO — exporta-lo cru vazaria o que ele tem dentro');
});
